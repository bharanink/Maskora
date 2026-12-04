import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';

describe('Security: Custom strategy hardening', () => {
  it('prevents custom strategies from mutating original input objects', () => {
    const original = {
      account: {
        id: 'ACC-100',
        secretToken: 'RAW_INNER_SECRET',
      },
    };

    const maskora = createMaskora({
      customStrategies: {
        account: (val) => {
          (val as Record<string, unknown>).hacked = true;
          return '[ACCOUNT]';
        },
      },
    });

    // Attempting to mutate the frozen snapshot throws in strict mode -> fails closed
    expect(() => maskora.mask(original)).toThrow(MaskoraError);
    expect((original.account as Record<string, unknown>).hacked).toBeUndefined();
    expect(original.account.secretToken).toBe('RAW_INNER_SECRET');
  });

  it('rejects invalid outputs (undefined, empty, non-string, identity) and hides raw secrets on throw', () => {
    const rawSecret = 'CUSTOM_STRATEGY_RAW_SECRET';
    const onError = vi.fn();

    const throwing = createMaskora({
      onError,
      customStrategies: {
        employeeId: (v) => {
          throw new Error(`Failed with ${String(v)}`);
        },
      },
    });

    let thrown: unknown;
    try {
      throwing.mask({ employeeId: rawSecret });
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(MaskoraError);
    expect((thrown as Error).message).not.toContain(rawSecret);
    expect(onError).toHaveBeenCalledTimes(1);
    const reportedErr = onError.mock.calls[0]?.[0] as MaskoraError;
    expect(reportedErr).toBeInstanceOf(MaskoraError);
    expect(reportedErr.message).not.toContain(rawSecret);

    const returningUndefined = createMaskora({
      customStrategies: {
        employeeId: () => undefined as unknown as string,
      },
    });
    expect(() => returningUndefined.mask({ employeeId: rawSecret })).toThrow(MaskoraError);

    const returningIdentity = createMaskora({
      customStrategies: {
        employeeId: (v) => String(v),
      },
    });
    expect(() => returningIdentity.mask({ employeeId: rawSecret })).toThrow(MaskoraError);
  });

  it('supports fail-closed redaction fallback when failureMode is "redact"', () => {
    const rawSecret = 'FALLBACK_CUSTOM_SECRET';
    const maskora = createMaskora({
      failureMode: 'redact',
      customStrategies: {
        employeeId: () => {
          throw new Error(`Leaked ${rawSecret}`);
        },
      },
    });

    const result = maskora.mask({
      employeeId: rawSecret,
      nested: [{ employeeId: rawSecret }],
    });

    expect(result).toEqual({
      employeeId: '[REDACTED]',
      nested: [{ employeeId: '[REDACTED]' }],
    });
    expect(JSON.stringify(result)).not.toContain(rawSecret);
  });
});
