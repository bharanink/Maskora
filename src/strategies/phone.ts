import { maskTrailingDigits } from './generic';

/**
 * Masks phone numbers while keeping the last 4 digits (e.g. `9876543210` -> `******3210`).
 * Short or non-numeric inputs are fully redacted.
 */
export function maskPhone(value: unknown): string {
  return maskTrailingDigits(value);
}
