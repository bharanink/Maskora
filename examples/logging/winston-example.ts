/**
 * Winston logger integration using `createMaskoraWinston()`.
 *
 * Package installation (once published):
 *   npm install maskora winston
 *   // import { createMaskora } from 'maskora';
 *   // import { createMaskoraWinston } from 'maskora/winston';
 *
 * Expected output: formatted log object with metadata and child defaults masked.
 */

import { Writable } from 'node:stream';
import winston from 'winston';
import { createMaskora } from '../../src/index';
import { createMaskoraWinston } from '../../src/integrations/winston/index';

const maskora = createMaskora();
const logged: string[] = [];
const MESSAGE = Symbol.for('message');

const captureStream = new Writable({
  objectMode: true,
  write(entry: Record<string | symbol, unknown>, _encoding, callback) {
    const rawMessage = entry[MESSAGE];
    if (typeof rawMessage === 'string') {
      logged.push(rawMessage);
    }
    callback();
  },
});

const rawWinston = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
});
rawWinston.pipe(captureStream);

const safeWinston = createMaskoraWinston(rawWinston, { maskora });

safeWinston.info('User login', {
  email: 'john@example.com',
  password: 'sample-password',
});

console.info('Winston output:', logged);
