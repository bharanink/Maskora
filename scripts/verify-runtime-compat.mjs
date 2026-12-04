import assert from 'node:assert/strict';
import console from 'node:console';
import { createRequire } from 'node:module';
import process from 'node:process';
import { URL } from 'node:url';

const require = createRequire(import.meta.url);
const pkg = require('../package.json');
const rootCjs = require('../dist/index.cjs');
const consoleCjs = require('../dist/console.cjs');
const rootEsm = await import(new URL('../dist/index.js', import.meta.url).href);
const consoleEsm = await import(new URL('../dist/console.js', import.meta.url).href);

for (const [label, rootApi, consoleApi] of [
  ['CJS', rootCjs, consoleCjs],
  ['ESM', rootEsm, consoleEsm],
]) {
  assert.equal(typeof rootApi.mask, 'function', `${label}: mask export missing`);
  assert.equal(typeof rootApi.maskText, 'function', `${label}: maskText export missing`);
  assert.equal(typeof rootApi.createMaskora, 'function', `${label}: createMaskora export missing`);
  assert.equal(
    typeof consoleApi.createMaskoraConsole,
    'function',
    `${label}: createMaskoraConsole export missing`,
  );

  const original = {
    email: 'arun@example.com',
    password: 'example-only-password',
    token: 'tok_sample_123',
    hasPassword: true,
    note: 'Contact john@example.com for details',
  };
  const masked = rootApi.mask(original);
  assert.equal(masked.email, 'a***@example.com', `${label}: email masking mismatch`);
  assert.equal(masked.password, '********', `${label}: password masking mismatch`);
  assert.equal(masked.token, '[REDACTED]', `${label}: token masking mismatch`);
  assert.equal(masked.hasPassword, true, `${label}: boolean false-positive guard failed`);
  assert.equal(
    masked.note,
    'Contact j***@example.com for details',
    `${label}: text value masking mismatch`,
  );
  assert.equal(original.password, 'example-only-password', `${label}: input must stay immutable`);

  const circular = { secret: 'example-secret' };
  circular.self = circular;
  const maskedCircular = rootApi.mask(circular);
  assert.equal(maskedCircular.secret, '[REDACTED]', `${label}: circular object secret failed`);
  assert.equal(maskedCircular.self, '[Circular]', `${label}: circular marker failed`);

  const instance = rootApi.createMaskora({
    sensitiveKeys: ['employeeId'],
    strategies: { password: { replacement: '[HIDDEN]' } },
  });
  assert.equal(instance.diagnostics().version, pkg.version, `${label}: diagnostics version`);
  assert.equal(instance.isSensitiveKey('employeeId'), true, `${label}: custom sensitive key`);
  assert.deepEqual(
    instance.mask({ employeeId: 'EMP-12345', password: 'abc' }),
    { employeeId: '[REDACTED]', password: '[HIDDEN]' },
    `${label}: createMaskora instance behavior`,
  );

  const err = new Error('Auth failed for arun@example.com');
  const maskedErr = instance.mask(err);
  assert.equal(maskedErr.message, 'Auth failed for a***@example.com', `${label}: error message`);

  const captured = [];
  const safeConsole = consoleApi.createMaskoraConsole({
    maskora: instance,
    target: {
      log: (...args) => captured.push(args),
      info: (...args) => captured.push(args),
      warn: (...args) => captured.push(args),
      error: (...args) => captured.push(args),
      debug: (...args) => captured.push(args),
    },
  });
  safeConsole.info({ password: 'abc', email: 'arun@example.com' });
  assert.equal(captured[0][0].password, '[HIDDEN]', `${label}: console integration password`);
  assert.equal(captured[0][0].email, 'a***@example.com', `${label}: console integration email`);
}

console.info(`Runtime compatibility PASSED on Node ${process.versions.node} (CJS + ESM).`);
