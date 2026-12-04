import {
  Inject,
  Injectable,
  Optional,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { createMaskora } from '../../core/mask';
import { MaskoraError, MaskoraIntegrationError } from '../../utils/safe-object';
import { applyReplacedRequestData, createMaskedRequestData } from '../shared/mask-http-request';
import { resolveIntegrationMaskora } from '../shared/mask-log-arguments';
import {
  MASKORA_OPTIONS,
  type MaskoraNestModuleOptions,
  type NestRequestLike,
  type ResolvedMaskoraNestOptions,
} from './types';

const ALLOWED_NEST_OPTION_KEYS = new Set([
  'maskora',
  'options',
  'maskResponse',
  'replaceRequest',
  'global',
]);

/**
 * Validates and normalizes NestJS `MaskoraModule` / `MaskoraInterceptor` options.
 */
export function resolveNestModuleOptions(
  rawOptions?: MaskoraNestModuleOptions,
): ResolvedMaskoraNestOptions {
  const input: unknown = rawOptions;
  if (input === undefined) {
    return Object.freeze({
      maskora: createMaskora(),
      maskResponse: false,
      replaceRequest: false,
    });
  }

  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw new MaskoraIntegrationError(
      'Invalid MaskoraModule options: expected a configuration object.',
    );
  }

  for (const key of Object.keys(input)) {
    if (!ALLOWED_NEST_OPTION_KEYS.has(key)) {
      throw new MaskoraIntegrationError(
        `Invalid MaskoraModule options: unknown option "${key}". Allowed: maskora, options, maskResponse, replaceRequest, global.`,
      );
    }
  }

  const candidate = input as MaskoraNestModuleOptions;

  if (candidate.maskResponse !== undefined && typeof candidate.maskResponse !== 'boolean') {
    throw new MaskoraIntegrationError(
      'Invalid MaskoraModule options: "maskResponse" must be a boolean.',
    );
  }

  if (candidate.replaceRequest !== undefined && typeof candidate.replaceRequest !== 'boolean') {
    throw new MaskoraIntegrationError(
      'Invalid MaskoraModule options: "replaceRequest" must be a boolean.',
    );
  }

  if (candidate.global !== undefined && typeof candidate.global !== 'boolean') {
    throw new MaskoraIntegrationError('Invalid MaskoraModule options: "global" must be a boolean.');
  }

  if (candidate.maskora !== undefined && candidate.options !== undefined) {
    throw new MaskoraIntegrationError(
      'Invalid MaskoraModule options: provide either "maskora" or "options", not both.',
    );
  }

  const maskora =
    candidate.options !== undefined
      ? createMaskora(candidate.options)
      : resolveIntegrationMaskora(
          candidate.maskora !== undefined ? { maskora: candidate.maskora } : undefined,
        );

  return Object.freeze({
    maskora,
    maskResponse: candidate.maskResponse ?? false,
    replaceRequest: candidate.replaceRequest ?? false,
  });
}

/**
 * NestJS interceptor that attaches `request.maskora` on incoming HTTP requests
 * and optionally masks controller responses when `maskResponse: true` is explicitly configured.
 */
export class MaskoraInterceptor implements NestInterceptor {
  private readonly resolved: ResolvedMaskoraNestOptions;

  constructor(options?: MaskoraNestModuleOptions) {
    this.resolved = resolveNestModuleOptions(options);
  }

  public intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() === 'http') {
      const request = context.switchToHttp().getRequest<NestRequestLike | undefined>();
      if (request && typeof request === 'object') {
        const masked = createMaskedRequestData(request, this.resolved.maskora, false);
        Object.defineProperty(request, 'maskora', {
          value: masked,
          writable: true,
          enumerable: true,
          configurable: true,
        });

        if (this.resolved.replaceRequest) {
          applyReplacedRequestData(request, masked);
        }
      }
    }

    if (!this.resolved.maskResponse) {
      return next.handle();
    }

    return next.handle().pipe(
      map((responseData: unknown): unknown => {
        try {
          return this.resolved.maskora.mask(responseData);
        } catch (err) {
          if (err instanceof MaskoraError) {
            throw err;
          }
          throw new MaskoraIntegrationError(
            'Maskora NestJS integration error: unable to safely mask response data.',
          );
        }
      }),
    );
  }
}

Injectable()(MaskoraInterceptor);
Inject(MASKORA_OPTIONS)(MaskoraInterceptor, undefined, 0);
Optional()(MaskoraInterceptor, undefined, 0);
