/**
 * Luhn checksum validation and digit extraction helpers for payment card numbers.
 */

const DIGITS_ONLY = /^\d+$/;

function isValidLuhnFromCharCodes(input: string): boolean {
  let digitCount = 0;
  let sum = 0;
  let shouldDouble = false;
  let firstDigit = -1;
  let allSame = true;

  for (let i = input.length - 1; i >= 0; i -= 1) {
    const code = input.charCodeAt(i);
    if (code === 32 || code === 45) {
      continue;
    }
    if (code < 48 || code > 57) {
      return false;
    }

    let digit = code - 48;
    if (firstDigit === -1) {
      firstDigit = digit;
    } else if (digit !== firstDigit) {
      allSame = false;
    }

    digitCount += 1;
    if (digitCount > 19) {
      return false;
    }

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return digitCount >= 13 && !allSame && sum % 10 === 0;
}

/**
 * Checks whether a formatted card candidate passes length, non-uniformity, and Luhn checks
 * without allocating intermediate digit strings.
 */
export function isFormattedCardLuhnValid(formattedCandidate: string): boolean {
  return isValidLuhnFromCharCodes(formattedCandidate);
}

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
 * Returns the original string directly when every character is already an ASCII digit.
 */
export function extractDigits(input: string): string {
  const len = input.length;
  if (len === 0) {
    return '';
  }

  let allDigits = true;
  for (let i = 0; i < len; i += 1) {
    const code = input.charCodeAt(i);
    if (code < 48 || code > 57) {
      allDigits = false;
      break;
    }
  }

  if (allDigits) {
    return input;
  }

  let result = '';
  for (let i = 0; i < len; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      result += input[i] ?? '';
    }
  }
  return result;
}
