import { describe, expect, it } from 'vitest';
import {
  maskCreditCard,
  maskEmail,
  maskGeneric,
  maskPassword,
  maskPhone,
  maskToken,
} from '../../src/strategies/index';

describe('Masking strategies', () => {
  it('masks passwords with fixed-length asterisks', () => {
    expect(maskPassword('Secret123')).toBe('********');
    expect(maskPassword('')).toBe('********');
    expect(maskPassword(123456)).toBe('********');
  });

  it('masks email addresses while preserving first character and domain', () => {
    expect(maskEmail('arun@gmail.com')).toBe('a***@gmail.com');
    expect(maskEmail('a@gmail.com')).toBe('*@gmail.com');
    expect(maskEmail('  user.name@example.org  ')).toBe('u***@example.org');
    expect(maskEmail('not-an-email')).toBe('[REDACTED]');
    expect(maskEmail(12345)).toBe('[REDACTED]');
  });

  it('masks phone numbers keeping only the last 4 digits', () => {
    expect(maskPhone('9876543210')).toBe('******3210');
    expect(maskPhone('+91 98765 43210')).toBe('********3210');
    expect(maskPhone(9876543210)).toBe('******3210');
    expect(maskPhone('1234')).toBe('[REDACTED]');
    expect(maskPhone('invalid')).toBe('[REDACTED]');
  });

  it('masks tokens with [REDACTED]', () => {
    expect(maskToken('secret-token')).toBe('[REDACTED]');
    expect(maskToken('eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.sig1234')).toBe('[REDACTED]');
  });

  it('masks credit card numbers keeping only the last 4 digits', () => {
    expect(maskCreditCard('4111111111111111')).toBe('************1111');
    expect(maskCreditCard('4111-1111-1111-1111')).toBe('************1111');
    expect(maskCreditCard('1234')).toBe('[REDACTED]');
    expect(maskCreditCard(null)).toBe('[REDACTED]');
  });

  it('masks generic secrets with [REDACTED] or custom replacement', () => {
    expect(maskGeneric('super-secret')).toBe('[REDACTED]');
    expect(maskGeneric('super-secret', '***')).toBe('***');
  });
});
