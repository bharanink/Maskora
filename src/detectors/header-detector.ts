/**
 * HTTP header sensitivity detection using normalized header names.
 */

import { matchCustomSensitiveKey, matchSensitiveKey, type SensitiveCategory } from '../core/rules';

/**
 * Resolves the sensitive category of an HTTP header name without naive substring matching.
 * Supports arbitrary casing (`Authorization`, `authorization`, `X-API-Key`, `Set-Cookie`, etc.).
 */
export function detectHeaderCategory(
  headerName: string,
  customSensitiveKeys?: ReadonlySet<string>,
): SensitiveCategory | 'custom' | null {
  if (customSensitiveKeys && matchCustomSensitiveKey(headerName, customSensitiveKeys)) {
    return 'custom';
  }
  return matchSensitiveKey(headerName);
}

/**
 * Returns true if the header name is classified as sensitive by custom keys or built-in rules.
 */
export function isSensitiveHeader(
  headerName: string,
  customSensitiveKeys?: ReadonlySet<string>,
): boolean {
  return detectHeaderCategory(headerName, customSensitiveKeys) !== null;
}

/**
 * Checks whether a runtime value is a Web/Fetch `Headers` instance without triggering getters.
 */
export function isHeadersInstance(value: unknown): value is Headers {
  return typeof Headers !== 'undefined' && value instanceof Headers;
}
