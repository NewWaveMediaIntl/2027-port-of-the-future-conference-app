import { createHash } from 'node:crypto';
import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { App } from '../index.js';
import { session, user } from '../db/auth-schema.js';

export const sessionTokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export function requireConferenceAuth(app: App) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const token = request.headers.authorization?.match(/^Bearer (pof27_[a-f0-9]{64})$/i)?.[1];
    const [identity] = token ? await app.db.select({ user, sessionId: session.id })
      .from(session).innerJoin(user, eq(user.id, session.userId))
      .where(and(eq(session.token, sessionTokenHash(token)), gt(session.expiresAt, new Date()), eq(user.emailVerified, true)))
      .limit(1) : [];
    if (!identity) {
      reply.code(401).send({ error: 'Please sign in with your conference email.' });
      return null;
    }
    return identity;
  };
}
