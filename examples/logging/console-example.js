/**
 * Opt-in Node.js console wrapper in JavaScript using `maskora/console`.
 * Run: npm run build && node examples/logging/console-example.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import { createMaskora } from 'maskora';
import { createMaskoraConsole } from 'maskora/console';

const captured = [];
const customTarget = {
  log: (...args) => captured.push(['log', args]),
  info: (...args) => captured.push(['info', args]),
  warn: (...args) => captured.push(['warn', args]),
  error: (...args) => captured.push(['error', args]),
  debug: (...args) => captured.push(['debug', args]),
};

const safeConsole = createMaskoraConsole({
  maskora: createMaskora({ sensitiveKeys: ['employeeId'] }),
  target: customTarget,
});

safeConsole.info('Login event:', {
  email: 'john@example.com',
  password: 'example-only-password',
  employeeId: 'EMP-10234',
});

assert.equal(captured.length, 1);
assert.deepEqual(captured[0][1][1], {
  email: 'j***@example.com',
  password: '********',
  employeeId: '[REDACTED]',
});

console.info('Captured safeConsole output:', captured[0]);
