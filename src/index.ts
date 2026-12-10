/**
 * Maskora — Protect Sensitive Data. Simplify Development.
 */

export {
  DEFAULT_CONFIG,
  DEFAULT_DETECTOR_SETTINGS,
  DEFAULT_LIMITS,
  DEFAULT_MASKING_CHARACTER,
  DEFAULT_MAX_ARRAY_LENGTH,
  DEFAULT_MAX_DEPTH,
  DEFAULT_MAX_INPUT_LENGTH,
  DEFAULT_MAX_NODES,
  DEFAULT_MAX_STRING_LENGTH,
  DEFAULT_REDACTION_TEXT,
  resolveConfig,
  type CustomMaskingStrategy,
  type CustomPattern,
  type DetectorName,
  type DetectorSettings,
  type DigitVisibilityStrategyOptions,
  type EmailStrategyOptions,
  type FailureMode,
  type MaskoraConfig,
  type MaskoraDiagnostics,
  type MaskoraErrorHandler,
  type MaskoraOptions,
  type MaskoraPublicConfiguration,
  type ReplacementStrategyOptions,
  type ResolvedDetectorSettings,
  type ResolvedMaskoraConfig,
  type ResolvedResourceLimits,
  type ResourceLimits,
  type StrategySettings,
} from './core/config';
export { isSafeCustomPattern, type DetectionFinding, type Detector } from './core/detector';
export {
  createMaskContext,
  createMaskora,
  mask,
  maskText,
  type MaskContext,
  type MaskOptions,
  type MaskoraInstance,
} from './core/mask';
export type { MaskRule, RuleMatch, RuleTarget, SensitiveCategory } from './core/rules';
export type { MaskedError } from './core/traversal';
export type { MaskingStrategy, StrategyContext } from './strategies/index';
export { PACKAGE_METADATA, type PackageMetadata, type PlainRecord } from './utils/index';
export {
  MaskoraConfigurationError,
  MaskoraError,
  MaskoraIntegrationError,
  MaskoraMaskingError,
} from './utils/safe-object';
