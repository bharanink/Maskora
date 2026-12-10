/**
 * Value-based detectors and custom pattern application.
 * Built-in pattern checks run in linear time without backtracking-prone regexes or unnecessary allocations.
 */

import { isIpv4Value, isIpv6Value } from '../detectors/ip-detector';
import { isFormattedCardLuhnValid } from '../utils/luhn';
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
const BASE64URL_SEGMENT_PATTERN = /^[A-Za-z0-9_-]+$/;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const IPV4_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const FORMATTED_PHONE_CHARS_PATTERN = /^[+()0-9.\s-]+$/;

// WeakMap keys pattern lifecycle to ResolvedMaskoraOptions lifetime; zero global secret value retention
const CUSTOM_REGEX_CACHE = new WeakMap<CompiledCustomPattern, RegExp>();

function fastTrim(value: string): string {
  const len = value.length;
  if (len === 0) {
    return value;
  }
  if (value.charCodeAt(0) > 32 && value.charCodeAt(len - 1) > 32) {
    return value;
  }
  return value.trim();
}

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

function isValidDomainPart(domain: string): boolean {
  const len = domain.length;
  if (len < 3 || len > 255) {
    return false;
  }

  let labelStart = 0;
  let labelCount = 0;

  for (let i = 0; i <= len; i += 1) {
    const atEnd = i === len;
    const code = atEnd ? 46 : domain.charCodeAt(i);

    if (code === 46) {
      // '.'
      const labelLen = i - labelStart;
      if (labelLen === 0 || labelLen > 63) {
        return false;
      }
      if (domain.charCodeAt(labelStart) === 45 || domain.charCodeAt(i - 1) === 45) {
        return false;
      }

      if (atEnd) {
        // Validate TLD: 2..63 ASCII letters
        if (labelCount < 1 || labelLen < 2 || labelLen > 63) {
          return false;
        }
        for (let j = labelStart; j < i; j += 1) {
          const c = domain.charCodeAt(j);
          const isLetter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
          if (!isLetter) {
            return false;
          }
        }
      }

      labelCount += 1;
      labelStart = i + 1;
    } else {
      const validChar =
        (code >= 97 && code <= 122) ||
        (code >= 65 && code <= 90) ||
        (code >= 48 && code <= 57) ||
        code === 45;
      if (!validChar) {
        return false;
      }
    }
  }

  return labelCount >= 2;
}

/**
 * Detects whether a string represents an email address.
 */
export function isEmailValue(value: string): boolean {
  if (value.length < 3 || !value.includes('@')) {
    return false;
  }

  const trimmed = fastTrim(value);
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

  return isValidDomainPart(domainPart);
}

/**
 * Detects typical three-part JWT-like token structures (`header.payload.signature`).
 * Note: This checks structural format only and does NOT validate signatures or claims.
 */
export function isJwtLikeToken(value: string): boolean {
  if (value.length < 14 || !value.includes('.')) {
    return false;
  }

  let candidate = fastTrim(value);
  if (candidate.length < 14) {
    return false;
  }

  if (
    candidate.length >= 21 &&
    (candidate.charCodeAt(0) === 66 || candidate.charCodeAt(0) === 98) &&
    candidate.slice(0, 7).toLowerCase() === 'bearer '
  ) {
    candidate = candidate.slice(7).trim();
  }

  const dot1 = candidate.indexOf('.');
  if (dot1 < 4) {
    return false;
  }

  // Both header and payload must start with base64url `'ey'` (`{` JSON prefix)
  if (!candidate.startsWith('ey') || !candidate.startsWith('ey', dot1 + 1)) {
    return false;
  }

  const dot2 = candidate.indexOf('.', dot1 + 1);
  if (dot2 === -1 || dot2 - dot1 - 1 < 4 || candidate.length - dot2 - 1 < 4) {
    return false;
  }

  if (candidate.includes('.', dot2 + 1)) {
    return false;
  }

  const header = candidate.slice(0, dot1);
  const payload = candidate.slice(dot1 + 1, dot2);
  const signature = candidate.slice(dot2 + 1);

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
  if (value.length < 7) {
    return false;
  }

  const trimmed = fastTrim(value);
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

  let digitCount = 0;
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      digitCount += 1;
      if (digitCount > 15) {
        return false;
      }
    }
  }

  return digitCount >= 7;
}

/**
 * Detects payment card numbers using formatting checks and Luhn checksum validation.
 */
export function isCreditCardValue(value: string): boolean {
  if (value.length < 13) {
    return false;
  }

  const trimmed = fastTrim(value);
  const len = trimmed.length;
  if (len < 13 || len > 30) {
    return false;
  }

  const firstCode = trimmed.charCodeAt(0);
  const lastCode = trimmed.charCodeAt(len - 1);
  if (firstCode < 48 || firstCode > 57 || lastCode < 48 || lastCode > 57) {
    return false;
  }

  // Validate allowed chars `[0-9 -]` and disallow consecutive separators without regex allocation
  for (let i = 1; i < len - 1; i += 1) {
    const curr = trimmed.charCodeAt(i);
    if (curr === 32 || curr === 45) {
      const prev = trimmed.charCodeAt(i - 1);
      if (prev === 32 || prev === 45) {
        return false;
      }
    } else if (curr < 48 || curr > 57) {
      return false;
    }
  }

  return isFormattedCardLuhnValid(trimmed);
}

function getCompiledPatternRegex(compiled: CompiledCustomPattern): RegExp {
  let regex = CUSTOM_REGEX_CACHE.get(compiled);
  if (regex === undefined) {
    regex = new RegExp(compiled.source, compiled.flags);
    CUSTOM_REGEX_CACHE.set(compiled, regex);
  }
  return regex;
}

/**
 * Checks in linear time whether a user-supplied `RegExp` avoids obvious catastrophic
 * backtracking constructs such as nested unbounded quantifiers (`(a+)+`, `(.*a){2,}`)
 * or consecutive unbounded dot wildcards (`.*.*`).
 */
export function isSafeCustomPattern(pattern: RegExp): boolean {
  const source = pattern.source;
  const len = source.length;
  const groupHasInnerQuantifier: boolean[] = [];
  let inCharClass = false;
  let lastClosedGroupHadQuantifier: boolean | null = null;
  let prevUnboundedWildcard = false;

  for (let i = 0; i < len; i += 1) {
    const ch = source[i];
    if (ch === '\\') {
      lastClosedGroupHadQuantifier = null;
      prevUnboundedWildcard = false;
      i += 1;
      continue;
    }

    if (inCharClass) {
      if (ch === ']') {
        inCharClass = false;
      }
      continue;
    }

    if (ch === '[') {
      inCharClass = true;
      lastClosedGroupHadQuantifier = null;
      prevUnboundedWildcard = false;
      continue;
    }

    if (ch === '(') {
      groupHasInnerQuantifier.push(false);
      lastClosedGroupHadQuantifier = null;
      prevUnboundedWildcard = false;
      continue;
    }

    if (ch === ')') {
      const hadInner = groupHasInnerQuantifier.pop() ?? false;
      lastClosedGroupHadQuantifier = hadInner;
      prevUnboundedWildcard = false;
      continue;
    }

    let isVariableQuantifier = ch === '+' || ch === '*';
    let quantifierEnd = i;

    if (ch === '{') {
      const closeBrace = source.indexOf('}', i + 1);
      if (closeBrace !== -1) {
        const body = source.slice(i + 1, closeBrace);
        const commaIdx = body.indexOf(',');
        if (commaIdx !== -1 && /^\d+,\d*$/.test(body)) {
          const minPart = body.slice(0, commaIdx);
          const maxPart = body.slice(commaIdx + 1);
          if (maxPart.length === 0 || Number(maxPart) > Number(minPart)) {
            isVariableQuantifier = true;
            quantifierEnd = closeBrace;
          }
        }
      }
    }

    if (isVariableQuantifier) {
      if (lastClosedGroupHadQuantifier === true) {
        return false;
      }

      if (i > 0 && source[i - 1] === '.') {
        if (prevUnboundedWildcard) {
          return false;
        }
        prevUnboundedWildcard = true;
      } else {
        prevUnboundedWildcard = false;
      }

      for (let g = 0; g < groupHasInnerQuantifier.length; g += 1) {
        groupHasInnerQuantifier[g] = true;
      }
      lastClosedGroupHadQuantifier = null;
      i = quantifierEnd;
      continue;
    }

    if (ch === '?' || ch === '^' || ch === '$') {
      lastClosedGroupHadQuantifier = null;
      continue;
    }

    if (ch !== '.') {
      prevUnboundedWildcard = false;
    }
    lastClosedGroupHadQuantifier = null;
  }

  return true;
}

/**
 * Applies a single compiled custom pattern safely without mutating caller `RegExp` state.
 * Uses a private instance-scoped `RegExp` clone with `lastIndex` reset in `finally`.
 */
function applySingleCustomPattern(input: string, compiled: CompiledCustomPattern): string {
  const regex = getCompiledPatternRegex(compiled);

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

  try {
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
  } finally {
    regex.lastIndex = 0;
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
  if (typeof value !== 'string' || value.length < 3) {
    return null;
  }

  if (detectors.jwt && value.length >= 14 && value.includes('.') && isJwtLikeToken(value)) {
    return 'token';
  }

  if (detectors.email && value.includes('@') && isEmailValue(value)) {
    return 'email';
  }

  if (detectors.creditCard && value.length >= 13 && isCreditCardValue(value)) {
    return 'creditCard';
  }

  if (detectors.phone && value.length >= 7 && isPhoneValue(value)) {
    return 'phone';
  }

  if (detectors.ipv6 && value.includes(':') && isIpv6Value(value)) {
    return 'ip';
  }

  if (detectors.ipv4 && value.length >= 7 && value.includes('.') && isIpv4Value(value)) {
    return 'ip';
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
