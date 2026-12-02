/**
 * Safe JavaScript object inspection and property definition helpers.
 * Designed to avoid invoking getters, mutating prototypes, or leaking sensitive values in errors.
 */

export class MaskoraError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MaskoraError';
  }
}

/**
 * Safely collects own enumerable data property entries from an object without invoking getters.
 * Accessor properties (`get`/`set`) and non-enumerable/prototype properties are skipped.
 */
export function getOwnEnumerableDataEntries(obj: object): [string, unknown][] {
  try {
    const keys = Object.keys(obj);
    const entries: [string, unknown][] = [];

    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(obj, key);
      if (descriptor && 'value' in descriptor && descriptor.enumerable) {
        entries.push([key, descriptor.value]);
      }
    }

    return entries;
  } catch {
    throw new MaskoraError('Unable to safely inspect object properties.');
  }
}

/**
 * Safely reads a single own data property without invoking getters or walking prototypes.
 */
export function getOwnDataProperty(obj: object, key: string): unknown {
  try {
    const descriptor = Object.getOwnPropertyDescriptor(obj, key);
    if (descriptor && 'value' in descriptor) {
      return descriptor.value;
    }
    return undefined;
  } catch {
    throw new MaskoraError('Unable to safely read object property.');
  }
}

/**
 * Defines an own enumerable data property safely without triggering `__proto__` prototype mutation.
 */
export function defineSafeProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  Object.defineProperty(target, key, {
    value,
    writable: true,
    enumerable: true,
    configurable: true,
  });
}

/**
 * Assigns an own enumerable data property on a freshly created plain container (`{}` / `[]` / `Error`).
 * Uses `Object.defineProperty` when `key === '__proto__'` to prevent prototype mutation, and
 * uses direct property store otherwise.
 */
export function setSafePlainProperty(
  target: Record<string, unknown>,
  key: string,
  value: unknown,
): void {
  if (key === '__proto__') {
    Object.defineProperty(target, key, {
      value,
      writable: true,
      enumerable: true,
      configurable: true,
    });
    return;
  }
  target[key] = value;
}

/**
 * Returns a human-readable placeholder for opaque or unsafe-to-traverse runtime objects.
 */
export function isPlainOrCustomObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null;
}
