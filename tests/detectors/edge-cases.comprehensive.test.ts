import { describe, expect, it } from 'vitest';
import {
  isApiKeyValue,
  maskApiKeysInText,
  maskPrivateKeyBlocks,
} from '../../src/detectors/api-key-detector';
import {
  readSafeErrorMessage,
  readSafeErrorName,
  readSafeErrorStack,
  sanitizeErrorMessage,
  sanitizeErrorStack,
} from '../../src/detectors/error-detector';
import { looksLikeSerializedJson, maskJsonString } from '../../src/detectors/json-string-detector';
import {
  isStandaloneSensitiveValue,
  isUrlCandidate,
  maskUrlString,
  maskUrlsInText,
} from '../../src/detectors/url-detector';
import { validateAndResolveOptions } from '../../src/core/validator';
import { createMaskora } from '../../src/index';
import { FAKE_CREDENTIALS } from '../fixtures/sensitive-fixtures';

describe('Comprehensive Detector Edge Cases (API Keys, Errors, JSON, URLs)', () => {
  const defaultResolved = validateAndResolveOptions();

  it('covers API key prefixes, non-matches, and multi-block PEM sanitization edge cases', () => {
    expect(isApiKeyValue('short')).toBe(false);
    expect(isApiKeyValue(`  ${FAKE_CREDENTIALS.stripeKey}  `)).toBe(true);
    expect(isApiKeyValue(FAKE_CREDENTIALS.githubToken)).toBe(true);
    expect(isApiKeyValue(FAKE_CREDENTIALS.awsKey)).toBe(true);
    expect(isApiKeyValue(FAKE_CREDENTIALS.slackToken)).toBe(true);
    expect(isApiKeyValue(FAKE_CREDENTIALS.googleApiKey)).toBe(true);
    expect(isApiKeyValue(['whsec', 'TestOnlyWebhookSecret1234'].join('_'))).toBe(true);
    expect(isApiKeyValue(['rk_live', 'TestOnlyRestricted1234'].join('_'))).toBe(true);
    expect(isApiKeyValue('xoxo_not_matching_slack_format')).toBe(false);

    const mixedPem = [
      '-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhki\n-----END PUBLIC KEY-----',
      '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIBAAKCAQE\n-----END RSA PRIVATE KEY-----',
      '-----BEGIN PRIVATE KEY-----\nTRUNCATED_KEY_WITHOUT_END',
    ].join('\n');

    const maskedPem = maskPrivateKeyBlocks(mixedPem, '[PEM_REDACTED]');
    expect(maskedPem).toContain('BEGIN PUBLIC KEY');
    expect(maskedPem).toContain('[PEM_REDACTED]');
    expect(maskedPem).not.toContain('MIIEpAIBAAKCAQE');
    expect(maskedPem).not.toContain('TRUNCATED_KEY_WITHOUT_END');

    expect(maskApiKeysInText('short', '[X]', '[TOK]')).toBe('short');
    expect(
      maskApiKeysInText(
        `Bearer TestBearerToken123456 and ${FAKE_CREDENTIALS.googleApiKey}`,
        '[X]',
        '[TOK]',
      ),
    ).toBe('Bearer [TOK] and [TOK]');
  });

  it('covers Error name prototype fallback, custom getter avoidance, and empty error fields', () => {
    class CustomDomainError extends Error {
      public override name = '';
    }
    CustomDomainError.prototype.name = 'CustomDomainError';
    const customErr = new CustomDomainError('');
    delete (customErr as { name?: string }).name;
    expect(readSafeErrorName(customErr)).toBe('CustomDomainError');

    const nameless = new Error('');
    Object.defineProperty(nameless, 'name', { value: '', configurable: true });
    Object.setPrototypeOf(nameless, null);
    expect(readSafeErrorName(nameless)).toBe('Error');
    expect(readSafeErrorMessage(nameless)).toBe('');
    expect(sanitizeErrorMessage('', defaultResolved)).toBe('');
    expect(sanitizeErrorStack('', defaultResolved)).toBe('');

    const customStackGetterErr = new Error('msg');
    Object.defineProperty(customStackGetterErr, 'stack', {
      get() {
        throw new Error('SHOULD_NOT_RUN');
      },
    });
    expect(readSafeErrorStack(customStackGetterErr)).toBeUndefined();

    const dataStackErr = new Error('msg');
    Object.defineProperty(dataStackErr, 'stack', { value: 'Error: line1', configurable: true });
    expect(readSafeErrorStack(dataStackErr)).toBe('Error: line1');
  });

  it('covers serialized JSON boundary checks and URL fragment / userinfo / malformed escape paths', () => {
    expect(looksLikeSerializedJson('   ')).toBe(false);
    expect(looksLikeSerializedJson('{"key":"val"}', 5)).toBe(false);
    expect(looksLikeSerializedJson('  [REDACTED]  ')).toBe(false);
    expect(looksLikeSerializedJson('  {"bad":   ')).toBe(false);
    expect(
      maskJsonString(
        '{"a":1}',
        validateAndResolveOptions({ detectors: { jsonString: false } }),
        (v) => v,
      ),
    ).toBeNull();
    expect(maskJsonString('{bad json "k"}', defaultResolved, (v) => v)).toBeNull();

    // Malformed % encoding should never throw
    expect(maskUrlString('https://example.test/p?token=%E0%A4%A&ok=1', defaultResolved)).toBe(
      'https://example.test/p?token=[REDACTED]&ok=1',
    );
    expect(
      maskUrlString('https://user:pw@example.test#access_token=fragTok', defaultResolved),
    ).toBe('https://user:********@example.test#access_token=[REDACTED]');
    expect(maskUrlString('https://user@example.test/path?q=ok', defaultResolved)).toBe(
      'https://user@example.test/path?q=ok',
    );
    expect(maskUrlString('https://user:@example.test/path', defaultResolved)).toBe(
      'https://user:@example.test/path',
    );

    expect(isUrlCandidate('short')).toBe(false);
    expect(isUrlCandidate(' ./relative?password=123 ')).toBe(true);
    expect(isUrlCandidate('../relative?password=123')).toBe(true);
    expect(isUrlCandidate('?password=123')).toBe(true);
    expect(isUrlCandidate('customscheme://not-supported')).toBe(false);
    expect(maskUrlString('https://example.test/p?password=&emptyPair&&ok=1', defaultResolved)).toBe(
      'https://example.test/p?password=&emptyPair&&ok=1',
    );

    expect(maskUrlsInText('See ./path?novalue here', defaultResolved)).toBe(
      'See ./path?novalue here',
    );
    expect(isStandaloneSensitiveValue(FAKE_CREDENTIALS.email, defaultResolved)).toBe(true);
    expect(isStandaloneSensitiveValue('normal-value', defaultResolved)).toBe(false);

    // detectors.text = false still runs maskPrivateKeyBlocks when apiKey = true
    const noText = createMaskora({ detectors: { text: false, apiKey: true } });
    expect(
      noText.mask({
        pem: '-----BEGIN PRIVATE KEY-----\nSECRET_BYTES\n-----END PRIVATE KEY-----',
      }).pem,
    ).toBe('[REDACTED]');
  });
});
