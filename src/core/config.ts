/**
 * Core configuration types and defaults for Maskora.
 */

import { MaskoraError } from '../utils/safe-object';

export const DEFAULT_REDACTION_TEXT = '[REDACTED]';
export const DEFAULT_MAX_DEPTH = 64;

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

export const DEFAULT_CONFIG: ResolvedMaskoraConfig = Object.freeze({
  replacement: DEFAULT_REDACTION_TEXT,
  maxDepth: DEFAULT_MAX_DEPTH,
});

/**
 * Resolves user-supplied configuration against safe defaults without mutating input.
 */
export function resolveConfig(config: MaskoraConfig = {}): ResolvedMaskoraConfig {
  const replacement = config.replacement ?? DEFAULT_CONFIG.replacement;
  const maxDepth = config.maxDepth ?? DEFAULT_CONFIG.maxDepth;

  if (typeof replacement !== 'string' || replacement.length === 0) {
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
