/**
 * Core rule definitions and normalized key-matching rules for sensitive fields.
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
import { tokenizeKey } from '../utils/normalize-key';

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

  // Tokens
  ['token', 'token'],
  ['access_token', 'token'],
  ['refresh_token', 'token'],
  ['auth_token', 'token'],

  // Secrets
  ['secret', 'secret'],
  ['client_secret', 'secret'],
  ['app_secret', 'secret'],

  // API credentials
  ['api_key', 'apiCredential'],
  ['api_secret', 'apiCredential'],
  ['authorization', 'apiCredential'],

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
 * (e.g. `userPassword`, `billing_email`, `stripe_api_key`).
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
]);

type CategoryMasker = (value: unknown, replacement: string) => unknown;

const CATEGORY_MASKERS: Record<SensitiveCategory, CategoryMasker> = {
  password: (value) => maskPassword(value),
  email: (value) => maskEmail(value),
  phone: (value) => maskPhone(value),
  token: (value) => maskToken(value),
  secret: (value, replacement) => maskGeneric(value, replacement),
  apiCredential: (value, replacement) => maskGeneric(value, replacement),
  creditCard: (value) => maskCreditCard(value),
  paymentSecret: (value, replacement) => maskGeneric(value, replacement),
  identity: (value, replacement) => maskGeneric(value, replacement),
};

/**
 * Matches a property key against sensitive categories using token normalization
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
 * Applies the masking strategy associated with a sensitive category.
 */
export function applyCategoryMask(
  category: SensitiveCategory,
  value: unknown,
  replacement: string,
): unknown {
  return CATEGORY_MASKERS[category](value, replacement);
}
