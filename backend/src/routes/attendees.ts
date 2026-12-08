import type { App } from '../index.js';
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { user } from '../db/auth-schema.js';
import { requireConferenceAuth } from '../services/conference-auth.js';

export function registerAttendeesRoutes(app: App) {
  const requireAuth = requireConferenceAuth(app);

  app.fastify.get('/api/attendees', async (request, reply) => {
    const identity = await requireAuth(request, reply);
    if (!identity) return;
    return app.db.select({
      id: user.id,
      name: sql<string>`CASE WHEN position('@' in ${user.name}) > 0 THEN 'Conference attendee' ELSE ${user.name} END`,
      company: sql<string | null>`CASE WHEN position('@' in ${user.company}) > 0 THEN NULL ELSE ${user.company} END`,
    })
      .from(user)
      .where(and(eq(user.emailVerified, true), eq(user.optInNetworking, true), ne(user.id, identity.user.id)))
      .orderBy(asc(user.name));
  });
}
