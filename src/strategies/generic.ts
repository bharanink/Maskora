import { DEFAULT_REDACTION_TEXT } from '../core/config';
import { extractDigits } from '../utils/luhn';

/**
 * Masks generic sensitive values with a fixed redaction token.
 * Never returns the original input value.
 */
export function maskGeneric(_value: unknown, replacement = DEFAULT_REDACTION_TEXT): string {
  return replacement;
}

/**
 * Shared helper for digit-based partial masking (e.g. phone numbers and payment cards).
 * Preserves only the last 4 digits when at least 5 digits are present; otherwise redacts completely.
 */
export function maskTrailingDigits(value: unknown, replacement = DEFAULT_REDACTION_TEXT): string {
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'bigint') {
    return replacement;
  }

  const digits = extractDigits(String(value));
  if (digits.length <= 4) {
    return replacement;
  }

  return `${'*'.repeat(digits.length - 4)}${digits.slice(-4)}`;
}
