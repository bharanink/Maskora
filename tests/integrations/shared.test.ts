import { describe, expect, it } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import {
  maskLogArguments,
  resolveIntegrationMaskora,
} from '../../src/integrations/shared/mask-log-arguments';
import { toSafeError } from '../../src/integrations/shared/safe-error';

describe('Shared logger integration helpers', () => {
  it('masks mixed arguments while preserving order, null, undefined, and primitives', () => {
    const maskora = createMaskora({ sensitiveKeys: ['employeeId'] });
    const args = [
      'User john@gmail.com logged in',
      { employeeId: 'EMP10234', password: 'demo-password' },
      42,
      true,
      null,
      undefined,
    ];

    const masked = maskLogArguments(args, maskora);

    expect(masked).toEqual([
      'User j***@gmail.com logged in',
      { employeeId: '[REDACTED]', password: '********' },
      42,
      true,
      null,
      undefined,
    ]);
  });

  it('reconstructs sanitized Error instances without mutating originals', () => {
    const maskora = createMaskora();
    const original = new TypeError('Auth failed for john@gmail.com');
    Object.assign(original, { apiKey: 'sk_example_123456789' });

    const safeErr = toSafeError(original, maskora);

    expect(safeErr).toBeInstanceOf(Error);
    expect(safeErr).not.toBe(original);
    expect(safeErr.name).toBe('TypeError');
    expect(safeErr.message).toBe('Auth failed for j***@gmail.com');
    expect(safeErr.stack).toContain('j***@gmail.com');
    expect(safeErr.stack).not.toContain('john@gmail.com');
    expect((safeErr as unknown as Record<string, unknown>).apiKey).toBe('[REDACTED]');
    expect(original.message).toBe('Auth failed for john@gmail.com');
  });

  it('fails safely without exposing raw secrets on hostile inputs or invalid options', () => {
    const maskora = createMaskora();
    const rawSecret = 'RAW_SECRET_NEVER_LEAK';
    const hostile = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error(`Leaked ${rawSecret}`);
        },
      },
    );

    let caught: unknown;
    try {
      maskLogArguments([hostile], maskora);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(MaskoraError);
    expect((caught as Error).message).not.toContain(rawSecret);

    expect(() => resolveIntegrationMaskora(null as unknown as undefined)).toThrow(MaskoraError);
    expect(() =>
      resolveIntegrationMaskora({ maskora: {} as unknown as ReturnType<typeof createMaskora> }),
    ).toThrow(MaskoraError);
  });
});
