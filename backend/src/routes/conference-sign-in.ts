import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import { resend } from '@specific-dev/framework';
import type { App } from '../index.js';
import { session, user, verification } from '../db/auth-schema.js';
import { requireConferenceAuth, sessionTokenHash } from '../services/conference-auth.js';

const codeLifetime = 10 * 60_000;
const sessionLifetime = 7 * 24 * 60 * 60_000;
const maxAttempts = 5;
const accepted = { message: 'If this email is registered, a sign-in code will arrive shortly.' };
const invalidCode = { error: 'This code is invalid or expired. Request a new code and try again.' };
const emailProperty = { type: 'string', format: 'email', maxLength: 254 };
const identifier = 'pof27-login';

type Challenge = { digest: string; attempts: number; name: string; company?: string };

function digest(secret: string, ...parts: string[]) {
  return createHmac('sha256', secret).update(JSON.stringify(parts)).digest('hex');
}

async function registeredAttendee(email: string) {
  const { POF_ATTENDEE_AIRTABLE_BASE, POF_ATTENDEE_AIRTABLE_TABLE, POF_ATTENDEE_AIRTABLE_VIEW,
    POF_ATTENDEE_AIRTABLE_TOKEN, POF_ATTENDEE_NAME_FIELD, POF_ATTENDEE_COMPANY_FIELD } = process.env;
  if (!POF_ATTENDEE_AIRTABLE_BASE || !POF_ATTENDEE_AIRTABLE_TABLE
    || !POF_ATTENDEE_AIRTABLE_VIEW || !POF_ATTENDEE_AIRTABLE_TOKEN) {
    throw new Error('Private attendee roster is not configured');
  }
  const query = new URLSearchParams({
    view: POF_ATTENDEE_AIRTABLE_VIEW,
    filterByFormula: `LOWER(TRIM({Email}))=${JSON.stringify(email)}`,
    maxRecords: '1',
  });
  for (const field of new Set(['Email', POF_ATTENDEE_NAME_FIELD, POF_ATTENDEE_COMPANY_FIELD])) {
    if (field) query.append('fields[]', field);
  }
  const base = encodeURIComponent(POF_ATTENDEE_AIRTABLE_BASE);
  const table = encodeURIComponent(POF_ATTENDEE_AIRTABLE_TABLE);
  const response = await fetch(`https://api.airtable.com/v0/${base}/${table}?${query}`, {
    headers: { Authorization: `Bearer ${POF_ATTENDEE_AIRTABLE_TOKEN}` },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Private attendee roster is unavailable');
  const page = await response.json() as { records: { fields: Record<string, unknown> }[] };
  const fields = page.records[0]?.fields;
  if (typeof fields?.Email !== 'string' || fields.Email.trim().toLowerCase() !== email) return null;
  const read = (field?: string) => {
    const value = field ? fields[field] : undefined;
    return typeof value === 'string' ? value.trim() : undefined;
  };
  return { name: read(POF_ATTENDEE_NAME_FIELD) || 'Conference attendee', company: read(POF_ATTENDEE_COMPANY_FIELD) };
}

async function takeRateLimit(app: App, secret: string, scope: string, key: string, limit: number, windowMs: number) {
  const start = Math.floor(Date.now() / windowMs) * windowMs;
  const id = digest(secret, scope, key, String(start));
  const rows = await app.db.insert(verification).values({
    id, identifier, value: '1', expiresAt: new Date(start + windowMs),
  }).onConflictDoUpdate({
    target: verification.id,
    set: { value: sql`(CAST(${verification.value} AS integer) + 1)::text` },
    setWhere: sql`CAST(${verification.value} AS integer) < ${limit}`,
  }).returning({ id: verification.id });
  return rows.length > 0;
}

export function registerConferenceSignInRoutes(app: App) {
  const requireAuth = requireConferenceAuth(app);
  app.fastify.post<{ Body: { email: string } }>('/api/conference/sign-in/code', {
    schema: { body: { type: 'object', required: ['email'], properties: { email: emailProperty } } },
  }, async (request, reply) => {
    const email = request.body.email.trim().toLowerCase();
    const secret = process.env.POF_SIGN_IN_SECRET;
    const from = process.env.POF_SIGN_IN_FROM;
    if (!secret || secret.length < 32 || !from) {
      return reply.code(503).send({ error: 'Conference sign-in is temporarily unavailable.' });
    }
    if (!await takeRateLimit(app, secret, 'send-ip', request.ip, 20, 15 * 60_000)) {
      return reply.code(429).send({ error: 'Too many requests. Try again later.' });
    }
    if (!await takeRateLimit(app, secret, 'send-email', email, 3, 60 * 60_000)) {
      return reply.code(202).send(accepted);
    }
    await app.db.delete(verification).where(and(eq(verification.identifier, identifier), lt(verification.expiresAt, new Date())));
    let attendee: Awaited<ReturnType<typeof registeredAttendee>>;
    try {
      attendee = await registeredAttendee(email);
    } catch {
      app.logger.error('Conference attendee roster lookup failed');
      return reply.code(503).send({ error: 'Conference sign-in is temporarily unavailable.' });
    }
    if (!attendee) return reply.code(202).send(accepted);

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const id = digest(secret, 'challenge', email);
    const challenge: Challenge = { ...attendee, attempts: 0, digest: digest(secret, 'code', email, code) };
    const expiresAt = new Date(Date.now() + codeLifetime);
    const value = JSON.stringify(challenge);
    // Reuse the row while it is active, so resends cannot extend guess limits.
    const issued = await app.db.insert(verification).values({ id, identifier, value, expiresAt })
      .onConflictDoNothing().returning({ id: verification.id });
    if (issued.length) {
      try {
        const result = await resend.emails.send({
          from, to: email, subject: 'Your Port of the Future sign-in code',
          text: `Your sign-in code is ${code}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
        });
        if (!result.error) return reply.code(202).send(accepted);
      } catch {
        // Keep the public response consistent for registered and unregistered addresses.
      }
      app.logger.error('Conference sign-in email delivery failed');
      await app.db.delete(verification).where(and(eq(verification.id, id), eq(verification.value, value)));
    }
    return reply.code(202).send(accepted);
  });

  app.fastify.post<{ Body: { email: string; code: string } }>('/api/conference/sign-in/verify', {
    schema: { body: { type: 'object', required: ['email', 'code'],
      properties: { email: emailProperty, code: { type: 'string', pattern: '^[0-9]{6}$' } } } },
  }, async (request, reply) => {
    const { code } = request.body;
    const email = request.body.email.trim().toLowerCase();
    const secret = process.env.POF_SIGN_IN_SECRET;
    if (!secret || secret.length < 32) return reply.code(503).send({ error: 'Conference sign-in is unavailable.' });
    if (!await takeRateLimit(app, secret, 'verify-ip', request.ip, 50, 15 * 60_000)) {
      return reply.code(429).send({ error: 'Too many requests. Try again later.' });
    }

    const id = digest(secret, 'challenge', email);
    const result = await app.db.transaction(async (tx) => {
      const [row] = await tx.select().from(verification).where(eq(verification.id, id)).for('update');
      if (!row || row.expiresAt.getTime() <= Date.now()) return null;
      const challenge = JSON.parse(row.value) as Challenge;
      if (challenge.attempts >= maxAttempts) return null;
      const candidate = Buffer.from(digest(secret, 'code', email, code), 'hex');
      if (!timingSafeEqual(candidate, Buffer.from(challenge.digest, 'hex'))) {
        await tx.update(verification).set({ value: JSON.stringify({ ...challenge, attempts: challenge.attempts + 1 }) })
          .where(eq(verification.id, id));
        return null;
      }
      await tx.delete(verification).where(eq(verification.id, id));
      const [attendee] = await tx.insert(user).values({
        id: randomUUID(), email, emailVerified: true, name: challenge.name, company: challenge.company,
      }).onConflictDoUpdate({
        target: user.email, set: { emailVerified: true },
      }).returning();
      const token = `pof27_${randomBytes(32).toString('hex')}`;
      await tx.insert(session).values({
        id: randomUUID(), token: sessionTokenHash(token), userId: attendee.id,
        expiresAt: new Date(Date.now() + sessionLifetime), updatedAt: new Date(),
      });
      return { token, user: attendee };
    });
    if (!result) return reply.code(401).send(invalidCode);
    return reply.header('Cache-Control', 'no-store').send(result);
  });

  app.fastify.get('/api/conference/session', async (request, reply) => {
    const identity = await requireAuth(request, reply);
    if (identity) return reply.header('Cache-Control', 'no-store').send({ user: identity.user });
  });

  app.fastify.post('/api/conference/sign-out', async (request, reply) => {
    const identity = await requireAuth(request, reply);
    if (!identity) return;
    await app.db.delete(session).where(eq(session.id, identity.sessionId));
    return { success: true };
  });
}
