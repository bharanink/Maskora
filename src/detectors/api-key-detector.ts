/**
 * Best-effort detection and masking of recognizable API keys, cloud credentials,
 * bearer tokens, and PEM private-key blocks using linear-time checks and precompiled regexes.
 */

const PEM_BEGIN_PREFIX = '-----BEGIN ';
const PEM_PRIVATE_KEY_MARKER = 'PRIVATE KEY-----';
const PEM_END_PREFIX = '-----END ';

const API_KEY_SOURCES: readonly string[] = [
  // Stripe / OpenAI style secret keys and webhook secrets
  '\\bsk_(?:live|test|proj|example)_[A-Za-z0-9_-]{8,}\\b',
  '\\bsk-[A-Za-z0-9_-]{16,}\\b',
  '\\brk_(?:live|test)_[A-Za-z0-9]{12,}\\b',
  '\\bwhsec_[A-Za-z0-9_-]{12,}\\b',
  // GitHub tokens
  '\\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\\b',
  '\\bgithub_pat_[A-Za-z0-9_]{20,}\\b',
  // AWS access key IDs
  '\\b(?:AKIA|ASIA)[0-9A-Z]{16}\\b',
  // Slack tokens
  '\\bxox[baprs]-[A-Za-z0-9-]{10,}\\b',
  // Google API keys
  '\\bAIza[0-9A-Za-z_-]{20,}\\b',
  // npm access tokens
  '\\bnpm_[A-Za-z0-9]{20,}\\b',
];

const COMBINED_API_KEY_EXACT = new RegExp(`^(?:${API_KEY_SOURCES.join('|')})$`);
const COMBINED_API_KEY_TEXT = new RegExp(API_KEY_SOURCES.join('|'), 'g');
const BEARER_TOKEN_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/-]{12,}={0,2}/gi;
const BEARER_HINT_PATTERN = /\bbearer\s/i;

function hasApiKeyPrefixHint(trimmed: string): boolean {
  const c0 = trimmed.charCodeAt(0);
  const c1 = trimmed.charCodeAt(1);

  switch (c0) {
    case 115: // 's' -> sk_ / sk-
      return c1 === 107;
    case 114: // 'r' -> rk_
      return c1 === 107;
    case 119: // 'w' -> whsec_
      return c1 === 104 && trimmed.startsWith('whsec_');
    case 103: // 'g' -> gh* / github_pat_
      return c1 === 104 || (c1 === 105 && trimmed.startsWith('github_pat_'));
    case 65: // 'A' -> AKIA / ASIA / AIza
      return trimmed.startsWith('AKIA') || trimmed.startsWith('ASIA') || trimmed.startsWith('AIza');
    case 120: // 'x' -> xox
      return c1 === 111 && trimmed.charCodeAt(2) === 120;
    case 110: // 'n' -> npm_
      return c1 === 112 && trimmed.startsWith('npm_');
    default:
      return false;
  }
}

function mightContainApiKeyInText(input: string): boolean {
  return (
    input.includes('_') ||
    input.includes('-') ||
    input.includes('AKIA') ||
    input.includes('ASIA') ||
    input.includes('AIza')
  );
}

/**
 * Masks PEM-formatted private-key blocks (e.g. RSA, EC, OPENSSH, PKCS8) in linear time.
 * Public keys and certificates (`PUBLIC KEY`, `CERTIFICATE`) are intentionally preserved.
 */
export function maskPrivateKeyBlocks(input: string, replacement: string): string {
  if (!input.includes(PEM_BEGIN_PREFIX) || !input.includes(PEM_PRIVATE_KEY_MARKER)) {
    return input;
  }

  let output = '';
  let cursor = 0;

  while (cursor < input.length) {
    const beginIdx = input.indexOf(PEM_BEGIN_PREFIX, cursor);
    if (beginIdx === -1) {
      output += input.slice(cursor);
      break;
    }

    const lineEnd = input.indexOf('\n', beginIdx);
    const headerLineEnd = lineEnd === -1 ? input.length : lineEnd;
    const markerIdx = input.indexOf(PEM_PRIVATE_KEY_MARKER, beginIdx);

    if (markerIdx === -1 || markerIdx >= headerLineEnd) {
      output += input.slice(cursor, beginIdx + PEM_BEGIN_PREFIX.length);
      cursor = beginIdx + PEM_BEGIN_PREFIX.length;
      continue;
    }

    const headerClose = markerIdx + PEM_PRIVATE_KEY_MARKER.length;
    output += input.slice(cursor, beginIdx) + replacement;

    const endMarkerIdx = input.indexOf(PEM_END_PREFIX, headerClose);
    if (endMarkerIdx === -1) {
      cursor = input.length;
      break;
    }

    const endLineIdx = input.indexOf('-----', endMarkerIdx + PEM_END_PREFIX.length);
    if (endLineIdx === -1) {
      cursor = input.length;
      break;
    }

    cursor = endLineIdx + 5;
  }

  return output;
}

/**
 * Checks whether a standalone string matches a recognizable API-key prefix pattern.
 */
export function isApiKeyValue(value: string): boolean {
  if (value.length < 15) {
    return false;
  }

  const trimmed =
    value.charCodeAt(0) <= 32 || value.charCodeAt(value.length - 1) <= 32 ? value.trim() : value;

  if (trimmed.length < 15 || trimmed.length > 512) {
    return false;
  }

  if (!hasApiKeyPrefixHint(trimmed)) {
    return false;
  }

  return COMBINED_API_KEY_EXACT.test(trimmed);
}

/**
 * Masks recognizable API keys, cloud/service tokens, and Bearer credentials inside text.
 */
export function maskApiKeysInText(
  input: string,
  genericReplacement: string,
  tokenReplacement: string,
): string {
  let result = maskPrivateKeyBlocks(input, genericReplacement);

  if (result.length < 15) {
    return result;
  }

  if (result.length >= 19 && BEARER_HINT_PATTERN.test(result)) {
    BEARER_TOKEN_PATTERN.lastIndex = 0;
    result = result.replace(BEARER_TOKEN_PATTERN, (match) => {
      const prefix = match.slice(0, match.search(/\s/));
      return `${prefix} ${tokenReplacement}`;
    });
  }

  if (mightContainApiKeyInText(result)) {
    COMBINED_API_KEY_TEXT.lastIndex = 0;
    result = result.replace(COMBINED_API_KEY_TEXT, () => tokenReplacement);
  }

  return result;
}
