/**
 * Maskora integration for NestJS.
 */

export { MaskoraInterceptor, resolveNestModuleOptions } from './interceptor';
export { MaskoraModule, MaskoraService } from './module';
export {
  MASKORA_INSTANCE,
  MASKORA_OPTIONS,
  type MaskedHttpRequest,
  type MaskoraNestAsyncOptions,
  type MaskoraNestModuleOptions,
  type NestRequestLike,
  type ResolvedMaskoraNestOptions,
} from './types';
