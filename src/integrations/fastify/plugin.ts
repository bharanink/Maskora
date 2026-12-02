import { MaskoraError } from '../../utils/safe-object';
import {
  applyReplacedRequestData,
  createMaskedRequestData,
  resolveHttpIntegrationOptions,
} from '../shared/mask-http-request';
import {
  type FastifyInstanceLike,
  type FastifyRequestLike,
  type MaskoraFastifyPlugin,
} from './types';

/**
 * Fastify plugin that decorates requests with `request.maskora` (`body`, `headers`,
 * `query`, `params`) in the `preHandler` lifecycle hook without mutating original
 * request data by default.
 */
export const maskoraFastify: MaskoraFastifyPlugin = function maskoraFastifyPlugin(
  instance,
  options,
): Promise<void> {
  try {
    const resolved = resolveHttpIntegrationOptions(options);
    const fastifyInstance = instance as unknown as FastifyInstanceLike;

    if (!fastifyInstance.hasRequestDecorator('maskora')) {
      fastifyInstance.decorateRequest('maskora', null);
    }

    fastifyInstance.addHook(
      'preHandler',
      (request: FastifyRequestLike, _reply: unknown, done: (err?: Error) => void): void => {
        try {
          const masked = createMaskedRequestData(request, resolved.maskora, false);
          request.maskora = masked;

          if (resolved.replaceRequest) {
            applyReplacedRequestData(request, masked);
          }

          done();
        } catch (err) {
          if (err instanceof MaskoraError) {
            done(err);
            return;
          }
          done(new MaskoraError('Maskora: unable to safely mask Fastify request.'));
        }
      },
    );

    return Promise.resolve();
  } catch (err) {
    return Promise.reject(
      err instanceof Error ? err : new MaskoraError('Maskora: invalid Fastify plugin options.'),
    );
  }
};

Object.defineProperty(maskoraFastify, Symbol.for('skip-override'), {
  value: true,
  enumerable: false,
  configurable: false,
});
