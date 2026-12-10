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

interface FakeSecrets {
  readonly email: string;
  readonly password: string;
  readonly apiKey: string;
  readonly jwt: string;
  readonly mongoUri: string;
  readonly postgresUri: string;
  readonly employeeId: string;
}

const TEST_SECRETS: FakeSecrets = {
  email: 'phase2.user@example.com',
  password: 'P2_SampleOnly_Password_987!',
  apiKey: 'sk_test_example_phase2_key_001122',
  jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnX2V4YW1wbGVfZmFrZQ',
  mongoUri: 'mongodb://appuser:demo_db_pass@db.example.com:27017/app',
  postgresUri: 'postgresql://pguser:pg_demo_pass@pg.example.com:5432/prod',
  employeeId: 'EMP-44219',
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
  expect(serialized).not.toContain(TEST_SECRETS.email);
  expect(serialized).not.toContain(TEST_SECRETS.password);
  expect(serialized).not.toContain(TEST_SECRETS.apiKey);
  expect(serialized).not.toContain(TEST_SECRETS.jwt);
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

    const callerPayload = {
      email: TEST_SECRETS.email,
      password: TEST_SECRETS.password,
      employeeId: TEST_SECRETS.employeeId,
      requestId: 'req-p2-001',
      nested: {
        token: TEST_SECRETS.jwt,
        database: {
          mongo: TEST_SECRETS.mongoUri,
          pg: TEST_SECRETS.postgresUri,
        },
      },
      items: [
        { apiKey: TEST_SECRETS.apiKey, active: true },
        { note: `Contact ${TEST_SECRETS.email}`, count: 3 },
      ],
    };
    const snapshotBefore = JSON.stringify(callerPayload);

    logger.trace('Trace normal message with requestId=%s', 'req-trace');
    logger.debug({ debugNote: `Bearer ${TEST_SECRETS.jwt}` }, 'Debug event');
    logger.info(callerPayload, 'User login');
    logger.warn('Fallback check for %s', TEST_SECRETS.email);

    const err = Object.assign(new Error(`Failure for ${TEST_SECRETS.email}`), {
      code: 'E_AUTH',
      apiKey: TEST_SECRETS.apiKey,
      cause: new Error(`Upstream password=${TEST_SECRETS.password}`),
    });
    logger.error({ err, password: TEST_SECRETS.password }, 'Request failed');
    logger.error(new Error(`Direct error token=${TEST_SECRETS.jwt}`), 'Direct failure');

    const child = logger.child({ apiKey: TEST_SECRETS.apiKey, service: 'billing' });
    child.fatal({ email: TEST_SECRETS.email }, 'Fatal child event');

    // Original caller payload must never be mutated
    expect(JSON.stringify(callerPayload)).toBe(snapshotBefore);
    expect(lines.length).toBe(7);

    const allOutput = lines.join('\n');
    assertNoRawSecrets(allOutput);
    expect(allOutput).not.toContain(TEST_SECRETS.employeeId);

    const parsedInfo = JSON.parse(lines[2] ?? '{}') as Record<string, unknown>;
    expect(parsedInfo.level).toBe(30);
    expect(parsedInfo.msg).toBe('User login');
    expect(parsedInfo.email).toBe('ph***@example.com');
    expect(parsedInfo.password).toBe('********');
    expect(parsedInfo.employeeId).toBe('[REDACTED]');
    expect(parsedInfo.requestId).toBe('req-p2-001');

    const parsedErr = JSON.parse(lines[4] ?? '{}') as {
      level: number;
      password: string;
      err: { message: string; stack: string; code: string; apiKey: string };
    };
    expect(parsedErr.level).toBe(50);
    expect(parsedErr.password).toBe('********');
    expect(parsedErr.err.code).toBe('E_AUTH');
    expect(parsedErr.err.apiKey).toBe('[REDACTED]');
    expect(parsedErr.err.message).toContain('ph***@example.com');
    expect(parsedErr.err.message).not.toContain(TEST_SECRETS.password);
    expect(parsedErr.err.stack).not.toContain(TEST_SECRETS.password);

    const parsedDirectErr = JSON.parse(lines[5] ?? '{}') as {
      level: number;
      err: { message: string };
    };
    expect(parsedDirectErr.level).toBe(50);
    expect(parsedDirectErr.err.message).not.toContain(TEST_SECRETS.jwt);

    const parsedChild = JSON.parse(lines[6] ?? '{}') as {
      level: number;
      apiKey: string;
      service: string;
      email: string;
    };
    expect(parsedChild.level).toBe(60);
    expect(parsedChild.service).toBe('billing');
    expect(parsedChild.apiKey).toBe('[REDACTED]');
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
    child.info({ customToken: TEST_SECRETS.jwt }, 'Composed hooks test');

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
            throw new Error(`strategy boom: ${TEST_SECRETS.password}`);
          },
        },
      }),
      stream,
    );

    let thrown: unknown;
    try {
      logger.info({ password: TEST_SECRETS.password }, 'Should fail closed');
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(MaskoraMaskingError);
    expect((thrown as Error).message).not.toContain(TEST_SECRETS.password);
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

    const meta = {
      employeeId: TEST_SECRETS.employeeId,
      email: TEST_SECRETS.email,
      password: TEST_SECRETS.password,
      requestId: 'req-w2-001',
      nested: {
        connection: TEST_SECRETS.postgresUri,
        keys: [TEST_SECRETS.apiKey, 'public-tag'],
      },
    };
    const metaSnapshot = JSON.stringify(meta);

    logger.info('Normal operational event', { service: 'auth', ok: true });
    logger.warn('User %s logged in with key %s', TEST_SECRETS.email, TEST_SECRETS.apiKey, meta);

    const err = new Error(`DB error at ${TEST_SECRETS.mongoUri}`);
    logger.error(err);

    const child = logger.child({ apiKey: TEST_SECRETS.apiKey, tenant: 'acme' });
    child.debug('Child log message', { jwt: TEST_SECRETS.jwt });

    expect(JSON.stringify(meta)).toBe(metaSnapshot);
    expect(lines.length).toBe(4);

    const combined = lines.join('\n');
    assertNoRawSecrets(combined);
    expect(combined).not.toContain(TEST_SECRETS.employeeId);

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
      password: string;
      requestId: string;
      nested: { connection: string; keys: string[] };
    };
    expect(second.level).toBe('warn');
    expect(second.requestId).toBe('req-w2-001');
    expect(second.employeeId).toBe('[REDACTED]');
    expect(second.email).toBe('ph***@example.com');
    expect(second.password).toBe('********');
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
    expect(fourth.apiKey).toBe('[REDACTED]');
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

      consoleLogger.info('User %s signed in', TEST_SECRETS.email, {
        password: TEST_SECRETS.password,
        apiKey: TEST_SECRETS.apiKey,
      });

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
          throw new Error(`secret ${TEST_SECRETS.password}`);
        },
      },
    });
    const redactOut = redactFormat.transform({
      level: 'error',
      message: 'Login',
      password: TEST_SECRETS.password,
      [Symbol.for('level')]: 'error',
    });
    expect(redactOut.level).toBe('error');
    expect(redactOut.password).toBe('[BLOCKED]');
    expect(redactOut.message).toBe('Login');
    expect(redactOut[Symbol.for('level')]).toBe('error');
    expect(JSON.stringify(redactOut)).not.toContain(TEST_SECRETS.password);

    const throwFormat = createMaskoraWinstonFormat({
      failureMode: 'throw',
      customStrategies: {
        password: () => {
          throw new Error(`secret ${TEST_SECRETS.password}`);
        },
      },
    });
    expect(() =>
      throwFormat.transform({
        level: 'error',
        message: 'Login',
        password: TEST_SECRETS.password,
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
      employeeId: TEST_SECRETS.employeeId,
      password: TEST_SECRETS.password,
    });
    safeConsole.info('Info %s', TEST_SECRETS.email, [{ jwt: TEST_SECRETS.jwt }]);
    safeConsole.warn('Warn code %d', { password: TEST_SECRETS.password });
    safeConsole.error(new Error(`Boom: ${TEST_SECRETS.postgresUri}`));
    safeConsole.debug({ apiKey: TEST_SECRETS.apiKey });
    safeConsole.trace('Trace event', { mongoUri: TEST_SECRETS.mongoUri });
    safeConsole.dir({ nested: { password: TEST_SECRETS.password } }, { depth: 2 });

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
    expect(serialized).not.toContain(TEST_SECRETS.employeeId);
    expect(recorded).toHaveLength(7);
  });
});
