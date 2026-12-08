import type { App } from '../index.js';
import { requireConferenceAuth } from '../services/conference-auth.js';
import { getConferenceExhibitors } from '../services/conference-2027.js';

export function registerExhibitorsRoutes(app: App) {
  const requireAuth = requireConferenceAuth(app);
  app.fastify.get('/api/exhibitors', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    return getConferenceExhibitors();
  });
  app.fastify.get<{ Params: { id: string } }>('/api/exhibitors/:id', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    const records = await getConferenceExhibitors();
    const record = records.find((item) => item.id === request.params.id);
    return record ?? reply.code(404).send({ error: 'Exhibitor not found' });
  });
}
