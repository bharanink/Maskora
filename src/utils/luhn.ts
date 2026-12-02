/**
 * Luhn checksum validation for payment card numbers.
 */

const DIGITS_ONLY = /^\d+$/;

/**
 * Checks whether a digit-only string is non-uniform (not all identical digits).
 */
function hasVariedDigits(digits: string): boolean {
  const first = digits[0];
  for (let i = 1; i < digits.length; i += 1) {
    if (digits[i] !== first) {
      return true;
    }
  }
  return false;
}

/**
 * Validates a digit-only string using the Luhn mod-10 algorithm.
 * Rejects strings shorter than 13 or longer than 19 digits, as well as uniform sequences
 * such as all zeros.
 */
export function isValidLuhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19 || !DIGITS_ONLY.test(digits)) {
    return false;
  }

  if (!hasVariedDigits(digits)) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = digits.charCodeAt(i) - 48;

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * Extracts ASCII digit characters from a string in linear time.
 */
export function extractDigits(input: string): string {
  let result = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      result += input[i] ?? '';
    }
  }
  return result;
}
