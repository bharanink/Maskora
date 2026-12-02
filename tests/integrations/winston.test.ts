import { Writable } from 'node:stream';
import winston from 'winston';
import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import { createMaskoraWinston } from '../../src/integrations/winston/index';

const MESSAGE_SYMBOL = Symbol.for('message');

function createCapturingWinston(level = 'silly') {
  const entries: Record<string, unknown>[] = [];
  const stream = new Writable({
    objectMode: true,
    write(chunk: Record<string | symbol, unknown>, _encoding, callback) {
      const rawMessage = chunk[MESSAGE_SYMBOL];
      if (typeof rawMessage === 'string') {
        entries.push(JSON.parse(rawMessage) as Record<string, unknown>);
      }
      callback();
    },
  });

  const logger = winston.createLogger({
    level,
    format: winston.format.combine(
      winston.format.errors({ stack: true }),
      winston.format.splat(),
      winston.format.json(),
    ),
  });
  logger.pipe(stream);

  return { logger, entries };
}

describe('Winston integration (createMaskoraWinston)', () => {
  it('masks structured metadata, nested objects, headers, and splat args against real Winston', () => {
    const { logger, entries } = createCapturingWinston();
    const safeLogger = createMaskoraWinston(logger);

    const metadata = {
      email: 'john@gmail.com',
      password: 'demo-password',
      headers: {
        Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
      },
      nested: {
        phone: '9876543210',
        cardNumber: '4111111111111111',
      },
    };

    safeLogger.info('User login', metadata);
    safeLogger.info('User %s authenticated', 'john@gmail.com', { accessToken: 'tok-123' });

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      level: 'info',
      message: 'User login',
      email: 'j***@gmail.com',
      password: '********',
      headers: { Authorization: '[REDACTED]' },
      nested: { phone: '******3210', cardNumber: '************1111' },
    });
    expect(entries[1]).toMatchObject({
      level: 'info',
      message: 'User j***@gmail.com authenticated',
      accessToken: '[REDACTED]',
    });

    // Original metadata not mutated
    expect(metadata.password).toBe('demo-password');
  });

  it('supports all Winston levels, log(entry), Error objects, and circular structures', () => {
    const { logger, entries } = createCapturingWinston();
    const safeLogger = createMaskoraWinston(logger);

    safeLogger
      .error('err msg', { password: 'p1' })
      .warn('warn msg', { password: 'p2' })
      .info('info msg', { password: 'p3' })
      .http?.('http msg', { password: 'p4' })
      .verbose?.('verbose msg', { password: 'p5' })
      .debug('debug msg', { password: 'p6' })
      .silly?.('silly msg', { password: 'p7' })
      .log({ level: 'info', message: 'Contact john@gmail.com', apiKey: 'sk_example_123456' });

    const err = new Error('Token failure for john@gmail.com');
    Object.assign(err, { secret: 'err-secret' });
    safeLogger.error(err);

    const cyclic: Record<string, unknown> = { email: 'john@gmail.com' };
    cyclic.self = cyclic;
    safeLogger.info('cyclic check', cyclic);

    expect(entries).toHaveLength(10);
    expect(entries[7]).toMatchObject({
      level: 'info',
      message: 'Contact j***@gmail.com',
      apiKey: '[REDACTED]',
    });
    expect(entries[8]).toMatchObject({
      level: 'error',
      message: 'Token failure for j***@gmail.com',
      secret: '[REDACTED]',
    });
    expect(String(entries[8]?.stack)).not.toContain('john@gmail.com');
    expect(entries[9]?.self).toBe('[Circular]');
  });

  it('masks child logger defaultMeta and preserves custom Maskora config and this binding', () => {
    const { logger, entries } = createCapturingWinston();
    const maskora = createMaskora({
      sensitiveKeys: ['employeeId'],
      customStrategies: {
        badge: () => '[BADGE]',
      },
    });

    const safeLogger = createMaskoraWinston(logger, { maskora });
    const child = safeLogger.child({
      service: 'auth',
      employeeId: 'EMP10234',
    });

    child.warn('Child event', { badge: 'B-101', password: 'secret' });

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      level: 'warn',
      message: 'Child event',
      service: 'auth',
      employeeId: '[REDACTED]',
      badge: '[BADGE]',
      password: '********',
    });

    let thisPreserved = false;
    const mockWinston = {
      error: vi.fn(),
      warn: vi.fn(),
      info(this: unknown) {
        thisPreserved = this === mockWinston;
      },
      debug: vi.fn(),
      log: vi.fn(),
    };
    createMaskoraWinston(mockWinston).info('check');
    expect(thisPreserved).toBe(true);

    const spyLogger = {
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      log: vi.fn(),
    };
    const failingMaskora = createMaskora({
      customStrategies: {
        secret: () => {
          throw new Error('RAW_SECRET');
        },
      },
    });
    const safeSpy = createMaskoraWinston(spyLogger, { maskora: failingMaskora });
    expect(() => safeSpy.info('msg', { secret: 'RAW_SECRET' })).toThrow(MaskoraError);
    expect(spyLogger.info).not.toHaveBeenCalled();

    expect(() =>
      createMaskoraWinston({} as unknown as Parameters<typeof createMaskoraWinston>[0]),
    ).toThrow(MaskoraError);
  });
});
