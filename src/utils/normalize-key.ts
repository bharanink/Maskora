/**
 * Key normalization helpers for field-name matching across naming conventions.
 * Splits camelCase, PascalCase, acronyms, snake_case, kebab-case, and whitespace
 * without backtracking-prone regular expressions.
 */

const NON_ALPHANUMERIC_BOUNDARY = /[^A-Za-z0-9]+/;

function isUpperAscii(code: number): boolean {
  return code >= 65 && code <= 90;
}

function isLowerAscii(code: number): boolean {
  return code >= 97 && code <= 122;
}

function isDigitAscii(code: number): boolean {
  return code >= 48 && code <= 57;
}

function splitCamelTokens(segment: string): string[] {
  if (segment.length === 0) {
    return [];
  }

  const tokens: string[] = [];
  let start = 0;

  for (let i = 1; i < segment.length; i += 1) {
    const prev = segment.charCodeAt(i - 1);
    const curr = segment.charCodeAt(i);
    const next = i + 1 < segment.length ? segment.charCodeAt(i + 1) : -1;

    const lowerOrDigitToUpper = (isLowerAscii(prev) || isDigitAscii(prev)) && isUpperAscii(curr);
    const acronymToWord = isUpperAscii(prev) && isUpperAscii(curr) && isLowerAscii(next);

    if (lowerOrDigitToUpper || acronymToWord) {
      tokens.push(segment.slice(start, i).toLowerCase());
      start = i;
    }
  }

  tokens.push(segment.slice(start).toLowerCase());
  return tokens;
}

/**
 * Splits a property key into lowercase word tokens.
 */
export function tokenizeKey(key: string): string[] {
  const trimmed = key.trim();
  if (trimmed.length === 0) {
    return [];
  }

  const rawSegments = trimmed.split(NON_ALPHANUMERIC_BOUNDARY);
  const tokens: string[] = [];

  for (const segment of rawSegments) {
    if (segment.length > 0) {
      tokens.push(...splitCamelTokens(segment));
    }
  }

  return tokens;
}

/**
 * Normalizes a property key into lowercase snake_case tokens (e.g. `accessToken` -> `access_token`).
 */
export function normalizeKey(key: string): string {
  return tokenizeKey(key).join('_');
}
