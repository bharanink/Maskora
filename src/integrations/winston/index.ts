/**
 * Maskora integration for Winston loggers.
 * Masks structured metadata, messages, splat args, Errors, and child logger metadata
 * without mutating the original Winston logger or global Winston configuration.
 */

import {
  MaskoraError,
  MaskoraIntegrationError,
  setSafePlainProperty,
} from '../../utils/safe-object';
import {
  invokeMaskedLogMethod,
  maskLogArguments,
  maskSingleLogArgument,
  resolveIntegrationMaskora,
} from '../shared/mask-log-arguments';
import { isOptionalPeerAvailable } from '../shared/optional-peer';
import { toSafeError } from '../shared/safe-error';
import {
  type MaskoraWinstonFormat,
  type MaskoraWinstonLeveledLogMethod,
  type MaskoraWinstonLogMethod,
  type MaskoraWinstonLogger,
  type MaskoraWinstonOptions,
  type WinstonFormatInfo,
  type WinstonFormatInput,
  type WinstonLikeLogger,
} from './types';

export type {
  MaskoraWinstonFormat,
  MaskoraWinstonLeveledLogMethod,
  MaskoraWinstonLogMethod,
  MaskoraWinstonLogger,
  MaskoraWinstonOptions,
  WinstonFormatInfo,
  WinstonFormatInput,
  WinstonLeveledLogMethod,
  WinstonLikeLogger,
  WinstonLogEntry,
  WinstonLogMethod,
} from './types';

const WINSTON_LEVEL_SYMBOL = Symbol.for('level');
const WINSTON_MESSAGE_SYMBOL = Symbol.for('message');
const WINSTON_SPLAT_SYMBOL = Symbol.for('splat');
const SAFE_TIMESTAMP_PATTERN = /^[\d\-T:.+Z\s/]{4,40}$/;

const REQUIRED_WINSTON_METHODS = ['error', 'warn', 'info', 'debug', 'log'] as const;
const OPTIONAL_WINSTON_LEVEL_METHODS = ['http', 'verbose', 'silly'] as const;

function assertValidWinstonLogger(logger: unknown): asserts logger is WinstonLikeLogger {
  if (typeof logger !== 'object' || logger === null) {
    const peerHint = isOptionalPeerAvailable('winston')
      ? ''
      : ' Optional peer dependency "winston" is not installed; install it with `npm install winston`.';
    throw new MaskoraIntegrationError(
      `Invalid Winston integration target: expected a Winston logger instance.${peerHint}`,
    );
  }

  const candidate = logger as Record<string, unknown>;
  for (const methodName of REQUIRED_WINSTON_METHODS) {
    if (typeof candidate[methodName] !== 'function') {
      throw new MaskoraIntegrationError(
        `Invalid Winston integration target: missing required "${methodName}" logging method.`,
      );
    }
  }
}

/**
 * Wraps an existing Winston logger so all messages, metadata, Errors, and child logger
 * defaults are masked before forwarding to the underlying logger.
 *
 * @example
 * ```ts
 * import winston from 'winston';
 * import { createMaskoraWinston } from 'maskora/winston';
 *
 * const safeLogger = createMaskoraWinston(winston.createLogger());
 * safeLogger.info('Login event', { password: 'secret' });
 * ```
 */
function buildFailClosedWinstonInfo(level: string, replacement: string): WinstonFormatInfo {
  const fallback: WinstonFormatInfo = {
    level,
    message: replacement,
  };
  fallback[WINSTON_LEVEL_SYMBOL] = level;
  return fallback;
}

function isSafeTimestampValue(value: unknown): value is string | number {
  if (typeof value === 'number') {
    return Number.isFinite(value);
  }
  return typeof value === 'string' && SAFE_TIMESTAMP_PATTERN.test(value);
}

function copyMaskedSymbols(
  source: object,
  target: Record<string | symbol, unknown>,
  safeLevel: string,
  maskora: ReturnType<typeof resolveIntegrationMaskora>,
): void {
  for (const sym of Object.getOwnPropertySymbols(source)) {
    const descriptor = Object.getOwnPropertyDescriptor(source, sym);
    if (!descriptor || !('value' in descriptor)) {
      continue;
    }

    const value: unknown = descriptor.value;
    if (sym === WINSTON_LEVEL_SYMBOL) {
      target[WINSTON_LEVEL_SYMBOL] = typeof value === 'string' ? value : safeLevel;
    } else if (sym === WINSTON_SPLAT_SYMBOL) {
      target[WINSTON_SPLAT_SYMBOL] = Array.isArray(value)
        ? maskLogArguments(value, maskora)
        : maskSingleLogArgument(value, maskora);
    } else if (sym === WINSTON_MESSAGE_SYMBOL) {
      target[WINSTON_MESSAGE_SYMBOL] =
        typeof value === 'string' ? maskora.maskText(value) : maskSingleLogArgument(value, maskora);
    } else {
      target[sym] = maskSingleLogArgument(value, maskora);
    }
  }
}

/**
 * Creates a Winston `logform`-compatible format transform (`winston.format.combine(...)`)
 * that masks sensitive fields, nested metadata, arrays, splat arguments, error objects,
 * and stack traces before data reaches any Winston transport.
 *
 * Never mutates caller input objects or global Winston configuration, and fails closed
 * when masking cannot safely complete.
 *
 * @example
 * ```ts
 * import winston from 'winston';
 * import { createMaskoraWinstonFormat } from 'maskora/winston';
 *
 * const logger = winston.createLogger({
 *   format: winston.format.combine(
 *     winston.format.timestamp(),
 *     createMaskoraWinstonFormat(),
 *     winston.format.json(),
 *   ),
 *   transports: [new winston.transports.Console()],
 * });
 * ```
 */
export function createMaskoraWinstonFormat(options?: MaskoraWinstonOptions): MaskoraWinstonFormat {
  const maskora = resolveIntegrationMaskora(options);
  const { failureMode, replacement } = maskora.getConfiguration();

  return Object.freeze({
    options: Object.freeze({}),
    transform(info: WinstonFormatInput): WinstonFormatInfo {
      const rawInfo: unknown = info;
      const safeLevel =
        typeof rawInfo === 'object' &&
        rawInfo !== null &&
        typeof (rawInfo as { level?: unknown }).level === 'string'
          ? (rawInfo as { level: string }).level
          : 'info';

      if (typeof rawInfo !== 'object' || rawInfo === null || Array.isArray(rawInfo)) {
        if (failureMode === 'redact') {
          return buildFailClosedWinstonInfo(safeLevel, replacement);
        }
        throw new MaskoraIntegrationError(
          'Invalid Winston log info: expected a non-null log info object.',
        );
      }

      try {
        if (info instanceof Error) {
          const safeError = toSafeError(info, maskora) as unknown as WinstonFormatInfo;
          Object.defineProperty(safeError, 'level', {
            value: safeLevel,
            enumerable: true,
            writable: true,
            configurable: true,
          });
          const messageDesc = Object.getOwnPropertyDescriptor(info, 'message');
          if (messageDesc?.enumerable === true) {
            Object.defineProperty(safeError, 'message', {
              value: safeError.message,
              enumerable: true,
              writable: true,
              configurable: true,
            });
          }
          copyMaskedSymbols(info, safeError, safeLevel, maskora);
          return safeError;
        }

        const metadataInput: Record<string, unknown> = {};
        let hasMessage = false;
        let maskedMessage: unknown;
        let hasSafeTimestamp = false;
        let safeTimestamp: string | number | undefined;
        let hasStringStack = false;
        let maskedStack: string | undefined;

        for (const key of Object.keys(info)) {
          const descriptor = Object.getOwnPropertyDescriptor(info, key);
          if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
            continue;
          }

          const value: unknown = descriptor.value;
          if (key === 'level') {
            continue;
          }
          if (key === 'message') {
            hasMessage = true;
            maskedMessage = maskSingleLogArgument(value, maskora);
            continue;
          }
          if (key === 'timestamp' && isSafeTimestampValue(value)) {
            hasSafeTimestamp = true;
            safeTimestamp = value;
            continue;
          }
          if (key === 'stack' && typeof value === 'string') {
            hasStringStack = true;
            maskedStack = maskora.maskText(value);
            continue;
          }

          setSafePlainProperty(metadataInput, key, value);
        }

        const maskedMetadata = maskora.mask(metadataInput);
        const result: Record<string | symbol, unknown> = {
          level: safeLevel,
        };

        if (hasMessage) {
          result.message = maskedMessage;
        }
        if (hasSafeTimestamp) {
          result.timestamp = safeTimestamp;
        }
        if (hasStringStack) {
          result.stack = maskedStack;
        }

        for (const key of Object.keys(maskedMetadata)) {
          setSafePlainProperty(result, key, maskedMetadata[key]);
        }

        copyMaskedSymbols(info, result, safeLevel, maskora);
        return result as WinstonFormatInfo;
      } catch (err) {
        if (failureMode === 'redact') {
          return buildFailClosedWinstonInfo(safeLevel, replacement);
        }
        if (err instanceof MaskoraError) {
          throw err;
        }
        throw new MaskoraIntegrationError(
          'Maskora Winston integration error: unable to safely sanitize log entry.',
        );
      }
    },
  });
}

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
      invokeMaskedLogMethod(method, logger, args, maskora);
      return wrappedLogger;
    };
  };

  const wrapLogMethod = (method: (...args: unknown[]) => unknown): MaskoraWinstonLogMethod => {
    return (...args: unknown[]): MaskoraWinstonLogger => {
      invokeMaskedLogMethod(method, logger, args, maskora);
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
      throw new MaskoraIntegrationError(
        'Winston integration error: underlying Winston logger does not support child().',
      );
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
