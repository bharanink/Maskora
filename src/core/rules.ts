/**
 * Core rule definitions, key matching, fail-closed strategy execution, and category masking.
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
import {
  MaskoraMaskingError,
  defineSafeProperty,
  getOwnEnumerableDataEntries,
} from '../utils/safe-object';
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
  | 'identity'
  | 'ip';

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
  ['passphrase', 'password'],

  // Email
  ['email', 'email'],
  ['email_address', 'email'],
  ['user_email', 'email'],

  // Phone
  ['phone', 'phone'],
  ['mobile', 'phone'],
  ['telephone', 'phone'],
  ['phone_number', 'phone'],
  ['mobile_number', 'phone'],
  ['telephone_number', 'phone'],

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
  ['private_key', 'secret'],
  ['secret_key', 'secret'],
  ['signing_key', 'secret'],
  ['encryption_key', 'secret'],
  ['master_key', 'secret'],
  ['ssh_key', 'secret'],

  // API credentials & auth headers
  ['api_key', 'apiCredential'],
  ['api_secret', 'apiCredential'],
  ['access_key', 'apiCredential'],
  ['authorization', 'apiCredential'],
  ['proxy_authorization', 'apiCredential'],

  // Payment
  ['card_number', 'creditCard'],
  ['credit_card', 'creditCard'],
  ['cvv', 'paymentSecret'],
  ['security_code', 'paymentSecret'],
  ['pin_code', 'paymentSecret'],
  ['pincode', 'paymentSecret'],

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
  ['passphrase', 'password'],
  ['email', 'email'],
  ['email_address', 'email'],
  ['phone', 'phone'],
  ['phone_number', 'phone'],
  ['mobile', 'phone'],
  ['mobile_number', 'phone'],
  ['telephone', 'phone'],
  ['telephone_number', 'phone'],
  ['token', 'token'],
  ['access_token', 'token'],
  ['refresh_token', 'token'],
  ['auth_token', 'token'],
  ['csrf_token', 'token'],
  ['xsrf_token', 'token'],
  ['secret', 'secret'],
  ['client_secret', 'secret'],
  ['app_secret', 'secret'],
  ['private_key', 'secret'],
  ['secret_key', 'secret'],
  ['signing_key', 'secret'],
  ['encryption_key', 'secret'],
  ['master_key', 'secret'],
  ['ssh_key', 'secret'],
  ['api_key', 'apiCredential'],
  ['api_secret', 'apiCredential'],
  ['access_key', 'apiCredential'],
  ['authorization', 'apiCredential'],
  ['card_number', 'creditCard'],
  ['credit_card', 'creditCard'],
  ['cvv', 'paymentSecret'],
  ['security_code', 'paymentSecret'],
  ['pin_code', 'paymentSecret'],
  ['pincode', 'paymentSecret'],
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
 * Safely invokes the configured `onError` callback with a sanitized `MaskoraError`.
 * Never throws from the error handler and never exposes raw input values.
 */
export function reportMaskoraFailure(
  options: ResolvedMaskoraOptions,
  error: MaskoraMaskingError,
): void {
  if (!options.onError) {
    return;
  }
  try {
    options.onError(error);
  } catch {
    // Never propagate exceptions from user error callbacks with potential side effects
  }
}

/**
 * Creates a shallow, frozen snapshot of object inputs passed to custom strategies
 * so accidental mutations inside user strategy functions cannot alter caller objects.
 */
function createSafeCustomStrategyInput(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Buffer.isBuffer(value)) {
    return Object.freeze(Buffer.from(value));
  }

  if (value instanceof Date) {
    return new Date(value.getTime());
  }

  if (Array.isArray(value)) {
    const capped = value.slice(0, 1000);
    return Object.freeze(capped);
  }

  try {
    const entries = getOwnEnumerableDataEntries(value);
    const snapshot: Record<string, unknown> = {};
    for (const [k, v] of entries) {
      defineSafeProperty(snapshot, k, v);
    }
    return Object.freeze(snapshot);
  } catch {
    return Object.freeze({});
  }
}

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

const BUILTIN_KEY_MATCH_CACHE = new Map<string, SensitiveCategory | null>();
const MAX_BUILTIN_KEY_CACHE_SIZE = 1024;
const MAX_CUSTOM_INSTANCE_CACHE_SIZE = 512;
const MAX_RULE_CACHED_KEY_LENGTH = 64;

export interface KeyRuleResolution {
  readonly customStrategy: CustomMaskingStrategy | null;
  readonly isCustomSensitiveKey: boolean;
  readonly builtInCategory: SensitiveCategory | null;
}

export const EMPTY_KEY_RULES: KeyRuleResolution = Object.freeze({
  customStrategy: null,
  isCustomSensitiveKey: false,
  builtInCategory: null,
});

const BUILTIN_ONLY_RULE_RESOLUTIONS: Readonly<Record<SensitiveCategory, KeyRuleResolution>> = {
  password: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'password',
  }),
  email: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'email',
  }),
  phone: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'phone',
  }),
  token: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'token',
  }),
  secret: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'secret',
  }),
  apiCredential: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'apiCredential',
  }),
  creditCard: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'creditCard',
  }),
  paymentSecret: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'paymentSecret',
  }),
  identity: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'identity',
  }),
  ip: Object.freeze({
    customStrategy: null,
    isCustomSensitiveKey: false,
    builtInCategory: 'ip',
  }),
};

const CUSTOM_RULE_INSTANCE_CACHES = new WeakMap<
  ResolvedMaskoraOptions,
  Map<string, KeyRuleResolution>
>();

/**
 * Matches a property key against built-in sensitive categories using token normalization
 * instead of naive substring checks. Uses a bounded cache for repeated key names.
 */
export function matchSensitiveKey(key: string): SensitiveCategory | null {
  if (key.length === 0) {
    return null;
  }

  const directMatch = EXACT_SENSITIVE_KEY_MAP.get(key);
  if (directMatch !== undefined) {
    return directMatch;
  }

  if (key.length <= MAX_RULE_CACHED_KEY_LENGTH) {
    const cached = BUILTIN_KEY_MATCH_CACHE.get(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const tokens = tokenizeKey(key);
  let matched: SensitiveCategory | null = null;

  if (tokens.length > 0) {
    const normalized = tokens.length === 1 ? (tokens[0] ?? '') : tokens.join('_');
    const exactMatch = EXACT_SENSITIVE_KEY_MAP.get(normalized);
    if (exactMatch !== undefined) {
      matched = exactMatch;
    } else {
      const firstToken = tokens[0] ?? '';
      const lastToken = tokens[tokens.length - 1] ?? '';

      if (
        !NON_SENSITIVE_PREFIX_TOKENS.has(firstToken) &&
        !NON_SENSITIVE_SUFFIX_TOKENS.has(lastToken)
      ) {
        if (tokens.length >= 2) {
          const lastTwo = `${tokens[tokens.length - 2] ?? ''}_${lastToken}`;
          const twoTokenMatch = COMPOUND_SUFFIX_KEYS.get(lastTwo);
          if (twoTokenMatch !== undefined) {
            matched = twoTokenMatch;
          }
        }
        matched ??= COMPOUND_SUFFIX_KEYS.get(lastToken) ?? null;
      }
    }
  }

  if (key.length <= MAX_RULE_CACHED_KEY_LENGTH) {
    if (BUILTIN_KEY_MATCH_CACHE.size >= MAX_BUILTIN_KEY_CACHE_SIZE) {
      const oldestKey = BUILTIN_KEY_MATCH_CACHE.keys().next().value;
      if (oldestKey !== undefined) {
        BUILTIN_KEY_MATCH_CACHE.delete(oldestKey);
      }
    }
    BUILTIN_KEY_MATCH_CACHE.set(key, matched);
  }

  return matched;
}

/**
 * Resolves custom strategies, custom sensitive keys, and built-in categories for a property key
 * with per-instance bounded caching and zero allocations on default instances.
 */
export function resolveKeyRules(
  key: string | undefined,
  options: ResolvedMaskoraOptions,
): KeyRuleResolution {
  if (key === undefined || key.length === 0) {
    return EMPTY_KEY_RULES;
  }

  const hasCustomRules = options.customStrategies.size > 0 || options.sensitiveKeys.size > 0;
  if (!hasCustomRules) {
    const builtInCategory = matchSensitiveKey(key);
    return builtInCategory === null
      ? EMPTY_KEY_RULES
      : BUILTIN_ONLY_RULE_RESOLUTIONS[builtInCategory];
  }

  let instanceCache = CUSTOM_RULE_INSTANCE_CACHES.get(options);
  if (instanceCache === undefined) {
    instanceCache = new Map<string, KeyRuleResolution>();
    CUSTOM_RULE_INSTANCE_CACHES.set(options, instanceCache);
  }

  if (key.length <= MAX_RULE_CACHED_KEY_LENGTH) {
    const cached = instanceCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
  }

  const normalized = normalizeKey(key);
  const customStrategy =
    normalized.length > 0 ? (options.customStrategies.get(normalized) ?? null) : null;
  const isCustomSensitiveKey =
    normalized.length > 0 ? options.sensitiveKeys.has(normalized) : false;
  const builtInCategory = matchSensitiveKey(key);

  const resolution: KeyRuleResolution =
    customStrategy === null && !isCustomSensitiveKey
      ? builtInCategory === null
        ? EMPTY_KEY_RULES
        : BUILTIN_ONLY_RULE_RESOLUTIONS[builtInCategory]
      : {
          customStrategy,
          isCustomSensitiveKey,
          builtInCategory,
        };

  if (key.length <= MAX_RULE_CACHED_KEY_LENGTH) {
    if (instanceCache.size >= MAX_CUSTOM_INSTANCE_CACHE_SIZE) {
      const oldestKey = instanceCache.keys().next().value;
      if (oldestKey !== undefined) {
        instanceCache.delete(oldestKey);
      }
    }
    instanceCache.set(key, resolution);
  }

  return resolution;
}

/**
 * Executes a custom masking strategy safely using an isolated frozen snapshot,
 * validating its return value and enforcing the configured `failureMode` (`throw` or `redact`).
 */
export function executeCustomStrategy(
  strategy: CustomMaskingStrategy,
  value: unknown,
  options: ResolvedMaskoraOptions,
): string {
  const fallbackReplacement = options.strategies.generic.replacement;
  const safeArg = createSafeCustomStrategyInput(value);

  let result: unknown;
  try {
    result = strategy(safeArg);
  } catch {
    const failure = new MaskoraMaskingError(
      'Maskora masking error: custom masking strategy threw during execution.',
    );
    reportMaskoraFailure(options, failure);
    if (options.failureMode === 'redact') {
      return fallbackReplacement;
    }
    throw failure;
  }

  if (typeof result !== 'string' || result.trim().length === 0) {
    const failure = new MaskoraMaskingError(
      'Maskora masking error: custom masking strategy must return a non-empty string.',
    );
    reportMaskoraFailure(options, failure);
    if (options.failureMode === 'redact') {
      return fallbackReplacement;
    }
    throw failure;
  }

  if (
    typeof value === 'string' &&
    value.length > 0 &&
    result === value &&
    value !== fallbackReplacement &&
    value !== DEFAULT_REDACTION_TEXT
  ) {
    const failure = new MaskoraMaskingError(
      'Maskora masking error: custom masking strategy must not return the original sensitive value.',
    );
    reportMaskoraFailure(options, failure);
    if (options.failureMode === 'redact') {
      return fallbackReplacement;
    }
    throw failure;
  }

  return result;
}

/**
 * Applies the configured masking strategy associated with a sensitive category.
 * Always fails closed to the generic replacement (`[REDACTED]`) if masking throws or
 * produces an empty or unredacted value.
 */
export function applyCategoryMask(
  category: SensitiveCategory,
  value: unknown,
  options: ResolvedMaskoraOptions,
): unknown {
  const { maskingCharacter, strategies } = options;
  const fallback = strategies.generic.replacement;

  try {
    let masked: string;

    switch (category) {
      case 'password':
        masked = maskPassword(value, strategies.password.replacement);
        break;
      case 'email':
        masked = maskEmail(value, {
          visibleLocalCharacters: strategies.email.visibleLocalCharacters,
          maskingCharacter,
          replacement: fallback,
        });
        break;
      case 'phone':
        masked = maskPhone(value, {
          visibleLastDigits: strategies.phone.visibleLastDigits,
          maskingCharacter,
          replacement: fallback,
        });
        break;
      case 'token':
        masked = maskToken(value, strategies.token.replacement);
        break;
      case 'creditCard':
        masked = maskCreditCard(value, {
          visibleLastDigits: strategies.creditCard.visibleLastDigits,
          maskingCharacter,
          replacement: fallback,
        });
        break;
      case 'ip':
        masked = maskGeneric(value, strategies.ip.replacement);
        break;
      case 'secret':
      case 'apiCredential':
      case 'paymentSecret':
      case 'identity':
        masked = maskGeneric(value, fallback);
        break;
    }

    if (typeof masked !== 'string' || masked.trim().length === 0) {
      reportMaskoraFailure(
        options,
        new MaskoraMaskingError(
          'Maskora masking error: category masking produced an invalid empty result.',
        ),
      );
      return fallback;
    }

    if (
      typeof value === 'string' &&
      value.length > 0 &&
      masked === value &&
      value !== fallback &&
      value !== DEFAULT_REDACTION_TEXT
    ) {
      reportMaskoraFailure(
        options,
        new MaskoraMaskingError(
          'Maskora masking error: category masking failed to transform sensitive value.',
        ),
      );
      return fallback;
    }

    return masked;
  } catch {
    reportMaskoraFailure(
      options,
      new MaskoraMaskingError(
        'Maskora masking error: category masking failed; applied fail-closed fallback.',
      ),
    );
    return fallback;
  }
}
