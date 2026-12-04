/**
 * Sanitizing Error instances (`message`, `stack`, `cause`, custom properties)
 * and handling `MaskoraConfigurationError` safely.
 */

import assert from 'node:assert/strict';
import { MaskoraConfigurationError, createMaskora, mask } from '../../src/index';

const dbError = new Error('Connection failed for mongodb://admin:samplePass99@localhost:27017/app');
Object.assign(dbError, {
  apiKey: 'sk_example_1234567890abcdef',
  cause: {
    password: 'nested-cause-password',
    retryAttempt: 2,
  },
});

const safeError = mask(dbError);
const safeCause = safeError.cause as { password: unknown; retryAttempt: unknown };
assert.equal(
  safeError.message,
  'Connection failed for mongodb://admin:[REDACTED]@localhost:27017/app',
);
assert.equal((safeError as Record<string, unknown>).apiKey, '[REDACTED]');
assert.equal(safeCause.password, '********');
assert.equal(safeCause.retryAttempt, 2);
console.info('Verified Error sanitization for message, apiKey, and nested cause properties.');

try {
  createMaskora({ maxDepth: 0 });
} catch (err) {
  if (err instanceof MaskoraConfigurationError) {
    console.info('Configuration error caught cleanly:', err.message);
  }
}
