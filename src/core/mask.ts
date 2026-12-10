/**
 * Core masking pipeline, `createMaskora` factory API, diagnostics, and `mask` / `maskText` entry points.
 */

import { maskTextWithOptions } from '../detectors/text-detector';
import { PACKAGE_METADATA } from '../utils/index';
import {
  resolveConfig,
  type DetectorName,
  type MaskoraConfig,
  type MaskoraDiagnostics,
  type MaskoraOptions,
  type MaskoraPublicConfiguration,
  type ResolvedMaskoraConfig,
  type ResolvedMaskoraOptions,
} from './config';
import { resolveKeyRules } from './rules';
import { traverseAndMask, type MaskedError } from './traversal';
import { validateAndResolveOptions } from './validator';

export interface MaskOptions {
  readonly config?: MaskoraConfig;
}

export interface MaskContext {
  readonly config: ResolvedMaskoraConfig;
}

/**
 * Configured, immutable Maskora sanitizer instance returned by `createMaskora()`.
 */
export interface MaskoraInstance {
  /**
   * Returns a deeply sanitized copy of `data` without mutating the original value.
   * `Error` instances are converted into plain `MaskedError` objects.
   */
  mask(data: Error): MaskedError;
  mask<T>(data: T): T;

  /**
   * Scans and masks sensitive values inside a plain string, URL, connection string,
   * serialized JSON payload, or multi-secret log message.
   */
  maskText(text: string): string;

  /**
   * Checks whether `key` (field name, header name, or query parameter) is classified as sensitive
   * under this instance's built-in rules, `sensitiveKeys`, or `customStrategies`.
   */
  isSensitiveKey(key: string): boolean;

  /**
   * Returns a deeply frozen, sanitized view of active configuration settings.
   * Does not expose callback functions, raw key lists, or custom regular expressions.
   */
  getConfiguration(): MaskoraPublicConfiguration;

  /**
   * Returns a read-only diagnostic snapshot describing Maskora version, active detectors,
   * rule counts, and enforced resource limits. Never contains sensitive values.
   */
  diagnostics(): MaskoraDiagnostics;
}

function buildPublicConfiguration(resolved: ResolvedMaskoraOptions): MaskoraPublicConfiguration {
  return Object.freeze({
    replacement: resolved.replacement,
    maskingCharacter: resolved.maskingCharacter,
    failureMode: resolved.failureMode,
    hasErrorHandler: resolved.onError !== undefined,
    limits: resolved.limits,
    detectors: resolved.detectors,
    strategies: resolved.strategies,
    customSensitiveKeyCount: resolved.sensitiveKeys.size,
    customPatternCount: resolved.customPatterns.length,
    customStrategyCount: resolved.customStrategies.size,
    rejectUnsafeCustomPatterns: resolved.rejectUnsafeCustomPatterns,
  });
}

function buildDiagnostics(resolved: ResolvedMaskoraOptions): MaskoraDiagnostics {
  const detectorKeys = Object.keys(resolved.detectors) as DetectorName[];
  const activeDetectors = Object.freeze(
    detectorKeys.filter((name) => resolved.detectors[name]).sort(),
  );

  return Object.freeze({
    version: PACKAGE_METADATA.version,
    activeDetectors,
    customSensitiveKeyCount: resolved.sensitiveKeys.size,
    customPatternCount: resolved.customPatterns.length,
    customStrategyCount: resolved.customStrategies.size,
    limits: resolved.limits,
    failureMode: resolved.failureMode,
    hasErrorHandler: resolved.onError !== undefined,
  });
}

/**
 * Creates a normalized Phase 1/2 masking context from basic options.
 */
export function createMaskContext(options: MaskOptions = {}): MaskContext {
  return Object.freeze({
    config: resolveConfig(options.config),
  });
}

/**
 * Creates an immutable, configured Maskora instance.
 * Configuration is validated and frozen at creation time and cannot be mutated afterward.
 *
 * @example
 * ```ts
 * const maskora = createMaskora({
 *   sensitiveKeys: ['employeeId', 'salary'],
 *   strategies: { password: { replacement: '[HIDDEN]' } },
 * });
 * const safe = maskora.mask({ employeeId: 'EMP10234', password: 'demo' });
 * ```
 */
export function createMaskora(options: MaskoraOptions = {}): MaskoraInstance {
  const resolved = validateAndResolveOptions(options);
  const publicConfiguration = buildPublicConfiguration(resolved);
  const diagnosticSnapshot = buildDiagnostics(resolved);

  function maskWithInstance(data: Error): MaskedError;
  function maskWithInstance<T>(data: T): T;
  function maskWithInstance(data: unknown): unknown {
    return traverseAndMask(data, resolved);
  }

  function maskTextWithInstance(text: string): string {
    return maskTextWithOptions(text, resolved, traverseAndMask);
  }

  function isSensitiveKeyWithInstance(key: string): boolean {
    if (typeof key !== 'string' || key.length === 0) {
      return false;
    }
    const rules = resolveKeyRules(key, resolved);
    return (
      rules.customStrategy !== null || rules.isCustomSensitiveKey || rules.builtInCategory !== null
    );
  }

  function getConfiguration(): MaskoraPublicConfiguration {
    return publicConfiguration;
  }

  function diagnostics(): MaskoraDiagnostics {
    return diagnosticSnapshot;
  }

  return Object.freeze({
    mask: maskWithInstance,
    maskText: maskTextWithInstance,
    isSensitiveKey: isSensitiveKeyWithInstance,
    getConfiguration,
    diagnostics,
  });
}

const DEFAULT_MASKORA_INSTANCE = createMaskora();

/**
 * Returns a deeply sanitized copy of `data` with detected sensitive fields and values masked.
 *
 * - Never mutates the original input object or nested structures.
 * - Never invokes getter properties during inspection.
 * - Replaces circular references with `"[Circular]"`.
 * - Converts `Error` instances into sanitized plain objects (`MaskedError`).
 *
 * Note: Automated detection is best-effort using explicit field-name matching, configured rules,
 * and structural value patterns, and cannot guarantee detection of every sensitive value.
 *
 * @example
 * ```ts
 * const safeData = mask({ email: 'john@gmail.com', password: 'secret' });
 * ```
 */
export function mask(data: Error, options?: MaskOptions): MaskedError;
export function mask<T>(data: T, options?: MaskOptions): T;
export function mask(data: unknown, options?: MaskOptions): unknown {
  if (options?.config === undefined) {
    return DEFAULT_MASKORA_INSTANCE.mask(data);
  }

  const context = createMaskContext(options);
  const resolved = validateAndResolveOptions({
    replacement: context.config.replacement,
    maxDepth: context.config.maxDepth,
  });
  return traverseAndMask(data, resolved);
}

/**
 * Masks sensitive information inside plain text, URLs, connection strings, serialized JSON,
 * key-value pairs, API keys, emails, JWT-shaped tokens, credit cards, and contextual phones.
 *
 * @example
 * ```ts
 * const safeText = maskText('Login failed for john@gmail.com');
 * ```
 */
export function maskText(text: string, options?: MaskOptions): string {
  if (options?.config === undefined) {
    return DEFAULT_MASKORA_INSTANCE.maskText(text);
  }

  const context = createMaskContext(options);
  const resolved = validateAndResolveOptions({
    replacement: context.config.replacement,
    maxDepth: context.config.maxDepth,
  });
  return maskTextWithOptions(text, resolved, traverseAndMask);
}
