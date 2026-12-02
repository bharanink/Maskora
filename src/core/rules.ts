/**
 * Core rule definitions, key matching, custom strategy execution, and category masking.
 */

import {
  maskCreditCard,
  maskEmail,
  maskGeneric,
  maskPassword,
  maskPhone,
  maskToken,
  type MaskingStrategy,
} from '../strategies/index';
import { normalizeKey, tokenizeKey } from '../utils/normalize-key';
import { MaskoraError } from '../utils/safe-object';
import {
  DEFAULT_REDACTION_TEXT,
  type CustomMaskingStrategy,
  type ResolvedMaskoraOptions,
} from './config';

export type RuleTarget = 'key' | 'value';

export type SensitiveCategory =
  | 'password'
  | 'email'
  | 'phone'
  | 'token'
  | 'secret'
  | 'apiCredential'
  | 'creditCard'
  | 'paymentSecret'
  | 'identity';

export interface MaskRule {
  readonly id: string;
  readonly target: RuleTarget;
  readonly strategy?: MaskingStrategy;
}

export interface RuleMatch {
  readonly ruleId: string;
  readonly fieldPath: readonly string[];
}

/**
 * Canonical normalized (snake_case) field names mapped to sensitive categories.
 */
const EXACT_SENSITIVE_KEY_MAP: ReadonlyMap<string, SensitiveCategory> = new Map<
  string,
  SensitiveCategory
>([
  // Password
  ['password', 'password'],
  ['passwd', 'password'],
  ['pwd', 'password'],

  // Email
  ['email', 'email'],
  ['email_address', 'email'],
  ['user_email', 'email'],

  // Phone
  ['phone', 'phone'],
  ['mobile', 'phone'],
  ['telephone', 'phone'],
  ['phone_number', 'phone'],

  // Tokens & session cookies
  ['token', 'token'],
  ['access_token', 'token'],
  ['refresh_token', 'token'],
  ['auth_token', 'token'],
  ['csrf_token', 'token'],
  ['xsrf_token', 'token'],
  ['session_id', 'token'],
  ['cookie', 'token'],
  ['set_cookie', 'token'],

  // Secrets
  ['secret', 'secret'],
  ['client_secret', 'secret'],
  ['app_secret', 'secret'],

  // API credentials & auth headers
  ['api_key', 'apiCredential'],
  ['api_secret', 'apiCredential'],
  ['authorization', 'apiCredential'],
  ['proxy_authorization', 'apiCredential'],

  // Payment
  ['card_number', 'creditCard'],
  ['credit_card', 'creditCard'],
  ['cvv', 'paymentSecret'],
  ['security_code', 'paymentSecret'],

  // Identity and banking
  ['account_number', 'identity'],
  ['iban', 'identity'],
  ['passport_number', 'identity'],
  ['national_id', 'identity'],
]);

/**
 * Compound key suffixes permitted when paired with an earlier qualifier
 * (e.g. `userPassword`, `billing_email`, `stripe_api_key`, `X-Auth-Token`).
 */
const COMPOUND_SUFFIX_KEYS: ReadonlyMap<string, SensitiveCategory> = new Map<
  string,
  SensitiveCategory
>([
  ['password', 'password'],
  ['passwd', 'password'],
  ['pwd', 'password'],
  ['email', 'email'],
  ['email_address', 'email'],
  ['phone', 'phone'],
  ['phone_number', 'phone'],
  ['mobile', 'phone'],
  ['telephone', 'phone'],
  ['token', 'token'],
  ['access_token', 'token'],
  ['refresh_token', 'token'],
  ['auth_token', 'token'],
  ['csrf_token', 'token'],
  ['xsrf_token', 'token'],
  ['secret', 'secret'],
  ['client_secret', 'secret'],
  ['app_secret', 'secret'],
  ['api_key', 'apiCredential'],
  ['api_secret', 'apiCredential'],
  ['authorization', 'apiCredential'],
  ['card_number', 'creditCard'],
  ['credit_card', 'creditCard'],
  ['cvv', 'paymentSecret'],
  ['security_code', 'paymentSecret'],
  ['account_number', 'identity'],
  ['iban', 'identity'],
  ['passport_number', 'identity'],
  ['national_id', 'identity'],
]);

/**
 * Leading tokens indicating boolean flags, metadata, or checks rather than secret values.
 */
const NON_SENSITIVE_PREFIX_TOKENS: ReadonlySet<string> = new Set([
  'has',
  'is',
  'can',
  'should',
  'allow',
  'enable',
  'enabled',
  'disable',
  'disabled',
  'require',
  'required',
  'show',
  'hide',
  'validate',
  'check',
  'verify',
  'send',
  'notify',
  'max',
  'min',
]);

/**
 * Trailing tokens indicating counts, flags, timestamps, or configuration metadata.
 */
const NON_SENSITIVE_SUFFIX_TOKENS: ReadonlySet<string> = new Set([
  'count',
  'counts',
  'enabled',
  'disabled',
  'flag',
  'flags',
  'length',
  'size',
  'status',
  'type',
  'format',
  'valid',
  'verified',
  'exists',
  'required',
  'at',
  'date',
  'time',
  'timestamp',
  'ttl',
  'expiry',
  'expires',
  'hint',
  'label',
  'placeholder',
  'description',
  'notification',
  'notifications',
  'error',
  'errors',
  'policy',
  'rule',
  'rules',
  'strength',
  'age',
  'consent',
]);

/**
 * Matches a property key against developer-supplied custom sensitive keys using normalized tokens
 * without naive substring matching.
 */
export function matchCustomSensitiveKey(key: string, customKeys: ReadonlySet<string>): boolean {
  if (customKeys.size === 0) {
    return false;
  }

  const normalized = normalizeKey(key);
  if (normalized.length === 0) {
    return false;
  }

  return customKeys.has(normalized);
}

/**
 * Finds a field-specific custom strategy matching the normalized property key.
 */
export function matchCustomStrategy(
  key: string,
  customStrategies: ReadonlyMap<string, CustomMaskingStrategy>,
): CustomMaskingStrategy | null {
  if (customStrategies.size === 0) {
    return null;
  }

  const normalized = normalizeKey(key);
  if (normalized.length === 0) {
    return null;
  }

  return customStrategies.get(normalized) ?? null;
}

/**
 * Matches a property key against built-in sensitive categories using token normalization
 * instead of naive substring checks.
 */
export function matchSensitiveKey(key: string): SensitiveCategory | null {
  const tokens = tokenizeKey(key);
  if (tokens.length === 0) {
    return null;
  }

  const normalized = tokens.join('_');
  const exactMatch = EXACT_SENSITIVE_KEY_MAP.get(normalized);
  if (exactMatch) {
    return exactMatch;
  }

  const firstToken = tokens[0] ?? '';
  const lastToken = tokens[tokens.length - 1] ?? '';

  if (NON_SENSITIVE_PREFIX_TOKENS.has(firstToken) || NON_SENSITIVE_SUFFIX_TOKENS.has(lastToken)) {
    return null;
  }

  if (tokens.length >= 2) {
    const lastTwo = `${tokens[tokens.length - 2] ?? ''}_${lastToken}`;
    const twoTokenMatch = COMPOUND_SUFFIX_KEYS.get(lastTwo);
    if (twoTokenMatch) {
      return twoTokenMatch;
    }
  }

  return COMPOUND_SUFFIX_KEYS.get(lastToken) ?? null;
}

/**
 * Executes a custom masking strategy safely, validating its return value and never exposing
 * raw secrets in errors or silently returning the original value.
 */
export function executeCustomStrategy(
  strategy: CustomMaskingStrategy,
  value: unknown,
  fallbackReplacement: string,
): string {
  let result: unknown;
  try {
    result = strategy(value);
  } catch {
    throw new MaskoraError('Maskora: custom masking strategy execution failed.');
  }

  if (typeof result !== 'string' || result.trim().length === 0) {
    throw new MaskoraError('Maskora: custom masking strategy must return a non-empty string.');
  }

  if (
    typeof value === 'string' &&
    value.length > 0 &&
    result === value &&
    value !== fallbackReplacement &&
    value !== DEFAULT_REDACTION_TEXT
  ) {
    throw new MaskoraError(
      'Maskora: custom masking strategy must not return the original sensitive value.',
    );
  }

  return result;
}

/**
 * Applies the configured masking strategy associated with a sensitive category.
 */
export function applyCategoryMask(
  category: SensitiveCategory,
  value: unknown,
  options: ResolvedMaskoraOptions,
): unknown {
  const { maskingCharacter, strategies } = options;

  switch (category) {
    case 'password':
      return maskPassword(value, strategies.password.replacement);
    case 'email':
      return maskEmail(value, {
        visibleLocalCharacters: strategies.email.visibleLocalCharacters,
        maskingCharacter,
        replacement: strategies.generic.replacement,
      });
    case 'phone':
      return maskPhone(value, {
        visibleLastDigits: strategies.phone.visibleLastDigits,
        maskingCharacter,
        replacement: strategies.generic.replacement,
      });
    case 'token':
      return maskToken(value, strategies.token.replacement);
    case 'creditCard':
      return maskCreditCard(value, {
        visibleLastDigits: strategies.creditCard.visibleLastDigits,
        maskingCharacter,
        replacement: strategies.generic.replacement,
      });
    case 'secret':
    case 'apiCredential':
    case 'paymentSecret':
    case 'identity':
      return maskGeneric(value, strategies.generic.replacement);
  }
}
