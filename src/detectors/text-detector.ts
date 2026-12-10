/**
 * Advanced text masking engine supporting multi-secret sentences, key-value pairs,
 * URLs, database connection strings, API keys, PEM private keys, JWTs, emails,
 * credit cards, and contextual phone numbers.
 */

import { type ResolvedMaskoraOptions } from '../core/config';
import {
  applyCustomPatterns,
  detectSensitiveValue,
  isCreditCardValue,
  isEmailValue,
  isJwtLikeToken,
  isPhoneValue,
} from '../core/detector';
import {
  applyCategoryMask,
  executeCustomStrategy,
  matchCustomStrategy,
  matchSensitiveKey,
  resolveKeyRules,
  type SensitiveCategory,
} from '../core/rules';
import { isApiKeyValue, maskApiKeysInText, maskPrivateKeyBlocks } from './api-key-detector';
import { maskConnectionString, maskConnectionStringsInText } from './connection-string-detector';
import { maskIpAddressesInText } from './ip-detector';
import { maskJsonString, type TraverseCallback } from './json-string-detector';
import { isUrlCandidate, maskUrlString, maskUrlsInText } from './url-detector';

const EXPLICIT_KV_PATTERN =
  /\b([A-Za-z_][A-Za-z0-9_.-]{1,63})\s*(:=|=|:)\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|(Bearer\s+[A-Za-z0-9._~+/-]{6,}={0,2}|[^\s,;"')}]+))/gi;

const PHRASE_KV_PATTERN =
  /\b(access\s+token|refresh\s+token|auth\s+token|client\s+secret|app\s+secret|api\s+key|password|passwd|pwd|token|secret|passphrase)\s+(?:(?:is|as)\s+)?(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s,;"')}]+))/gi;

const CONTEXTUAL_PHONE_PATTERN =
  /\b(phone|mobile|telephone|tel|contact|call)(?:\s*(?:number|no\.?|is|:|=))*\s+(\+?\d[\d\s().-]{6,18}\d)\b/gi;

const JWT_IN_TEXT_PATTERN = /\b(ey[A-Za-z0-9_-]{2,}\.ey[A-Za-z0-9_-]{2,}\.[A-Za-z0-9_-]{4,})\b/g;

const CARD_IN_TEXT_PATTERN = /\b([0-9][0-9 -]{11,22}[0-9])\b/g;

const FORMATTED_PHONE_IN_TEXT_PATTERN =
  /(?:(?<=\s)|^)(\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)|\d{1,4})[\s.-]?\d{2,5}[\s.-]?\d{3,6}|\(\d{3}\)\s*\d{3}[\s.-]\d{4}|\b\d{3}-\d{3}-\d{4}\b)/g;

const EMAIL_LOCAL_CHAR = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]$/;
const EMAIL_DOMAIN_CHAR = /^[A-Za-z0-9.-]$/;

const ENGLISH_NON_SECRET_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'check',
  'checks',
  'configuration',
  'configured',
  'count',
  'counts',
  'detected',
  'detection',
  'disabled',
  'enabled',
  'error',
  'errors',
  'expired',
  'exposure',
  'failed',
  'feature',
  'features',
  'field',
  'fields',
  'for',
  'format',
  'formats',
  'found',
  'from',
  'handling',
  'header',
  'headers',
  'in',
  'invalid',
  'is',
  'leak',
  'leaks',
  'length',
  'management',
  'masking',
  'missing',
  'not',
  'of',
  'on',
  'only',
  'or',
  'parameter',
  'parameters',
  'pattern',
  'patterns',
  'policy',
  'present',
  'redaction',
  'required',
  'reset',
  'rotation',
  'rule',
  'rules',
  'sent',
  'set',
  'storage',
  'string',
  'strings',
  'succeeded',
  'support',
  'supported',
  'system',
  'systems',
  'the',
  'to',
  'type',
  'types',
  'valid',
  'validation',
  'value',
  'values',
  'verified',
  'verify',
  'was',
  'were',
  'with',
]);

function isAlreadyMaskedToken(value: string, options: ResolvedMaskoraOptions): boolean {
  if (
    value === '[REDACTED]' ||
    value === options.strategies.generic.replacement ||
    value === options.strategies.token.replacement ||
    value === options.strategies.password.replacement
  ) {
    return true;
  }

  const maskTriple = options.maskingCharacter.repeat(3);
  if (value.includes('@') && value.includes(`${maskTriple}@`)) {
    return true;
  }

  if (value.startsWith(options.maskingCharacter.repeat(4))) {
    return true;
  }

  return false;
}

function isLikelySecretPhraseValue(rawValue: string): boolean {
  if (rawValue.length < 3) {
    return false;
  }

  const lower = rawValue.toLowerCase();
  if (ENGLISH_NON_SECRET_WORDS.has(lower)) {
    return false;
  }

  const hasDigit = /\d/.test(rawValue);
  const hasSymbol = /[^A-Za-z0-9]/.test(rawValue);
  const hasUpperAndLower = /[A-Z]/.test(rawValue) && /[a-z]/.test(rawValue);

  return hasDigit || hasSymbol || hasUpperAndLower || rawValue.length >= 12;
}

function maskTextKeyValue(
  key: string,
  rawValue: string,
  category: SensitiveCategory | 'custom' | null,
  options: ResolvedMaskoraOptions,
): string {
  if (isAlreadyMaskedToken(rawValue, options)) {
    return rawValue;
  }

  const customStrategy = matchCustomStrategy(key, options.customStrategies);
  if (customStrategy !== null) {
    return executeCustomStrategy(customStrategy, rawValue, options);
  }

  if (category === 'custom') {
    return options.strategies.generic.replacement;
  }

  if (category === 'email') {
    return String(applyCategoryMask('email', rawValue, options));
  }

  if (category === 'phone') {
    return String(applyCategoryMask('phone', rawValue, options));
  }

  if (category === 'creditCard') {
    return String(applyCategoryMask('creditCard', rawValue, options));
  }

  if (category === 'password') {
    const defaultPwMask = options.maskingCharacter.repeat(8);
    return options.strategies.password.replacement !== defaultPwMask
      ? options.strategies.password.replacement
      : options.strategies.generic.replacement;
  }

  return options.strategies.token.replacement;
}

function hasWhitespace(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charCodeAt(i);
    if (c === 32 || c === 9 || c === 10 || c === 13) {
      return true;
    }
  }
  return false;
}

function hasAsciiDigit(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const c = value.charCodeAt(i);
    if (c >= 48 && c <= 57) {
      return true;
    }
  }
  return false;
}

function maskKeyValuePairsInText(input: string, options: ResolvedMaskoraOptions): string {
  let result = input;

  if (result.length >= 3 && (result.includes('=') || result.includes(':'))) {
    result = result.replace(
      EXPLICIT_KV_PATTERN,
      (
        fullMatch,
        rawKey: string,
        separator: string,
        doubleQuoted: string | undefined,
        singleQuoted: string | undefined,
        unquoted: string | undefined,
      ) => {
        const value = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
        if (value.length === 0) {
          return fullMatch;
        }

        const rules = resolveKeyRules(rawKey, options);
        if (
          rules.customStrategy === null &&
          !rules.isCustomSensitiveKey &&
          rules.builtInCategory === null
        ) {
          return fullMatch;
        }

        const category: SensitiveCategory | 'custom' | null = rules.isCustomSensitiveKey
          ? 'custom'
          : rules.builtInCategory;
        const maskedValue = maskTextKeyValue(rawKey, value, category, options);

        const sepIndex = fullMatch.indexOf(separator);
        const afterSep = fullMatch.slice(sepIndex + separator.length);
        const leadingWsMatch = /^\s*/.exec(afterSep);
        const leadingWs = leadingWsMatch ? leadingWsMatch[0] : '';

        if (doubleQuoted !== undefined) {
          return `${rawKey}${separator}${leadingWs}"${maskedValue}"`;
        }
        if (singleQuoted !== undefined) {
          return `${rawKey}${separator}${leadingWs}'${maskedValue}'`;
        }
        return `${rawKey}${separator}${leadingWs}${maskedValue}`;
      },
    );
  }

  if (result.length >= 7 && hasWhitespace(result)) {
    result = result.replace(
      PHRASE_KV_PATTERN,
      (
        fullMatch,
        keyword: string,
        doubleQuoted: string | undefined,
        singleQuoted: string | undefined,
        unquoted: string | undefined,
      ) => {
        const value = doubleQuoted ?? singleQuoted ?? unquoted ?? '';
        if (value.length === 0 || isAlreadyMaskedToken(value, options)) {
          return fullMatch;
        }

        if (unquoted !== undefined && !isLikelySecretPhraseValue(unquoted)) {
          return fullMatch;
        }

        const category = matchSensitiveKey(keyword);
        if (category === null) {
          return fullMatch;
        }

        const maskedValue = maskTextKeyValue(keyword, value, category, options);
        const valueStart = fullMatch.lastIndexOf(value);
        return `${fullMatch.slice(0, valueStart)}${maskedValue}${fullMatch.slice(valueStart + value.length)}`;
      },
    );
  }

  return result;
}

/**
 * Scans email addresses inside arbitrary text in strictly linear O(n) time
 * by anchoring on `@` characters rather than unanchored regex backtracking.
 */
function maskEmailsInText(input: string, options: ResolvedMaskoraOptions): string {
  if (!input.includes('@')) {
    return input;
  }

  let output = '';
  let cursor = 0;
  let searchFrom = 0;

  while (searchFrom < input.length) {
    const atIdx = input.indexOf('@', searchFrom);
    if (atIdx === -1) {
      break;
    }

    let left = atIdx;
    while (left > cursor && atIdx - left < 64 && EMAIL_LOCAL_CHAR.test(input[left - 1] ?? '')) {
      left -= 1;
    }

    let right = atIdx + 1;
    while (
      right < input.length &&
      right - (atIdx + 1) < 255 &&
      EMAIL_DOMAIN_CHAR.test(input[right] ?? '')
    ) {
      right += 1;
    }

    // Trim trailing dots that belong to sentence punctuation rather than domain labels
    while (right > atIdx + 1 && input[right - 1] === '.') {
      right -= 1;
    }

    const candidate = input.slice(left, right);
    if (
      left < atIdx &&
      right > atIdx + 1 &&
      !isAlreadyMaskedToken(candidate, options) &&
      isEmailValue(candidate)
    ) {
      output += input.slice(cursor, left) + String(applyCategoryMask('email', candidate, options));
      cursor = right;
      searchFrom = right;
    } else {
      searchFrom = atIdx + 1;
    }
  }

  if (cursor === 0) {
    return input;
  }

  return output + input.slice(cursor);
}

/**
 * Runs the unified string detection and masking pipeline on a string using resolved options.
 * Rule application order:
 * 1. Resource length cap (`limits.maxStringLength`) -> generic replacement
 * 2. Serialized JSON (`detectors.jsonString`, when `traverseFn` is supplied)
 * 3. Custom `RegExp` patterns (`detectors.customPatterns`)
 * 4. Standalone exact value/scheme checks (`jwt`, `email`, `creditCard`, `phone`, `ipv4`/`ipv6`, `apiKey`, `connectionString`, `url`)
 * 5. Free-text multi-secret scan (`detectors.text`): DB URIs -> URLs -> key/value pairs & phrases -> API keys/PEM/Bearer -> JWTs -> emails -> credit cards -> phones -> IPv4/IPv6
 * 6. PEM private-key fallback when `detectors.text` is false and `detectors.apiKey` is true
 */
export function maskTextWithOptions(
  input: string,
  options: ResolvedMaskoraOptions,
  traverseFn?: TraverseCallback,
  skipCustomPatterns = false,
): string {
  if (typeof input !== 'string') {
    return options.strategies.generic.replacement;
  }

  if (input.length === 0) {
    return '';
  }

  if (input.length > options.limits.maxStringLength) {
    return options.strategies.generic.replacement;
  }

  if (traverseFn && options.detectors.jsonString) {
    const maskedJson = maskJsonString(input, options, traverseFn);
    if (maskedJson !== null) {
      return maskedJson;
    }
  }

  let current =
    !skipCustomPatterns && options.detectors.customPatterns && options.customPatterns.length > 0
      ? applyCustomPatterns(input, options.customPatterns)
      : input;

  // Standalone value & scheme matchers apply consistently regardless of `detectors.text`
  const detectedCategory = detectSensitiveValue(current, options.detectors);
  if (detectedCategory !== null) {
    return String(applyCategoryMask(detectedCategory, current, options));
  }

  if (options.detectors.apiKey && isApiKeyValue(current)) {
    return options.strategies.token.replacement;
  }

  if (options.detectors.connectionString) {
    const maskedDb = maskConnectionString(current, options);
    if (maskedDb !== current) {
      return maskedDb;
    }
  }

  if (options.detectors.url && isUrlCandidate(current)) {
    const maskedUrl = maskUrlString(current, options);
    return options.detectors.ipv4 || options.detectors.ipv6
      ? maskIpAddressesInText(maskedUrl, options.strategies.ip.replacement, {
          ipv4: options.detectors.ipv4,
          ipv6: options.detectors.ipv6,
        })
      : maskedUrl;
  }

  if (!options.detectors.text) {
    if (options.detectors.apiKey) {
      return maskPrivateKeyBlocks(current, options.strategies.generic.replacement);
    }
    return current;
  }

  if (options.detectors.connectionString) {
    current = maskConnectionStringsInText(current, options);
  }

  if (options.detectors.url) {
    current = maskUrlsInText(current, options);
  }

  current = maskKeyValuePairsInText(current, options);

  if (options.detectors.apiKey) {
    current = maskApiKeysInText(
      current,
      options.strategies.generic.replacement,
      options.strategies.token.replacement,
    );
  }

  if (options.detectors.jwt && current.length >= 14 && current.includes('.ey')) {
    current = current.replace(JWT_IN_TEXT_PATTERN, (candidate) =>
      isJwtLikeToken(candidate) ? options.strategies.token.replacement : candidate,
    );
  }

  if (options.detectors.email) {
    current = maskEmailsInText(current, options);
  }

  const checkDigits =
    (options.detectors.creditCard || options.detectors.phone) && hasAsciiDigit(current);

  if (options.detectors.creditCard && checkDigits && current.length >= 13) {
    current = current.replace(CARD_IN_TEXT_PATTERN, (candidate) =>
      isCreditCardValue(candidate)
        ? String(applyCategoryMask('creditCard', candidate, options))
        : candidate,
    );
  }

  if (options.detectors.phone && checkDigits && current.length >= 7) {
    current = current.replace(
      CONTEXTUAL_PHONE_PATTERN,
      (fullMatch, _label: string, phoneCandidate: string) => {
        const maskedPhone = String(applyCategoryMask('phone', phoneCandidate, options));
        const idx = fullMatch.lastIndexOf(phoneCandidate);
        return `${fullMatch.slice(0, idx)}${maskedPhone}`;
      },
    );

    current = current.replace(FORMATTED_PHONE_IN_TEXT_PATTERN, (candidate) =>
      isPhoneValue(candidate) ? String(applyCategoryMask('phone', candidate, options)) : candidate,
    );
  }

  if (options.detectors.ipv4 || options.detectors.ipv6) {
    current = maskIpAddressesInText(current, options.strategies.ip.replacement, {
      ipv4: options.detectors.ipv4,
      ipv6: options.detectors.ipv6,
    });
  }

  return current;
}
