/**
 * Serialized JSON string detection and sanitization.
 * Only attempts JSON parsing on object/array-shaped strings and protects against prototype pollution.
 */

import { type ResolvedMaskoraOptions } from '../core/config';

const MAX_JSON_PARSE_LENGTH = 256_000;

export type TraverseCallback = (value: unknown, options: ResolvedMaskoraOptions) => unknown;

function findTrimmedBounds(input: string): { start: number; end: number } | null {
  let start = 0;
  let end = input.length - 1;

  while (start <= end && input.charCodeAt(start) <= 32) {
    start += 1;
  }
  while (end >= start && input.charCodeAt(end) <= 32) {
    end -= 1;
  }

  if (start > end) {
    return null;
  }

  return { start, end };
}

/**
 * Checks whether a string has the shape of a serialized JSON object or array
 * before attempting `JSON.parse`, without allocating a trimmed string copy on misses.
 */
export function looksLikeSerializedJson(input: string, maxLength = MAX_JSON_PARSE_LENGTH): boolean {
  if (input.length < 2) {
    return false;
  }

  const firstCode = input.charCodeAt(0);
  const lastCode = input.charCodeAt(input.length - 1);

  // Fast path when there is no leading/trailing ASCII whitespace
  if (firstCode > 32 && lastCode > 32) {
    if (input.length > maxLength) {
      return false;
    }
    const isObject = firstCode === 123 && lastCode === 125; // { ... }
    const isArray = firstCode === 91 && lastCode === 93; // [ ... ]
    if (!isObject && !isArray) {
      return false;
    }
    return input.includes('"');
  }

  const bounds = findTrimmedBounds(input);
  if (bounds === null) {
    return false;
  }

  const trimmedLen = bounds.end - bounds.start + 1;
  if (trimmedLen < 2 || trimmedLen > maxLength) {
    return false;
  }

  const startCode = input.charCodeAt(bounds.start);
  const endCode = input.charCodeAt(bounds.end);
  const isObject = startCode === 123 && endCode === 125;
  const isArray = startCode === 91 && endCode === 93;
  if (!isObject && !isArray) {
    return false;
  }

  // Require at least one JSON string quote so placeholders like `[REDACTED]` bail out in O(n)
  const quoteIdx = input.indexOf('"', bounds.start);
  return quoteIdx !== -1 && quoteIdx < bounds.end;
}

/**
 * Attempts to parse and sanitize a serialized JSON string.
 * Returns `null` if JSON parsing fails or the string does not represent a JSON object/array.
 */
export function maskJsonString(
  input: string,
  options: ResolvedMaskoraOptions,
  traverseFn: TraverseCallback,
): string | null {
  if (!options.detectors.jsonString) {
    return null;
  }

  const maxLength = Math.min(options.maxInputLength, MAX_JSON_PARSE_LENGTH);
  if (!looksLikeSerializedJson(input, maxLength)) {
    return null;
  }

  let parsed: unknown;
  try {
    const trimmed =
      input.charCodeAt(0) <= 32 || input.charCodeAt(input.length - 1) <= 32 ? input.trim() : input;
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }

  const masked = traverseFn(parsed, options);
  try {
    const serialized = JSON.stringify(masked);
    return typeof serialized === 'string' ? serialized : null;
  } catch {
    return null;
  }
}
