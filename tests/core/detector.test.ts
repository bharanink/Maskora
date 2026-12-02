import { describe, expect, it } from 'vitest';
import {
  detectSensitiveField,
  detectSensitiveValue,
  isCreditCardValue,
  isEmailValue,
  isJwtLikeToken,
  isPhoneValue,
} from '../../src/core/detector';
import { matchSensitiveKey } from '../../src/core/rules';

describe('Key and value detectors', () => {
  it('matches sensitive keys across naming styles without substring false positives', () => {
    expect(matchSensitiveKey('password')).toBe('password');
    expect(matchSensitiveKey('PASSWD')).toBe('password');
    expect(matchSensitiveKey('user-email')).toBe('email');
    expect(matchSensitiveKey('phone_number')).toBe('phone');
    expect(matchSensitiveKey('accessToken')).toBe('token');
    expect(matchSensitiveKey('client_secret')).toBe('secret');
    expect(matchSensitiveKey('API_KEY')).toBe('apiCredential');
    expect(matchSensitiveKey('creditCard')).toBe('creditCard');
    expect(matchSensitiveKey('security_code')).toBe('paymentSecret');
    expect(matchSensitiveKey('nationalId')).toBe('identity');

    expect(matchSensitiveKey('tokenCount')).toBeNull();
    expect(matchSensitiveKey('passwordEnabled')).toBeNull();
    expect(matchSensitiveKey('emailNotificationsEnabled')).toBeNull();
    expect(matchSensitiveKey('hasPassword')).toBeNull();
  });

  it('detects emails, JWT-like tokens, formatted phones, and Luhn-valid credit cards', () => {
    expect(isEmailValue('arun@gmail.com')).toBe(true);
    expect(isEmailValue('not-an-email')).toBe(false);

    expect(
      isJwtLikeToken(
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
      ),
    ).toBe(true);
    expect(isJwtLikeToken('www.example.com')).toBe(false);

    expect(isPhoneValue('+91 98765 43210')).toBe(true);
    expect(isPhoneValue('1234567890')).toBe(false);
    expect(isPhoneValue('2026-12-02')).toBe(false);

    expect(isCreditCardValue('4111111111111111')).toBe(true);
    expect(isCreditCardValue('4111111111111112')).toBe(false);
  });

  it('prioritizes key-based detection over value-based detection', () => {
    expect(detectSensitiveField('password', 'arun@gmail.com')).toBe('password');
    expect(detectSensitiveValue('arun@gmail.com')).toBe('email');
  });
});
