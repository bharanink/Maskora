import { maskTrailingDigits, type DigitMaskingOptions } from './generic';

/**
 * Masks payment card numbers while keeping trailing digits configured by `visibleLastDigits`
 * (default 4, e.g. `4111111111111111` -> `************1111`).
 */
export function maskCreditCard(value: unknown, options: DigitMaskingOptions = {}): string {
  return maskTrailingDigits(value, options);
}
