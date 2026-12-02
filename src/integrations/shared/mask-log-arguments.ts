/**
 * Shared argument-masking helper for logger integrations.
 */

import { createMaskora, type MaskoraInstance } from '../../core/mask';
import { MaskoraError } from '../../utils/safe-object';
import { toSafeError } from './safe-error';

export interface MaskoraIntegrationOptions {
  readonly maskora?: MaskoraInstance;
}

const DEFAULT_INTEGRATION_MASKORA = createMaskora();

function isValidMaskoraInstance(value: unknown): value is MaskoraInstance {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<MaskoraInstance>;
  return typeof candidate.mask === 'function' && typeof candidate.maskText === 'function';
}

/**
 * Validates and resolves the `MaskoraInstance` used by a logger integration.
 */
export function resolveIntegrationMaskora(options?: MaskoraIntegrationOptions): MaskoraInstance {
  const rawOptions: unknown = options;
  if (rawOptions === undefined) {
    return DEFAULT_INTEGRATION_MASKORA;
  }

  if (typeof rawOptions !== 'object' || rawOptions === null || Array.isArray(rawOptions)) {
    throw new MaskoraError('Invalid integration options: expected a configuration object.');
  }

  const candidate = rawOptions as { maskora?: unknown };
  if (candidate.maskora === undefined) {
    return DEFAULT_INTEGRATION_MASKORA;
  }

  if (!isValidMaskoraInstance(candidate.maskora)) {
    throw new MaskoraError('Invalid integration options: maskora must be a valid MaskoraInstance.');
  }

  return candidate.maskora;
}

/**
 * Masks an array of logger arguments while preserving argument order, primitives,
 * structured objects, `Error` instances, and `null`/`undefined`.
 * Never mutates input arguments and never falls back to returning unmasked values.
 */
export function maskLogArguments(args: readonly unknown[], maskora: MaskoraInstance): unknown[] {
  try {
    const maskedArgs: unknown[] = new Array(args.length);

    for (let i = 0; i < args.length; i += 1) {
      const arg = args[i];

      if (arg === null || arg === undefined) {
        maskedArgs[i] = arg;
        continue;
      }

      if (typeof arg === 'string') {
        maskedArgs[i] = maskora.maskText(arg);
        continue;
      }

      if (arg instanceof Error) {
        maskedArgs[i] = toSafeError(arg, maskora);
        continue;
      }

      if (
        typeof arg === 'number' ||
        typeof arg === 'boolean' ||
        typeof arg === 'bigint' ||
        typeof arg === 'symbol'
      ) {
        maskedArgs[i] = arg;
        continue;
      }

      maskedArgs[i] = maskora.mask(arg);
    }

    return maskedArgs;
  } catch (err) {
    if (err instanceof MaskoraError) {
      throw err;
    }
    throw new MaskoraError('Maskora: unable to safely mask log arguments.');
  }
}
