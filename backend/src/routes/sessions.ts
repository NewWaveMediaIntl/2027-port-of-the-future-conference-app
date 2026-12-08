import type { App } from '../index.js';
import { getConferenceSessions } from '../services/conference-2027.js';

export function registerSessionsRoutes(app: App) {
  const requireAuth = app.requireAuth();
  app.fastify.get('/api/sessions', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    return getConferenceSessions();
  });
}
