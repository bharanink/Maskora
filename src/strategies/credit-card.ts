import { maskTrailingDigits } from './generic';

/**
 * Masks payment card numbers while keeping the last 4 digits
 * (e.g. `4111111111111111` -> `************1111`).
 */
export function maskCreditCard(value: unknown): string {
  return maskTrailingDigits(value);
}
