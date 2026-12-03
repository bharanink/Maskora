/**
 * Fastify plugin integration using `maskoraFastify()`.
 *
 * Package installation (once published):
 *   npm install maskora fastify
 *   // import { createMaskora } from 'maskora';
 *   // import { maskoraFastify } from 'maskora/fastify';
 */

import Fastify from 'fastify';
import { createMaskora } from '../../src/index';
import { maskoraFastify } from '../../src/integrations/fastify/index';

async function main(): Promise<void> {
  const app = Fastify();
  const maskora = createMaskora({ sensitiveKeys: ['employeeId'] });

  await app.register(maskoraFastify, { maskora });

  app.post('/login', (request) => ({
    sanitizedBody: request.maskora?.body,
    sanitizedQuery: request.maskora?.query,
  }));

  try {
    const res = await app.inject({
      method: 'POST',
      url: '/login?access_token=sample_q_token&page=1',
      payload: {
        email: 'john@example.com',
        password: 'sample-password',
        employeeId: 'EMP-10234',
      },
    });

    console.info('Fastify response:', res.json());
  } finally {
    await app.close();
  }
}

await main();
