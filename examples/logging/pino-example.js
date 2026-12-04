/**
 * Pino logger integration in JavaScript using `maskora/pino`.
 * Prerequisites: npm install maskora pino
 * Run: npm run build && node examples/logging/pino-example.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import { Writable } from 'node:stream';
import pino from 'pino';
import { createMaskora } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';

const maskora = createMaskora({ sensitiveKeys: ['employeeId'] });
const lines = [];

const sink = new Writable({
  write(chunk, _encoding, callback) {
    lines.push(chunk.toString().trim());
    callback();
  },
});

const rawLogger = pino({ level: 'info' }, sink);
const safeLogger = createMaskoraPino(rawLogger, { maskora });

safeLogger.info(
  {
    email: 'john@example.com',
    password: 'example-only-password',
    accessToken: 'tok_sample_123',
    employeeId: 'EMP-10234',
  },
  'User login',
);

const child = safeLogger.child({ apiKey: 'sk_example_child_key_123456' });
child.warn({ phone: '9876543210' }, 'Payment retry');

assert.equal(lines.length, 2);
const firstEntry = JSON.parse(lines[0]);
const childEntry = JSON.parse(lines[1]);

assert.equal(firstEntry.email, 'j***@example.com');
assert.equal(firstEntry.password, '********');
assert.equal(firstEntry.accessToken, '[REDACTED]');
assert.equal(firstEntry.employeeId, '[REDACTED]');
assert.equal(childEntry.apiKey, '[REDACTED]');
assert.equal(childEntry.phone, '******3210');

console.info('Pino JS logs:', lines);
