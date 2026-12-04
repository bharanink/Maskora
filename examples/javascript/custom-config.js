/**
 * Custom keys, strategies, and regex patterns in JavaScript.
 * Run: npm run build && node examples/javascript/custom-config.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import { createMaskora } from 'maskora';

const appMaskora = createMaskora({
  sensitiveKeys: ['employeeId', 'salary'],
  strategies: {
    password: { replacement: '[HIDDEN]' },
    email: { visibleLocalCharacters: 2 },
  },
  customPatterns: [
    {
      name: 'employeeCode',
      pattern: /\bEMP-\d{5}\b/g,
      replacement: '[EMP]',
    },
  ],
  failureMode: 'redact',
});

const safe = appMaskora.mask({
  employeeId: 'EMP-10234',
  email: 'arun@example.com',
  password: 'example-only-password',
  note: 'Assigned EMP-10234 to platform squad',
  salary: 145000,
});

assert.equal(safe.employeeId, '[REDACTED]');
assert.equal(safe.email, 'ar***@example.com');
assert.equal(safe.password, '[HIDDEN]');
assert.equal(safe.note, 'Assigned [EMP] to platform squad');
assert.equal(safe.salary, '[REDACTED]');

console.info('Configured output:', safe);
console.info('Diagnostics:', appMaskora.diagnostics());
