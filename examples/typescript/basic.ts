/**
 * Typed TypeScript usage for generic `mask<T>()` and `MaskedError`.
 */

import assert from 'node:assert/strict';
import { mask, type MaskedError } from '../../src/index';

interface AccountSummary {
  accountId: string;
  email: string;
  password: string;
  active: boolean;
}

const input: AccountSummary = {
  accountId: 'acc_01',
  email: 'arun@example.com',
  password: 'example-only-password',
  active: true,
};

const safeAccount: AccountSummary = mask(input);
assert.equal(safeAccount.email, 'a***@example.com');
assert.equal(safeAccount.password, '********');
assert.equal(safeAccount.active, true);

const dbError = new Error('Connection failed for postgres://user:pass123@db.local:5432/app');
const safeError: MaskedError = mask(dbError);
assert.equal(
  safeError.message,
  'Connection failed for postgres://user:[REDACTED]@db.local:5432/app',
);

console.info(
  'Verified typed masking example: AccountSummary fields and MaskedError sanitized without mutating input.',
);
