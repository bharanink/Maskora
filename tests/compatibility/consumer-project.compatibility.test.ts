import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const workspaceRoot = resolve(__dirname, '..', '..');

describe('Compatibility: Temporary consumer project (ESM, CommonJS, and TypeScript)', () => {
  // Place temporary consumer project inside workspaceRoot so Node parent-directory resolution
  // naturally locates optional peerDependencies without cross-drive Windows symlink/junction EPERM.
  const consumerDir = mkdtempSync(join(workspaceRoot, '.consumer-test-'));

  afterAll(() => {
    rmSync(consumerDir, { recursive: true, force: true });
  });

  it('works as an installed package across CommonJS, ESM, and strict TypeScript compilation', () => {
    const installedPkgDir = join(consumerDir, 'node_modules', 'maskora');
    mkdirSync(installedPkgDir, { recursive: true });
    cpSync(join(workspaceRoot, 'package.json'), join(installedPkgDir, 'package.json'));
    cpSync(join(workspaceRoot, 'dist'), join(installedPkgDir, 'dist'), { recursive: true });
    cpSync(join(workspaceRoot, 'LICENSE'), join(installedPkgDir, 'LICENSE'));
    cpSync(join(workspaceRoot, 'README.md'), join(installedPkgDir, 'README.md'));
    cpSync(join(workspaceRoot, 'SECURITY.md'), join(installedPkgDir, 'SECURITY.md'));

    // 1. Verify ESM consumer import across entry points
    const esmConsumer = join(consumerDir, 'consumer.mjs');
    writeFileSync(
      esmConsumer,
      `import { mask, maskText, createMaskora, MaskoraConfigurationError } from 'maskora';
import { createMaskoraConsole } from 'maskora/console';
import { maskoraExpress } from 'maskora/express';
import { maskoraFastify } from 'maskora/fastify';
import { createMaskoraPino } from 'maskora/pino';
import { createMaskoraWinston } from 'maskora/winston';
import assert from 'node:assert/strict';

assert.deepEqual(mask({ password: 'secret', email: 'john@example.test' }), {
  password: '********',
  email: 'j***@example.test',
});
assert.equal(maskText('apiKey=sk_example_123456789'), 'apiKey=[REDACTED]');
const m = createMaskora({ sensitiveKeys: ['employeeId'] });
assert.equal(m.isSensitiveKey('employeeId'), true);
assert.equal(m.diagnostics().customSensitiveKeyCount, 1);
assert.equal(typeof createMaskoraConsole, 'function');
assert.equal(typeof maskoraExpress, 'function');
assert.equal(typeof maskoraFastify, 'function');
assert.equal(typeof createMaskoraPino, 'function');
assert.equal(typeof createMaskoraWinston, 'function');
assert.throws(() => createMaskora({ maxDepth: 0 }), MaskoraConfigurationError);
console.log('ESM_CONSUMER_OK');
`,
      'utf8',
    );

    const esmRes = spawnSync(process.execPath, [esmConsumer], {
      cwd: consumerDir,
      encoding: 'utf8',
    });
    expect(esmRes.status, esmRes.stderr).toBe(0);
    expect(esmRes.stdout).toContain('ESM_CONSUMER_OK');

    // 2. Verify CommonJS consumer require() across entry points
    const cjsConsumer = join(consumerDir, 'consumer.cjs');
    writeFileSync(
      cjsConsumer,
      `const assert = require('node:assert/strict');
const { mask, createMaskora, MaskoraError } = require('maskora');
const { createMaskoraConsole } = require('maskora/console');
const { maskoraExpress } = require('maskora/express');
const { maskoraFastify } = require('maskora/fastify');
const { createMaskoraPino } = require('maskora/pino');
const { createMaskoraWinston } = require('maskora/winston');

assert.deepEqual(mask({ password: 'demo', ok: true }), { password: '********', ok: true });
const m = createMaskora();
assert.equal(m.diagnostics().version, '0.1.1');
assert.equal(typeof createMaskoraConsole, 'function');
assert.equal(typeof maskoraExpress, 'function');
assert.equal(typeof maskoraFastify, 'function');
assert.equal(typeof createMaskoraPino, 'function');
assert.equal(typeof createMaskoraWinston, 'function');
assert.throws(() => createMaskora({ maxDepth: 0 }), MaskoraError);
console.log('CJS_CONSUMER_OK');
`,
      'utf8',
    );

    const cjsRes = spawnSync(process.execPath, [cjsConsumer], {
      cwd: consumerDir,
      encoding: 'utf8',
    });
    expect(cjsRes.status, cjsRes.stderr).toBe(0);
    expect(cjsRes.stdout).toContain('CJS_CONSUMER_OK');

    // 3. Verify strict TypeScript consumer compilation across all 7 exports
    const tsConsumer = join(consumerDir, 'consumer.ts');
    const tsConfigPath = join(consumerDir, 'tsconfig.json');
    writeFileSync(
      tsConsumer,
      `import { createMaskora, mask, maskText, type MaskoraOptions } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';
import { createMaskoraWinston } from 'maskora/winston';
import { createMaskoraConsole } from 'maskora/console';
import { maskoraExpress } from 'maskora/express';
import { maskoraFastify } from 'maskora/fastify';
import { MaskoraInterceptor, MaskoraModule, MaskoraService } from 'maskora/nestjs';

const opts: MaskoraOptions = { sensitiveKeys: ['employeeId'], failureMode: 'redact' };
const instance = createMaskora(opts);
const out = mask({ password: 'pw', ok: 1 });
const txt = maskText('email: user@example.test');

export {
  instance,
  out,
  txt,
  createMaskoraPino,
  createMaskoraWinston,
  createMaskoraConsole,
  maskoraExpress,
  maskoraFastify,
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
};
`,
      'utf8',
    );
    writeFileSync(
      tsConfigPath,
      JSON.stringify({
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          strict: true,
          noEmit: true,
          skipLibCheck: true,
        },
        include: ['consumer.ts'],
      }),
      'utf8',
    );

    const tscBin = join(workspaceRoot, 'node_modules', 'typescript', 'bin', 'tsc');
    const tscRes = spawnSync(process.execPath, [tscBin, '-p', tsConfigPath], {
      cwd: consumerDir,
      encoding: 'utf8',
    });
    expect(tscRes.status, tscRes.stdout + tscRes.stderr).toBe(0);
  }, 15_000);
});
