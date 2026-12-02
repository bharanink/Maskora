export const DEFAULT_PASSWORD_MASK = '********';

/**
 * Masks password values with a fixed-length asterisk string so neither value nor length leaks.
 */
export function maskPassword(_value: unknown): string {
  return DEFAULT_PASSWORD_MASK;
}
