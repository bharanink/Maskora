/**
 * Sanitizing Error instances (`message`, `stack`, `cause`, custom properties)
 * and handling `MaskoraConfigurationError` safely.
 */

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
console.info('Sanitized Error object:', {
  name: safeError.name,
  message: safeError.message,
  apiKey: safeError.apiKey,
  cause: safeError.cause,
});

try {
  createMaskora({ maxDepth: 0 });
} catch (err) {
  if (err instanceof MaskoraConfigurationError) {
    console.info('Configuration error caught cleanly:', err.message);
  }
}
