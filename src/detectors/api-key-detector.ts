/**
 * Best-effort detection and masking of recognizable API keys, cloud credentials,
 * bearer tokens, and PEM private-key blocks using linear-time checks.
 */

const PEM_BEGIN_PREFIX = '-----BEGIN ';
const PEM_PRIVATE_KEY_MARKER = 'PRIVATE KEY-----';
const PEM_END_PREFIX = '-----END ';

const API_KEY_PATTERNS: readonly RegExp[] = [
  // Stripe / OpenAI style secret keys and webhook secrets
  /\bsk_(?:live|test|proj|example)_[A-Za-z0-9_-]{8,}\b/g,
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\brk_(?:live|test)_[A-Za-z0-9]{12,}\b/g,
  /\bwhsec_[A-Za-z0-9_-]{12,}\b/g,
  // GitHub tokens
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g,
  // AWS access key IDs
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
  // Slack tokens
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  // Google API keys
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
];

const BEARER_TOKEN_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/-]{12,}={0,2}/gi;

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
    const headerEnd = lineEnd === -1 ? input.length : lineEnd;
    const headerLine = input.slice(beginIdx, headerEnd);

    if (!headerLine.includes(PEM_PRIVATE_KEY_MARKER)) {
      output += input.slice(cursor, beginIdx + PEM_BEGIN_PREFIX.length);
      cursor = beginIdx + PEM_BEGIN_PREFIX.length;
      continue;
    }

    output += input.slice(cursor, beginIdx) + replacement;

    const endMarkerIdx = input.indexOf(PEM_END_PREFIX, headerEnd);
    if (endMarkerIdx === -1) {
      // Truncated private key block: redact through the end of the string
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
  const trimmed = value.trim();
  if (trimmed.length < 16 || trimmed.length > 512) {
    return false;
  }

  for (const pattern of API_KEY_PATTERNS) {
    const regex = new RegExp(pattern.source);
    const match = regex.exec(trimmed);
    if (match !== null && match[0] === trimmed) {
      return true;
    }
  }

  return false;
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

  result = result.replace(BEARER_TOKEN_PATTERN, (match) => {
    const prefix = match.slice(0, match.search(/\s/));
    return `${prefix} ${tokenReplacement}`;
  });

  for (const pattern of API_KEY_PATTERNS) {
    const regex = new RegExp(pattern.source, pattern.flags);
    result = result.replace(regex, tokenReplacement);
  }

  return result;
}
