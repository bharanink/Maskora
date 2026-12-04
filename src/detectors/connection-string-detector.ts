/**
 * Database connection string detection and password masking.
 * Only recognizes explicit database/broker schemes so ordinary URLs and text are unaffected.
 */

import { type ResolvedMaskoraOptions } from '../core/config';
import { maskQueryString } from './url-detector';

const SUPPORTED_DB_SCHEMES = new Set([
  'mongodb',
  'mongodb+srv',
  'postgres',
  'postgresql',
  'mysql',
  'mysql2',
  'mariadb',
  'redis',
  'rediss',
  'amqp',
  'amqps',
  'mssql',
  'sqlserver',
  'cockroachdb',
  'clickhouse',
  'neo4j',
  'neo4j+s',
]);

const DB_SCHEME_CANDIDATE = /\b([A-Za-z][A-Za-z0-9+.-]{1,20}):\/\/[^\s<>"']+/g;

/**
 * Masks the embedded password (and any sensitive query parameters) in a single
 * database connection string while preserving protocol, username, host, port, and database.
 */
export function maskConnectionString(input: string, options: ResolvedMaskoraOptions): string {
  const schemeEnd = input.indexOf('://');
  if (schemeEnd <= 0) {
    return input;
  }

  const scheme = input.slice(0, schemeEnd).toLowerCase();
  if (!SUPPORTED_DB_SCHEMES.has(scheme)) {
    return input;
  }

  const rest = input.slice(schemeEnd + 3);
  if (rest.length === 0) {
    return input;
  }

  let authorityEnd = rest.length;
  for (const sep of ['/', '?', '#']) {
    const idx = rest.indexOf(sep);
    if (idx !== -1 && idx < authorityEnd) {
      authorityEnd = idx;
    }
  }

  let authority = rest.slice(0, authorityEnd);
  const suffix = rest.slice(authorityEnd);

  const atIndex = authority.lastIndexOf('@');
  if (atIndex !== -1) {
    const userInfo = authority.slice(0, atIndex);
    const hostPart = authority.slice(atIndex + 1);
    const colonIndex = userInfo.indexOf(':');

    if (colonIndex !== -1 && hostPart.length > 0) {
      const username = userInfo.slice(0, colonIndex);
      const password = userInfo.slice(colonIndex + 1);
      if (password.length > 0) {
        authority = `${username}:${options.strategies.generic.replacement}@${hostPart}`;
      }
    }
  }

  if (suffix.length === 0) {
    return `${input.slice(0, schemeEnd + 3)}${authority}`;
  }

  const hashIdx = suffix.indexOf('#');
  const pathAndQuery = hashIdx === -1 ? suffix : suffix.slice(0, hashIdx);
  const fragment = hashIdx === -1 ? '' : suffix.slice(hashIdx);
  const queryIdx = pathAndQuery.indexOf('?');

  if (queryIdx === -1) {
    return `${input.slice(0, schemeEnd + 3)}${authority}${pathAndQuery}${fragment}`;
  }

  const pathPart = pathAndQuery.slice(0, queryIdx);
  const queryPart = pathAndQuery.slice(queryIdx + 1);
  const maskedQuery = maskQueryString(queryPart, options);

  return `${input.slice(0, schemeEnd + 3)}${authority}${pathPart}?${maskedQuery}${fragment}`;
}

/**
 * Detects and masks database connection strings embedded inside larger text.
 */
export function maskConnectionStringsInText(
  input: string,
  options: ResolvedMaskoraOptions,
): string {
  if (!input.includes('://')) {
    return input;
  }

  return input.replace(DB_SCHEME_CANDIDATE, (candidate, schemeMatch: string) => {
    if (!SUPPORTED_DB_SCHEMES.has(schemeMatch.toLowerCase())) {
      return candidate;
    }
    return maskConnectionString(candidate, options);
  });
}
