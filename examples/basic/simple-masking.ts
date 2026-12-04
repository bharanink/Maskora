/**
 * Basic zero-configuration masking with `mask()` and `maskText()`.
 *
 * Package installation (once published):
 *   npm install maskora
 *   // import { mask, maskText } from 'maskora';
 *
 * Expected output (synthetic values):
 *   Masked user: { id: 'usr_101', name: 'Arun', email: 'a***@example.com', password: '********' }
 *   Masked log:  'Login failed for user j***@example.com with password [REDACTED]'
 */

import assert from 'node:assert/strict';
import { mask, maskText } from '../../src/index';

const payload = {
  id: 'usr_101',
  name: 'Arun',
  email: 'arun@example.com',
  password: 'example-only-password',
};

const safePayload = mask(payload);
const safeLog = maskText('Login failed for user john@example.com with password sample_secret_99');

assert.equal(safePayload.email, 'a***@example.com');
assert.equal(safePayload.password, '********');
assert.equal(payload.password, 'example-only-password');
assert.equal(safeLog, 'Login failed for user j***@example.com with password [REDACTED]');

console.info('Verified basic zero-config masking for user payload and log text.');
