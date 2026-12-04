import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { createMaskora, maskText } from '../../src/index';
import { matchSensitiveKey } from '../../src/core/rules';
import { normalizeKey } from '../../src/utils/normalize-key';

describe('Performance regression: Detection & patterns', () => {
  it('preserves key normalization and classification across mixed naming conventions', () => {
    const inputs: readonly [string, string, string | null][] = [
      ['password', 'password', 'password'],
      ['Password', 'password', 'password'],
      ['PASSWORD', 'password', 'password'],
      ['accessToken', 'access_token', 'token'],
      ['access-token', 'access_token', 'token'],
      ['clientSecret', 'client_secret', 'secret'],
      ['hasPassword', 'has_password', null],
      ['passwordCount', 'password_count', null],
      ['user_id', 'user_id', null],
    ];

    for (const [raw, expectedNorm, expectedCat] of inputs) {
      expect(normalizeKey(raw)).toBe(expectedNorm);
      expect(matchSensitiveKey(raw)).toBe(expectedCat);
      // Verify second call (cached path) produces identical output
      expect(normalizeKey(raw)).toBe(expectedNorm);
      expect(matchSensitiveKey(raw)).toBe(expectedCat);
    }
  });

  it('keeps custom global/sticky RegExp immutable and scans large strings within broad bounds', () => {
    const userRegex = /EMP-\d{5}/g;
    userRegex.lastIndex = 4;

    const maskora = createMaskora({
      customPatterns: [{ name: 'emp', pattern: userRegex, replacement: '[EMP]' }],
    });

    const sample =
      'Employee EMP-10234 logged in with email john@gmail.com and card 4111-1111-1111-1111';
    for (let i = 0; i < 50; i += 1) {
      const masked = maskora.maskText(sample);
      expect(masked).toBe(
        'Employee [EMP] logged in with email j***@gmail.com and card ************1111',
      );
    }

    // Caller RegExp object must remain completely untouched
    expect(userRegex.lastIndex).toBe(4);

    const largePlain = Array.from(
      { length: 200 },
      (_, i) => `2026-12-03 INFO id=evt_${String(i)} region=ap-south-1 status=ok`,
    ).join('\n');

    const start = performance.now();
    const out = maskText(largePlain);
    const elapsedMs = performance.now() - start;

    expect(out).toBe(largePlain);
    expect(elapsedMs).toBeLessThan(1_000);
  });
});
