/**
 * Dedicated configuration validation and normalization module for Maskora.
 * Policy: unknown configuration properties and dangerous prototype-related keys
 * (`__proto__`, `constructor`, `prototype`) are strictly rejected with a `MaskoraError`
 * whose message never exposes sensitive data or user-supplied secret values.
 */

import { normalizeKey, tokenizeKey } from '../utils/normalize-key';
import { MaskoraConfigurationError } from '../utils/safe-object';
import { isSafeCustomPattern } from './detector';
import {
  DEFAULT_DETECTOR_SETTINGS,
  DEFAULT_LIMITS,
  DEFAULT_MASKING_CHARACTER,
  DEFAULT_REDACTION_TEXT,
  type CompiledCustomPattern,
  type CustomMaskingStrategy,
  type FailureMode,
  type MaskoraErrorHandler,
  type MaskoraOptions,
  type ResolvedDetectorSettings,
  type ResolvedMaskoraOptions,
  type ResolvedResourceLimits,
  type ResolvedStrategySettings,
} from './config';

const TOP_LEVEL_KEYS = new Set([
  'sensitiveKeys',
  'maskingCharacter',
  'replacement',
  'maxDepth',
  'maxInputLength',
  'limits',
  'failureMode',
  'onError',
  'detectors',
  'strategies',
  'customPatterns',
  'rejectUnsafeCustomPatterns',
  'customStrategies',
]);

const LIMIT_KEYS = new Set(['maxDepth', 'maxNodes', 'maxStringLength', 'maxArrayLength']);

const DETECTOR_KEYS = new Set([
  'email',
  'phone',
  'jwt',
  'creditCard',
  'text',
  'url',
  'apiKey',
  'connectionString',
  'jsonString',
  'customPatterns',
  'ip',
  'ipv4',
  'ipv6',
]);

const STRATEGY_CATEGORY_KEYS = new Set([
  'password',
  'token',
  'email',
  'phone',
  'creditCard',
  'ip',
  'generic',
]);
const REPLACEMENT_ONLY_KEYS = new Set(['replacement']);
const EMAIL_STRATEGY_KEYS = new Set(['visibleLocalCharacters']);
const DIGIT_STRATEGY_KEYS = new Set(['visibleLastDigits']);
const CUSTOM_PATTERN_KEYS = new Set(['name', 'pattern', 'replacement']);

const DANGEROUS_CONFIG_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const EMPTY_SENSITIVE_KEYS: ReadonlySet<string> = new Set<string>();
const EMPTY_CUSTOM_PATTERNS: readonly CompiledCustomPattern[] = Object.freeze([]);
const EMPTY_CUSTOM_STRATEGIES: ReadonlyMap<string, CustomMaskingStrategy> = new Map<
  string,
  CustomMaskingStrategy
>();
const DEFAULT_MASK_RUN = DEFAULT_MASKING_CHARACTER.repeat(8);
const DEFAULT_RESOLVED_STRATEGIES: ResolvedStrategySettings = Object.freeze({
  password: Object.freeze({ replacement: DEFAULT_MASK_RUN }),
  token: Object.freeze({ replacement: DEFAULT_REDACTION_TEXT }),
  email: Object.freeze({ visibleLocalCharacters: 1 }),
  phone: Object.freeze({ visibleLastDigits: 4 }),
  creditCard: Object.freeze({ visibleLastDigits: 4 }),
  ip: Object.freeze({ replacement: DEFAULT_REDACTION_TEXT }),
  generic: Object.freeze({ replacement: DEFAULT_REDACTION_TEXT }),
});

function assertSafeConfigKeyName(key: string, sectionName: string): void {
  const trimmed = key.trim();
  if (DANGEROUS_CONFIG_KEYS.has(trimmed) || DANGEROUS_CONFIG_KEYS.has(normalizeKey(trimmed))) {
    throw new MaskoraConfigurationError(
      `Invalid Maskora configuration: reserved prototype key is not permitted in "${sectionName}".`,
    );
  }
}

function isPlainConfigObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function readConfigEntries(
  obj: unknown,
  sectionName: string,
  allowedKeys?: ReadonlySet<string>,
): Map<string, unknown> {
  if (!isPlainConfigObject(obj)) {
    throw new MaskoraConfigurationError(
      `Invalid Maskora configuration: "${sectionName}" must be a plain object.`,
    );
  }

  const keys = Object.keys(obj);
  const result = new Map<string, unknown>();

  for (const key of keys) {
    if (allowedKeys && !allowedKeys.has(key)) {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: unknown option "${key}" in "${sectionName}". Check option spelling against MaskoraOptions.`,
      );
    }

    const descriptor = Object.getOwnPropertyDescriptor(obj, key);
    if (!descriptor || !('value' in descriptor)) {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: option "${key}" in "${sectionName}" must be a plain data property (getters are not allowed).`,
      );
    }

    result.set(key, descriptor.value);
  }

  return result;
}

function validateNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new MaskoraConfigurationError(
      `Invalid Maskora configuration: "${fieldName}" must be a non-empty string (for example "[REDACTED]").`,
    );
  }
  return value;
}

function validateNonNegativeInteger(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new MaskoraConfigurationError(
      `Invalid Maskora configuration: "${fieldName}" must be a non-negative integer (>= 0).`,
    );
  }
  return value;
}

function validatePositiveInteger(value: unknown, fieldName: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new MaskoraConfigurationError(
      `Invalid Maskora configuration: "${fieldName}" must be a positive integer (>= 1).`,
    );
  }
  return value;
}

function validateMaskingCharacter(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "maskingCharacter" must be a single non-empty visible character (for example "*").',
    );
  }

  const codePoints = Array.from(value);
  if (codePoints.length !== 1) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "maskingCharacter" must be exactly one character (for example "*").',
    );
  }

  const char = codePoints[0] ?? '';
  const codePoint = char.codePointAt(0) ?? 0;
  if (/\s/.test(char) || codePoint < 0x20 || codePoint === 0x7f) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "maskingCharacter" must be a visible non-whitespace character.',
    );
  }

  return char;
}

function validateSensitiveKeys(value: unknown): ReadonlySet<string> {
  if (!Array.isArray(value)) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "sensitiveKeys" must be an array of field-name strings (e.g. ["employeeId"]).',
    );
  }

  const normalizedSet = new Set<string>();
  for (let i = 0; i < value.length; i += 1) {
    const item: unknown = value[i];
    if (typeof item !== 'string' || tokenizeKey(item).length === 0) {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: "sensitiveKeys[${String(i)}]" must be a non-empty alphanumeric field name.`,
      );
    }
    assertSafeConfigKeyName(item, 'sensitiveKeys');
    normalizedSet.add(normalizeKey(item));
  }

  return normalizedSet;
}

function validateLimits(
  limitsValue: unknown,
  legacyMaxDepth: unknown,
  legacyMaxInputLength: unknown,
): ResolvedResourceLimits {
  if (
    limitsValue === undefined &&
    legacyMaxDepth === undefined &&
    legacyMaxInputLength === undefined
  ) {
    return DEFAULT_LIMITS;
  }

  const resolved = {
    maxDepth: DEFAULT_LIMITS.maxDepth,
    maxNodes: DEFAULT_LIMITS.maxNodes,
    maxStringLength: DEFAULT_LIMITS.maxStringLength,
    maxArrayLength: DEFAULT_LIMITS.maxArrayLength,
  };

  if (legacyMaxDepth !== undefined) {
    resolved.maxDepth = validatePositiveInteger(legacyMaxDepth, 'maxDepth');
  }

  if (legacyMaxInputLength !== undefined) {
    resolved.maxStringLength = validatePositiveInteger(legacyMaxInputLength, 'maxInputLength');
  }

  if (limitsValue === undefined) {
    return Object.freeze(resolved);
  }

  const entries = readConfigEntries(limitsValue, 'limits', LIMIT_KEYS);

  const limitsMaxDepth = entries.get('maxDepth');
  if (limitsMaxDepth !== undefined) {
    if (legacyMaxDepth !== undefined) {
      throw new MaskoraConfigurationError(
        'Invalid Maskora configuration: specify either "maxDepth" or "limits.maxDepth", not both.',
      );
    }
    resolved.maxDepth = validatePositiveInteger(limitsMaxDepth, 'limits.maxDepth');
  }

  const limitsMaxNodes = entries.get('maxNodes');
  if (limitsMaxNodes !== undefined) {
    resolved.maxNodes = validatePositiveInteger(limitsMaxNodes, 'limits.maxNodes');
  }

  const limitsMaxStringLength = entries.get('maxStringLength');
  if (limitsMaxStringLength !== undefined) {
    if (legacyMaxInputLength !== undefined) {
      throw new MaskoraConfigurationError(
        'Invalid Maskora configuration: specify either "maxInputLength" or "limits.maxStringLength", not both.',
      );
    }
    resolved.maxStringLength = validatePositiveInteger(
      limitsMaxStringLength,
      'limits.maxStringLength',
    );
  }

  const limitsMaxArrayLength = entries.get('maxArrayLength');
  if (limitsMaxArrayLength !== undefined) {
    resolved.maxArrayLength = validatePositiveInteger(
      limitsMaxArrayLength,
      'limits.maxArrayLength',
    );
  }

  return Object.freeze(resolved);
}

function validateFailureMode(value: unknown): FailureMode {
  if (value === undefined) {
    return 'throw';
  }
  if (value !== 'throw' && value !== 'redact') {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "failureMode" must be either "throw" or "redact".',
    );
  }
  return value;
}

function validateErrorHandler(value: unknown): MaskoraErrorHandler | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'function') {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "onError" must be a function receiving a sanitized error.',
    );
  }
  return value as MaskoraErrorHandler;
}

function validateDetectors(value: unknown): ResolvedDetectorSettings {
  if (value === undefined) {
    return DEFAULT_DETECTOR_SETTINGS;
  }

  const entries = readConfigEntries(value, 'detectors', DETECTOR_KEYS);
  const rawIp = entries.get('ip');
  if (rawIp !== undefined && typeof rawIp !== 'boolean') {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "detectors.ip" must be a boolean (true or false).',
    );
  }

  const ipDefault = rawIp ?? false;
  const resolved: Record<keyof ResolvedDetectorSettings, boolean> = {
    email: DEFAULT_DETECTOR_SETTINGS.email,
    phone: DEFAULT_DETECTOR_SETTINGS.phone,
    jwt: DEFAULT_DETECTOR_SETTINGS.jwt,
    creditCard: DEFAULT_DETECTOR_SETTINGS.creditCard,
    text: DEFAULT_DETECTOR_SETTINGS.text,
    url: DEFAULT_DETECTOR_SETTINGS.url,
    apiKey: DEFAULT_DETECTOR_SETTINGS.apiKey,
    connectionString: DEFAULT_DETECTOR_SETTINGS.connectionString,
    jsonString: DEFAULT_DETECTOR_SETTINGS.jsonString,
    customPatterns: DEFAULT_DETECTOR_SETTINGS.customPatterns,
    ipv4: ipDefault,
    ipv6: ipDefault,
  };

  for (const [key, entryValue] of entries) {
    if (key === 'ip' || entryValue === undefined) {
      continue;
    }
    if (typeof entryValue !== 'boolean') {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: "detectors.${key}" must be a boolean (true or false).`,
      );
    }
    resolved[key as keyof ResolvedDetectorSettings] = entryValue;
  }

  return Object.freeze(resolved);
}

function validateReplacementStrategy(
  value: unknown,
  sectionName: string,
  defaultReplacement: string,
): { readonly replacement: string } {
  if (value === undefined) {
    return Object.freeze({ replacement: defaultReplacement });
  }
  const entries = readConfigEntries(value, sectionName, REPLACEMENT_ONLY_KEYS);
  const rawReplacement = entries.get('replacement');
  const replacement =
    rawReplacement === undefined
      ? defaultReplacement
      : validateNonEmptyString(rawReplacement, `${sectionName}.replacement`);
  return Object.freeze({ replacement });
}

function validateEmailStrategy(value: unknown): { readonly visibleLocalCharacters: number } {
  if (value === undefined) {
    return Object.freeze({ visibleLocalCharacters: 1 });
  }
  const entries = readConfigEntries(value, 'strategies.email', EMAIL_STRATEGY_KEYS);
  const rawVisible = entries.get('visibleLocalCharacters');
  const visibleLocalCharacters =
    rawVisible === undefined
      ? 1
      : validateNonNegativeInteger(rawVisible, 'strategies.email.visibleLocalCharacters');
  return Object.freeze({ visibleLocalCharacters });
}

function validateDigitStrategy(
  value: unknown,
  sectionName: string,
): { readonly visibleLastDigits: number } {
  if (value === undefined) {
    return Object.freeze({ visibleLastDigits: 4 });
  }
  const entries = readConfigEntries(value, sectionName, DIGIT_STRATEGY_KEYS);
  const rawVisible = entries.get('visibleLastDigits');
  const visibleLastDigits =
    rawVisible === undefined
      ? 4
      : validateNonNegativeInteger(rawVisible, `${sectionName}.visibleLastDigits`);
  return Object.freeze({ visibleLastDigits });
}

function validateStrategies(
  value: unknown,
  defaultPasswordReplacement: string,
  defaultTokenReplacement: string,
  defaultGenericReplacement: string,
): ResolvedStrategySettings {
  if (
    value === undefined &&
    defaultPasswordReplacement === DEFAULT_MASK_RUN &&
    defaultTokenReplacement === DEFAULT_REDACTION_TEXT &&
    defaultGenericReplacement === DEFAULT_REDACTION_TEXT
  ) {
    return DEFAULT_RESOLVED_STRATEGIES;
  }

  if (value === undefined) {
    return Object.freeze({
      password: Object.freeze({ replacement: defaultPasswordReplacement }),
      token: Object.freeze({ replacement: defaultTokenReplacement }),
      email: Object.freeze({ visibleLocalCharacters: 1 }),
      phone: Object.freeze({ visibleLastDigits: 4 }),
      creditCard: Object.freeze({ visibleLastDigits: 4 }),
      ip: Object.freeze({ replacement: defaultGenericReplacement }),
      generic: Object.freeze({ replacement: defaultGenericReplacement }),
    });
  }

  const entries = readConfigEntries(value, 'strategies', STRATEGY_CATEGORY_KEYS);

  const generic = validateReplacementStrategy(
    entries.get('generic'),
    'strategies.generic',
    defaultGenericReplacement,
  );

  return Object.freeze({
    password: validateReplacementStrategy(
      entries.get('password'),
      'strategies.password',
      defaultPasswordReplacement,
    ),
    token: validateReplacementStrategy(
      entries.get('token'),
      'strategies.token',
      defaultTokenReplacement,
    ),
    email: validateEmailStrategy(entries.get('email')),
    phone: validateDigitStrategy(entries.get('phone'), 'strategies.phone'),
    creditCard: validateDigitStrategy(entries.get('creditCard'), 'strategies.creditCard'),
    ip: validateReplacementStrategy(entries.get('ip'), 'strategies.ip', generic.replacement),
    generic,
  });
}

function validateCustomPatterns(
  value: unknown,
  defaultReplacement: string,
  rejectUnsafeCustomPatterns: boolean,
): readonly CompiledCustomPattern[] {
  if (value === undefined) {
    return EMPTY_CUSTOM_PATTERNS;
  }

  if (!Array.isArray(value)) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "customPatterns" must be an array of { name, pattern, replacement? } objects.',
    );
  }

  const compiled: CompiledCustomPattern[] = [];

  for (let i = 0; i < value.length; i += 1) {
    const item: unknown = value[i];
    const sectionName = `customPatterns[${String(i)}]`;
    const entries = readConfigEntries(item, sectionName, CUSTOM_PATTERN_KEYS);

    const name = validateNonEmptyString(entries.get('name'), `${sectionName}.name`);
    assertSafeConfigKeyName(name, `${sectionName}.name`);
    const pattern = entries.get('pattern');

    if (!(pattern instanceof RegExp)) {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: "${sectionName}.pattern" must be a RegExp instance (for example /EMP-\\d{5}/g).`,
      );
    }

    if (rejectUnsafeCustomPatterns && !isSafeCustomPattern(pattern)) {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: "${sectionName}.pattern" contains nested quantifiers or backtracking-prone wildcards.`,
      );
    }

    const rawReplacement = entries.get('replacement');
    const replacement =
      rawReplacement === undefined
        ? defaultReplacement
        : validateNonEmptyString(rawReplacement, `${sectionName}.replacement`);

    compiled.push(
      Object.freeze({
        name,
        source: pattern.source,
        flags: pattern.flags,
        replacement,
      }),
    );
  }

  return Object.freeze(compiled);
}

function validateCustomStrategies(value: unknown): ReadonlyMap<string, CustomMaskingStrategy> {
  if (value === undefined) {
    return EMPTY_CUSTOM_STRATEGIES;
  }

  const entries = readConfigEntries(value, 'customStrategies');
  const resolved = new Map<string, CustomMaskingStrategy>();

  for (const [key, strategyFn] of entries) {
    if (tokenizeKey(key).length === 0) {
      throw new MaskoraConfigurationError(
        'Invalid Maskora configuration: "customStrategies" keys must be non-empty field names.',
      );
    }

    assertSafeConfigKeyName(key, 'customStrategies');

    if (typeof strategyFn !== 'function') {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: "customStrategies['${key}']" must be a function returning a masked string.`,
      );
    }

    const normalized = normalizeKey(key);
    if (resolved.has(normalized)) {
      throw new MaskoraConfigurationError(
        `Invalid Maskora configuration: duplicate normalized key "${normalized}" in "customStrategies".`,
      );
    }

    resolved.set(normalized, strategyFn as CustomMaskingStrategy);
  }

  return resolved;
}

/**
 * Validates and resolves user-supplied `MaskoraOptions` into an immutable configuration object.
 * Never mutates or freezes the original caller configuration.
 */
export function validateAndResolveOptions(options: MaskoraOptions = {}): ResolvedMaskoraOptions {
  if (!isPlainConfigObject(options)) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "options" must be a plain object (or omitted for defaults).',
    );
  }

  const keys = Object.keys(options);
  if (keys.length === 0) {
    return Object.freeze({
      replacement: DEFAULT_REDACTION_TEXT,
      maskingCharacter: DEFAULT_MASKING_CHARACTER,
      maxDepth: DEFAULT_LIMITS.maxDepth,
      maxInputLength: DEFAULT_LIMITS.maxStringLength,
      limits: DEFAULT_LIMITS,
      failureMode: 'throw',
      onError: undefined,
      sensitiveKeys: EMPTY_SENSITIVE_KEYS,
      detectors: DEFAULT_DETECTOR_SETTINGS,
      strategies: DEFAULT_RESOLVED_STRATEGIES,
      customPatterns: EMPTY_CUSTOM_PATTERNS,
      rejectUnsafeCustomPatterns: false,
      customStrategies: EMPTY_CUSTOM_STRATEGIES,
    });
  }

  const topEntries = readConfigEntries(options, 'options', TOP_LEVEL_KEYS);

  const rawRejectUnsafePatterns = topEntries.get('rejectUnsafeCustomPatterns');
  if (rawRejectUnsafePatterns !== undefined && typeof rawRejectUnsafePatterns !== 'boolean') {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "rejectUnsafeCustomPatterns" must be a boolean (true or false).',
    );
  }
  const rejectUnsafeCustomPatterns = rawRejectUnsafePatterns ?? false;

  const rawMaskingChar = topEntries.get('maskingCharacter');
  const hasExplicitMaskingChar = rawMaskingChar !== undefined;
  const maskingCharacter = hasExplicitMaskingChar
    ? validateMaskingCharacter(rawMaskingChar)
    : DEFAULT_MASKING_CHARACTER;

  const rawReplacement = topEntries.get('replacement');
  const hasExplicitReplacement = rawReplacement !== undefined;
  const replacement = hasExplicitReplacement
    ? validateNonEmptyString(rawReplacement, 'replacement')
    : DEFAULT_REDACTION_TEXT;

  const limits = validateLimits(
    topEntries.get('limits'),
    topEntries.get('maxDepth'),
    topEntries.get('maxInputLength'),
  );
  const failureMode = validateFailureMode(topEntries.get('failureMode'));
  const onError = validateErrorHandler(topEntries.get('onError'));

  const rawSensitiveKeys = topEntries.get('sensitiveKeys');
  const sensitiveKeys =
    rawSensitiveKeys === undefined ? EMPTY_SENSITIVE_KEYS : validateSensitiveKeys(rawSensitiveKeys);

  const detectors = validateDetectors(topEntries.get('detectors'));

  const defaultMaskRun = maskingCharacter.repeat(8);
  const defaultGenericReplacement = hasExplicitReplacement
    ? replacement
    : hasExplicitMaskingChar
      ? defaultMaskRun
      : DEFAULT_REDACTION_TEXT;

  const defaultTokenReplacement = hasExplicitReplacement ? replacement : DEFAULT_REDACTION_TEXT;

  const strategies = validateStrategies(
    topEntries.get('strategies'),
    defaultMaskRun,
    defaultTokenReplacement,
    defaultGenericReplacement,
  );

  const customPatterns = validateCustomPatterns(
    topEntries.get('customPatterns'),
    strategies.generic.replacement,
    rejectUnsafeCustomPatterns,
  );

  const customStrategies = validateCustomStrategies(topEntries.get('customStrategies'));

  return Object.freeze({
    replacement: strategies.generic.replacement,
    maskingCharacter,
    maxDepth: limits.maxDepth,
    maxInputLength: limits.maxStringLength,
    limits,
    failureMode,
    onError,
    sensitiveKeys,
    detectors,
    strategies,
    customPatterns,
    rejectUnsafeCustomPatterns,
    customStrategies,
  });
}
