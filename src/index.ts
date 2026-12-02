/**
 * Maskora — Protect Sensitive Data. Simplify Development.
 */

export {
  DEFAULT_CONFIG,
  DEFAULT_MAX_DEPTH,
  DEFAULT_REDACTION_TEXT,
  resolveConfig,
  type MaskoraConfig,
  type ResolvedMaskoraConfig,
} from './core/config';
export type { DetectionFinding, Detector } from './core/detector';
export { createMaskContext, mask, type MaskContext, type MaskOptions } from './core/mask';
export type { MaskRule, RuleMatch, RuleTarget, SensitiveCategory } from './core/rules';
export type { MaskedError } from './core/traversal';
export type { MaskingStrategy, StrategyContext } from './strategies/index';
export { PACKAGE_METADATA, type PackageMetadata, type PlainRecord } from './utils/index';
export { MaskoraError } from './utils/safe-object';
