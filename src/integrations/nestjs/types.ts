import { type FactoryProvider, type ModuleMetadata } from '@nestjs/common';
import { type MaskoraOptions } from '../../core/config';
import { type MaskoraInstance } from '../../core/mask';
import { type HttpRequestLike, type MaskedHttpRequest } from '../shared/mask-http-request';

export const MASKORA_OPTIONS = Symbol('MASKORA_OPTIONS');
export const MASKORA_INSTANCE = Symbol('MASKORA_INSTANCE');

export interface MaskoraNestModuleOptions {
  /** Pre-configured Maskora instance to reuse across the module. */
  readonly maskora?: MaskoraInstance;
  /** Configuration passed to `createMaskora()` when `maskora` is not provided. */
  readonly options?: MaskoraOptions;
  /**
   * Opt-in response masking. Disabled by default (`false`) so controller responses
   * required by clients (such as tokens) are never altered unintentionally.
   */
  readonly maskResponse?: boolean;
  /**
   * Opt-in request property replacement (`body`, `headers`, `query`, `params`).
   * Disabled by default (`false`).
   */
  readonly replaceRequest?: boolean;
  /** Registers `MaskoraModule` as a global NestJS module when `true`. */
  readonly global?: boolean;
}

export interface ResolvedMaskoraNestOptions {
  readonly maskora: MaskoraInstance;
  readonly maskResponse: boolean;
  readonly replaceRequest: boolean;
}

export interface MaskoraNestAsyncOptions<TArgs extends unknown[] = unknown[]> {
  readonly imports?: ModuleMetadata['imports'];
  readonly inject?: FactoryProvider['inject'];
  readonly useFactory: (
    ...args: TArgs
  ) => MaskoraNestModuleOptions | Promise<MaskoraNestModuleOptions>;
  readonly global?: boolean;
}

export interface NestRequestLike extends HttpRequestLike {
  maskora?: MaskedHttpRequest;
}

export type { MaskedHttpRequest };
