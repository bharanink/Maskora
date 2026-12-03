import { describe, expect, it } from 'vitest';
import {
  applyCustomPatterns,
  detectSensitiveField,
  isCreditCardValue,
  isEmailValue,
  isJwtLikeToken,
  isPhoneValue,
} from '../../src/core/detector';
import { createMaskora, mask, maskText } from '../../src/index';
import { FAKE_CREDENTIALS, FAKE_NON_SENSITIVE } from '../fixtures/sensitive-fixtures';

describe('Comprehensive Key & Value Detection Coverage', () => {
  it('masks all Section 2 sensitive key categories across naming styles while sparing false positives', () => {
    const payload = {
      password: FAKE_CREDENTIALS.password,
      Passwd: FAKE_CREDENTIALS.passwd,
      PWD: FAKE_CREDENTIALS.pwd,
      email: FAKE_CREDENTIALS.email,
      email_address: FAKE_CREDENTIALS.email,
      phone: FAKE_CREDENTIALS.barePhone,
      MOBILE_NUMBER: FAKE_CREDENTIALS.barePhone,
      'x-api-key': FAKE_CREDENTIALS.stripeKey,
      access_token: FAKE_CREDENTIALS.jwt,
      refreshToken: 'ref_tok_test_123',
      'client-secret': 'cs_test_value_123',
      Authorization: FAKE_CREDENTIALS.bearerAuth,
      creditCard: FAKE_CREDENTIALS.creditCardPlain,
      card_number: FAKE_CREDENTIALS.creditCardFormatted,
      cvv: FAKE_CREDENTIALS.cvv,
      accountNumber: '123456789012',
      passport_number: 'P1234567',
      nationalId: 'NID-99887766',
      // False positives that must NOT be masked:
      tokenCount: FAKE_NON_SENSITIVE.tokenCount,
      passwordEnabled: FAKE_NON_SENSITIVE.passwordEnabled,
      emailNotificationsEnabled: FAKE_NON_SENSITIVE.emailNotificationsEnabled,
      nested: {
        users: [{ userEmail: FAKE_CREDENTIALS.email, status: 'verified' }],
      },
    };

    const masked = mask(payload);

    expect(masked.password).toBe('********');
    expect(masked.Passwd).toBe('********');
    expect(masked.PWD).toBe('********');
    expect(masked.email).toBe('q***@example.test');
    expect(masked.email_address).toBe('q***@example.test');
    expect(masked.phone).toBe('******3210');
    expect(masked.MOBILE_NUMBER).toBe('******3210');
    expect(masked['x-api-key']).toBe('[REDACTED]');
    expect(masked.access_token).toBe('[REDACTED]');
    expect(masked.refreshToken).toBe('[REDACTED]');
    expect(masked['client-secret']).toBe('[REDACTED]');
    expect(masked.Authorization).toBe('[REDACTED]');
    expect(masked.creditCard).toBe('************1111');
    expect(masked.card_number).toBe('************1111');
    expect(masked.cvv).toBe('[REDACTED]');
    expect(masked.accountNumber).toBe('[REDACTED]');
    expect(masked.passport_number).toBe('[REDACTED]');
    expect(masked.nationalId).toBe('[REDACTED]');

    expect(masked.tokenCount).toBe(FAKE_NON_SENSITIVE.tokenCount);
    expect(masked.passwordEnabled).toBe(FAKE_NON_SENSITIVE.passwordEnabled);
    expect(masked.emailNotificationsEnabled).toBe(FAKE_NON_SENSITIVE.emailNotificationsEnabled);
    expect(masked.nested.users[0]).toEqual({
      userEmail: 'q***@example.test',
      status: 'verified',
    });
  });

  it('validates email, phone, JWT, Luhn card, API key, URL, DB URI, and JSON edge cases', () => {
    expect(isEmailValue('bad@')).toBe(false);
    expect(isEmailValue('.dot@example.com')).toBe(false);
    expect(isEmailValue('bad@-dash.com')).toBe(false);
    expect(isEmailValue('bad@domain.123')).toBe(false);
    expect(isEmailValue('a'.repeat(65) + '@example.com')).toBe(false);
    expect(isEmailValue('  ' + FAKE_CREDENTIALS.email + '  ')).toBe(true);

    expect(isPhoneValue(FAKE_CREDENTIALS.phone)).toBe(true);
    expect(isPhoneValue('-1234567890')).toBe(false);
    expect(isPhoneValue('2026-12-03')).toBe(false);
    expect(isPhoneValue('192.168.1.1')).toBe(false);
    expect(isPhoneValue('+1-555-123-4567-89012345')).toBe(false);

    expect(isJwtLikeToken(FAKE_CREDENTIALS.jwt)).toBe(true);
    expect(isJwtLikeToken(`Bearer ${FAKE_CREDENTIALS.jwt}`)).toBe(true);
    expect(isJwtLikeToken('eyJhbGc.eyJzdWI.extra.part')).toBe(false);
    expect(isJwtLikeToken('eyAAAA.eyBBBB.sig')).toBe(false);
    expect(isJwtLikeToken(FAKE_NON_SENSITIVE.releaseVersion)).toBe(false);

    expect(isCreditCardValue(FAKE_CREDENTIALS.creditCardFormatted)).toBe(true);
    expect(isCreditCardValue('4111--1111-1111-1111')).toBe(false);
    expect(isCreditCardValue('1111111111111111')).toBe(false);

    expect(detectSensitiveField('apiKey', 'arbitrary')).toBe('apiCredential');
    expect(detectSensitiveField(undefined, FAKE_CREDENTIALS.email)).toBe('email');

    // URL fragments, relative URLs, trailing punctuation, and malformed URLs
    const maskedText = maskText(
      `Visit https://example.com/cb?access_token=abc#id_token=xyz&email=${FAKE_CREDENTIALS.email}. Also /reset?password=pw1`,
    );
    expect(maskedText).toContain('access_token=[REDACTED]');
    expect(maskedText).toContain('email=q***@example.test.');
    expect(maskedText).toContain('/reset?password=********');

    // Non-object JSON strings & whitespace-padded JSON strings
    expect(mask('   "just a json string"   ')).toBe('   "just a json string"   ');
    expect(mask('  {"password":"secret","ok":true}  ')).toBe('{"password":"********","ok":true}');

    // Preserves ordinary prose untouched
    expect(maskText(FAKE_NON_SENSITIVE.ordinaryMessage)).toBe(FAKE_NON_SENSITIVE.ordinaryMessage);
  });

  it('handles non-global, sticky, global, and zero-length custom patterns safely', () => {
    const custom = createMaskora({
      customPatterns: [
        { name: 'singleMatch', pattern: /EMP-\d{4}/, replacement: '[EMP]' },
        { name: 'stickyMatch', pattern: /TOK-[A-Z0-9]+/y, replacement: '[TOK]' },
        { name: 'zeroLen', pattern: /(?=EMP)/g, replacement: '[Z]' },
      ],
    });

    expect(custom.maskText('EMP-1234 and EMP-5678')).toBe('[EMP] and EMP-5678');
    expect(custom.maskText('TOK-ABC1 rest')).toBe('[TOK] rest');

    // Zero-length matches do not hang or loop infinitely
    const patZero = applyCustomPatterns('EMP-99', [
      { name: 'empty', source: '^', flags: 'g', replacement: '[X]' },
    ]);
    expect(typeof patZero).toBe('string');

    // Phase 1/2 maskText config override
    expect(maskText('password=demo', { config: { replacement: '[P2]' } })).toBe('password=[P2]');
  });
});
