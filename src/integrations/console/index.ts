/**
 * Opt-in safe wrapper around Node.js `console`.
 * Never modifies or patches the global `console` object.
 */

import { MaskoraError } from '../../utils/safe-object';
import { maskLogArguments, resolveIntegrationMaskora } from '../shared/mask-log-arguments';
import {
  type ConsoleDirOptions,
  type ConsoleLike,
  type MaskoraConsole,
  type MaskoraConsoleOptions,
} from './types';

export type {
  ConsoleDirOptions,
  ConsoleLike,
  MaskoraConsole,
  MaskoraConsoleOptions,
} from './types';

const REQUIRED_CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const;

function assertValidConsoleTarget(target: unknown): asserts target is ConsoleLike {
  if (typeof target !== 'object' || target === null) {
    throw new MaskoraError('Invalid console target: expected a console-like object.');
  }

  const candidate = target as Record<string, unknown>;
  for (const methodName of REQUIRED_CONSOLE_METHODS) {
    if (typeof candidate[methodName] !== 'function') {
      throw new MaskoraError(`Invalid console target: missing required "${methodName}" method.`);
    }
  }
}

/**
 * Creates an opt-in safe console wrapper that masks arguments before forwarding to `target`
 * (defaults to `globalThis.console`). Does not modify `globalThis.console`.
 */
export function createMaskoraConsole(options: MaskoraConsoleOptions = {}): MaskoraConsole {
  const maskora = resolveIntegrationMaskora(options);
  const target: unknown = options.target ?? globalThis.console;
  assertValidConsoleTarget(target);

  const wrapArgsMethod = (method: (...args: unknown[]) => void) => {
    return (...args: unknown[]): void => {
      const maskedArgs = maskLogArguments(args, maskora);
      Reflect.apply(method, target, maskedArgs);
    };
  };

  return Object.freeze({
    log: wrapArgsMethod(target.log),
    info: wrapArgsMethod(target.info),
    warn: wrapArgsMethod(target.warn),
    error: wrapArgsMethod(target.error),
    debug: wrapArgsMethod(target.debug),
    trace(...args: unknown[]): void {
      const maskedArgs = maskLogArguments(args, maskora);
      if (typeof target.trace === 'function') {
        Reflect.apply(target.trace, target, maskedArgs);
      } else {
        Reflect.apply(target.log, target, maskedArgs);
      }
    },
    dir(item?: unknown, dirOptions?: ConsoleDirOptions): void {
      const maskedItems = maskLogArguments([item], maskora);
      if (typeof target.dir === 'function') {
        Reflect.apply(target.dir, target, [maskedItems[0], dirOptions]);
      } else {
        Reflect.apply(target.log, target, [maskedItems[0]]);
      }
    },
  });
}
