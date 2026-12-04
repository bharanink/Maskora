import { describe, expect, it, vi } from 'vitest';
import { mask } from '../../src/index';

describe('Security: Error and stack trace leakage protection', () => {
  it('masks passwords, tokens, authorization headers, and DB URIs inside Error, cause, and AggregateError', () => {
    const rawPassword = 'ERR_PASSWORD_999';
    const rawToken =
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    const rawHeader = 'Bearer HEADER_TOKEN_999';
    const rawDbPass = 'DB_SECRET_999';

    const rootCause = new Error(`DB failed: mongodb://admin:${rawDbPass}@localhost:27017/app`);
    Object.assign(rootCause, {
      headers: { Authorization: rawHeader },
      password: rawPassword,
    });

    const aggregate = new AggregateError(
      [rootCause, new Error(`Token ${rawToken} rejected`)],
      `Aggregate failure for john@gmail.com with password ${rawPassword}`,
    );

    const masked = mask(aggregate);
    const serialized = JSON.stringify({
      name: masked.name,
      message: masked.message,
      errors: masked.errors,
      stack: masked.stack,
    });

    expect(serialized).not.toContain(rawPassword);
    expect(serialized).not.toContain(rawToken);
    expect(serialized).not.toContain('HEADER_TOKEN_999');
    expect(serialized).not.toContain(rawDbPass);
    expect(serialized).not.toContain('john@gmail.com');
    expect(masked.message).toBe('Aggregate failure for j***@gmail.com with password [REDACTED]');
    expect(masked.stack).toContain('j***@gmail.com');
  });

  it('handles circular Error causes and never invokes throwing Error getters', () => {
    const rawSecret = 'ERROR_GETTER_SECRET';
    const getterSpy = vi.fn(() => {
      throw new Error(`Should never run: ${rawSecret}`);
    });

    const err: Error & { cause?: unknown } = new Error('Failure for john@gmail.com');
    err.cause = err;
    Object.defineProperty(err, 'secretGetter', { enumerable: true, get: getterSpy });

    const masked = mask(err);
    const serialized = JSON.stringify(masked);

    expect(getterSpy).not.toHaveBeenCalled();
    expect(serialized).not.toContain(rawSecret);
    expect(serialized).not.toContain('john@gmail.com');
    expect(masked.cause).toBe('[Circular]');
  });
});
