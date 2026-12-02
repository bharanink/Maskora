import { DEFAULT_REDACTION_TEXT } from '../core/config';

/**
 * Masks tokens (access tokens, refresh tokens, JWTs) with `[REDACTED]` or configured replacement.
 */
export function maskToken(_value: unknown, replacement = DEFAULT_REDACTION_TEXT): string {
  return replacement;
}
