/**
 * Opt-in safe wrapper around Node.js `console`.
 * Never modifies or patches the global `console` object.
 */

import { MaskoraIntegrationError } from '../../utils/safe-object';
import {
  invokeMaskedLogMethod,
  maskSingleLogArgument,
  resolveIntegrationMaskora,
} from '../shared/mask-log-arguments';
import {
  type ConsoleDirOptions,
  type ConsoleLike,
  type MaskoraConsole,
  type MaskoraConsoleOptions,
  type SafeConsole,
  type SafeConsoleOptions,
} from './types';

export type {
  ConsoleDirOptions,
  ConsoleLike,
  MaskoraConsole,
  MaskoraConsoleOptions,
  SafeConsole,
  SafeConsoleOptions,
} from './types';

const REQUIRED_CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

function assertValidConsoleTarget(target: unknown): asserts target is ConsoleLike {
  if (typeof target !== 'object' || target === null) {
    throw new MaskoraIntegrationError(
      'Invalid Console integration target: expected a console-like object.',
    );
  }

  const candidate = target as Record<string, unknown>;
  for (const methodName of REQUIRED_CONSOLE_METHODS) {
    if (typeof candidate[methodName] !== 'function') {
      throw new MaskoraIntegrationError(
        `Invalid Console integration target: missing required "${methodName}" method.`,
      );
    }
  }
}

/**
 * Creates an opt-in safe console wrapper that masks arguments before forwarding to `target`
 * (defaults to `globalThis.console`). Does not modify `globalThis.console`.
 *
 * @example
 * ```ts
 * import { createMaskoraConsole } from 'maskora/console';
 *
 * const safeConsole = createMaskoraConsole();
 * safeConsole.log('User:', { email: 'john@gmail.com', password: 'secret' });
 * ```
 */
export function createMaskoraConsole(options: MaskoraConsoleOptions = {}): MaskoraConsole {
  const maskora = resolveIntegrationMaskora(options, ['target']);
  const target: unknown = options.target ?? globalThis.console;
  assertValidConsoleTarget(target);

  const wrapArgsMethod = (method: (...args: unknown[]) => void) => {
    return (...args: unknown[]): void => {
      invokeMaskedLogMethod(method, target, args, maskora);
    };
  };

  return Object.freeze({
    log: wrapArgsMethod(target.log),
    info: wrapArgsMethod(target.info),
    warn: wrapArgsMethod(target.warn),
    error: wrapArgsMethod(target.error),
    debug: wrapArgsMethod(target.debug),
    trace(...args: unknown[]): void {
      const traceFn = typeof target.trace === 'function' ? target.trace : target.log;
      invokeMaskedLogMethod(traceFn, target, args, maskora);
    },
    dir(item?: unknown, dirOptions?: ConsoleDirOptions): void {
      const maskedItem = maskSingleLogArgument(item, maskora);
      if (typeof target.dir === 'function') {
        target.dir.call(target, maskedItem, dirOptions);
      } else {
        target.log.call(target, maskedItem);
      }
    },
  });
}

/**
 * Alias of `createMaskoraConsole` providing an opt-in safe console wrapper
 * without modifying or monkey-patching `globalThis.console`.
 */
export const createSafeConsole: (options?: SafeConsoleOptions) => SafeConsole =
  createMaskoraConsole;
