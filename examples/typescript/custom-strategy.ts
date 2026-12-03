/**
 * Typed custom masking strategies, diagnostics, and fail-closed handling in TypeScript.
 */

import assert from 'node:assert/strict';
import { createMaskora, type MaskoraOptions } from '../../src/index';

const options: MaskoraOptions = {
  failureMode: 'redact',
  strategies: {
    email: { visibleLocalCharacters: 2 },
  },
  customStrategies: {
    employeeId: (value: unknown) => {
      if (typeof value !== 'string' || value.length < 4) {
        return '[EMP_REDACTED]';
      }
      return `EMP-***${value.slice(-2)}`;
    },
    compensationBand: () => '[RESTRICTED]',
  },
};

const appMaskora = createMaskora(options);

const safe = appMaskora.mask({
  email: 'arun@example.com',
  employeeId: 'EMP-10234',
  compensationBand: 'L6',
});

assert.equal(safe.email, 'ar***@example.com');
assert.equal(safe.employeeId, 'EMP-***34');
assert.equal(safe.compensationBand, '[RESTRICTED]');

console.info('Custom strategy result:', safe);
console.info('Public configuration:', appMaskora.getConfiguration());
