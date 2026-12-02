/**
 * URL and query parameter detection and masking.
 * Supports absolute and relative URLs, URL-encoded values, and repeated parameters
 * without throwing on malformed inputs.
 */

import { type ResolvedMaskoraOptions } from '../core/config';
import {
  detectSensitiveValue,
  isCreditCardValue,
  isEmailValue,
  isJwtLikeToken,
  isPhoneValue,
} from '../core/detector';
import {
  applyCategoryMask,
  executeCustomStrategy,
  matchCustomSensitiveKey,
  matchCustomStrategy,
  matchSensitiveKey,
} from '../core/rules';
import { normalizeKey } from '../utils/normalize-key';
import { isApiKeyValue } from './api-key-detector';

const URL_EXTRA_SENSITIVE_KEYS = new Set(['auth', 'sid', 'session', 'session_id']);
const URL_SCHEMES = new Set(['http', 'https', 'ws', 'wss', 'ftp', 'ftps']);
const ABSOLUTE_URL_IN_TEXT = /\b(?:https?|wss?|ftps?):\/\/[^\s<>"']+/gi;
const RELATIVE_URL_IN_TEXT =
  /(?:^|[\s("'])((?:\/|\.\.?\/)[^\s?#<>"']*\?[^\s<>"']*|\?[^\s=<>"']+=[^\s<>"']*)/g;
const TRAILING_PUNCTUATION = new Set(['.', ',', ';', ')', ']', '}', '"', "'", '!']);

function safeDecodeURIComponent(value: string): string {
  if (!value.includes('%') && !value.includes('+')) {
    return value;
  }
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '));
  } catch {
    return value;
  }
}

function maskQueryParamValue(
  decodedKey: string,
  decodedValue: string,
  options: ResolvedMaskoraOptions,
): string | null {
  if (decodedValue.length === 0) {
    return null;
  }

  const customStrategy = matchCustomStrategy(decodedKey, options.customStrategies);
  if (customStrategy !== null) {
    return executeCustomStrategy(
      customStrategy,
      decodedValue,
      options.strategies.generic.replacement,
    );
  }

  if (matchCustomSensitiveKey(decodedKey, options.sensitiveKeys)) {
    return options.strategies.generic.replacement;
  }

  const keyCategory = matchSensitiveKey(decodedKey);
  if (keyCategory !== null) {
    return String(applyCategoryMask(keyCategory, decodedValue, options));
  }

  const normalized = normalizeKey(decodedKey);
  if (URL_EXTRA_SENSITIVE_KEYS.has(normalized)) {
    return options.strategies.token.replacement;
  }

  // Value-based checks when the parameter name itself is non-sensitive (e.g. `?q=john@gmail.com`)
  const detectedCategory = detectSensitiveValue(decodedValue, options.detectors);
  if (detectedCategory !== null) {
    return String(applyCategoryMask(detectedCategory, decodedValue, options));
  }

  if (options.detectors.apiKey && isApiKeyValue(decodedValue)) {
    return options.strategies.token.replacement;
  }

  return null;
}

/**
 * Masks sensitive query parameters inside a query string (without leading `?`),
 * preserving repeated parameters and harmless parameter encoding.
 */
export function maskQueryString(query: string, options: ResolvedMaskoraOptions): string {
  if (query.length === 0) {
    return query;
  }

  const pairs = query.split('&');
  const maskedPairs: string[] = [];

  for (const pair of pairs) {
    if (pair.length === 0) {
      maskedPairs.push(pair);
      continue;
    }

    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) {
      maskedPairs.push(pair);
      continue;
    }

    const rawKey = pair.slice(0, eqIdx);
    const rawValue = pair.slice(eqIdx + 1);
    const decodedKey = safeDecodeURIComponent(rawKey);
    const decodedValue = safeDecodeURIComponent(rawValue);

    const maskedValue = maskQueryParamValue(decodedKey, decodedValue, options);
    maskedPairs.push(maskedValue !== null ? `${rawKey}=${maskedValue}` : pair);
  }

  return maskedPairs.join('&');
}

function maskUrlAuthorityPassword(basePart: string, options: ResolvedMaskoraOptions): string {
  const schemeEnd = basePart.indexOf('://');
  if (schemeEnd <= 0) {
    return basePart;
  }

  const scheme = basePart.slice(0, schemeEnd).toLowerCase();
  if (!URL_SCHEMES.has(scheme)) {
    return basePart;
  }

  const rest = basePart.slice(schemeEnd + 3);
  const slashIdx = rest.indexOf('/');
  const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
  const pathPart = slashIdx === -1 ? '' : rest.slice(slashIdx);

  const atIdx = authority.lastIndexOf('@');
  if (atIdx === -1) {
    return basePart;
  }

  const userInfo = authority.slice(0, atIdx);
  const hostPart = authority.slice(atIdx + 1);
  const colonIdx = userInfo.indexOf(':');
  if (colonIdx === -1 || hostPart.length === 0) {
    return basePart;
  }

  const username = userInfo.slice(0, colonIdx);
  const password = userInfo.slice(colonIdx + 1);
  if (password.length === 0) {
    return basePart;
  }

  return `${basePart.slice(0, schemeEnd + 3)}${username}:${options.strategies.password.replacement}@${hostPart}${pathPart}`;
}

/**
 * Checks whether a standalone string is a URL candidate (absolute HTTP/WS/FTP or relative with query).
 */
export function isUrlCandidate(input: string): boolean {
  const trimmed = input.trim();
  if (trimmed.length < 4 || /\s/.test(trimmed)) {
    return false;
  }

  const schemeEnd = trimmed.indexOf('://');
  if (schemeEnd > 0) {
    const scheme = trimmed.slice(0, schemeEnd).toLowerCase();
    return URL_SCHEMES.has(scheme);
  }

  if (
    (trimmed.startsWith('/') ||
      trimmed.startsWith('./') ||
      trimmed.startsWith('../') ||
      trimmed.startsWith('?')) &&
    trimmed.includes('?') &&
    trimmed.includes('=')
  ) {
    return true;
  }

  return false;
}

/**
 * Masks sensitive query parameters and embedded authority passwords in an absolute or relative URL.
 * Never throws on malformed URLs.
 */
export function maskUrlString(input: string, options: ResolvedMaskoraOptions): string {
  const hashIdx = input.indexOf('#');
  const beforeFragment = hashIdx === -1 ? input : input.slice(0, hashIdx);
  const fragment = hashIdx === -1 ? '' : input.slice(hashIdx);

  const queryIdx = beforeFragment.indexOf('?');
  if (queryIdx === -1) {
    const maskedBase = maskUrlAuthorityPassword(beforeFragment, options);
    // Still sanitize fragment if it carries `key=value` params
    if (fragment.includes('=')) {
      return `${maskedBase}#${maskQueryString(fragment.slice(1), options)}`;
    }
    return `${maskedBase}${fragment}`;
  }

  const basePart = maskUrlAuthorityPassword(beforeFragment.slice(0, queryIdx), options);
  const queryPart = beforeFragment.slice(queryIdx + 1);
  const maskedQuery = maskQueryString(queryPart, options);
  const maskedFragment =
    fragment.length > 1 && fragment.includes('=')
      ? `#${maskQueryString(fragment.slice(1), options)}`
      : fragment;

  return `${basePart}?${maskedQuery}${maskedFragment}`;
}

function splitTrailingPunctuation(token: string): { core: string; suffix: string } {
  let end = token.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(token[end - 1] ?? '')) {
    end -= 1;
  }
  return {
    core: token.slice(0, end),
    suffix: token.slice(end),
  };
}

/**
 * Detects and masks sensitive URLs and query parameters embedded within arbitrary text.
 */
export function maskUrlsInText(input: string, options: ResolvedMaskoraOptions): string {
  if (!input.includes('://') && !input.includes('?')) {
    return input;
  }

  let result = input.replace(ABSOLUTE_URL_IN_TEXT, (match) => {
    const { core, suffix } = splitTrailingPunctuation(match);
    if (!isUrlCandidate(core)) {
      return match;
    }
    return `${maskUrlString(core, options)}${suffix}`;
  });

  if (result.includes('?')) {
    result = result.replace(RELATIVE_URL_IN_TEXT, (fullMatch, relativeUrl: string) => {
      const leadLength = fullMatch.length - relativeUrl.length;
      const lead = fullMatch.slice(0, leadLength);
      const { core, suffix } = splitTrailingPunctuation(relativeUrl);
      if (!core.includes('=')) {
        return fullMatch;
      }
      return `${lead}${maskUrlString(core, options)}${suffix}`;
    });
  }

  return result;
}

/**
 * Helper to verify whether a candidate string is an already-masked token/value
 * that should not be redundantly re-processed.
 */
export function isStandaloneSensitiveValue(
  value: string,
  options: ResolvedMaskoraOptions,
): boolean {
  return (
    (options.detectors.jwt && isJwtLikeToken(value)) ||
    (options.detectors.email && isEmailValue(value)) ||
    (options.detectors.creditCard && isCreditCardValue(value)) ||
    (options.detectors.phone && isPhoneValue(value))
  );
}
