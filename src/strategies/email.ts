import { DEFAULT_REDACTION_TEXT } from '../core/config';

/**
 * Masks an email address by preserving only the first character of the local part
 * (when longer than 1 character) and the domain part (e.g. `arun@gmail.com` -> `a***@gmail.com`).
 * Non-email inputs are fully redacted so raw sensitive values are never returned.
 */
export function maskEmail(value: unknown): string {
  if (typeof value !== 'string') {
    return DEFAULT_REDACTION_TEXT;
  }

  const trimmed = value.trim();
  const atIndex = trimmed.indexOf('@');
  const lastAtIndex = trimmed.lastIndexOf('@');

  if (atIndex <= 0 || atIndex !== lastAtIndex || atIndex === trimmed.length - 1) {
    return DEFAULT_REDACTION_TEXT;
  }

  const localPart = trimmed.slice(0, atIndex);
  const domainPart = trimmed.slice(atIndex + 1);

  if (localPart.length <= 1) {
    return `*@${domainPart}`;
  }

  return `${localPart.slice(0, 1)}***@${domainPart}`;
}
