import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import { createMaskoraPino } from '../../src/integrations/pino/index';

function createCapturingPino(level = 'trace') {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer | string, _encoding, callback) {
      const text = chunk.toString().trim();
      for (const line of text.split('\n')) {
        if (line.length > 0) {
          lines.push(JSON.parse(line) as Record<string, unknown>);
        }
      }
      callback();
    },
  });
  const logger = pino({ level }, stream);
  return { logger, lines };
}

describe('Pino integration (createMaskoraPino)', () => {
  it('masks objects, nested structures, headers, arrays, and format args against real Pino', () => {
    const { logger, lines } = createCapturingPino();
    const safeLogger = createMaskoraPino(logger);

    const payload = {
      email: 'john@gmail.com',
      password: 'demo-password',
      accessToken: 'tok-abc123',
      headers: {
        Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
      },
      customer: {
        phone: '9876543210',
        cardNumber: '4111111111111111',
      },
      tags: ['john@gmail.com', 'safe-tag'],
    };

    safeLogger.info(
      payload,
      'Login %s from %s',
      'john@gmail.com',
      'https://example.com?api_key=k1',
    );

    expect(lines).toHaveLength(1);
    const entry = lines[0] ?? {};
    expect(entry.email).toBe('j***@gmail.com');
    expect(entry.password).toBe('********');
    expect(entry.accessToken).toBe('[REDACTED]');
    expect(entry.headers).toEqual({ Authorization: '[REDACTED]' });
    expect(entry.customer).toEqual({ phone: '******3210', cardNumber: '************1111' });
    expect(entry.tags).toEqual(['j***@gmail.com', 'safe-tag']);
    expect(entry.msg).toBe('Login j***@gmail.com from https://example.com?api_key=[REDACTED]');

    // Original input remains untouched
    expect(payload.password).toBe('demo-password');
    expect(payload.customer.phone).toBe('9876543210');
  });

  it('supports all Pino log levels, circular objects, and Error instances', () => {
    const { logger, lines } = createCapturingPino('trace');
    const safeLogger = createMaskoraPino(logger);

    safeLogger.trace({ password: 'p1' }, 'trace msg');
    safeLogger.debug({ password: 'p2' }, 'debug msg');
    safeLogger.info({ password: 'p3' }, 'info msg');
    safeLogger.warn({ password: 'p4' }, 'warn msg');
    safeLogger.fatal({ password: 'p5' }, 'fatal msg');
    safeLogger.silent?.({ password: 'p6' }, 'silent msg');

    const err = new Error('Auth failed for john@gmail.com');
    Object.assign(err, { apiKey: 'sk_example_123456789' });
    safeLogger.error(err);

    const cyclic: Record<string, unknown> = { email: 'john@gmail.com' };
    cyclic.self = cyclic;
    safeLogger.info(cyclic, 'cyclic');

    expect(lines).toHaveLength(7);
    expect(lines[0]?.password).toBe('********');
    expect(lines[4]?.password).toBe('********');

    const errEntry = lines[5]?.err as Record<string, unknown>;
    expect(errEntry.message).toBe('Auth failed for j***@gmail.com');
    expect(errEntry.apiKey).toBe('[REDACTED]');
    expect(String(errEntry.stack)).not.toContain('john@gmail.com');
    expect(err.message).toBe('Auth failed for john@gmail.com');

    expect(lines[6]?.email).toBe('j***@gmail.com');
    expect(lines[6]?.self).toBe('[Circular]');
  });

  it('masks child logger bindings and child log calls while preserving parent logger', () => {
    const { logger, lines } = createCapturingPino();
    const maskora = createMaskora({
      sensitiveKeys: ['employeeId'],
      strategies: { password: { replacement: '[HIDDEN]' } },
      customPatterns: [{ name: 'emp', pattern: /EMP\d{5}/g, replacement: '[EMP]' }],
    });

    const originalInfoRef = logger.info;
    const safeLogger = createMaskoraPino(logger, { maskora });
    const child = safeLogger.child({
      service: 'payment-service',
      apiKey: 'secret-child-key',
      employeeId: 'EMP10234',
    });

    child.warn({ password: 'pw' }, 'Processed EMP10234 for john@gmail.com');

    expect(logger.info).toBe(originalInfoRef);
    expect(lines).toHaveLength(1);
    expect(lines[0]?.service).toBe('payment-service');
    expect(lines[0]?.apiKey).toBe('[REDACTED]');
    expect(lines[0]?.employeeId).toBe('[REDACTED]');
    expect(lines[0]?.password).toBe('[HIDDEN]');
    expect(lines[0]?.msg).toBe('Processed [EMP] for j***@gmail.com');
  });

  it('preserves this context on underlying logger and validates invalid loggers', () => {
    let thisPreserved = false;
    const mockPino = {
      level: 'info',
      trace: vi.fn(),
      debug: vi.fn(),
      info(this: unknown) {
        thisPreserved = this === mockPino;
      },
      warn: vi.fn(),
      error: vi.fn(),
      fatal: vi.fn(),
    };

    const safeLogger = createMaskoraPino(mockPino);
    safeLogger.info('hello');
    expect(thisPreserved).toBe(true);

    const spyLogger = {
      trace: vi.fn(),
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      fatal: vi.fn(),
    };
    const throwingMaskora = createMaskora({
      customStrategies: {
        secret: () => {
          throw new Error('RAW_LEAK');
        },
      },
    });
    const safeSpy = createMaskoraPino(spyLogger, { maskora: throwingMaskora });

    expect(() => {
      safeSpy.info({ secret: 'RAW_LEAK' });
    }).toThrow(MaskoraError);
    expect(spyLogger.info).not.toHaveBeenCalled();

    expect(() =>
      createMaskoraPino({} as unknown as Parameters<typeof createMaskoraPino>[0]),
    ).toThrow(MaskoraError);
  });
});
