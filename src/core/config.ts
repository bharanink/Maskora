/**
 * Core configuration types, defaults, and resolved configuration structures for Maskora.
 */

import { MaskoraError } from '../utils/safe-object';

export const DEFAULT_REDACTION_TEXT = '[REDACTED]';
export const DEFAULT_MASKING_CHARACTER = '*';
export const DEFAULT_MAX_DEPTH = 64;
export const DEFAULT_MAX_NODES = 10_000;
export const DEFAULT_MAX_STRING_LENGTH = 100_000;
export const DEFAULT_MAX_ARRAY_LENGTH = 5_000;
export const DEFAULT_MAX_INPUT_LENGTH = DEFAULT_MAX_STRING_LENGTH;

export type FailureMode = 'throw' | 'redact';
export type MaskoraErrorHandler = (error: MaskoraError) => void;

export interface ResourceLimits {
  /** Maximum object/array nesting depth (default: 64). */
  readonly maxDepth?: number;
  /** Maximum total object/array/Map/Set/Error nodes visited per call (default: 10,000). */
  readonly maxNodes?: number;
  /** Maximum string length processed before capping to generic replacement (default: 100,000). */
  readonly maxStringLength?: number;
  /** Maximum array length inspected before truncating excess elements safely (default: 5,000). */
  readonly maxArrayLength?: number;
}

export interface ResolvedResourceLimits {
  readonly maxDepth: number;
  readonly maxNodes: number;
  readonly maxStringLength: number;
  readonly maxArrayLength: number;
}

export interface MaskoraConfig {
  /** Replacement string used by generic and token redaction strategies. */
  readonly replacement?: string;
  /** Maximum traversal depth to guard against deeply nested structures. */
  readonly maxDepth?: number;
}

export interface ResolvedMaskoraConfig {
  readonly replacement: string;
  readonly maxDepth: number;
}

export interface DetectorSettings {
  readonly email?: boolean;
  readonly phone?: boolean;
  readonly jwt?: boolean;
  readonly creditCard?: boolean;
  readonly text?: boolean;
  readonly url?: boolean;
  readonly apiKey?: boolean;
  readonly connectionString?: boolean;
  readonly jsonString?: boolean;
  readonly customPatterns?: boolean;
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
}

export interface ReplacementStrategyOptions {
  readonly replacement?: string;
}

export interface EmailStrategyOptions {
  readonly visibleLocalCharacters?: number;
}

export interface DigitVisibilityStrategyOptions {
  readonly visibleLastDigits?: number;
}

export interface StrategySettings {
  readonly password?: ReplacementStrategyOptions;
  readonly token?: ReplacementStrategyOptions;
  readonly email?: EmailStrategyOptions;
  readonly phone?: DigitVisibilityStrategyOptions;
  readonly creditCard?: DigitVisibilityStrategyOptions;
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
  readonly generic: {
    readonly replacement: string;
  };
}

export interface CustomPattern {
  readonly name: string;
  readonly pattern: RegExp;
  readonly replacement?: string;
}

export interface CompiledCustomPattern {
  readonly name: string;
  readonly source: string;
  readonly flags: string;
  readonly replacement: string;
}

export type CustomMaskingStrategy = (value: unknown) => string;

export interface MaskoraOptions {
  readonly sensitiveKeys?: readonly string[];
  readonly maskingCharacter?: string;
  readonly replacement?: string;
  readonly maxDepth?: number;
  readonly maxInputLength?: number;
  readonly limits?: ResourceLimits;
  readonly failureMode?: FailureMode;
  readonly onError?: MaskoraErrorHandler;
  readonly detectors?: DetectorSettings;
  readonly strategies?: StrategySettings;
  readonly customPatterns?: readonly CustomPattern[];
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
  readonly customStrategies: ReadonlyMap<string, CustomMaskingStrategy>;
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
});

/**
 * Resolves Phase 1/2 basic configuration against safe defaults without mutating input.
 */
export function resolveConfig(config: MaskoraConfig = {}): ResolvedMaskoraConfig {
  const replacement = config.replacement ?? DEFAULT_CONFIG.replacement;
  const maxDepth = config.maxDepth ?? DEFAULT_CONFIG.maxDepth;

  if (typeof replacement !== 'string' || replacement.trim().length === 0) {
    throw new MaskoraError('Invalid configuration: replacement must be a non-empty string.');
  }

  if (typeof maxDepth !== 'number' || !Number.isInteger(maxDepth) || maxDepth < 1) {
    throw new MaskoraError('Invalid configuration: maxDepth must be a positive integer.');
  }

  return Object.freeze({
    replacement,
    maxDepth,
  });
}
