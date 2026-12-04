import { maskTrailingDigits, type DigitMaskingOptions } from './generic';

/**
 * Masks phone numbers while keeping trailing digits configured by `visibleLastDigits`
 * (default 4, e.g. `9876543210` -> `******3210`).
 * Short or non-numeric inputs are fully redacted.
 */
export function maskPhone(value: unknown, options: DigitMaskingOptions = {}): string {
  return maskTrailingDigits(value, options);
}
