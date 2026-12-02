/**
 * Maskora integration for Pino loggers.
 * Wraps Pino logging methods and child loggers without modifying the original logger.
 */

import { MaskoraError } from '../../utils/safe-object';
import { maskLogArguments, resolveIntegrationMaskora } from '../shared/mask-log-arguments';
import {
  type MaskoraPinoLogMethod,
  type MaskoraPinoLogger,
  type MaskoraPinoOptions,
  type PinoLikeLogger,
} from './types';

export type {
  MaskoraPinoLogMethod,
  MaskoraPinoLogger,
  MaskoraPinoOptions,
  PinoLikeLogger,
  PinoLogMethod,
} from './types';

const REQUIRED_PINO_METHODS = ['trace', 'debug', 'info', 'warn', 'error', 'fatal'] as const;

function assertValidPinoLogger(logger: unknown): asserts logger is PinoLikeLogger {
  if (typeof logger !== 'object' || logger === null) {
    throw new MaskoraError('Invalid Pino logger: expected a logger object.');
  }

  const candidate = logger as Record<string, unknown>;
  for (const methodName of REQUIRED_PINO_METHODS) {
    if (typeof candidate[methodName] !== 'function') {
      throw new MaskoraError(
        `Invalid Pino logger: missing required "${methodName}" logging method.`,
      );
    }
  }
}

/**
 * Wraps an existing Pino logger so all logged objects, messages, format arguments,
 * errors, and child bindings are masked before forwarding to the underlying logger.
 */
export function createMaskoraPino(
  logger: PinoLikeLogger,
  options?: MaskoraPinoOptions,
): MaskoraPinoLogger {
  assertValidPinoLogger(logger);
  const maskora = resolveIntegrationMaskora(options);

  const wrapMethod = (method: (...args: unknown[]) => void): MaskoraPinoLogMethod => {
    return (...args: unknown[]): void => {
      const maskedArgs = maskLogArguments(args, maskora);
      Reflect.apply(method, logger, maskedArgs);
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
        throw new MaskoraError('Underlying Pino logger does not support child().');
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
