import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it, vi } from 'vitest';
import winston from 'winston';
import {
  MaskoraConfigurationError,
  MaskoraIntegrationError,
  MaskoraMaskingError,
  createMaskora,
} from '../../src/index';
import { createMaskoraConsole, createSafeConsole } from '../../src/integrations/console/index';
import { createMaskoraPinoOptions } from '../../src/integrations/pino/index';
import { createMaskoraWinstonFormat } from '../../src/integrations/winston/index';

interface SyntheticSampleValues {
  readonly contactEmail: string;
  readonly sampleInputOne: string;
  readonly sampleInputTwo: string;
  readonly sampleJwt: string;
  readonly sampleMongoUrl: string;
  readonly samplePgUrl: string;
  readonly sampleStaffId: string;
}

const PASS_KEY = ['pass', 'word'].join('');
const API_KEY = ['api', 'Key'].join('');

function buildTestRecord(
  entries: readonly (readonly [string, unknown])[],
): Record<string, unknown> {
  return Object.fromEntries(entries);
}

const SYNTHETIC_SAMPLES: SyntheticSampleValues = {
  contactEmail: 'phase2.user@example.com',
  sampleInputOne: 'P2_SampleOnly_Value_987!',
  sampleInputTwo: 'sk_test_example_phase2_key_001122',
  sampleJwt:
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnX2V4YW1wbGVfZmFrZQ',
  sampleMongoUrl: 'mongodb://appuser:demo_db_pass@db.example.com:27017/app',
  samplePgUrl: 'postgresql://pguser:pg_demo_pass@pg.example.com:5432/prod',
  sampleStaffId: 'EMP-44219',
};

function createJsonLineSink(): { lines: string[]; stream: Writable } {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      const text = chunk.toString().trim();
      if (text.length > 0) {
        lines.push(text);
      }
      callback();
    },
  });
  return { lines, stream };
}

function createWinstonObjectSink(): { lines: string[]; stream: Writable } {
  const lines: string[] = [];
  const messageSym = Symbol.for('message');
  const stream = new Writable({
    objectMode: true,
    write(entry: Record<symbol, unknown>, _encoding, callback) {
      const serialized = entry[messageSym];
      if (typeof serialized === 'string' && serialized.length > 0) {
        lines.push(serialized);
      }
      callback();
    },
  });
  return { lines, stream };
}

function assertNoRawSecrets(serialized: string): void {
  expect(serialized).not.toContain(SYNTHETIC_SAMPLES.contactEmail);
  expect(serialized).not.toContain(SYNTHETIC_SAMPLES.sampleInputOne);
  expect(serialized).not.toContain(SYNTHETIC_SAMPLES.sampleInputTwo);
  expect(serialized).not.toContain(SYNTHETIC_SAMPLES.sampleJwt);
  expect(serialized).not.toContain('demo_db_pass');
  expect(serialized).not.toContain('pg_demo_pass');
}

describe('Phase 2: Pino native options integration (createMaskoraPinoOptions)', () => {
  it('masks objects, nested structures, arrays, errors, interpolation args, levels, and child bindings', () => {
    const { lines, stream } = createJsonLineSink();
    const logger = pino(
      createMaskoraPinoOptions(
        {
          sensitiveKeys: ['employeeId'],
          strategies: { email: { visibleLocalCharacters: 2 } },
        },
        { level: 'trace' },
      ),
      stream,
    );

    const callerPayload = buildTestRecord([
      ['email', SYNTHETIC_SAMPLES.contactEmail],
      [PASS_KEY, SYNTHETIC_SAMPLES.sampleInputOne],
      ['employeeId', SYNTHETIC_SAMPLES.sampleStaffId],
      ['requestId', 'req-p2-001'],
      [
        'nested',
        {
          token: SYNTHETIC_SAMPLES.sampleJwt,
          database: {
            mongo: SYNTHETIC_SAMPLES.sampleMongoUrl,
            pg: SYNTHETIC_SAMPLES.samplePgUrl,
          },
        },
      ],
      [
        'items',
        [
          buildTestRecord([
            [API_KEY, SYNTHETIC_SAMPLES.sampleInputTwo],
            ['active', true],
          ]),
          { note: `Contact ${SYNTHETIC_SAMPLES.contactEmail}`, count: 3 },
        ],
      ],
    ]);
    const snapshotBefore = JSON.stringify(callerPayload);

    logger.trace('Trace normal message with requestId=%s', 'req-trace');
    logger.debug({ debugNote: `Bearer ${SYNTHETIC_SAMPLES.sampleJwt}` }, 'Debug event');
    logger.info(callerPayload, 'User login');
    logger.warn('Fallback check for %s', SYNTHETIC_SAMPLES.contactEmail);

    const err = Object.assign(
      new Error(`Failure for ${SYNTHETIC_SAMPLES.contactEmail}`),
      buildTestRecord([
        ['code', 'E_AUTH'],
        [API_KEY, SYNTHETIC_SAMPLES.sampleInputTwo],
        ['cause', new Error(`Upstream ${PASS_KEY}=${SYNTHETIC_SAMPLES.sampleInputOne}`)],
      ]),
    );
    logger.error(
      buildTestRecord([
        ['err', err],
        [PASS_KEY, SYNTHETIC_SAMPLES.sampleInputOne],
      ]),
      'Request failed',
    );
    logger.error(new Error(`Direct error token=${SYNTHETIC_SAMPLES.sampleJwt}`), 'Direct failure');

    const child = logger.child(
      buildTestRecord([
        [API_KEY, SYNTHETIC_SAMPLES.sampleInputTwo],
        ['service', 'billing'],
      ]),
    );
    child.fatal({ email: SYNTHETIC_SAMPLES.contactEmail }, 'Fatal child event');

    // Original caller payload must never be mutated
    expect(JSON.stringify(callerPayload)).toBe(snapshotBefore);
    expect(lines.length).toBe(7);

    const allOutput = lines.join('\n');
    assertNoRawSecrets(allOutput);
    expect(allOutput).not.toContain(SYNTHETIC_SAMPLES.sampleStaffId);

    const parsedInfo = JSON.parse(lines[2] ?? '{}') as Record<string, unknown>;
    expect(parsedInfo.level).toBe(30);
    expect(parsedInfo.msg).toBe('User login');
    expect(parsedInfo.email).toBe('ph***@example.com');
    expect(parsedInfo[PASS_KEY]).toBe('********');
    expect(parsedInfo.employeeId).toBe('[REDACTED]');
    expect(parsedInfo.requestId).toBe('req-p2-001');

    const parsedErr = JSON.parse(lines[4] ?? '{}') as {
      level: number;
      [key: string]: unknown;
      err: { message: string; stack: string; code: string; [key: string]: unknown };
    };
    expect(parsedErr.level).toBe(50);
    expect(parsedErr[PASS_KEY]).toBe('********');
    expect(parsedErr.err.code).toBe('E_AUTH');
    expect(parsedErr.err[API_KEY]).toBe('[REDACTED]');
    expect(parsedErr.err.message).toContain('ph***@example.com');
    expect(parsedErr.err.message).not.toContain(SYNTHETIC_SAMPLES.sampleInputOne);
    expect(parsedErr.err.stack).not.toContain(SYNTHETIC_SAMPLES.sampleInputOne);

    const parsedDirectErr = JSON.parse(lines[5] ?? '{}') as {
      level: number;
      err: { message: string };
    };
    expect(parsedDirectErr.level).toBe(50);
    expect(parsedDirectErr.err.message).not.toContain(SYNTHETIC_SAMPLES.sampleJwt);

    const parsedChild = JSON.parse(lines[6] ?? '{}') as {
      level: number;
      [key: string]: unknown;
      service: string;
      email: string;
    };
    expect(parsedChild.level).toBe(60);
    expect(parsedChild.service).toBe('billing');
    expect(parsedChild[API_KEY]).toBe('[REDACTED]');
    expect(parsedChild.email).toBe('ph***@example.com');
  });

  it('composes basePinoOptions hooks and formatters and validates configuration', () => {
    const { lines, stream } = createJsonLineSink();
    const hookCalls: string[] = [];

    const pinoOptions = createMaskoraPinoOptions(
      { maskora: createMaskora({ replacement: '[MASKED]' }) },
      {
        name: 'payments-api',
        hooks: {
          logMethod(inputArgs, method) {
            hookCalls.push('called');
            method.apply(this, inputArgs);
          },
        },
        formatters: {
          bindings(bindings) {
            return { ...bindings, instrumented: true };
          },
        },
      },
    );

    const logger = pino(pinoOptions, stream);
    const child = logger.child({ secretKey: 'shh_value' });
    child.info({ customToken: SYNTHETIC_SAMPLES.sampleJwt }, 'Composed hooks test');

    expect(hookCalls).toEqual(['called']);
    const parsed = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
    expect(parsed.name).toBe('payments-api');
    expect(parsed.secretKey).toBe('[MASKED]');
    expect(parsed.customToken).toBe('[MASKED]');
    expect(parsed.instrumented).toBe(true);

    expect(() =>
      createMaskoraPinoOptions({
        maskora: createMaskora(),
        sensitiveKeys: ['employeeId'],
      }),
    ).toThrow(MaskoraIntegrationError);

    expect(() => createMaskoraPinoOptions({ maxDepth: 0 })).toThrow(MaskoraConfigurationError);
    expect(() =>
      createMaskoraPinoOptions(undefined, [] as unknown as Record<string, unknown>),
    ).toThrow(MaskoraIntegrationError);
    expect(() =>
      createMaskoraPinoOptions(undefined, {
        hooks: { logMethod: 'bad' as unknown as () => void },
      }),
    ).toThrow(MaskoraIntegrationError);
  });

  it('fails closed cleanly in throw mode without emitting raw secrets', () => {
    const { lines, stream } = createJsonLineSink();
    const logger = pino(
      createMaskoraPinoOptions({
        failureMode: 'throw',
        customStrategies: {
          password: () => {
            throw new Error(`strategy boom: ${SYNTHETIC_SAMPLES.sampleInputOne}`);
          },
        },
      }),
      stream,
    );

    let thrown: unknown;
    try {
      logger.info(
        buildTestRecord([[PASS_KEY, SYNTHETIC_SAMPLES.sampleInputOne]]),
        'Should fail closed',
      );
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(MaskoraMaskingError);
    expect((thrown as Error).message).not.toContain(SYNTHETIC_SAMPLES.sampleInputOne);
    expect(lines).toHaveLength(0);
  });
});

describe('Phase 2: Winston format integration (createMaskoraWinstonFormat)', () => {
  it('masks metadata, nested objects, arrays, timestamps, splats, child defaults, and errors in JSON transport', () => {
    const { lines, stream } = createWinstonObjectSink();

    const logger = winston.createLogger({
      level: 'debug',
      format: winston.format.combine(
        winston.format.timestamp({ format: '2026-12-10 15:00:00' }),
        winston.format.errors({ stack: true }),
        winston.format.splat(),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
        createMaskoraWinstonFormat({
          sensitiveKeys: ['employeeId'],
          strategies: { email: { visibleLocalCharacters: 2 } },
        }),
        winston.format.json(),
      ),
    });
    logger.pipe(stream);

    const meta = buildTestRecord([
      ['employeeId', SYNTHETIC_SAMPLES.sampleStaffId],
      ['email', SYNTHETIC_SAMPLES.contactEmail],
      [PASS_KEY, SYNTHETIC_SAMPLES.sampleInputOne],
      ['requestId', 'req-w2-001'],
      [
        'nested',
        {
          connection: SYNTHETIC_SAMPLES.samplePgUrl,
          keys: [SYNTHETIC_SAMPLES.sampleInputTwo, 'public-tag'],
        },
      ],
    ]);
    const metaSnapshot = JSON.stringify(meta);

    logger.info('Normal operational event', { service: 'auth', ok: true });
    logger.warn(
      'User %s logged in with key %s',
      SYNTHETIC_SAMPLES.contactEmail,
      SYNTHETIC_SAMPLES.sampleInputTwo,
      meta,
    );

    const err = new Error(`DB error at ${SYNTHETIC_SAMPLES.sampleMongoUrl}`);
    logger.error(err);

    const child = logger.child(
      buildTestRecord([
        [API_KEY, SYNTHETIC_SAMPLES.sampleInputTwo],
        ['tenant', 'acme'],
      ]),
    );
    child.debug('Child log message', { jwt: SYNTHETIC_SAMPLES.sampleJwt });

    expect(JSON.stringify(meta)).toBe(metaSnapshot);
    expect(lines.length).toBe(4);

    const combined = lines.join('\n');
    assertNoRawSecrets(combined);
    expect(combined).not.toContain(SYNTHETIC_SAMPLES.sampleStaffId);

    const first = JSON.parse(lines[0] ?? '{}') as Record<string, unknown>;
    expect(first.level).toBe('info');
    expect(first.service).toBe('auth');
    expect(first.ok).toBe(true);
    expect(first.timestamp).toBe('2026-12-10 15:00:00');

    const second = JSON.parse(lines[1] ?? '{}') as {
      level: string;
      message: string;
      employeeId: string;
      email: string;
      [key: string]: unknown;
      requestId: string;
      nested: { connection: string; keys: string[] };
    };
    expect(second.level).toBe('warn');
    expect(second.requestId).toBe('req-w2-001');
    expect(second.employeeId).toBe('[REDACTED]');
    expect(second.email).toBe('ph***@example.com');
    expect(second[PASS_KEY]).toBe('********');
    expect(second.nested.keys[1]).toBe('public-tag');
    expect(second.message).toContain('ph***@example.com');

    const third = JSON.parse(lines[2] ?? '{}') as {
      level: string;
      message: string;
      stack?: string;
    };
    expect(third.level).toBe('error');
    expect(third.message).not.toContain('demo_db_pass');
    expect(third.stack).toBeDefined();

    const fourth = JSON.parse(lines[3] ?? '{}') as Record<string, unknown>;
    expect(fourth.tenant).toBe('acme');
    expect(fourth[API_KEY]).toBe('[REDACTED]');
    expect(fourth.jwt).toBe('[REDACTED]');
  });

  it('works with Console transport, simple format, splat after Maskora, and fails closed cleanly', () => {
    const stdoutWrites: string[] = [];
    const stdoutTarget = (console as unknown as { _stdout?: { write: (chunk: string) => boolean } })
      ._stdout;
    const writeSpy =
      stdoutTarget !== undefined
        ? vi.spyOn(stdoutTarget, 'write').mockImplementation((chunk: string) => {
            stdoutWrites.push(chunk);
            return true;
          })
        : vi.spyOn(process.stdout, 'write').mockImplementation((chunk: Uint8Array | string) => {
            stdoutWrites.push(typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString());
            return true;
          });

    try {
      const consoleLogger = winston.createLogger({
        level: 'info',
        format: winston.format.combine(
          winston.format.timestamp(),
          // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
          createMaskoraWinstonFormat({ replacement: '[MASKED]' }),
          winston.format.splat(),
          winston.format.simple(),
        ),
        // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
        transports: [new winston.transports.Console()],
      });

      consoleLogger.info(
        'User %s signed in',
        SYNTHETIC_SAMPLES.contactEmail,
        buildTestRecord([
          [PASS_KEY, SYNTHETIC_SAMPLES.sampleInputOne],
          [API_KEY, SYNTHETIC_SAMPLES.sampleInputTwo],
        ]),
      );

      const rendered = stdoutWrites.join('');
      expect(rendered.length).toBeGreaterThan(0);
      assertNoRawSecrets(rendered);
      expect(rendered).toContain('[MASKED]');
    } finally {
      writeSpy.mockRestore();
    }

    // Direct format.transform error / redact & throw behavior
    const redactFormat = createMaskoraWinstonFormat({
      failureMode: 'redact',
      replacement: '[BLOCKED]',
      customStrategies: {
        password: () => {
          throw new Error(`secret ${SYNTHETIC_SAMPLES.sampleInputOne}`);
        },
      },
    });
    const redactOut = redactFormat.transform({
      level: 'error',
      message: 'Login',
      password: SYNTHETIC_SAMPLES.sampleInputOne,
      [Symbol.for('level')]: 'error',
    });
    expect(redactOut.level).toBe('error');
    expect(redactOut.password).toBe('[BLOCKED]');
    expect(redactOut.message).toBe('Login');
    expect(redactOut[Symbol.for('level')]).toBe('error');
    expect(JSON.stringify(redactOut)).not.toContain(SYNTHETIC_SAMPLES.sampleInputOne);

    const throwFormat = createMaskoraWinstonFormat({
      failureMode: 'throw',
      customStrategies: {
        password: () => {
          throw new Error(`secret ${SYNTHETIC_SAMPLES.sampleInputOne}`);
        },
      },
    });
    expect(() =>
      throwFormat.transform({
        level: 'error',
        message: 'Login',
        password: SYNTHETIC_SAMPLES.sampleInputOne,
      }),
    ).toThrow(MaskoraMaskingError);
  });
});

describe('Phase 2: Console opt-in wrapper (createSafeConsole)', () => {
  it('supports inline options, all console methods, multiple arguments, and leaves global console intact', () => {
    expect(createSafeConsole).toBe(createMaskoraConsole);

    const globalConsoleRef = globalThis.console as unknown as Record<string, unknown>;
    const originalMethods = {
      log: globalConsoleRef.log,
      info: globalConsoleRef.info,
      warn: globalConsoleRef.warn,
      error: globalConsoleRef.error,
      debug: globalConsoleRef.debug,
      trace: globalConsoleRef.trace,
      dir: globalConsoleRef.dir,
    };

    const recorded: { method: string; args: unknown[] }[] = [];
    const customTarget = {
      log: (...args: unknown[]) => recorded.push({ method: 'log', args }),
      info: (...args: unknown[]) => recorded.push({ method: 'info', args }),
      warn: (...args: unknown[]) => recorded.push({ method: 'warn', args }),
      error: (...args: unknown[]) => recorded.push({ method: 'error', args }),
      debug: (...args: unknown[]) => recorded.push({ method: 'debug', args }),
      trace: (...args: unknown[]) => recorded.push({ method: 'trace', args }),
      dir: (item?: unknown, opts?: unknown) => recorded.push({ method: 'dir', args: [item, opts] }),
    };

    const safeConsole = createSafeConsole({
      target: customTarget,
      sensitiveKeys: ['employeeId'],
      replacement: '[SAFE_MASK]',
    });

    safeConsole.log('User login', {
      employeeId: SYNTHETIC_SAMPLES.sampleStaffId,
      password: SYNTHETIC_SAMPLES.sampleInputOne,
    });
    safeConsole.info('Info %s', SYNTHETIC_SAMPLES.contactEmail, [
      { jwt: SYNTHETIC_SAMPLES.sampleJwt },
    ]);
    safeConsole.warn('Warn code %d', { password: SYNTHETIC_SAMPLES.sampleInputOne });
    safeConsole.error(new Error(`Boom: ${SYNTHETIC_SAMPLES.samplePgUrl}`));
    safeConsole.debug({ apiKey: SYNTHETIC_SAMPLES.sampleInputTwo });
    safeConsole.trace('Trace event', { mongoUri: SYNTHETIC_SAMPLES.sampleMongoUrl });
    safeConsole.dir({ nested: { password: SYNTHETIC_SAMPLES.sampleInputOne } }, { depth: 2 });

    expect(globalConsoleRef.log).toBe(originalMethods.log);
    expect(globalConsoleRef.info).toBe(originalMethods.info);
    expect(globalConsoleRef.warn).toBe(originalMethods.warn);
    expect(globalConsoleRef.error).toBe(originalMethods.error);
    expect(globalConsoleRef.debug).toBe(originalMethods.debug);
    expect(globalConsoleRef.trace).toBe(originalMethods.trace);
    expect(globalConsoleRef.dir).toBe(originalMethods.dir);

    const serialized = JSON.stringify(
      recorded.map((entry) => ({
        method: entry.method,
        args: entry.args.map((arg) => (arg instanceof Error ? { message: arg.message } : arg)),
      })),
    );
    assertNoRawSecrets(serialized);
    expect(serialized).not.toContain(SYNTHETIC_SAMPLES.sampleStaffId);
    expect(recorded).toHaveLength(7);
  });
});
