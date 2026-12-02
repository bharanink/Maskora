/**
 * Reconstructs a sanitized `Error` instance from Maskora's masked output so logger
 * serializers (such as Pino's `err` serializer and Winston's `errors` format)
 * preserve `Error` semantics without exposing raw sensitive values.
 */

import { type MaskoraInstance } from '../../core/mask';
import {
  MaskoraError,
  defineSafeProperty,
  getOwnEnumerableDataEntries,
} from '../../utils/safe-object';

/**
 * Converts an `Error` into a new, sanitized `Error` instance using the given Maskora instance.
 * Never mutates the original `Error`, never invokes arbitrary getters, and never leaks raw secrets.
 */
export function toSafeError(error: Error, maskora: MaskoraInstance): Error {
  try {
    const masked = maskora.mask(error);
    const safeError = new Error(masked.message);

    Object.defineProperty(safeError, 'name', {
      value: masked.name,
      writable: true,
      enumerable: false,
      configurable: true,
    });

    if (typeof masked.stack === 'string') {
      Object.defineProperty(safeError, 'stack', {
        value: masked.stack,
        writable: true,
        enumerable: false,
        configurable: true,
      });
    }

    if ('cause' in masked && masked.cause !== undefined) {
      Object.defineProperty(safeError, 'cause', {
        value: masked.cause,
        writable: true,
        enumerable: false,
        configurable: true,
      });
    }

    const entries = getOwnEnumerableDataEntries(masked);
    for (const [key, value] of entries) {
      if (key === 'name' || key === 'message' || key === 'stack' || key === 'cause') {
        continue;
      }
      defineSafeProperty(safeError as unknown as Record<string, unknown>, key, value);
    }

    return safeError;
  } catch (err) {
    if (err instanceof MaskoraError) {
      throw err;
    }
    throw new MaskoraError('Maskora: unable to safely sanitize error object.');
  }
}
