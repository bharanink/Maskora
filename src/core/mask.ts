/**
 * Core masking pipeline and public `mask` entry point.
 */

import { resolveConfig, type MaskoraConfig, type ResolvedMaskoraConfig } from './config';
import { traverseAndMask, type MaskedError } from './traversal';

export interface MaskOptions {
  readonly config?: MaskoraConfig;
}

export interface MaskContext {
  readonly config: ResolvedMaskoraConfig;
}

/**
 * Creates a normalized masking context from user options.
 */
export function createMaskContext(options: MaskOptions = {}): MaskContext {
  return Object.freeze({
    config: resolveConfig(options.config),
  });
}

/**
 * Returns a deeply sanitized copy of `data` with detected sensitive fields and values masked.
 *
 * - Never mutates the original input object or nested structures.
 * - Never invokes getter properties during inspection.
 * - Replaces circular references with `"[Circular]"`.
 * - Converts `Error` instances into sanitized plain objects (`MaskedError`).
 *
 * Note: Automated detection uses explicit field-name matching and structural value patterns,
 * and cannot guarantee detection of every sensitive value.
 */
export function mask(data: Error, options?: MaskOptions): MaskedError;
export function mask<T>(data: T, options?: MaskOptions): T;
export function mask(data: unknown, options: MaskOptions = {}): unknown {
  const context = createMaskContext(options);
  return traverseAndMask(data, context.config);
}
