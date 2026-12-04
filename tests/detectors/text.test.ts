import { describe, expect, it } from 'vitest';
import { createMaskora, mask, maskText } from '../../src/index';

describe('Advanced text detection (maskText and mask integration)', () => {
  it('masks multiple sensitive values in a single sentence', () => {
    const message = 'Login failed for user john@gmail.com with password mySecret123';
    expect(maskText(message)).toBe('Login failed for user j***@gmail.com with password [REDACTED]');
  });

  it('masks multiple emails inside one string', () => {
    const text = 'Forwarded alert from alice@example.com to bob@example.org.';
    expect(maskText(text)).toBe('Forwarded alert from a***@example.com to b***@example.org.');
  });

  it('masks JWT-shaped tokens inside text', () => {
    const sampleJwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    expect(maskText(`Token ${sampleJwt} expired`)).toBe('Token [REDACTED] expired');
  });

  it('masks API keys in key-value text while preserving ordinary prose', () => {
    expect(maskText('apiKey=sk_example_123456789')).toBe('apiKey=[REDACTED]');
    expect(maskText('The API key detection feature is enabled.')).toBe(
      'The API key detection feature is enabled.',
    );
  });

  it('masks contextual and formatted phone numbers without masking arbitrary numbers', () => {
    expect(maskText('Call phone 9876543210 or +1 (555) 123-4567')).toBe(
      'Call phone ******3210 or *******4567',
    );
    expect(maskText('Order 9876543210 shipped at timestamp 1700000000')).toBe(
      'Order 9876543210 shipped at timestamp 1700000000',
    );
  });

  it('integrates text masking into mask() on non-sensitive object string fields', () => {
    const safeData = mask({
      message: 'Contact john@gmail.com',
      status: 'Login failed',
    });

    expect(safeData).toEqual({
      message: 'Contact j***@gmail.com',
      status: 'Login failed',
    });
  });

  it('handles empty strings and respects createMaskora detector switches', () => {
    expect(maskText('')).toBe('');

    const secure = createMaskora({
      detectors: {
        email: true,
        phone: false,
        jwt: true,
        creditCard: true,
      },
    });

    expect(
      secure.maskText('User john@gmail.com logged in with token abc123 and phone 9876543210'),
    ).toBe('User j***@gmail.com logged in with token [REDACTED] and phone 9876543210');

    const textDisabled = createMaskora({ detectors: { text: false } });
    expect(textDisabled.maskText('User john@gmail.com logged in')).toBe(
      'User john@gmail.com logged in',
    );
  });
});
