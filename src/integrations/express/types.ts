import {
  type HttpRequestLike,
  type MaskedHttpRequest,
  type MaskoraHttpOptions,
} from '../shared/mask-http-request';

export type MaskoraExpressOptions = MaskoraHttpOptions;

export interface ExpressRequestLike extends HttpRequestLike {
  maskora?: MaskedHttpRequest;
}

export interface ExpressResponseLike {
  readonly locals?: Record<string, unknown>;
}

export type ExpressNextFunction = (err?: unknown) => void;

export type ExpressMiddleware = (
  req: ExpressRequestLike,
  res: ExpressResponseLike,
  next: ExpressNextFunction,
) => void;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      maskora?: MaskedHttpRequest;
    }
  }
}

export type { MaskedHttpRequest };
