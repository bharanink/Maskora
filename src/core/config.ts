/**
 * Core configuration types, defaults, and resolved configuration structures for Maskora.
 */

import { MaskoraConfigurationError, type MaskoraError } from '../utils/safe-object';

export const DEFAULT_REDACTION_TEXT = '[REDACTED]';
export const DEFAULT_MASKING_CHARACTER = '*';
export const DEFAULT_MAX_DEPTH = 64;
export const DEFAULT_MAX_NODES = 10_000;
export const DEFAULT_MAX_STRING_LENGTH = 100_000;
export const DEFAULT_MAX_ARRAY_LENGTH = 5_000;
export const DEFAULT_MAX_INPUT_LENGTH = DEFAULT_MAX_STRING_LENGTH;

/**
 * Failure policy when a custom strategy or hostile object (`Proxy`) inspection fails:
 * - `'throw'` (default): throws a sanitized `MaskoraMaskingError` (no raw secrets).
 * - `'redact'`: fails closed to `'[REDACTED]'` and reports via `onError` if provided.
 */
export type FailureMode = 'throw' | 'redact';

/**
 * Callback invoked with sanitized errors when masking or inspection fails.
 * Never receives raw sensitive input values.
 */
export type MaskoraErrorHandler = (error: MaskoraError) => void;

/**
 * Built-in value/format detector identifiers.
 */
export type DetectorName = keyof ResolvedDetectorSettings;

/**
 * Resource limits guarding against deeply nested objects, node-graph bombs, oversized strings,
 * and giant sparse arrays.
 */
export interface ResourceLimits {
  /** Maximum object/array nesting depth. @default 64 */
  readonly maxDepth?: number;
  /** Maximum total object/array/Map/Set/Error nodes visited per call. @default 10_000 */
  readonly maxNodes?: number;
  /** Maximum string length processed before capping to generic replacement. @default 100_000 */
  readonly maxStringLength?: number;
  /** Maximum array length inspected before truncating excess elements safely. @default 5_000 */
  readonly maxArrayLength?: number;
}

export interface ResolvedResourceLimits {
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxStringLength: number;
  readonly maxArrayLength: number;
}

export interface MaskoraConfig {
  /** Replacement string used by generic and token redaction strategies. @default '[REDACTED]' */
  readonly replacement?: string;
  /** Maximum traversal depth to guard against deeply nested structures. @default 64 */
  readonly maxDepth?: number;
}

export interface ResolvedMaskoraConfig {
  readonly replacement: string;
  readonly maxDepth: number;
}

/**
 * Toggle settings for built-in value and format detectors.
 * Disabling value detectors does not disable explicit `sensitiveKeys` or built-in key matching.
 */
export interface DetectorSettings {
  /** Detect email addresses in values and text. @default true */
  readonly email?: boolean;
  /** Detect formatted and contextual phone numbers. @default true */
  readonly phone?: boolean;
  /** Detect structural 3-part JWT-like tokens (does not verify signatures). @default true */
  readonly jwt?: boolean;
  /** Detect Luhn-valid payment card numbers. @default true */
  readonly creditCard?: boolean;
  /** Scan unstructured text strings for key-value pairs and inline secrets. @default true */
  readonly text?: boolean;
  /** Detect and sanitize sensitive query parameters and passwords in URLs. @default true */
  readonly url?: boolean;
  /** Detect recognizable API-key prefixes, Bearer tokens, and PEM private keys. @default true */
  readonly apiKey?: boolean;
  /** Detect passwords and sensitive query parameters in database URIs. @default true */
  readonly connectionString?: boolean;
  /** Parse and recursively sanitize serialized JSON object/array strings. @default true */
  readonly jsonString?: boolean;
  /** Apply user-supplied `customPatterns`. @default true */
  readonly customPatterns?: boolean;
  /** Convenience toggle enabling or disabling both IPv4 and IPv6 address detection (`ipv4`/`ipv6` override). @default false */
  readonly ip?: boolean;
  /** Detect and mask IPv4 addresses (`0.0.0.0` - `255.255.255.255`). @default false */
  readonly ipv4?: boolean;
  /** Detect and mask IPv6 addresses (full, `::`-compressed, IPv4-mapped, bracketed). @default false */
  readonly ipv6?: boolean;
}

export interface ResolvedDetectorSettings {
  readonly email: boolean;
  readonly phone: boolean;
  readonly jwt: boolean;
  readonly creditCard: boolean;
  readonly text: boolean;
  readonly url: boolean;
  readonly apiKey: boolean;
  readonly connectionString: boolean;
  readonly jsonString: boolean;
  readonly customPatterns: boolean;
  readonly ipv4: boolean;
  readonly ipv6: boolean;
}

export interface ReplacementStrategyOptions {
  /** Custom fixed replacement text for this category (e.g. `'[HIDDEN]'`). */
  readonly replacement?: string;
}

export interface EmailStrategyOptions {
  /** Number of leading local-part characters kept visible (`'j***@gmail.com'`). @default 1 */
  readonly visibleLocalCharacters?: number;
}

export interface DigitVisibilityStrategyOptions {
  /** Number of trailing digits kept visible (`'******3210'`). @default 4 */
  readonly visibleLastDigits?: number;
}

/**
 * Per-category masking formatter configuration.
 */
export interface StrategySettings {
  readonly password?: ReplacementStrategyOptions;
  readonly token?: ReplacementStrategyOptions;
  readonly email?: EmailStrategyOptions;
  readonly phone?: DigitVisibilityStrategyOptions;
  readonly creditCard?: DigitVisibilityStrategyOptions;
  readonly ip?: ReplacementStrategyOptions;
  readonly generic?: ReplacementStrategyOptions;
}

export interface ResolvedStrategySettings {
  readonly password: {
    readonly replacement: string;
  };
  readonly token: {
    readonly replacement: string;
  };
  readonly email: {
    readonly visibleLocalCharacters: number;
  };
  readonly phone: {
    readonly visibleLastDigits: number;
  };
  readonly creditCard: {
    readonly visibleLastDigits: number;
  };
  readonly ip: {
    readonly replacement: string;
  };
  readonly generic: {
    readonly replacement: string;
  };
}

/**
 * Custom regular-expression detection rule applied to string values and free text.
 */
export interface CustomPattern {
  /** Unique descriptive name for the rule (cannot be `__proto__`, `constructor`, or `prototype`). */
  readonly name: string;
  /** Regular expression matching sensitive substrings (never mutated internally). */
  readonly pattern: RegExp;
  /** Replacement text for matched substrings. Defaults to configured generic replacement. */
  readonly replacement?: string;
}

export interface CompiledCustomPattern {
  readonly name: string;
  readonly source: string;
  readonly flags: string;
  readonly replacement: string;
}

/**
 * Field-specific masking formatter returning a non-empty masked string.
 */
export type CustomMaskingStrategy = (value: unknown) => string;

/**
 * Complete configuration accepted by `createMaskora(options)`.
 *
 * @example
 * ```ts
 * const options: MaskoraOptions = {
 *   sensitiveKeys: ['employeeId', 'salary'],
 *   strategies: {
 *     password: { replacement: '[HIDDEN]' },
 *     email: { visibleLocalCharacters: 2 },
 *   },
 * };
 * const maskora = createMaskora(options);
 * ```
 */
export interface MaskoraOptions {
  /** Additional custom property names, HTTP headers, or query parameters to treat as sensitive. */
  readonly sensitiveKeys?: readonly string[];
  /** Single visible character used in mask runs (e.g. `'*'` or `'#'`). @default '*' */
  readonly maskingCharacter?: string;
  /** Default replacement string for redacted tokens and generic secrets. @default '[REDACTED]' */
  readonly replacement?: string;
  /** Legacy alias for `limits.maxDepth`. Specify either `maxDepth` or `limits.maxDepth`, not both. */
  readonly maxDepth?: number;
  /** Legacy alias for `limits.maxStringLength`. Specify either one, not both. */
  readonly maxInputLength?: number;
  /** Safety resource bounds for nested objects, node counts, strings, and arrays. */
  readonly limits?: ResourceLimits;
  /** Failure policy for custom strategy or hostile `Proxy` inspection errors. @default 'throw' */
  readonly failureMode?: FailureMode;
  /** Safe error callback invoked with sanitized errors (never receives raw secret values). */
  readonly onError?: MaskoraErrorHandler;
  /** Enable or disable built-in value and format detectors. */
  readonly detectors?: DetectorSettings;
  /** Override masking formatters for built-in categories. */
  readonly strategies?: StrategySettings;
  /** Additional custom `RegExp` rules applied to string values and text. */
  readonly customPatterns?: readonly CustomPattern[];
  /** Reject `customPatterns` containing nested-quantifier ReDoS hazards at configuration time. @default false */
  readonly rejectUnsafeCustomPatterns?: boolean;
  /** Field-specific custom masking functions keyed by normalized property name. */
  readonly customStrategies?: Readonly<Record<string, CustomMaskingStrategy>>;
}

export interface ResolvedMaskoraOptions {
  readonly replacement: string;
  readonly maskingCharacter: string;
  readonly maxDepth: number;
  readonly maxInputLength: number;
  readonly limits: ResolvedResourceLimits;
  readonly failureMode: FailureMode;
  readonly onError: MaskoraErrorHandler | undefined;
  readonly sensitiveKeys: ReadonlySet<string>;
  readonly detectors: ResolvedDetectorSettings;
  readonly strategies: ResolvedStrategySettings;
  readonly customPatterns: readonly CompiledCustomPattern[];
  readonly rejectUnsafeCustomPatterns: boolean;
  readonly customStrategies: ReadonlyMap<string, CustomMaskingStrategy>;
}

/**
 * Read-only, sanitized snapshot of an instance's active configuration.
 * Excludes function references, raw secret keys, and custom regex bodies.
 */
export interface MaskoraPublicConfiguration {
  readonly replacement: string;
  readonly maskingCharacter: string;
  readonly failureMode: FailureMode;
  readonly hasErrorHandler: boolean;
  readonly limits: ResolvedResourceLimits;
  readonly detectors: ResolvedDetectorSettings;
  readonly strategies: ResolvedStrategySettings;
  readonly customSensitiveKeyCount: number;
  readonly customPatternCount: number;
  readonly customStrategyCount: number;
  readonly rejectUnsafeCustomPatterns: boolean;
}

/**
 * Read-only, safe runtime diagnostic summary returned by `maskora.diagnostics()`.
 * Never contains raw secret values, mutable internal references, or custom regex bodies.
 */
export interface MaskoraDiagnostics {
  readonly version: string;
  readonly activeDetectors: readonly DetectorName[];
  readonly customSensitiveKeyCount: number;
  readonly customPatternCount: number;
  readonly customStrategyCount: number;
  readonly limits: ResolvedResourceLimits;
  readonly failureMode: FailureMode;
  readonly hasErrorHandler: boolean;
}

export const DEFAULT_CONFIG: ResolvedMaskoraConfig = Object.freeze({
  replacement: DEFAULT_REDACTION_TEXT,
  maxDepth: DEFAULT_MAX_DEPTH,
});

export const DEFAULT_LIMITS: ResolvedResourceLimits = Object.freeze({
  maxDepth: DEFAULT_MAX_DEPTH,
  maxNodes: DEFAULT_MAX_NODES,
  maxStringLength: DEFAULT_MAX_STRING_LENGTH,
  maxArrayLength: DEFAULT_MAX_ARRAY_LENGTH,
});

export const DEFAULT_DETECTOR_SETTINGS: ResolvedDetectorSettings = Object.freeze({
  email: true,
  phone: true,
  jwt: true,
  creditCard: true,
  text: true,
  url: true,
  apiKey: true,
  connectionString: true,
  jsonString: true,
  customPatterns: true,
  ipv4: false,
  ipv6: false,
});

/**
 * Resolves Phase 1/2 basic configuration against safe defaults without mutating input.
 */
export function resolveConfig(config: MaskoraConfig = {}): ResolvedMaskoraConfig {
  const replacement = config.replacement ?? DEFAULT_CONFIG.replacement;
  const maxDepth = config.maxDepth ?? DEFAULT_CONFIG.maxDepth;

  if (typeof replacement !== 'string' || replacement.trim().length === 0) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "replacement" must be a non-empty string (e.g. "[REDACTED]").',
    );
  }

  if (typeof maxDepth !== 'number' || !Number.isInteger(maxDepth) || maxDepth < 1) {
    throw new MaskoraConfigurationError(
      'Invalid Maskora configuration: "maxDepth" must be a positive integer (>= 1). Example: { maxDepth: 64 }.',
    );
  }

  return Object.freeze({
    replacement,
    maxDepth,
  });
}
