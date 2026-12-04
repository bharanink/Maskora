/**
 * Strategy contracts and built-in masking functions.
 */

export { maskCreditCard } from './credit-card';
export { maskEmail, type EmailMaskingOptions } from './email';
export { maskGeneric, maskTrailingDigits, type DigitMaskingOptions } from './generic';
export { DEFAULT_PASSWORD_MASK, maskPassword } from './password';
export { maskPhone } from './phone';
export { maskToken } from './token';

export interface StrategyContext {
  readonly fieldPath: readonly string[];
  readonly ruleId?: string;
}

export type MaskingStrategy = (value: unknown, context: StrategyContext) => unknown;
