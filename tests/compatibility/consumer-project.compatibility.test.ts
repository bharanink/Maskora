import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
import { createMaskoraConsole, createSafeConsole } from 'maskora/console';
import { maskoraExpress } from 'maskora/express';
import { maskoraFastify } from 'maskora/fastify';
import { createMaskoraPino, createMaskoraPinoOptions } from 'maskora/pino';
import { createMaskoraWinston, createMaskoraWinstonFormat } from 'maskora/winston';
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
assert.equal(createSafeConsole, createMaskoraConsole);
assert.equal(typeof maskoraExpress, 'function');
assert.equal(typeof maskoraFastify, 'function');
assert.equal(typeof createMaskoraPino, 'function');
assert.equal(typeof createMaskoraPinoOptions, 'function');
assert.equal(typeof createMaskoraWinston, 'function');
assert.equal(typeof createMaskoraWinstonFormat, 'function');
assert.equal(typeof createMaskoraPinoOptions().hooks.logMethod, 'function');
assert.equal(typeof createMaskoraWinstonFormat().transform, 'function');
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
const { createMaskoraConsole, createSafeConsole } = require('maskora/console');
const { maskoraExpress } = require('maskora/express');
const { maskoraFastify } = require('maskora/fastify');
const { createMaskoraPino, createMaskoraPinoOptions } = require('maskora/pino');
const { createMaskoraWinston, createMaskoraWinstonFormat } = require('maskora/winston');

assert.deepEqual(mask({ password: 'demo', ok: true }), { password: '********', ok: true });
const m = createMaskora();
assert.equal(m.diagnostics().version, '0.1.1');
assert.equal(typeof createMaskoraConsole, 'function');
assert.equal(createSafeConsole, createMaskoraConsole);
assert.equal(typeof maskoraExpress, 'function');
assert.equal(typeof maskoraFastify, 'function');
assert.equal(typeof createMaskoraPino, 'function');
assert.equal(typeof createMaskoraPinoOptions, 'function');
assert.equal(typeof createMaskoraWinston, 'function');
assert.equal(typeof createMaskoraWinstonFormat, 'function');
assert.equal(typeof createMaskoraPinoOptions().hooks.logMethod, 'function');
assert.equal(typeof createMaskoraWinstonFormat().transform, 'function');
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
import { createMaskoraPino, createMaskoraPinoOptions } from 'maskora/pino';
import { createMaskoraWinston, createMaskoraWinstonFormat } from 'maskora/winston';
import { createMaskoraConsole, createSafeConsole } from 'maskora/console';
import { maskoraExpress } from 'maskora/express';
import { maskoraFastify } from 'maskora/fastify';
import { MaskoraInterceptor, MaskoraModule, MaskoraService } from 'maskora/nestjs';

const opts: MaskoraOptions = { sensitiveKeys: ['employeeId'], failureMode: 'redact' };
const instance = createMaskora(opts);
const out = mask({ password: 'pw', ok: 1 });
const txt = maskText('email: user@example.test');
const pinoOpts = createMaskoraPinoOptions({ sensitiveKeys: ['employeeId'] });
const winstonFormat = createMaskoraWinstonFormat({ sensitiveKeys: ['employeeId'] });
const safeConsole = createSafeConsole({ sensitiveKeys: ['employeeId'] });

export {
  instance,
  out,
  txt,
  pinoOpts,
  winstonFormat,
  safeConsole,
  createMaskoraPino,
  createMaskoraPinoOptions,
  createMaskoraWinston,
  createMaskoraWinstonFormat,
  createMaskoraConsole,
  createSafeConsole,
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

  it('works cleanly without Pino or Winston installed and emits clear peer errors when missing', () => {
    const pkgJson = JSON.parse(readFileSync(join(workspaceRoot, 'package.json'), 'utf8')) as {
      dependencies?: Record<string, string>;
      peerDependenciesMeta?: Record<string, { optional?: boolean }>;
    };
    expect(pkgJson.dependencies).toBeUndefined();
    expect(pkgJson.peerDependenciesMeta?.pino?.optional).toBe(true);
    expect(pkgJson.peerDependenciesMeta?.winston?.optional).toBe(true);

    const noPeerDir = mkdtempSync(join(tmpdir(), 'maskora-nopeer-'));
    try {
      const installedPkgDir = join(noPeerDir, 'node_modules', 'maskora');
      mkdirSync(installedPkgDir, { recursive: true });
      cpSync(join(workspaceRoot, 'package.json'), join(installedPkgDir, 'package.json'));
      cpSync(join(workspaceRoot, 'dist'), join(installedPkgDir, 'dist'), { recursive: true });
      cpSync(join(workspaceRoot, 'LICENSE'), join(installedPkgDir, 'LICENSE'));

      const esmCheck = join(noPeerDir, 'check.mjs');
      writeFileSync(
        esmCheck,
        `import assert from 'node:assert/strict';
import { mask, MaskoraIntegrationError } from 'maskora';
import { createSafeConsole } from 'maskora/console';
import { createMaskoraPino, createMaskoraPinoOptions } from 'maskora/pino';
import { createMaskoraWinston, createMaskoraWinstonFormat } from 'maskora/winston';

assert.deepEqual(mask({ password: 'secret' }), { password: '********' });
const safeConsole = createSafeConsole({ target: { log() {}, info() {}, warn() {}, error() {}, debug() {} } });
assert.equal(typeof safeConsole.log, 'function');
assert.equal(typeof createMaskoraPinoOptions().hooks.logMethod, 'function');
assert.equal(typeof createMaskoraWinstonFormat().transform, 'function');
assert.throws(
  () => createMaskoraPino(null),
  (err) => err instanceof MaskoraIntegrationError && err.message.includes('npm install pino'),
);
assert.throws(
  () => createMaskoraWinston(null),
  (err) => err instanceof MaskoraIntegrationError && err.message.includes('npm install winston'),
);
console.log('NO_PEER_ESM_OK');
`,
        'utf8',
      );

      const esmRes = spawnSync(process.execPath, [esmCheck], {
        cwd: noPeerDir,
        encoding: 'utf8',
      });
      expect(esmRes.status, esmRes.stderr).toBe(0);
      expect(esmRes.stdout).toContain('NO_PEER_ESM_OK');

      const cjsCheck = join(noPeerDir, 'check.cjs');
      writeFileSync(
        cjsCheck,
        `const assert = require('node:assert/strict');
const { mask, MaskoraIntegrationError } = require('maskora');
const { createSafeConsole } = require('maskora/console');
const { createMaskoraPino } = require('maskora/pino');
const { createMaskoraWinston } = require('maskora/winston');

assert.deepEqual(mask({ apiKey: 'sk_live_example_123456' }), { apiKey: '[REDACTED]' });
assert.equal(typeof createSafeConsole, 'function');
assert.throws(
  () => createMaskoraPino(null),
  (err) => err instanceof MaskoraIntegrationError && err.message.includes('npm install pino'),
);
assert.throws(
  () => createMaskoraWinston(null),
  (err) => err instanceof MaskoraIntegrationError && err.message.includes('npm install winston'),
);
console.log('NO_PEER_CJS_OK');
`,
        'utf8',
      );

      const cjsRes = spawnSync(process.execPath, [cjsCheck], {
        cwd: noPeerDir,
        encoding: 'utf8',
      });
      expect(cjsRes.status, cjsRes.stderr).toBe(0);
      expect(cjsRes.stdout).toContain('NO_PEER_CJS_OK');
    } finally {
      rmSync(noPeerDir, { recursive: true, force: true });
    }
  }, 15_000);
});
