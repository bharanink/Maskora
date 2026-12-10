/**
 * Linear-time IPv4 and IPv6 address validation and text-masking helpers.
 * Designed to avoid false positives on version strings (e.g. `v1.2.3.4`),
 * decimal identifiers, timestamps (`12:30:00`), and MAC addresses (`aa:bb:cc:dd:ee:ff`).
 */

export interface IpDetectionFlags {
  readonly ipv4: boolean;
  readonly ipv6: boolean;
}

const IPV4_TEXT_CANDIDATE = /\b\d{1,3}(?:\.\d{1,3}){3}\b/g;

function isAsciiDigit(code: number): boolean {
  return code >= 48 && code <= 57;
}

function isAsciiHex(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 70) || (code >= 97 && code <= 102);
}

function isAsciiAlphaNum(code: number): boolean {
  return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isValidIpv4Octet(segment: string): boolean {
  const len = segment.length;
  if (len === 0 || len > 3) {
    return false;
  }
  if (len > 1 && segment.charCodeAt(0) === 48) {
    // Reject leading-zero numeric tokens such as 01 or 001
    return false;
  }

  let acc = 0;
  for (let i = 0; i < len; i += 1) {
    const code = segment.charCodeAt(i);
    if (!isAsciiDigit(code)) {
      return false;
    }
    acc = acc * 10 + (code - 48);
  }

  return acc >= 0 && acc <= 255;
}

/**
 * Validates whether a trimmed or padded string is a strict IPv4 address (`0.0.0.0` - `255.255.255.255`).
 */
export function isIpv4Value(value: string): boolean {
  if (value.length < 7) {
    return false;
  }

  const trimmed =
    value.charCodeAt(0) <= 32 || value.charCodeAt(value.length - 1) <= 32 ? value.trim() : value;
  if (trimmed.length < 7 || trimmed.length > 15) {
    return false;
  }

  let partStart = 0;
  let partCount = 0;

  for (let i = 0; i <= trimmed.length; i += 1) {
    if (i === trimmed.length || trimmed.charCodeAt(i) === 46) {
      if (!isValidIpv4Octet(trimmed.slice(partStart, i))) {
        return false;
      }
      partCount += 1;
      partStart = i + 1;
    }
  }

  return partCount === 4;
}

function validateIpv6HexGroup(group: string): boolean {
  const len = group.length;
  if (len < 1 || len > 4) {
    return false;
  }
  for (let i = 0; i < len; i += 1) {
    if (!isAsciiHex(group.charCodeAt(i))) {
      return false;
    }
  }
  return true;
}

function validateIpv6Side(
  side: string,
  allowTrailingIpv4: boolean,
): { readonly groupCount: number; readonly hasIpv4Tail: boolean } | null {
  if (side.length === 0) {
    return { groupCount: 0, hasIpv4Tail: false };
  }

  const parts = side.split(':');
  let groupCount = 0;
  let hasIpv4Tail = false;

  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i] ?? '';
    if (part.length === 0) {
      return null;
    }
    if (i === parts.length - 1 && allowTrailingIpv4 && part.includes('.')) {
      if (!isIpv4Value(part)) {
        return null;
      }
      groupCount += 2;
      hasIpv4Tail = true;
    } else if (validateIpv6HexGroup(part)) {
      groupCount += 1;
    } else {
      return null;
    }
  }

  return { groupCount, hasIpv4Tail };
}

function isValidZoneId(zone: string): boolean {
  if (zone.length === 0 || zone.length > 32) {
    return false;
  }
  for (let i = 0; i < zone.length; i += 1) {
    const code = zone.charCodeAt(i);
    const valid = isAsciiAlphaNum(code) || code === 45 || code === 95 || code === 46;
    if (!valid) {
      return false;
    }
  }
  return true;
}

/**
 * Validates strict RFC-4291 IPv6 addresses (full, `::`-compressed, IPv4-mapped,
 * bracketed `[...]`, and optional `%zone` interface suffixes).
 * Rejects timestamps (`12:30:00`) and 6-group MAC addresses (`aa:bb:cc:dd:ee:ff`).
 */
export function isIpv6Value(value: string): boolean {
  if (value.length < 2 || !value.includes(':')) {
    return false;
  }

  let candidate =
    value.charCodeAt(0) <= 32 || value.charCodeAt(value.length - 1) <= 32 ? value.trim() : value;

  if (candidate.length < 2 || candidate.length > 64) {
    return false;
  }

  if (candidate.startsWith('[') && candidate.endsWith(']')) {
    candidate = candidate.slice(1, -1);
  }

  const percentIdx = candidate.indexOf('%');
  if (percentIdx !== -1) {
    const zone = candidate.slice(percentIdx + 1);
    if (!isValidZoneId(zone)) {
      return false;
    }
    candidate = candidate.slice(0, percentIdx);
  }

  if (candidate.length < 2 || !candidate.includes(':')) {
    return false;
  }

  const doubleColonIdx = candidate.indexOf('::');
  if (doubleColonIdx === -1) {
    const parsed = validateIpv6Side(candidate, true);
    return parsed !== null && parsed.groupCount === 8;
  }

  if (candidate.includes('::', doubleColonIdx + 2)) {
    return false;
  }

  const left = candidate.slice(0, doubleColonIdx);
  const right = candidate.slice(doubleColonIdx + 2);

  if (left.includes('.')) {
    return false;
  }

  const parsedLeft = validateIpv6Side(left, false);
  const parsedRight = validateIpv6Side(right, true);
  if (parsedLeft === null || parsedRight === null) {
    return false;
  }

  const totalGroups = parsedLeft.groupCount + parsedRight.groupCount;
  return totalGroups < 8;
}

function isIpv4Boundary(input: string, start: number, end: number): boolean {
  if (start > 0) {
    const prev = input.charCodeAt(start - 1);
    // Reject `v1.2.3.4`, `1.2.3.4.5`, or alphanumeric prefixes
    if (prev === 46 || prev === 45 || isAsciiAlphaNum(prev)) {
      return false;
    }
  }
  if (end < input.length) {
    const next = input.charCodeAt(end);
    // Reject `1.2.3.4.5` or `1.2.3.4abc` while allowing `:port`, `/cidr`, `?`, `,`, etc.
    if (next === 46 || isAsciiAlphaNum(next)) {
      return false;
    }
  }
  return true;
}

function isIpv6TextChar(code: number): boolean {
  return (
    isAsciiHex(code) || code === 58 || code === 46 || code === 37 || code === 95 || code === 45
  );
}

function stripIpv6TokenSuffix(rawToken: string): {
  readonly body: string;
  readonly suffix: string;
} {
  if (rawToken.startsWith('[')) {
    const closeBracket = rawToken.indexOf(']');
    if (closeBracket !== -1) {
      return {
        body: rawToken.slice(0, closeBracket + 1),
        suffix: rawToken.slice(closeBracket + 1),
      };
    }
  }

  // Strip trailing punctuation such as '.', ',', ';', ')', '-', or '/'
  let end = rawToken.length;
  while (end > 0) {
    const c = rawToken.charCodeAt(end - 1);
    if (c === 46 || c === 44 || c === 59 || c === 41 || c === 45 || c === 95) {
      end -= 1;
    } else {
      break;
    }
  }

  return {
    body: rawToken.slice(0, end),
    suffix: rawToken.slice(end),
  };
}

/**
 * Masks configured IPv4 and/or IPv6 addresses embedded inside text.
 */
export function maskIpAddressesInText(
  input: string,
  replacement: string,
  flags: IpDetectionFlags,
): string {
  let current = input;

  if (flags.ipv6 && current.length >= 2 && current.includes(':')) {
    let output = '';
    let cursor = 0;
    let i = 0;

    while (i < current.length) {
      const ch = current.charCodeAt(i);
      const startsBracketed = ch === 91; // '['
      const startsGroup = ch === 58 || isAsciiHex(ch);

      if (!startsBracketed && !startsGroup) {
        i += 1;
        continue;
      }

      if (i > 0) {
        const prev = current.charCodeAt(i - 1);
        if (isAsciiAlphaNum(prev) || prev === 46 || prev === 45) {
          i += 1;
          continue;
        }
      }

      let end = i;
      if (startsBracketed) {
        const closeIdx = current.indexOf(']', i + 1);
        if (closeIdx === -1 || closeIdx - i > 66) {
          i += 1;
          continue;
        }
        end = closeIdx + 1;
      } else {
        while (end < current.length && isIpv6TextChar(current.charCodeAt(end)) && end - i <= 64) {
          end += 1;
        }
      }

      const rawCandidate = current.slice(i, end);
      const { body, suffix } = stripIpv6TokenSuffix(rawCandidate);
      const candidateEnd = i + body.length;

      const validTrailingBoundary =
        startsBracketed ||
        candidateEnd === current.length ||
        (() => {
          const nextCode = current.charCodeAt(candidateEnd);
          return !isAsciiAlphaNum(nextCode) && nextCode !== 58;
        })();

      if (body.length >= 2 && body.includes(':') && validTrailingBoundary && isIpv6Value(body)) {
        output += current.slice(cursor, i) + replacement + suffix;
        cursor = end;
        i = end;
        continue;
      }

      i = end > i ? end : i + 1;
    }

    if (cursor > 0) {
      current = output + current.slice(cursor);
    }
  }

  if (flags.ipv4 && current.length >= 7 && current.includes('.')) {
    IPV4_TEXT_CANDIDATE.lastIndex = 0;
    current = current.replace(IPV4_TEXT_CANDIDATE, (match, offset: number, fullString: string) => {
      if (!isIpv4Boundary(fullString, offset, offset + match.length)) {
        return match;
      }
      return isIpv4Value(match) ? replacement : match;
    });
  }

  return current;
}
