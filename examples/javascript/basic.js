/**
 * Basic JavaScript (ESM) example using built `maskora` package exports.
 * Run: npm run build && node examples/javascript/basic.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import { mask, maskText } from 'maskora';

const userRecord = {
  id: 101,
  name: 'Arun',
  email: 'arun@example.com',
  password: 'example-only-password',
  accessToken: 'tok_sample_123',
};

const safeRecord = mask(userRecord);

assert.equal(safeRecord.email, 'a***@example.com');
assert.equal(safeRecord.password, '********');
assert.equal(safeRecord.accessToken, '[REDACTED]');
// Original input remains unmutated
assert.equal(userRecord.password, 'example-only-password');

const safeMessage = maskText('Login failed for john@example.com with password mySecret123');
assert.equal(safeMessage, 'Login failed for j***@example.com with password [REDACTED]');

console.info('Safe object:', safeRecord);
console.info('Safe message:', safeMessage);
