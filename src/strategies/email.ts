import { DEFAULT_MASKING_CHARACTER, DEFAULT_REDACTION_TEXT } from '../core/config';

export interface EmailMaskingOptions {
  readonly visibleLocalCharacters?: number;
  readonly maskingCharacter?: string;
  readonly replacement?: string;
}

/**
 * Masks an email address by preserving up to `visibleLocalCharacters` characters
 * (always hiding at least one local character so the full local part is never exposed)
 * and keeping the domain part (e.g. `arun@gmail.com` -> `a***@gmail.com`).
 * Non-email inputs are fully redacted.
 */
export function maskEmail(value: unknown, options: EmailMaskingOptions = {}): string {
  const visibleLocalCharacters = options.visibleLocalCharacters ?? 1;
  const maskingCharacter = options.maskingCharacter ?? DEFAULT_MASKING_CHARACTER;
  const replacement = options.replacement ?? DEFAULT_REDACTION_TEXT;

  if (typeof value !== 'string') {
    return replacement;
  }

  const trimmed = value.trim();
  const atIndex = trimmed.indexOf('@');
  const lastAtIndex = trimmed.lastIndexOf('@');

  if (atIndex <= 0 || atIndex !== lastAtIndex || atIndex === trimmed.length - 1) {
    return replacement;
  }

  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);

  if (localPart.length <= 1) {
    return `${maskingCharacter}@${domainPart}`;
  }

  const safeVisibleCount =
    visibleLocalCharacters <= 0 ? 0 : Math.min(visibleLocalCharacters, localPart.length - 1);

  return `${localPart.slice(0, safeVisibleCount)}${maskingCharacter.repeat(3)}@${domainPart}`;
}
