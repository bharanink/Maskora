/**
 * Safe Error inspection and stack/message sanitization helpers.
 * Captures V8's native `Error.stack` getter reference at module load so user-defined
 * getters on `Error` instances are never invoked.
 */

import { type ResolvedMaskoraOptions } from '../core/config';
import { getOwnDataProperty } from '../utils/safe-object';
import { maskTextWithOptions } from './text-detector';

const NATIVE_ERROR_STACK_DESCRIPTOR = Object.getOwnPropertyDescriptor(new Error(''), 'stack');

/**
 * Reads `Error.name` from own data properties or prototype data properties without calling getters.
 */
export function readSafeErrorName(err: Error): string {
  const ownName = getOwnDataProperty(err, 'name');
  if (typeof ownName === 'string' && ownName.length > 0) {
    return ownName;
  }

  let proto: unknown = Object.getPrototypeOf(err);
  while (proto !== null && typeof proto === 'object') {
    const protoName = getOwnDataProperty(proto, 'name');
    if (typeof protoName === 'string' && protoName.length > 0) {
      return protoName;
    }
    proto = Object.getPrototypeOf(proto);
  }

  return 'Error';
}

/**
 * Reads `Error.message` safely without invoking getter properties.
 */
export function readSafeErrorMessage(err: Error): string {
  const ownMessage = getOwnDataProperty(err, 'message');
  return typeof ownMessage === 'string' ? ownMessage : '';
}

/**
 * Reads `Error.stack` safely without invoking arbitrary user-defined getters.
 * Native V8 lazy `stack` getters are invoked safely only when identical to the built-in getter.
 */
export function readSafeErrorStack(err: Error): string | undefined {
  try {
    const desc = Object.getOwnPropertyDescriptor(err, 'stack');
    if (!desc) {
      return undefined;
    }
    if ('value' in desc) {
      return typeof desc.value === 'string' ? desc.value : undefined;
    }
    if (NATIVE_ERROR_STACK_DESCRIPTOR?.get && desc.get === NATIVE_ERROR_STACK_DESCRIPTOR.get) {
      const value: unknown = err.stack;
      return typeof value === 'string' ? value : undefined;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sanitizes an error message using the active Maskora text detection pipeline.
 */
export function sanitizeErrorMessage(message: string, options: ResolvedMaskoraOptions): string {
  if (message.length === 0) {
    return message;
  }
  return maskTextWithOptions(message, options);
}

/**
 * Sanitizes sensitive tokens inside an error stack trace while preserving stack frame lines.
 */
export function sanitizeErrorStack(stack: string, options: ResolvedMaskoraOptions): string {
  if (stack.length === 0) {
    return stack;
  }

  const lines = stack.split('\n');
  const sanitizedLines: string[] = [];

  for (const line of lines) {
    sanitizedLines.push(maskTextWithOptions(line, options));
  }

  return sanitizedLines.join('\n');
}
