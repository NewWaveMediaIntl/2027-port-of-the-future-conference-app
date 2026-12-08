import type { App } from '../index.js';
import { requireConferenceAuth } from '../services/conference-auth.js';
import { getConferencePorts } from '../services/conference-2027.js';

export function registerPortsRoutes(app: App) {
  const requireAuth = requireConferenceAuth(app);
  app.fastify.get('/api/ports', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    return getConferencePorts();
  });
  app.fastify.get<{ Params: { id: string } }>('/api/ports/:id', async (request, reply) => {
    if (!await requireAuth(request, reply)) return;
    const records = await getConferencePorts();
    const record = records.find((item) => item.id === request.params.id);
    return record ?? reply.code(404).send({ error: 'Port not found' });
  });
}
