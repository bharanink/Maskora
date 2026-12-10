/**
 * Safe optional peer package resolution without importing or executing the peer module.
 */

import { createRequire } from 'node:module';

let cachedRequire: NodeJS.Require | undefined;

function getSafeRequire(): NodeJS.Require | undefined {
  if (cachedRequire !== undefined) {
    return cachedRequire;
  }
  try {
    if (
      typeof import.meta !== 'undefined' &&
      typeof import.meta.url === 'string' &&
      import.meta.url.length > 0
    ) {
      cachedRequire = createRequire(import.meta.url);
      return cachedRequire;
    }
    if (typeof __filename === 'string' && __filename.length > 0) {
      cachedRequire = createRequire(__filename);
      return cachedRequire;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

/**
 * Checks whether an optional peer package can be resolved from the current Node.js runtime
 * without importing or executing it.
 */
export function isOptionalPeerAvailable(packageName: string): boolean {
  try {
    const loader = getSafeRequire();
    if (!loader) {
      return false;
    }
    loader.resolve(packageName);
    return true;
  } catch {
    return false;
  }
}
