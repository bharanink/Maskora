import { MaskoraError, MaskoraIntegrationError } from '../../utils/safe-object';
import {
  applyReplacedRequestData,
  createMaskedRequestData,
  resolveHttpIntegrationOptions,
} from '../shared/mask-http-request';
import {
  type ExpressMiddleware,
  type ExpressNextFunction,
  type ExpressRequestLike,
  type ExpressResponseLike,
  type MaskoraExpressOptions,
} from './types';

/**
 * Creates an Express middleware that attaches sanitized request data to `req.maskora`
 * (`body`, `headers`, `query`, `params`) without mutating the original request by default.
 *
 * @example
 * ```ts
 * import express from 'express';
 * import { maskoraExpress } from 'maskora/express';
 *
 * const app = express();
 * app.use(express.json());
 * app.use(maskoraExpress());
 * ```
 */
export function maskoraExpress(options?: MaskoraExpressOptions): ExpressMiddleware {
  const resolved = resolveHttpIntegrationOptions(options);

  return function maskoraMiddleware(
    req: ExpressRequestLike,
    _res: ExpressResponseLike,
    next: ExpressNextFunction,
  ): void {
    try {
      const masked = createMaskedRequestData(req, resolved.maskora, true);

      Object.defineProperty(req, 'maskora', {
        value: masked,
        writable: true,
        enumerable: true,
        configurable: true,
      });

      if (resolved.replaceRequest) {
        applyReplacedRequestData(req, masked);
      }

      next();
    } catch (err) {
      if (err instanceof MaskoraError) {
        next(err);
        return;
      }
      next(
        new MaskoraIntegrationError('Maskora Express integration error: unable to mask request.'),
      );
    }
  };
}
