/**
 * Shared argument-masking helper for logger integrations.
 */

import { createMaskora, type MaskoraInstance } from '../../core/mask';
import { MaskoraError, MaskoraIntegrationError } from '../../utils/safe-object';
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
    throw new MaskoraIntegrationError(
      'Invalid Maskora integration options: expected an options object (for example { maskora }).',
    );
  }

  const candidate = rawOptions as { maskora?: unknown };
  if (candidate.maskora === undefined) {
    return DEFAULT_INTEGRATION_MASKORA;
  }

  if (!isValidMaskoraInstance(candidate.maskora)) {
    throw new MaskoraIntegrationError(
      'Invalid Maskora integration options: "maskora" must be an instance returned by createMaskora().',
    );
  }

  return candidate.maskora;
}

/**
 * Masks a single logger argument cleanly without allocating an argument wrapper array.
 */
export function maskSingleLogArgument(arg: unknown, maskora: MaskoraInstance): unknown {
  if (arg === null || arg === undefined) {
    return arg;
  }

  const argType = typeof arg;
  if (argType === 'string') {
    return maskora.maskText(arg as string);
  }

  if (
    argType === 'number' ||
    argType === 'boolean' ||
    argType === 'bigint' ||
    argType === 'symbol'
  ) {
    return arg;
  }

  if (arg instanceof Error) {
    return toSafeError(arg, maskora);
  }

  return maskora.mask(arg);
}

/**
 * Invokes a logger method with masked arguments while avoiding extra array allocations
 * on common 0, 1, and 2-argument log calls.
 */
export function invokeMaskedLogMethod(
  method: (...args: unknown[]) => unknown,
  thisArg: unknown,
  args: readonly unknown[],
  maskora: MaskoraInstance,
): unknown {
  try {
    const len = args.length;
    if (len === 0) {
      return method.call(thisArg);
    }
    if (len === 1) {
      return method.call(thisArg, maskSingleLogArgument(args[0], maskora));
    }
    if (len === 2) {
      return method.call(
        thisArg,
        maskSingleLogArgument(args[0], maskora),
        maskSingleLogArgument(args[1], maskora),
      );
    }
    return method.apply(thisArg, maskLogArguments(args, maskora));
  } catch (err) {
    if (err instanceof MaskoraError) {
      throw err;
    }
    throw new MaskoraIntegrationError(
      'Maskora integration error: unable to safely mask log arguments.',
    );
  }
}

/**
 * Masks an array of logger arguments while preserving argument order, primitives,
 * structured objects, `Error` instances, and `null`/`undefined`.
 * Never mutates input arguments and never falls back to returning unmasked values.
 */
export function maskLogArguments(args: readonly unknown[], maskora: MaskoraInstance): unknown[] {
  try {
    const len = args.length;
    if (len === 0) {
      return [];
    }

    const maskedArgs: unknown[] = new Array<unknown>(len);
    for (let i = 0; i < len; i += 1) {
      maskedArgs[i] = maskSingleLogArgument(args[i], maskora);
    }

    return maskedArgs;
  } catch (err) {
    if (err instanceof MaskoraError) {
      throw err;
    }
    throw new MaskoraIntegrationError(
      'Maskora integration error: unable to safely mask log arguments.',
    );
  }
}
