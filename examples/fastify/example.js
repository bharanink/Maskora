/**
 * Fastify plugin integration in JavaScript using `maskora/fastify`.
 * Prerequisites: npm install maskora fastify
 * Run: npm run build && node examples/fastify/example.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import Fastify from 'fastify';
import { createMaskora } from 'maskora';
import { maskoraFastify } from 'maskora/fastify';

const app = Fastify();
const maskora = createMaskora({ sensitiveKeys: ['transactionPin'] });

await app.register(maskoraFastify, { maskora });

app.post('/transfer', async (request) => {
  return {
    rawPreserved: request.body.transactionPin === '9944',
    safeBody: request.maskora?.body,
    safeHeaders: request.maskora?.headers,
  };
});

try {
  const res = await app.inject({
    method: 'POST',
    url: '/transfer',
    headers: {
      authorization: 'Bearer sample-fastify-token',
    },
    payload: {
      email: 'arun@example.com',
      transactionPin: '9944',
    },
  });

  const payload = res.json();
  assert.equal(payload.rawPreserved, true);
  assert.equal(payload.safeBody.email, 'a***@example.com');
  assert.equal(payload.safeBody.transactionPin, '[REDACTED]');
  assert.equal(payload.safeHeaders.authorization, '[REDACTED]');

  console.info('Fastify JS output:', payload);
} finally {
  await app.close();
}
