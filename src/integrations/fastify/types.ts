import type { FastifyPluginAsync } from 'fastify';
import {
  type HttpRequestLike,
  type MaskedHttpRequest,
  type MaskoraHttpOptions,
} from '../shared/mask-http-request';

export type MaskoraFastifyOptions = MaskoraHttpOptions;

export interface FastifyRequestLike extends HttpRequestLike {
  maskora?: MaskedHttpRequest;
}

export interface FastifyInstanceLike {
  hasRequestDecorator(name: string | symbol): boolean;
  decorateRequest(name: string | symbol, value: unknown): void;
  addHook(
    hookName: 'preHandler',
    hook: (request: FastifyRequestLike, reply: unknown, done: (err?: Error) => void) => void,
  ): void;
}

export type MaskoraFastifyPlugin = FastifyPluginAsync<MaskoraFastifyOptions>;

declare module 'fastify' {
  interface FastifyRequest {
    maskora?: MaskedHttpRequest;
  }
}

export type { MaskedHttpRequest };
