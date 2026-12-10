/**
 * Shared argument-masking, peer-resolution, and inline-option helpers for logger integrations.
 */

import { type MaskoraOptions } from '../../core/config';
import { createMaskora, type MaskoraInstance } from '../../core/mask';
import {
  MaskoraError,
  MaskoraIntegrationError,
  setSafePlainProperty,
} from '../../utils/safe-object';
import { toSafeError } from './safe-error';

export type MaskoraIntegrationOptions = MaskoraOptions & {
  readonly maskora?: MaskoraInstance;
};

const DEFAULT_INTEGRATION_MASKORA = createMaskora();

function isValidMaskoraInstance(value: unknown): value is MaskoraInstance {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Partial<MaskoraInstance>;
  return typeof candidate.mask === 'function' && typeof candidate.maskText === 'function';
}

function isPlainOptionsObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Validates and resolves the `MaskoraInstance` used by a logger integration.
 * Accepts `{ maskora }`, inline `MaskoraOptions`, or `undefined` for defaults.
 */
export function resolveIntegrationMaskora(
  options?: MaskoraIntegrationOptions,
  reservedKeys: readonly string[] = [],
): MaskoraInstance {
  const rawOptions: unknown = options;
  if (rawOptions === undefined) {
    return DEFAULT_INTEGRATION_MASKORA;
  }

  if (!isPlainOptionsObject(rawOptions)) {
    throw new MaskoraIntegrationError(
      'Invalid Maskora integration options: expected a plain options object (for example { maskora }).',
    );
  }

  const keys = Object.keys(rawOptions);
  if (keys.length === 0) {
    return DEFAULT_INTEGRATION_MASKORA;
  }

  const reserved = new Set<string>(['maskora', ...reservedKeys]);
  const maskoraDescriptor = Object.getOwnPropertyDescriptor(rawOptions, 'maskora');
  if (maskoraDescriptor && !('value' in maskoraDescriptor)) {
    throw new MaskoraIntegrationError(
      'Invalid Maskora integration options: "maskora" must be a plain data property.',
    );
  }

  const hasMaskora = maskoraDescriptor?.value !== undefined;
  const inlineOptions: Record<string, unknown> = {};
  let hasInlineMaskoraOptions = false;

  for (const key of keys) {
    if (reserved.has(key)) {
      continue;
    }
    const desc = Object.getOwnPropertyDescriptor(rawOptions, key);
    if (!desc || !('value' in desc)) {
      throw new MaskoraIntegrationError(
        `Invalid Maskora integration options: "${key}" must be a plain data property.`,
      );
    }
    if (desc.value !== undefined) {
      setSafePlainProperty(inlineOptions, key, desc.value);
      hasInlineMaskoraOptions = true;
    }
  }

  if (hasMaskora && hasInlineMaskoraOptions) {
    throw new MaskoraIntegrationError(
      'Invalid Maskora integration options: pass either an existing "maskora" instance or inline MaskoraOptions, not both.',
    );
  }

  if (hasMaskora) {
    if (!isValidMaskoraInstance(maskoraDescriptor.value)) {
      throw new MaskoraIntegrationError(
        'Invalid Maskora integration options: "maskora" must be an instance returned by createMaskora().',
      );
    }
    return maskoraDescriptor.value;
  }

  if (hasInlineMaskoraOptions) {
    return createMaskora(inlineOptions);
  }

  return DEFAULT_INTEGRATION_MASKORA;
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
