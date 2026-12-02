import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import { createMaskoraConsole } from '../../src/integrations/console/index';

function createMockConsole() {
  return {
    log: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    trace: vi.fn(),
    dir: vi.fn(),
  };
}

describe('Console integration (createMaskoraConsole)', () => {
  it('masks log, info, warn, error, debug, trace, and dir arguments', () => {
    const target = createMockConsole();
    const safeConsole = createMaskoraConsole({ target });

    safeConsole.log('User data:', { email: 'john@gmail.com', password: 'secret123' });
    safeConsole.info('Token:', { accessToken: 'tok-123' });
    safeConsole.warn('Login failed for john@gmail.com with password mySecret123');
    safeConsole.error('Auth failed:', {
      headers: { Authorization: 'Bearer sample-secret' },
    });
    safeConsole.debug('Items:', ['john@gmail.com', '4111111111111111']);
    safeConsole.trace('Trace URL:', 'https://example.com?access_token=abc123&redirect=/home');
    safeConsole.dir({ password: 'secret', nested: { phone: '9876543210' } }, { depth: 2 });

    expect(target.log).toHaveBeenCalledWith('User data:', {
      email: 'j***@gmail.com',
      password: '********',
    });
    expect(target.info).toHaveBeenCalledWith('Token:', { accessToken: '[REDACTED]' });
    expect(target.warn).toHaveBeenCalledWith(
      'Login failed for j***@gmail.com with password [REDACTED]',
    );
    expect(target.error).toHaveBeenCalledWith('Auth failed:', {
      headers: { Authorization: '[REDACTED]' },
    });
    expect(target.debug).toHaveBeenCalledWith('Items:', ['j***@gmail.com', '************1111']);
    expect(target.trace).toHaveBeenCalledWith(
      'Trace URL:',
      'https://example.com?access_token=[REDACTED]&redirect=/home',
    );
    expect(target.dir).toHaveBeenCalledWith(
      { password: '********', nested: { phone: '******3210' } },
      { depth: 2 },
    );
  });

  it('handles circular references, Error objects, and custom Maskora configurations', () => {
    const target = createMockConsole();
    const maskora = createMaskora({
      sensitiveKeys: ['employeeId'],
      strategies: { password: { replacement: '[HIDDEN]' } },
    });
    const safeConsole = createMaskoraConsole({ maskora, target });

    const cyclic: Record<string, unknown> = { employeeId: 'EMP10234', password: 'pw' };
    cyclic.self = cyclic;

    const err = new Error('Failure for john@gmail.com');
    Object.assign(err, { employeeId: 'EMP10234' });

    safeConsole.error(cyclic, err);

    const [loggedCyclic, loggedErr] = target.error.mock.calls[0] as [
      Record<string, unknown>,
      Error,
    ];
    expect(loggedCyclic).toEqual({
      employeeId: '[REDACTED]',
      password: '[HIDDEN]',
      self: '[Circular]',
    });
    expect(loggedErr).toBeInstanceOf(Error);
    expect(loggedErr.message).toBe('Failure for j***@gmail.com');
    expect((loggedErr as unknown as Record<string, unknown>).employeeId).toBe('[REDACTED]');
    expect(err.message).toBe('Failure for john@gmail.com');
  });

  it('never modifies global console methods and rejects invalid targets', () => {
    const methodNames = ['log', 'info', 'warn', 'error', 'debug'] as const;
    const before = methodNames.map((name) =>
      Object.getOwnPropertyDescriptor(globalThis.console, name),
    );

    const safeConsole = createMaskoraConsole();
    expect(safeConsole).toBeDefined();

    const after = methodNames.map((name) =>
      Object.getOwnPropertyDescriptor(globalThis.console, name),
    );
    expect(after).toEqual(before);

    expect(() => createMaskoraConsole({ target: {} as unknown as typeof console })).toThrow(
      MaskoraError,
    );
  });
});
