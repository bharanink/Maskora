/**
 * Shared HTTP request masking utilities for Express, Fastify, and NestJS integrations.
 */

import { type MaskoraInstance } from '../../core/mask';
import { MaskoraError, MaskoraIntegrationError } from '../../utils/safe-object';
import { resolveIntegrationMaskora, type MaskoraIntegrationOptions } from './mask-log-arguments';

export interface MaskedHttpRequest {
  readonly body: unknown;
  readonly headers: unknown;
  readonly query: unknown;
  readonly params: unknown;
}

export interface HttpRequestLike {
  readonly body?: unknown;
  readonly headers?: unknown;
  readonly query?: unknown;
  readonly params?: unknown;
}

export interface MaskoraHttpOptions extends MaskoraIntegrationOptions {
  /**
   * When `true`, replaces `request.body`, `request.headers`, `request.query`, and
   * `request.params` with masked copies. Disabled by default (`false`).
   *
   * Warning: Do not enable this when route handlers or authentication middleware
   * need the original unmasked credentials.
   */
  readonly replaceRequest?: boolean;
}

export interface ResolvedHttpIntegrationOptions {
  readonly maskora: MaskoraInstance;
  readonly replaceRequest: boolean;
}

/**
 * Validates and resolves HTTP integration options without mutating the caller object.
 */
export function resolveHttpIntegrationOptions(
  options?: MaskoraHttpOptions,
): ResolvedHttpIntegrationOptions {
  const maskora = resolveIntegrationMaskora(options, ['replaceRequest']);

  const rawOptions = options as { replaceRequest?: unknown } | undefined;
  const rawReplace = rawOptions?.replaceRequest;
  if (rawReplace !== undefined && typeof rawReplace !== 'boolean') {
    throw new MaskoraIntegrationError(
      'Invalid Maskora HTTP integration options: "replaceRequest" must be a boolean.',
    );
  }

  return Object.freeze({
    maskora,
    replaceRequest: rawReplace ?? false,
  });
}

function maskSingleRequestPart(value: unknown, maskora: MaskoraInstance): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  return maskora.mask(value);
}

function safeKeyCount(value: unknown): number {
  if (typeof value === 'object' && value !== null) {
    try {
      return Object.keys(value).length;
    } catch {
      return -1;
    }
  }
  return -1;
}

const UNINITIALIZED_PARAMS = Symbol('maskora.uninitializedParams');

function replaceRequestField(
  request: HttpRequestLike,
  field: 'body' | 'headers' | 'query' | 'params',
  maskedValue: unknown,
): void {
  if (maskedValue !== undefined || field in request) {
    Object.defineProperty(request, field, {
      value: maskedValue,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  }
}

/**
 * Produces an immutable `MaskedHttpRequest` container (`body`, `headers`, `query`, `params`)
 * without mutating the original framework request.
 *
 * When `lazyParams` is `true` (e.g. Express app-level middleware before route matching),
 * `params` is masked lazily on first access and re-masked only if `request.params` or its
 * key count changes downstream.
 */
export function createMaskedRequestData(
  request: HttpRequestLike,
  maskora: MaskoraInstance,
  lazyParams = false,
): MaskedHttpRequest {
  try {
    const maskedBody = maskSingleRequestPart(request.body, maskora);
    const maskedHeaders = maskSingleRequestPart(request.headers, maskora);
    const maskedQuery = maskSingleRequestPart(request.query, maskora);

    const container: Record<string, unknown> = {
      body: maskedBody,
      headers: maskedHeaders,
      query: maskedQuery,
    };

    if (!lazyParams) {
      container.params = maskSingleRequestPart(request.params, maskora);
      return Object.freeze(container) as unknown as MaskedHttpRequest;
    }

    let cachedRawParams: unknown = UNINITIALIZED_PARAMS;
    let cachedKeyCount = -1;
    let cachedMaskedParams: unknown;

    Object.defineProperty(container, 'params', {
      enumerable: true,
      configurable: false,
      get(): unknown {
        try {
          const currentParams = request.params;
          if (currentParams === undefined || currentParams === null) {
            if (cachedRawParams !== currentParams) {
              cachedRawParams = currentParams;
              cachedKeyCount = -1;
              cachedMaskedParams = currentParams;
            }
            return cachedMaskedParams;
          }

          const currentCount = safeKeyCount(currentParams);
          if (currentParams !== cachedRawParams || currentCount !== cachedKeyCount) {
            cachedRawParams = currentParams;
            cachedKeyCount = currentCount;
            cachedMaskedParams = maskSingleRequestPart(currentParams, maskora);
          }
          return cachedMaskedParams;
        } catch (err) {
          if (err instanceof MaskoraError) {
            throw err;
          }
          throw new MaskoraIntegrationError(
            'Maskora HTTP integration error: unable to safely mask HTTP request parameters.',
          );
        }
      },
    });

    return Object.freeze(container) as unknown as MaskedHttpRequest;
  } catch (err) {
    if (err instanceof MaskoraError) {
      throw err;
    }
    throw new MaskoraIntegrationError(
      'Maskora HTTP integration error: unable to safely mask HTTP request data.',
    );
  }
}

/**
 * Replaces request properties on an individual request object using `Object.defineProperty`
 * so prototype getters (such as Express 5 `req.query`) are safely shadowed without
 * modifying framework prototypes.
 */
export function applyReplacedRequestData(
  request: HttpRequestLike,
  masked: MaskedHttpRequest,
): void {
  replaceRequestField(request, 'body', masked.body);
  replaceRequestField(request, 'headers', masked.headers);
  replaceRequestField(request, 'query', masked.query);
  replaceRequestField(request, 'params', masked.params);
}
