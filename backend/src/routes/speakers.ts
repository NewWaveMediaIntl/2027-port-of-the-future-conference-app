import type { App } from '../index.js';
import { requireConferenceAuth } from '../services/conference-auth.js';
import { getConferenceSpeakers } from '../services/conference-2027.js';

export function registerSpeakersRoutes(app: App) {
  const requireAuth = requireConferenceAuth(app);
  app.fastify.get('/api/speakers', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    return getConferenceSpeakers();
  });
  app.fastify.get<{ Params: { id: string } }>('/api/speakers/:id', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    const records = await getConferenceSpeakers();
    const record = records.find((item) => item.id === request.params.id);
    return record ?? reply.code(404).send({ error: 'Speaker not found' });
  });
}
