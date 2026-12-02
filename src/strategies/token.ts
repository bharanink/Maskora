import { DEFAULT_REDACTION_TEXT } from '../core/config';

/**
 * Masks tokens (access tokens, refresh tokens, JWTs) with `[REDACTED]`.
 */
export function maskToken(_value: unknown): string {
  return DEFAULT_REDACTION_TEXT;
}
