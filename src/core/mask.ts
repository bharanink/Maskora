/**
 * Core masking pipeline, `createMaskora` factory API, and `mask` / `maskText` entry points.
 */

import { maskTextWithOptions } from '../detectors/text-detector';
import {
  resolveConfig,
  type MaskoraConfig,
  type MaskoraOptions,
  type ResolvedMaskoraConfig,
} from './config';
import { traverseAndMask, type MaskedError } from './traversal';
import { validateAndResolveOptions } from './validator';

export interface MaskOptions {
  readonly config?: MaskoraConfig;
}

export interface MaskContext {
  readonly config: ResolvedMaskoraConfig;
}

export interface MaskoraInstance {
  mask(data: Error): MaskedError;
  mask<T>(data: T): T;
  maskText(text: string): string;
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
 */
export function createMaskora(options: MaskoraOptions = {}): MaskoraInstance {
  const resolved = validateAndResolveOptions(options);

  function maskWithInstance(data: Error): MaskedError;
  function maskWithInstance<T>(data: T): T;
  function maskWithInstance(data: unknown): unknown {
    return traverseAndMask(data, resolved);
  }

  function maskTextWithInstance(text: string): string {
    return maskTextWithOptions(text, resolved, traverseAndMask);
  }

  return Object.freeze({
    mask: maskWithInstance,
    maskText: maskTextWithInstance,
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
