/**
 * Nested object, array, HTTP header, and database URI masking in JavaScript.
 * Run: npm run build && node examples/javascript/nested-object.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import { mask } from 'maskora';

const auditPayload = {
  requestId: 'req_2026_01',
  user: {
    email: 'buyer@example.com',
    contact: {
      phoneNumber: '+1-555-123-4567',
      city: 'Austin',
    },
  },
  headers: {
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.signature',
    'content-type': 'application/json',
  },
  events: [
    { step: 'auth', password: 'sample-password' },
    { step: 'db', url: 'postgres://appUser:sampleDbPass@localhost:5432/orders?token=secret123' },
  ],
};

const safeAudit = mask(auditPayload);

assert.equal(safeAudit.requestId, 'req_2026_01');
assert.equal(safeAudit.user.email, 'b***@example.com');
assert.equal(safeAudit.user.contact.phoneNumber, '*******4567');
assert.equal(safeAudit.user.contact.city, 'Austin');
assert.equal(safeAudit.headers.authorization, '[REDACTED]');
assert.equal(safeAudit.headers['content-type'], 'application/json');
assert.equal(safeAudit.events[0].password, '********');
assert.equal(
  safeAudit.events[1].url,
  'postgres://appUser:[REDACTED]@localhost:5432/orders?token=[REDACTED]',
);

console.info('Sanitized nested payload:', safeAudit);
