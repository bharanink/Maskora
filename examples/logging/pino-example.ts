/**
 * Pino logger integration using `createMaskoraPino()`.
 *
 * Package installation (once published):
 *   npm install maskora pino
 *   // import { createMaskora } from 'maskora';
 *   // import { createMaskoraPino } from 'maskora/pino';
 *
 * Expected output: JSON log lines with `email`, `password`, `accessToken`, and child bindings masked.
 */

import { Writable } from 'node:stream';
import pino from 'pino';
import { createMaskora } from '../../src/index';
import { createMaskoraPino } from '../../src/integrations/pino/index';

const maskora = createMaskora({ sensitiveKeys: ['employeeId'] });
const lines: string[] = [];

const destination = new Writable({
  write(chunk: Buffer | string, _encoding, callback) {
    lines.push(chunk.toString().trim());
    callback();
  },
});

const rawLogger = pino({ level: 'info' }, destination);
const safeLogger = createMaskoraPino(rawLogger, { maskora });

safeLogger.info(
  {
    email: 'john@example.com',
    password: 'sample-password',
    accessToken: 'tok_sample_123',
    employeeId: 'EMP-10234',
  },
  'User login',
);

const child = safeLogger.child({ apiKey: 'sk_example_child_key_123456' });
child.warn({ phone: '9876543210' }, 'Retry scheduled');

for (const line of lines) {
  console.info('Pino log:', line);
}
