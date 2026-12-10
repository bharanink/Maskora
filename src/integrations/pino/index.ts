/**
 * Maskora integration for Pino loggers.
 * Provides both native Pino options (`createMaskoraPinoOptions`) and logger wrapping (`createMaskoraPino`)
 * without modifying global prototypes or introducing runtime dependencies.
 */

import {
  MaskoraError,
  MaskoraIntegrationError,
  setSafePlainProperty,
} from '../../utils/safe-object';
import {
  invokeMaskedLogMethod,
  maskLogArguments,
  resolveIntegrationMaskora,
} from '../shared/mask-log-arguments';
import { isOptionalPeerAvailable } from '../shared/optional-peer';
import {
  type MaskoraPinoLogMethod,
  type MaskoraPinoLogger,
  type MaskoraPinoLoggerOptions,
  type MaskoraPinoOptions,
  type PinoBindingsFormatter,
  type PinoLikeLogger,
  type PinoLogMethodHook,
  type PinoOnChildHook,
  type PinoOptionsInput,
} from './types';

export type {
  MaskoraPinoLogMethod,
  MaskoraPinoLogger,
  MaskoraPinoLoggerOptions,
  MaskoraPinoOptions,
  PinoBindingsFormatter,
  PinoFormattersConfig,
  PinoHooksConfig,
  PinoLikeLogger,
  PinoLogMethod,
  PinoLogMethodHook,
  PinoOnChildHook,
  PinoOptionsInput,
} from './types';

const REQUIRED_PINO_METHODS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function copySafePlainRecord(
  source: Record<string, unknown>,
  label: string,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(source)) {
    const desc = Object.getOwnPropertyDescriptor(source, key);
    if (!desc || !('value' in desc)) {
      throw new MaskoraIntegrationError(
        `Invalid Pino integration option "${label}.${key}": getter properties are not allowed.`,
      );
    }
    setSafePlainProperty(result, key, desc.value);
  }
  return result;
}

function assertValidPinoLogger(logger: unknown): asserts logger is PinoLikeLogger {
  const peerMissingHint = isOptionalPeerAvailable('pino')
    ? ''
    : ' Optional peer dependency "pino" (>=8.0.0) is not installed (install with: npm install pino).';

  if (typeof logger !== 'object' || logger === null) {
    throw new MaskoraIntegrationError(
      `Invalid Pino integration target: expected a Pino logger instance.${peerMissingHint}`,
    );
  }

  const candidate = logger as Record<string, unknown>;
  for (const methodName of REQUIRED_PINO_METHODS) {
    if (typeof candidate[methodName] !== 'function') {
      throw new MaskoraIntegrationError(
        `Invalid Pino integration target: missing required "${methodName}" logging method.${peerMissingHint}`,
      );
    }
  }
}

/**
 * Creates a Pino configuration object containing `hooks.logMethod` and `formatters.bindings`
 * so all logged objects, messages, interpolation arguments, Error instances, and child bindings
 * are masked before Pino serializes output.
 *
 * @example
 * ```ts
 * import pino from 'pino';
 * import { createMaskoraPinoOptions } from 'maskora/pino';
 *
 * const logger = pino(createMaskoraPinoOptions());
 * logger.info({ email: 'user@example.com', password: 'secret' }, 'User login');
 * ```
 */
export function createMaskoraPinoOptions(
  options?: MaskoraPinoOptions,
  basePinoOptions?: PinoOptionsInput,
): MaskoraPinoLoggerOptions {
  const maskora = resolveIntegrationMaskora(options);

  let safeBase: Record<string, unknown> = {};
  if (basePinoOptions !== undefined) {
    if (!isPlainRecord(basePinoOptions)) {
      throw new MaskoraIntegrationError(
        'Invalid Pino options argument: expected a plain Pino options object.',
      );
    }
    safeBase = copySafePlainRecord(basePinoOptions, 'pinoOptions');
  }

  const rawHooks = safeBase.hooks;
  let safeHooks: Record<string, unknown> = {};
  if (rawHooks !== undefined) {
    if (!isPlainRecord(rawHooks)) {
      throw new MaskoraIntegrationError('Invalid Pino option "hooks": expected a plain object.');
    }
    safeHooks = copySafePlainRecord(rawHooks, 'hooks');
  }

  const userLogMethod = safeHooks.logMethod as PinoLogMethodHook | undefined;
  if (userLogMethod !== undefined && typeof userLogMethod !== 'function') {
    throw new MaskoraIntegrationError(
      'Invalid Pino option "hooks.logMethod": expected a function.',
    );
  }

  const rawFormatters = safeBase.formatters;
  let safeFormatters: Record<string, unknown> = {};
  if (rawFormatters !== undefined) {
    if (!isPlainRecord(rawFormatters)) {
      throw new MaskoraIntegrationError(
        'Invalid Pino option "formatters": expected a plain object.',
      );
    }
    safeFormatters = copySafePlainRecord(rawFormatters, 'formatters');
  }

  const userBindingsFormatter = safeFormatters.bindings as PinoBindingsFormatter | undefined;
  if (userBindingsFormatter !== undefined && typeof userBindingsFormatter !== 'function') {
    throw new MaskoraIntegrationError(
      'Invalid Pino option "formatters.bindings": expected a function.',
    );
  }

  const userOnChild = safeBase.onChild as PinoOnChildHook | undefined;
  if (userOnChild !== undefined && typeof userOnChild !== 'function') {
    throw new MaskoraIntegrationError('Invalid Pino option "onChild": expected a function.');
  }

  const maskoraConfig = maskora.getConfiguration();

  const logMethod: PinoLogMethodHook = function maskoraPinoLogMethod(
    this: unknown,
    inputArgs: unknown[],
    method: (...args: unknown[]) => void,
    level: number,
  ): void {
    try {
      const maskedArgs = maskLogArguments(inputArgs, maskora);
      if (userLogMethod !== undefined) {
        userLogMethod.call(this, maskedArgs, method, level);
        return;
      }
      method.apply(this, maskedArgs);
    } catch (err) {
      if (err instanceof MaskoraError) {
        throw err;
      }
      throw new MaskoraIntegrationError(
        'Maskora Pino integration error: unable to safely sanitize log arguments.',
      );
    }
  };

  const bindingsFormatter: PinoBindingsFormatter = (
    bindings: Record<string, unknown>,
  ): Record<string, unknown> => {
    try {
      const masked = maskora.mask(bindings);
      return userBindingsFormatter !== undefined ? userBindingsFormatter(masked) : masked;
    } catch (err) {
      if (err instanceof MaskoraError) {
        throw err;
      }
      throw new MaskoraIntegrationError(
        'Maskora Pino integration error: unable to safely sanitize child logger bindings.',
      );
    }
  };

  const onChild: PinoOnChildHook = (childInstance: PinoLikeLogger): void => {
    const chindingsSym = Object.getOwnPropertySymbols(childInstance).find(
      (sym) => sym.description === 'pino.chindings',
    );
    if (chindingsSym !== undefined) {
      const targetRecord = childInstance as unknown as Record<symbol, unknown>;
      const rawChindings = targetRecord[chindingsSym];
      if (typeof rawChindings === 'string' && rawChindings.length > 0) {
        try {
          const jsonBody = rawChindings.startsWith(',') ? rawChindings.slice(1) : rawChindings;
          const parsed = JSON.parse(`{${jsonBody}}`) as Record<string, unknown>;
          const preservedMeta: Record<string, unknown> = {};
          const bindingsToMask: Record<string, unknown> = {};

          for (const key of Object.keys(parsed)) {
            if (
              (key === 'pid' && typeof parsed[key] === 'number' && !maskora.isSensitiveKey(key)) ||
              (key === 'hostname' &&
                typeof parsed[key] === 'string' &&
                !maskora.isSensitiveKey(key))
            ) {
              setSafePlainProperty(preservedMeta, key, parsed[key]);
            } else {
              setSafePlainProperty(bindingsToMask, key, parsed[key]);
            }
          }

          const maskedBindings = maskora.mask(bindingsToMask);
          const sanitizedBindings: Record<string, unknown> = {
            ...preservedMeta,
            ...maskedBindings,
          };
          const serialized = JSON.stringify(sanitizedBindings);
          targetRecord[chindingsSym] = serialized.length > 2 ? `,${serialized.slice(1, -1)}` : '';
        } catch (err) {
          if (maskoraConfig.failureMode === 'redact') {
            targetRecord[chindingsSym] = '';
          } else if (err instanceof MaskoraError) {
            throw err;
          } else {
            throw new MaskoraIntegrationError(
              'Maskora Pino integration error: unable to safely sanitize child logger bindings.',
            );
          }
        }
      }
    }

    if (userOnChild !== undefined) {
      userOnChild(childInstance);
    }
  };

  safeHooks.logMethod = logMethod;
  safeFormatters.bindings = bindingsFormatter;
  safeBase.hooks = Object.freeze(safeHooks);
  safeBase.formatters = Object.freeze(safeFormatters);
  safeBase.onChild = onChild;

  return Object.freeze(safeBase) as MaskoraPinoLoggerOptions;
}

/**
 * Wraps an existing Pino logger so all logged objects, messages, format arguments,
 * errors, and child bindings are masked before forwarding to the underlying logger.
 *
 * @example
 * ```ts
 * import pino from 'pino';
 * import { createMaskoraPino } from 'maskora/pino';
 *
 * const safeLogger = createMaskoraPino(pino());
 * safeLogger.info({ password: 'secret' }, 'User login');
 * ```
 */
export function createMaskoraPino(
  logger: PinoLikeLogger,
  options?: MaskoraPinoOptions,
): MaskoraPinoLogger {
  assertValidPinoLogger(logger);
  const maskora = resolveIntegrationMaskora(options);

  const wrapMethod = (method: (...args: unknown[]) => void): MaskoraPinoLogMethod => {
    return (...args: unknown[]): void => {
      invokeMaskedLogMethod(method, logger, args, maskora);
    };
  };

  const wrapped: Record<string, unknown> = {
    trace: wrapMethod(logger.trace as (...args: unknown[]) => void),
    debug: wrapMethod(logger.debug as (...args: unknown[]) => void),
    info: wrapMethod(logger.info as (...args: unknown[]) => void),
    warn: wrapMethod(logger.warn as (...args: unknown[]) => void),
    error: wrapMethod(logger.error as (...args: unknown[]) => void),
    fatal: wrapMethod(logger.fatal as (...args: unknown[]) => void),
    child(
      bindings: Record<string, unknown>,
      childOptions?: Record<string, unknown>,
    ): MaskoraPinoLogger {
      if (typeof logger.child !== 'function') {
        throw new MaskoraIntegrationError(
          'Pino integration error: underlying Pino logger does not support child().',
        );
      }

      const maskedBindings = maskora.mask(bindings);
      const rawChild =
        childOptions !== undefined
          ? (
              logger.child as unknown as (
                b: Record<string, unknown>,
                o: Record<string, unknown>,
              ) => PinoLikeLogger
            ).call(logger, maskedBindings, childOptions)
          : logger.child(maskedBindings);

      return createMaskoraPino(rawChild, { maskora });
    },
  };

  if (typeof logger.silent === 'function') {
    wrapped.silent = wrapMethod(logger.silent as (...args: unknown[]) => void);
  }

  Object.defineProperty(wrapped, 'level', {
    enumerable: true,
    get: () => logger.level,
  });

  return Object.freeze(wrapped) as unknown as MaskoraPinoLogger;
}
