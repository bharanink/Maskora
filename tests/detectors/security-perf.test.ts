import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { MaskoraError, createMaskora, mask, maskText } from '../../src/index';

describe('Phase 4 security, priority, ReDoS, and performance tests', () => {
  it('enforces documented detection priority without allowing value rules to bypass key rules', () => {
    const secure = createMaskora({
      sensitiveKeys: ['customField'],
      customStrategies: {
        customOverride: () => '[OVERRIDDEN]',
      },
      customPatterns: [{ name: 'emp', pattern: /EMP\d{5}/g, replacement: '[EMP]' }],
      detectors: { email: false },
    });

    expect(
      secure.mask({
        customField: 'EMP10234',
        password: 'EMP10234',
        customOverride: 'EMP10234',
        email: 'john@gmail.com',
        message: 'Assigned EMP10234 to john@gmail.com',
      }),
    ).toEqual({
      customField: '[REDACTED]',
      password: '********',
      customOverride: '[OVERRIDDEN]',
      email: 'j***@gmail.com',
      message: 'Assigned [EMP] to john@gmail.com',
    });
  });

  it('caps oversized inputs safely via maxInputLength and never leaks secrets in errors', () => {
    const secure = createMaskora({ maxInputLength: 50 });
    const longSecret = 'secret_' + 'a'.repeat(100);

    expect(secure.maskText(longSecret)).toBe('[REDACTED]');
    expect(secure.mask({ payload: longSecret })).toEqual({ payload: '[REDACTED]' });

    const hostile = new Proxy(
      {},
      {
        ownKeys() {
          throw new Error(`Leaked ${longSecret}`);
        },
      },
    );

    let caught: unknown;
    try {
      secure.mask(hostile);
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(MaskoraError);
    expect((caught as Error).message).not.toContain(longSecret);
  });

  it('resists polynomial/catastrophic ReDoS inputs within strict time limits', () => {
    const adversarialInputs = [
      'a'.repeat(50_000),
      'a'.repeat(50_000) + '@',
      '/'.repeat(50_000) + '?',
      '-----BEGIN PUBLIC KEY-----\n' + 'A'.repeat(50_000),
      '1'.repeat(50_000),
    ];

    const start = performance.now();
    for (const input of adversarialInputs) {
      maskText(input);
    }
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(250);
  });

  it('meets performance baselines for basic, nested, text, URL, header, and large inputs', () => {
    const basicObj = { name: 'Arun', email: 'arun@gmail.com', password: 'secret-value' };
    const nestedObj = {
      user: { profile: { email: 'arun@gmail.com', phone: '9876543210' } },
      auth: { accessToken: 'tok-1', refreshToken: 'tok-2' },
    };
    const textInput =
      'Login failed for user john@gmail.com with password mySecret123 from https://example.com?access_token=abc';
    const urlInput =
      'https://example.com/login?email=john@gmail.com&access_token=abc123&redirect=/home';
    const headersInput = {
      Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
      Cookie: 'sessionId=abc123',
      'X-API-Key': 'sk_example_123456789',
      'Content-Type': 'application/json',
    };
    const largeText = `${'Normal application log line without secrets. '.repeat(2000)}Email: john@gmail.com`;

    const start = performance.now();
    for (let i = 0; i < 200; i += 1) {
      mask(basicObj);
      mask(nestedObj);
      maskText(textInput);
      mask(urlInput);
      mask(headersInput);
    }
    const maskedLarge = maskText(largeText);
    const elapsedMs = performance.now() - start;

    expect(maskedLarge).toContain('j***@gmail.com');
    expect(elapsedMs).toBeLessThan(1000);
  });
});
