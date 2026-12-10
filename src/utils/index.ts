/**
 * Internal utilities barrel.
 */

export { extractDigits, isValidLuhn } from './luhn';
export { normalizeKey, tokenizeKey } from './normalize-key';
export {
  MaskoraConfigurationError,
  MaskoraError,
  MaskoraIntegrationError,
  MaskoraMaskingError,
  defineSafeProperty,
  getOwnDataProperty,
  getOwnEnumerableDataEntries,
  isPlainOrCustomObject,
} from './safe-object';

export type PlainRecord = Record<string, unknown>;

export interface PackageMetadata {
  readonly name: string;
  readonly version: string;
}

export const PACKAGE_METADATA: PackageMetadata = Object.freeze({
  name: 'maskora',
  version: '0.1.2',
});
