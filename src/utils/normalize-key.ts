/**
 * Key normalization helpers for field-name matching across naming conventions.
 * Splits camelCase, PascalCase, acronyms, snake_case, kebab-case, and whitespace
 * using single-pass ASCII character scans without backtracking-prone regexes.
 */

const BUILTIN_NORMALIZED_KEY_CACHE = new Map<string, string>();
const MAX_NORMALIZE_CACHE_SIZE = 1024;
const MAX_CACHED_KEY_LENGTH = 64;

function isUpperAscii(code: number): boolean {
  return code >= 65 && code <= 90;
}

function isLowerAscii(code: number): boolean {
  return code >= 97 && code <= 122;
}

function isDigitAscii(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isAlnumAscii(code: number): boolean {
  return isLowerAscii(code) || isUpperAscii(code) || isDigitAscii(code);
}

/**
 * Checks in a single linear pass whether `key` is already canonical lowercase `snake_case`
 * (`[a-z0-9_]+` with no leading, trailing, or consecutive underscores).
 */
function isAlreadyCanonicalSnakeCase(key: string): boolean {
  const len = key.length;
  if (len === 0) {
    return false;
  }

  let prevUnderscore = true;
  for (let i = 0; i < len; i += 1) {
    const code = key.charCodeAt(i);
    if (code === 95) {
      if (prevUnderscore || i === len - 1) {
        return false;
      }
      prevUnderscore = true;
    } else if ((code >= 97 && code <= 122) || (code >= 48 && code <= 57)) {
      prevUnderscore = false;
    } else {
      return false;
    }
  }

  return true;
}

function pushCamelTokensFromSlice(
  key: string,
  segStart: number,
  segEnd: number,
  out: string[],
): void {
  let start = segStart;

  for (let i = segStart + 1; i < segEnd; i += 1) {
    const prev = key.charCodeAt(i - 1);
    const curr = key.charCodeAt(i);
    const next = i + 1 < segEnd ? key.charCodeAt(i + 1) : -1;

    const lowerOrDigitToUpper = (isLowerAscii(prev) || isDigitAscii(prev)) && isUpperAscii(curr);
    const acronymToWord = isUpperAscii(prev) && isUpperAscii(curr) && isLowerAscii(next);

    if (lowerOrDigitToUpper || acronymToWord) {
      out.push(key.slice(start, i).toLowerCase());
      start = i;
    }
  }

  out.push(key.slice(start, segEnd).toLowerCase());
}

/**
 * Splits a property key into lowercase word tokens.
 */
export function tokenizeKey(key: string): string[] {
  const len = key.length;
  if (len === 0) {
    return [];
  }

  const tokens: string[] = [];
  let segStart = -1;

  for (let i = 0; i < len; i += 1) {
    const code = key.charCodeAt(i);
    if (isAlnumAscii(code)) {
      if (segStart === -1) {
        segStart = i;
      }
    } else if (segStart !== -1) {
      pushCamelTokensFromSlice(key, segStart, i, tokens);
      segStart = -1;
    }
  }

  if (segStart !== -1) {
    pushCamelTokensFromSlice(key, segStart, len, tokens);
  }

  return tokens;
}

/**
 * Normalizes a property key into lowercase snake_case tokens (e.g. `accessToken` -> `access_token`).
 * Uses a fast ASCII canonical check and a bounded cache for short property names.
 */
export function normalizeKey(key: string): string {
  if (key.length === 0) {
    return '';
  }

  if (isAlreadyCanonicalSnakeCase(key)) {
    return key;
  }

  if (key.length <= MAX_CACHED_KEY_LENGTH) {
    const cached = BUILTIN_NORMALIZED_KEY_CACHE.get(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const normalized = tokenizeKey(key).join('_');

  if (key.length <= MAX_CACHED_KEY_LENGTH) {
    if (BUILTIN_NORMALIZED_KEY_CACHE.size >= MAX_NORMALIZE_CACHE_SIZE) {
      const oldestKey = BUILTIN_NORMALIZED_KEY_CACHE.keys().next().value;
      if (oldestKey !== undefined) {
        BUILTIN_NORMALIZED_KEY_CACHE.delete(oldestKey);
      }
    }
    BUILTIN_NORMALIZED_KEY_CACHE.set(key, normalized);
  }

  return normalized;
}
