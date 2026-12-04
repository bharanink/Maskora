export const DEFAULT_PASSWORD_MASK = '********';

/**
 * Masks password values with a fixed replacement string so neither value nor length leaks.
 */
export function maskPassword(_value: unknown, replacement = DEFAULT_PASSWORD_MASK): string {
  return replacement;
}
