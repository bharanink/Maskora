/**
 * Winston logger integration in JavaScript using `maskora/winston`.
 * Prerequisites: npm install maskora winston
 * Run: npm run build && node examples/logging/winston-example.js
 */

import assert from 'node:assert/strict';
import console from 'node:console';
import { Writable } from 'node:stream';
import winston from 'winston';
import { createMaskora } from 'maskora';
import { createMaskoraWinston } from 'maskora/winston';

const maskora = createMaskora({ sensitiveKeys: ['clientSecret'] });
const lines = [];

const sink = new Writable({
  write(chunk, _encoding, callback) {
    lines.push(chunk.toString().trim());
    callback();
  },
});

const rawLogger = winston.createLogger({
  format: winston.format.combine(winston.format.splat(), winston.format.json()),
  transports: [new winston.transports.Stream({ stream: sink })],
});

const safeLogger = createMaskoraWinston(rawLogger, { maskora });

safeLogger.info('User login', {
  email: 'john@example.com',
  password: 'example-only-password',
  clientSecret: 'sample-client-secret',
});

assert.equal(lines.length, 1);
const entry = JSON.parse(lines[0]);
assert.equal(entry.email, 'j***@example.com');
assert.equal(entry.password, '********');
assert.equal(entry.clientSecret, '[REDACTED]');

console.info('Winston JS logs:', lines);
