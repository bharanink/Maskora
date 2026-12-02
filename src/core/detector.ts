/**
 * Value-based detectors and custom pattern application.
 * Built-in pattern checks run in linear time without backtracking-prone regexes.
 */

import { extractDigits, isValidLuhn } from '../utils/luhn';
import {
  DEFAULT_DETECTOR_SETTINGS,
  type CompiledCustomPattern,
  type ResolvedDetectorSettings,
} from './config';
import { matchSensitiveKey, type SensitiveCategory } from './rules';

export interface DetectionFinding {
  readonly ruleId: string;
  readonly fieldPath: readonly string[];
}

export interface Detector {
  inspect(input: unknown): readonly DetectionFinding[];
}

const LOCAL_PART_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL_PATTERN = /^[A-Za-z0-9-]+$/;
const TLD_PATTERN = /^[A-Za-z]{2,63}$/;
const BASE64URL_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const IPV4_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const CARD_CANDIDATE_PATTERN = /^[0-9][0-9 -]{11,28}[0-9]$/;
const FORMATTED_PHONE_CHARS_PATTERN = /^[+()0-9.\s-]+$/;

function isBase64UrlJsonObject(segment: string): boolean {
  if (segment.startsWith('eyJ')) {
    return true;
  }

  if (!segment.startsWith('ey')) {
    return false;
  }

  try {
    const decoded = Buffer.from(segment, 'base64url').toString('utf8').trimStart();
    return decoded.startsWith('{');
  } catch {
    return false;
  }
}

/**
 * Detects whether a string represents an email address.
 */
export function isEmailValue(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length < 3 || trimmed.length > 320) {
    return false;
  }

  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex !== trimmed.lastIndexOf('@')) {
    return false;
  }

  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);

  if (
    localPart.length > 64 ||
    domainPart.length < 3 ||
    domainPart.length > 255 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !LOCAL_PART_PATTERN.test(localPart)
  ) {
    return false;
  }

  const labels = domainPart.split('.');
  if (labels.length < 2) {
    return false;
  }

  const tld = labels[labels.length - 1] ?? '';
  if (!TLD_PATTERN.test(tld)) {
    return false;
  }

  for (const label of labels) {
    if (
      label.length === 0 ||
      label.length > 63 ||
      label.startsWith('-') ||
      label.endsWith('-') ||
      !DOMAIN_LABEL_PATTERN.test(label)
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Detects typical three-part JWT-like token structures (`header.payload.signature`).
 * Note: This checks structural format only and does NOT validate signatures or claims.
 */
export function isJwtLikeToken(value: string): boolean {
  let candidate = value.trim();
  if (candidate.length === 0) {
    return false;
  }

  if (candidate.slice(0, 7).toLowerCase() === 'bearer ') {
    candidate = candidate.slice(7).trim();
  }

  const parts = candidate.split('.');
  if (parts.length !== 3) {
    return false;
  }

  const [header = '', payload = '', signature = ''] = parts;
  if (header.length < 4 || payload.length < 4 || signature.length < 4) {
    return false;
  }

  if (
    !BASE64URL_SEGMENT_PATTERN.test(header) ||
    !BASE64URL_SEGMENT_PATTERN.test(payload) ||
    !BASE64URL_SEGMENT_PATTERN.test(signature)
  ) {
    return false;
  }

  return isBase64UrlJsonObject(header) && isBase64UrlJsonObject(payload);
}

/**
 * Detects formatted phone number strings (e.g. `+1-555-123-4567`, `(555) 123-4567`, `+91 98765 43210`).
 * Bare unformatted numeric strings without phone key context are intentionally ignored
 * to avoid classifying arbitrary numbers, timestamps, or identifiers as phone numbers.
 */
export function isPhoneValue(value: string): boolean {
  const trimmed = value.trim();
  if (
    trimmed.length < 7 ||
    trimmed.length > 25 ||
    !FORMATTED_PHONE_CHARS_PATTERN.test(trimmed) ||
    ISO_DATE_PATTERN.test(trimmed) ||
    IPV4_PATTERN.test(trimmed)
  ) {
    return false;
  }

  const hasPhoneFormatting =
    trimmed.startsWith('+') ||
    trimmed.includes('(') ||
    trimmed.includes(')') ||
    trimmed.includes('-') ||
    trimmed.includes(' ');

  if (!hasPhoneFormatting) {
    return false;
  }

  // Reject negative numbers such as `-1234567890`
  if (trimmed.startsWith('-') && !trimmed.slice(1).includes('-') && !trimmed.includes(' ')) {
    return false;
  }

  const digits = extractDigits(trimmed);
  return digits.length >= 7 && digits.length <= 15;
}

/**
 * Detects payment card numbers using formatting checks and Luhn checksum validation.
 */
export function isCreditCardValue(value: string): boolean {
  const trimmed = value.trim();
  if (!CARD_CANDIDATE_PATTERN.test(trimmed)) {
    return false;
  }

  // Disallow consecutive separators like `--` or `  `
  for (let i = 1; i < trimmed.length; i += 1) {
    const prev = trimmed[i - 1];
    const curr = trimmed[i];
    if ((prev === ' ' || prev === '-') && (curr === ' ' || curr === '-')) {
      return false;
    }
  }

  const digits = extractDigits(trimmed);
  return isValidLuhn(digits);
}

/**
 * Applies a single compiled custom pattern safely without mutating caller `RegExp` state.
 * Handles global, sticky, and non-global patterns and safely skips zero-length matches.
 */
function applySingleCustomPattern(input: string, compiled: CompiledCustomPattern): string {
  const regex = new RegExp(compiled.source, compiled.flags);

  if (!regex.global && !regex.sticky) {
    const match = regex.exec(input);
    if (match === null || match[0].length === 0) {
      return input;
    }
    return `${input.slice(0, match.index)}${compiled.replacement}${input.slice(match.index + match[0].length)}`;
  }

  let output = '';
  let cursor = 0;
  let changed = false;
  let iterations = 0;
  const maxIterations = input.length + 1;
  regex.lastIndex = 0;

  while (iterations < maxIterations) {
    iterations += 1;
    const match = regex.exec(input);
    if (match === null) {
      break;
    }

    if (match[0].length === 0) {
      if (!regex.global || regex.lastIndex >= input.length) {
        break;
      }
      const codePoint = input.codePointAt(regex.lastIndex) ?? 0;
      regex.lastIndex += regex.unicode && codePoint > 0xffff ? 2 : 1;
      continue;
    }

    output += input.slice(cursor, match.index) + compiled.replacement;
    cursor = match.index + match[0].length;
    changed = true;

    if (!regex.global) {
      break;
    }
  }

  if (!changed) {
    return input;
  }

  return `${output}${input.slice(cursor)}`;
}

/**
 * Applies registered custom detection patterns sequentially to a string value.
 */
export function applyCustomPatterns(
  input: string,
  patterns: readonly CompiledCustomPattern[],
): string {
  let current = input;
  for (const pattern of patterns) {
    current = applySingleCustomPattern(current, pattern);
  }
  return current;
}

/**
 * Detects whether a primitive value matches an enabled built-in sensitive value pattern.
 */
export function detectSensitiveValue(
  value: unknown,
  detectors: ResolvedDetectorSettings = DEFAULT_DETECTOR_SETTINGS,
): SensitiveCategory | null {
  if (typeof value !== 'string') {
    return null;
  }

  if (detectors.jwt && isJwtLikeToken(value)) {
    return 'token';
  }

  if (detectors.email && isEmailValue(value)) {
    return 'email';
  }

  if (detectors.creditCard && isCreditCardValue(value)) {
    return 'creditCard';
  }

  if (detectors.phone && isPhoneValue(value)) {
    return 'phone';
  }

  return null;
}

/**
 * Detects whether a field key or its value is sensitive, giving priority to key-based detection.
 */
export function detectSensitiveField(
  key: string | undefined,
  value: unknown,
  detectors: ResolvedDetectorSettings = DEFAULT_DETECTOR_SETTINGS,
): SensitiveCategory | null {
  if (key !== undefined) {
    const keyCategory = matchSensitiveKey(key);
    if (keyCategory !== null) {
      return keyCategory;
    }
  }

  return detectSensitiveValue(value, detectors);
}
