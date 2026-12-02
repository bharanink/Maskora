/**
 * Serialized JSON string detection and sanitization.
 * Only attempts JSON parsing on object/array-shaped strings and protects against prototype pollution.
 */

import { type ResolvedMaskoraOptions } from '../core/config';

const MAX_JSON_PARSE_LENGTH = 256_000;

export type TraverseCallback = (value: unknown, options: ResolvedMaskoraOptions) => unknown;

/**
 * Checks whether a string has the shape of a serialized JSON object or array
 * before attempting `JSON.parse`.
 */
export function looksLikeSerializedJson(input: string, maxLength = MAX_JSON_PARSE_LENGTH): boolean {
  const trimmed = input.trim();
  if (trimmed.length < 2 || trimmed.length > maxLength) {
    return false;
  }

  const isObject = trimmed.startsWith('{') && trimmed.endsWith('}');
  const isArray = trimmed.startsWith('[') && trimmed.endsWith(']');
  if (!isObject && !isArray) {
    return false;
  }

  // Require at least one JSON string quote so placeholders like `[REDACTED]` bail out in O(n)
  return trimmed.includes('"');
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
    parsed = JSON.parse(input.trim());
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
