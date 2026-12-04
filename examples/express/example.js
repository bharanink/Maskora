/**
 * Express middleware integration in JavaScript using `maskora/express`.
 * Prerequisites: npm install maskora express
 * Run: npm run build && node examples/express/example.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import express from 'express';
import { createMaskora } from 'maskora';
import { maskoraExpress } from 'maskora/express';

const app = express();
const maskora = createMaskora({ sensitiveKeys: ['employeeId'] });

app.use(express.json());
app.use(maskoraExpress({ maskora }));

app.post('/login', (req, res) => {
  // Original req.body remains untouched while req.maskora provides safe copies
  res.json({
    rawHasPassword: req.body.password === 'example-only-password',
    safeBody: req.maskora?.body,
    safeHeaders: req.maskora?.headers,
  });
});

const server = await new Promise((resolve) => {
  const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
});

try {
  const addr = server.address();
  const response = await globalThis.fetch(`http://127.0.0.1:${String(addr.port)}/login`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer sample-auth-token-value',
    },
    body: JSON.stringify({
      email: 'john@example.com',
      password: 'example-only-password',
      employeeId: 'EMP-10234',
    }),
  });

  const payload = await response.json();
  assert.equal(payload.rawHasPassword, true);
  assert.equal(payload.safeBody.email, 'j***@example.com');
  assert.equal(payload.safeBody.password, '********');
  assert.equal(payload.safeBody.employeeId, '[REDACTED]');
  assert.equal(payload.safeHeaders.authorization, '[REDACTED]');

  console.info('Express JS output:', payload);
} finally {
  await new Promise((resolve) => server.close(() => resolve()));
}
