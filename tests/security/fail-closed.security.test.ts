import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';

describe('Security: Fail-closed masking behavior', () => {
  it('never leaks passwords, tokens, credit cards, or unknown secrets when custom strategies fail under failureMode: "redact"', () => {
    const rawPassword = 'SECRET_PASSWORD_FAIL_CLOSED';
    const rawToken = 'SECRET_TOKEN_FAIL_CLOSED';
    const rawCard = '4111111111111111';
    const rawCustom = 'SECRET_CUSTOM_FAIL_CLOSED';
    const reportedErrors: MaskoraError[] = [];

    const maskora = createMaskora({
      failureMode: 'redact',
      onError: (err) => {
        reportedErrors.push(err);
      },
      customStrategies: {
        password: () => {
          throw new Error(`Password failure: ${rawPassword}`);
        },
        accessToken: () => '',
        cardNumber: (v) => String(v),
        unknownSecret: () => undefined as unknown as string,
      },
    });

    const input = {
      password: rawPassword,
      nested: {
        accessToken: rawToken,
        payments: [{ cardNumber: rawCard }],
      },
      unknownSecret: rawCustom,
    };

    const output = maskora.mask(input);
    const serialized = JSON.stringify(output);

    expect(output).toEqual({
      password: '[REDACTED]',
      nested: {
        accessToken: '[REDACTED]',
        payments: [{ cardNumber: '[REDACTED]' }],
      },
      unknownSecret: '[REDACTED]',
    });

    expect(serialized).not.toContain(rawPassword);
    expect(serialized).not.toContain(rawToken);
    expect(serialized).not.toContain(rawCard);
    expect(serialized).not.toContain(rawCustom);

    expect(reportedErrors.length).toBe(4);
    for (const err of reportedErrors) {
      expect(err).toBeInstanceOf(MaskoraError);
      expect(err.message).not.toContain(rawPassword);
      expect(err.message).not.toContain(rawToken);
      expect(err.message).not.toContain(rawCard);
      expect(err.message).not.toContain(rawCustom);
    }
  });

  it('throws sanitized MaskoraError under default failureMode: "throw" and tolerates throwing onError callbacks', () => {
    const rawSecret = 'STRICT_FAIL_CLOSED_SECRET';
    const throwingOnError = vi.fn(() => {
      throw new Error(`Callback exploded: ${rawSecret}`);
    });

    const maskora = createMaskora({
      onError: throwingOnError,
      customStrategies: {
        secret: () => {
          throw new Error(`Strategy exploded: ${rawSecret}`);
        },
      },
    });

    let caught: unknown;
    try {
      maskora.mask({ secret: rawSecret });
    } catch (err) {
      caught = err;
    }

    expect(throwingOnError).toHaveBeenCalledTimes(1);
    expect(caught).toBeInstanceOf(MaskoraError);
    expect((caught as Error).message).not.toContain(rawSecret);
  });
});
