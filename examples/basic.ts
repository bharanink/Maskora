import assert from 'node:assert/strict';
import { createMaskora, mask, maskText } from '../src/index';

/**
 * Basic Phase 4 example demonstrating `mask()`, `maskText()`, and `createMaskora()`
 * using synthetic placeholder values.
 */
const customerRecord = {
  name: 'Arun',
  email: 'arun@gmail.com',
  password: 'example-only-password',
  employeeId: 'EMP10234',
  headers: {
    Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
    'Content-Type': 'application/json',
  },
  callbackUrl: 'https://example.com/login?email=john@gmail.com&access_token=abc123&redirect=/home',
  databaseUri: 'mongodb://admin:examplePass123@localhost:27017/shop',
};

const safeRecord = mask(customerRecord);
const safeLog = maskText('Login failed for user john@gmail.com with password mySecret123');

const secure = createMaskora({
  sensitiveKeys: ['employeeId'],
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
    url: true,
    connectionString: true,
  },
});

const safeCustomRecord = secure.mask(customerRecord);
const safeUrl = secure.maskText('https://example.com?access_token=abc123&redirect=/home');

assert.equal(safeRecord.email, 'a***@gmail.com');
assert.equal(safeRecord.password, '********');
assert.equal(safeRecord.headers.Authorization, '[REDACTED]');
assert.equal(safeLog, 'Login failed for user j***@gmail.com with password [REDACTED]');
assert.equal(safeCustomRecord.employeeId, '[REDACTED]');
assert.equal(safeUrl, 'https://example.com?access_token=[REDACTED]&redirect=/home');

console.info(
  'Verified default and configured masking across payloads, headers, URLs, and log text.',
);
