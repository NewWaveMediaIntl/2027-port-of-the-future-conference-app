import { requireConferenceAuth } from '../services/conference-auth.js';
import type { App } from '../index.js';
import { getConferenceSessions } from '../services/conference-2027.js';

export function registerSessionsRoutes(app: App) {
  const requireAuth = requireConferenceAuth(app);
  app.fastify.get('/api/sessions', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    return getConferenceSessions();
  });
}
