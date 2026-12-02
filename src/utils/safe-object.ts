/**
 * Safe JavaScript object inspection, property definition, and error hierarchy helpers.
 * Designed to avoid invoking getters, mutating prototypes, or leaking sensitive values in errors.
 */

/**
 * Base error thrown by Maskora for configuration, masking, or integration failures.
 * Never includes raw sensitive values or caller secrets in error messages.
 */
export class MaskoraError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MaskoraError';
  }
}

/**
 * Thrown when `createMaskora()`, `mask()`, or integration options receive an invalid configuration.
 */
export class MaskoraConfigurationError extends MaskoraError {
  constructor(message: string) {
    super(message);
    this.name = 'MaskoraConfigurationError';
  }
}

/**
 * Thrown when Maskora fails to safely inspect or mask a runtime value (such as a hostile `Proxy`
 * or failing custom strategy under `failureMode: "throw"`).
 */
export class MaskoraMaskingError extends MaskoraError {
  constructor(message: string) {
    super(message);
    this.name = 'MaskoraMaskingError';
  }
}

/**
 * Thrown when a logger or HTTP framework integration receives invalid inputs/targets or fails
 * safely during request/log argument sanitization.
 */
export class MaskoraIntegrationError extends MaskoraError {
  constructor(message: string) {
    super(message);
    this.name = 'MaskoraIntegrationError';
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
    throw new MaskoraMaskingError(
      'Maskora masking error: unable to safely inspect object properties (possible throwing Proxy trap).',
    );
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
    throw new MaskoraMaskingError('Maskora masking error: unable to safely read object property.');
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
