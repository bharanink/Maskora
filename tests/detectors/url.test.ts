import { describe, expect, it } from 'vitest';
import { createMaskora, mask, maskText } from '../../src/index';

describe('URL and query parameter detection', () => {
  it('masks sensitive query parameters while preserving harmless ones and URL structure', () => {
    const url = 'https://example.com/login?email=john@gmail.com&access_token=abc123&redirect=/home';

    expect(mask(url)).toBe(
      'https://example.com/login?email=j***@gmail.com&access_token=[REDACTED]&redirect=/home',
    );
  });

  it('handles URL-encoded credentials, repeated parameters, and all sensitive param names', () => {
    const url =
      'https://example.com/auth?email=john%40gmail.com&access_token=tok1&access_token=tok2&refresh_token=ref1&api_key=key1&client_secret=sec1&authorization=Bearer%20tok&session_id=sid1&auth=a1&card_number=4111111111111111&cvv=123&password=pw1&page=2';

    expect(mask(url)).toBe(
      'https://example.com/auth?email=j***@gmail.com&access_token=[REDACTED]&access_token=[REDACTED]&refresh_token=[REDACTED]&api_key=[REDACTED]&client_secret=[REDACTED]&authorization=[REDACTED]&session_id=[REDACTED]&auth=[REDACTED]&card_number=************1111&cvv=[REDACTED]&password=********&page=2',
    );
  });

  it('supports relative URLs and URLs embedded in text', () => {
    expect(mask('/login?email=john@gmail.com&access_token=abc123&redirect=/home')).toBe(
      '/login?email=j***@gmail.com&access_token=[REDACTED]&redirect=/home',
    );

    expect(maskText('Redirected to https://example.com/cb?access_token=abc123&state=ok.')).toBe(
      'Redirected to https://example.com/cb?access_token=[REDACTED]&state=ok.',
    );
  });

  it('handles malformed URLs and invalid percent-encoding safely without throwing', () => {
    const malformedA = 'https://exa mple.com?access_token=abc123';
    const malformedB = 'https://example.com/test?access_token=%E0%A4%A&ok=1';
    const malformedC = 'https://[broken-url';
    const ordinaryQuestion = 'Why did this happen? Because of timeout.';

    expect(maskText(malformedA)).toBe('https://exa mple.com?access_token=[REDACTED]');
    expect(mask(malformedB)).toBe('https://example.com/test?access_token=[REDACTED]&ok=1');
    expect(mask(malformedC)).toBe(malformedC);
    expect(mask(ordinaryQuestion)).toBe(ordinaryQuestion);
  });

  it('reuses Phase 3 custom sensitiveKeys for URL query parameters', () => {
    const secure = createMaskora({
      sensitiveKeys: ['tenantSecret'],
    });

    expect(secure.mask('https://example.com/app?tenantSecret=top-sec&region=us')).toBe(
      'https://example.com/app?tenantSecret=[REDACTED]&region=us',
    );
  });
});
