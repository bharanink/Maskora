import { DEFAULT_MASKING_CHARACTER, DEFAULT_REDACTION_TEXT } from '../core/config';
import { extractDigits } from '../utils/luhn';

export interface DigitMaskingOptions {
  readonly visibleLastDigits?: number;
  readonly maskingCharacter?: string;
  readonly replacement?: string;
}

/**
 * Masks generic sensitive values with a fixed redaction token.
 * Never returns the original input value.
 */
export function maskGeneric(_value: unknown, replacement = DEFAULT_REDACTION_TEXT): string {
  return replacement;
}

/**
 * Shared helper for digit-based partial masking (e.g. phone numbers and payment cards).
 * Preserves only `visibleLastDigits` trailing digits when strictly more digits are present;
 * otherwise redacts completely so the original value is never exposed.
 */
export function maskTrailingDigits(value: unknown, options: DigitMaskingOptions = {}): string {
  const visibleLastDigits = options.visibleLastDigits ?? 4;
  const maskingCharacter = options.maskingCharacter ?? DEFAULT_MASKING_CHARACTER;
  const replacement = options.replacement ?? DEFAULT_REDACTION_TEXT;

  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') {
    return replacement;
  }

  const digits = extractDigits(String(value));
  if (digits.length === 0 || digits.length <= visibleLastDigits) {
    return replacement;
  }

  if (visibleLastDigits <= 0) {
    return maskingCharacter.repeat(digits.length);
  }

  return `${maskingCharacter.repeat(digits.length - visibleLastDigits)}${digits.slice(-visibleLastDigits)}`;
}
