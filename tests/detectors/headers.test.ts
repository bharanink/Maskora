import { describe, expect, it } from 'vitest';
import { createMaskora, mask } from '../../src/index';
import { isSensitiveHeader } from '../../src/detectors/header-detector';

describe('HTTP header detection', () => {
  it('masks Authorization, Cookie, Set-Cookie, X-API-Key, and X-Auth-Token while preserving harmless headers', () => {
    const headers = {
      Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
      Cookie: 'sessionId=abc123',
      'Set-Cookie': 'sessionId=secret-value',
      'X-API-Key': 'sk_example_secret',
      'X-Auth-Token': 'token-value',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    expect(mask(headers)).toEqual({
      Authorization: '[REDACTED]',
      Cookie: '[REDACTED]',
      'Set-Cookie': '[REDACTED]',
      'X-API-Key': '[REDACTED]',
      'X-Auth-Token': '[REDACTED]',
      'Content-Type': 'application/json',
      Accept: 'application/json',
    });
  });

  it('handles case-insensitive header names and Set-Cookie string arrays', () => {
    const result = mask({
      authorization: 'Bearer sample-token-value',
      'set-cookie': ['sid=secret-1; HttpOnly', 'csrf=secret-2; Secure'],
      'X-TOKEN-COUNT': '4',
      'Cookie-Consent': 'accepted',
    });

    expect(result).toEqual({
      authorization: '[REDACTED]',
      'set-cookie': ['[REDACTED]', '[REDACTED]'],
      'X-TOKEN-COUNT': '4',
      'Cookie-Consent': 'accepted',
    });
    expect(isSensitiveHeader('X-Token-Count')).toBe(false);
    expect(isSensitiveHeader('X-Auth-Token')).toBe(true);
  });

  it('supports custom sensitive headers and native Headers instances without mutating originals', () => {
    const secure = createMaskora({
      sensitiveKeys: ['X-Internal-Secret'],
    });

    const nativeHeaders = new Headers({
      Authorization: 'Bearer sample-secret-123456',
      'X-Internal-Secret': 'internal-val',
      'Content-Type': 'text/plain',
    });

    const maskedHeaders = secure.mask(nativeHeaders);

    expect(maskedHeaders).toBeInstanceOf(Headers);
    expect(maskedHeaders).not.toBe(nativeHeaders);
    expect(maskedHeaders.get('authorization')).toBe('[REDACTED]');
    expect(maskedHeaders.get('x-internal-secret')).toBe('[REDACTED]');
    expect(maskedHeaders.get('content-type')).toBe('text/plain');
    expect(nativeHeaders.get('x-internal-secret')).toBe('internal-val');
  });
});
