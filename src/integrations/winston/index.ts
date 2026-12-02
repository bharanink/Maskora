/**
 * Maskora integration for Winston loggers.
 * Masks structured metadata, messages, splat args, Errors, and child logger metadata
 * without mutating the original Winston logger or global Winston configuration.
 */

import { MaskoraError } from '../../utils/safe-object';
import { maskLogArguments, resolveIntegrationMaskora } from '../shared/mask-log-arguments';
import {
  type MaskoraWinstonLeveledLogMethod,
  type MaskoraWinstonLogMethod,
  type MaskoraWinstonLogger,
  type MaskoraWinstonOptions,
  type WinstonLikeLogger,
} from './types';

export type {
  MaskoraWinstonLeveledLogMethod,
  MaskoraWinstonLogMethod,
  MaskoraWinstonLogger,
  MaskoraWinstonOptions,
  WinstonLeveledLogMethod,
  WinstonLikeLogger,
  WinstonLogEntry,
  WinstonLogMethod,
} from './types';

const REQUIRED_WINSTON_METHODS = ['error', 'warn', 'info', 'debug', 'log'] as const;
const OPTIONAL_WINSTON_LEVEL_METHODS = ['http', 'verbose', 'silly'] as const;

function assertValidWinstonLogger(logger: unknown): asserts logger is WinstonLikeLogger {
  if (typeof logger !== 'object' || logger === null) {
    throw new MaskoraError('Invalid Winston logger: expected a logger object.');
  }

  const candidate = logger as Record<string, unknown>;
  for (const methodName of REQUIRED_WINSTON_METHODS) {
    if (typeof candidate[methodName] !== 'function') {
      throw new MaskoraError(
        `Invalid Winston logger: missing required "${methodName}" logging method.`,
      );
    }
  }
}

/**
 * Wraps an existing Winston logger so all messages, metadata, Errors, and child logger
 * defaults are masked before forwarding to the underlying logger.
 */
export function createMaskoraWinston(
  logger: WinstonLikeLogger,
  options?: MaskoraWinstonOptions,
): MaskoraWinstonLogger {
  assertValidWinstonLogger(logger);
  const maskora = resolveIntegrationMaskora(options);

  const wrapped: Record<string, unknown> = {};
  const wrappedLogger = wrapped as unknown as MaskoraWinstonLogger;

  const wrapLeveledMethod = (
    method: (...args: unknown[]) => unknown,
  ): MaskoraWinstonLeveledLogMethod => {
    return (...args: unknown[]): MaskoraWinstonLogger => {
      const maskedArgs = maskLogArguments(args, maskora);
      Reflect.apply(method, logger, maskedArgs);
      return wrappedLogger;
    };
  };

  const wrapLogMethod = (method: (...args: unknown[]) => unknown): MaskoraWinstonLogMethod => {
    return (...args: unknown[]): MaskoraWinstonLogger => {
      const maskedArgs = maskLogArguments(args, maskora);
      Reflect.apply(method, logger, maskedArgs);
      return wrappedLogger;
    };
  };

  wrapped.error = wrapLeveledMethod(logger.error as (...args: unknown[]) => unknown);
  wrapped.warn = wrapLeveledMethod(logger.warn as (...args: unknown[]) => unknown);
  wrapped.info = wrapLeveledMethod(logger.info as (...args: unknown[]) => unknown);
  wrapped.debug = wrapLeveledMethod(logger.debug as (...args: unknown[]) => unknown);
  wrapped.log = wrapLogMethod(logger.log as (...args: unknown[]) => unknown);
  wrapped.child = (defaultMeta: Record<string, unknown>): MaskoraWinstonLogger => {
    if (typeof logger.child !== 'function') {
      throw new MaskoraError('Underlying Winston logger does not support child().');
    }
    const maskedMeta = maskora.mask(defaultMeta);
    const rawChild = Reflect.apply(logger.child, logger, [maskedMeta]);
    return createMaskoraWinston(rawChild, { maskora });
  };

  for (const levelName of OPTIONAL_WINSTON_LEVEL_METHODS) {
    const method = logger[levelName];
    if (typeof method === 'function') {
      wrapped[levelName] = wrapLeveledMethod(method as (...args: unknown[]) => unknown);
    }
  }

  Object.defineProperty(wrapped, 'level', {
    enumerable: true,
    get: () => logger.level,
  });

  return Object.freeze(wrapped) as unknown as MaskoraWinstonLogger;
}
