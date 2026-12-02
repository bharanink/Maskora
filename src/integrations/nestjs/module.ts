import { Inject, Injectable, Module, Optional, type DynamicModule } from '@nestjs/common';
import { type MaskoraDiagnostics, type MaskoraPublicConfiguration } from '../../core/config';
import { type MaskoraInstance } from '../../core/mask';
import { MaskoraIntegrationError } from '../../utils/safe-object';
import {
  createMaskedRequestData,
  type HttpRequestLike,
  type MaskedHttpRequest,
} from '../shared/mask-http-request';
import { MaskoraInterceptor, resolveNestModuleOptions } from './interceptor';
import {
  MASKORA_INSTANCE,
  MASKORA_OPTIONS,
  type MaskoraNestAsyncOptions,
  type MaskoraNestModuleOptions,
  type ResolvedMaskoraNestOptions,
} from './types';

/**
 * Injectable NestJS service providing access to the configured Maskora instance.
 */
export class MaskoraService {
  private readonly resolved: ResolvedMaskoraNestOptions;

  constructor(options?: MaskoraNestModuleOptions) {
    this.resolved = resolveNestModuleOptions(options);
  }

  public mask<T>(data: T): T {
    return this.resolved.maskora.mask(data);
  }

  public maskText(text: string): string {
    return this.resolved.maskora.maskText(text);
  }

  public maskRequest(request: HttpRequestLike): MaskedHttpRequest {
    return createMaskedRequestData(request, this.resolved.maskora, false);
  }

  public isSensitiveKey(key: string): boolean {
    return this.resolved.maskora.isSensitiveKey(key);
  }

  public getConfiguration(): MaskoraPublicConfiguration {
    return this.resolved.maskora.getConfiguration();
  }

  public diagnostics(): MaskoraDiagnostics {
    return this.resolved.maskora.diagnostics();
  }

  public getInstance(): MaskoraInstance {
    return this.resolved.maskora;
  }
}

Injectable()(MaskoraService);
Inject(MASKORA_OPTIONS)(MaskoraService, undefined, 0);
Optional()(MaskoraService, undefined, 0);

/**
 * NestJS dynamic module providing `MaskoraService`, `MaskoraInterceptor`,
 * `MASKORA_INSTANCE`, and `MASKORA_OPTIONS`.
 */
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class MaskoraModule {
  public static forRoot(options: MaskoraNestModuleOptions = {}): DynamicModule {
    const resolved = resolveNestModuleOptions(options);
    const moduleOptions: MaskoraNestModuleOptions = {
      maskora: resolved.maskora,
      maskResponse: resolved.maskResponse,
      replaceRequest: resolved.replaceRequest,
    };

    return {
      module: MaskoraModule,
      global: options.global ?? false,
      providers: [
        {
          provide: MASKORA_OPTIONS,
          useValue: moduleOptions,
        },
        {
          provide: MASKORA_INSTANCE,
          useValue: resolved.maskora,
        },
        MaskoraService,
        MaskoraInterceptor,
      ],
      exports: [MASKORA_OPTIONS, MASKORA_INSTANCE, MaskoraService, MaskoraInterceptor],
    };
  }

  public static forRootAsync<TArgs extends unknown[] = unknown[]>(
    options: MaskoraNestAsyncOptions<TArgs>,
  ): DynamicModule {
    const rawOptions: unknown = options;
    if (
      typeof rawOptions !== 'object' ||
      rawOptions === null ||
      typeof (rawOptions as { useFactory?: unknown }).useFactory !== 'function'
    ) {
      throw new MaskoraIntegrationError(
        'Invalid MaskoraModule.forRootAsync options: "useFactory" must be a function.',
      );
    }

    return {
      module: MaskoraModule,
      global: options.global ?? false,
      imports: options.imports ?? [],
      providers: [
        {
          provide: MASKORA_OPTIONS,
          inject: options.inject ?? [],
          useFactory: async (...args: TArgs): Promise<MaskoraNestModuleOptions> => {
            const factoryResult = await options.useFactory(...args);
            const resolved = resolveNestModuleOptions(factoryResult);
            return {
              maskora: resolved.maskora,
              maskResponse: resolved.maskResponse,
              replaceRequest: resolved.replaceRequest,
            };
          },
        },
        {
          provide: MASKORA_INSTANCE,
          inject: [MASKORA_OPTIONS],
          useFactory: (resolvedOpts: MaskoraNestModuleOptions): MaskoraInstance =>
            resolveNestModuleOptions(resolvedOpts).maskora,
        },
        MaskoraService,
        MaskoraInterceptor,
      ],
      exports: [MASKORA_OPTIONS, MASKORA_INSTANCE, MaskoraService, MaskoraInterceptor],
    };
  }
}

Module({})(MaskoraModule);
