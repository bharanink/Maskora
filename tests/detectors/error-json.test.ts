import { describe, expect, it, vi } from 'vitest';
import { createMaskora, mask } from '../../src/index';

describe('Error masking and serialized JSON detection', () => {
  it('sanitizes Error.message, non-enumerable Error.stack, cause, and custom metadata without mutating original Error', () => {
    const innerErr = new Error('DB failed: postgresql://user:pass123@localhost:5432/db');
    const outerErr = new Error('Authentication failed for john@gmail.com using token abc123', {
      cause: innerErr,
    });
    Object.assign(outerErr, {
      requestHeaders: { Authorization: 'Bearer sample-secret' },
    });

    const maskedErr = mask(outerErr);

    expect(maskedErr.name).toBe('Error');
    expect(maskedErr.message).toBe(
      'Authentication failed for j***@gmail.com using token [REDACTED]',
    );
    expect(maskedErr.stack).toBeDefined();
    expect(maskedErr.stack).toContain('j***@gmail.com');
    expect(maskedErr.stack).not.toContain('john@gmail.com');
    expect(maskedErr.stack).not.toContain('abc123');
    expect(maskedErr.requestHeaders).toEqual({ Authorization: '[REDACTED]' });
    expect(maskedErr.cause).toEqual({
      name: 'Error',
      message: 'DB failed: postgresql://user:[REDACTED]@localhost:5432/db',
    });
    expect(outerErr.message).toBe('Authentication failed for john@gmail.com using token abc123');
  });

  it('handles circular Error references and never invokes arbitrary Error getters', () => {
    const secretGetterSpy = vi.fn(() => 'getter-secret');
    const stackGetterSpy = vi.fn(() => 'getter-stack');

    const err: Error & { self?: unknown } = new Error('Failure for john@gmail.com');
    err.self = err;
    Object.defineProperty(err, 'secretProp', { enumerable: true, get: secretGetterSpy });
    Object.defineProperty(err, 'stack', { enumerable: false, get: stackGetterSpy });

    const maskedErr = mask(err);

    expect(secretGetterSpy).not.toHaveBeenCalled();
    expect(stackGetterSpy).not.toHaveBeenCalled();
    expect(maskedErr.message).toBe('Failure for j***@gmail.com');
    expect(maskedErr.self).toBe('[Circular]');
    expect(maskedErr.stack).toBeUndefined();
  });

  it('masks serialized error objects including enumerable stack properties', () => {
    const serialized = {
      name: 'AuthError',
      message: 'Failed for john@gmail.com',
      stack: 'AuthError: Failed for john@gmail.com\n    at login (src/auth.ts:12:5)',
    };

    const result = mask(serialized);
    expect(result).toEqual({
      name: 'AuthError',
      message: 'Failed for j***@gmail.com',
      stack: 'AuthError: Failed for j***@gmail.com\n    at login (src/auth.ts:12:5)',
    });
  });

  it('detects and masks valid, nested, and array serialized JSON strings', () => {
    const payload = JSON.stringify({
      username: 'john',
      email: 'john@gmail.com',
      password: 'secret123',
      nested: {
        items: [{ apiKey: 'sk_example_123456789' }],
      },
    });

    const maskedJson = mask(payload);
    expect(JSON.parse(maskedJson)).toEqual({
      username: 'john',
      email: 'j***@gmail.com',
      password: '********',
      nested: {
        items: [{ apiKey: '[REDACTED]' }],
      },
    });

    const jsonArray = JSON.stringify([{ email: 'john@gmail.com', role: 'user' }]);
    expect(JSON.parse(mask(jsonArray))).toEqual([{ email: 'j***@gmail.com', role: 'user' }]);
  });

  it('handles malformed JSON safely and prevents prototype pollution', () => {
    const malformed = '{"username": "john", "broken": ';
    expect(mask(malformed)).toBe(malformed);

    const pollutionPayload = '{"__proto__":{"polluted":true},"password":"secret123"}';
    const maskedPollution = mask(pollutionPayload);

    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(maskedPollution).toContain('"password":"********"');

    const jsonDisabled = createMaskora({ detectors: { jsonString: false } });
    const rawJson = JSON.stringify({ username: 'john', status: 'ok' });
    expect(jsonDisabled.mask(rawJson)).toBe(rawJson);
  });
});
