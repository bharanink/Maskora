import { of } from 'rxjs';
import { maskoraExpress } from '../../src/integrations/express/index';
import { maskoraFastify } from '../../src/integrations/fastify/index';
import { MaskoraInterceptor } from '../../src/integrations/nestjs/index';
import {
  type HttpRequestLike,
  type MaskedHttpRequest,
} from '../../src/integrations/shared/mask-http-request';
import { type BenchmarkCase } from '../harness';

interface MockHttpRequest extends HttpRequestLike {
  maskora?: MaskedHttpRequest;
}

function createSampleHttpRequest(): MockHttpRequest {
  return {
    body: {
      email: 'alice@example.com',
      password: 'sample_password_123',
      profile: {
        phone: '9876543210',
        role: 'admin',
      },
    },
    headers: {
      'content-type': 'application/json',
      authorization: 'Bearer sample_auth_secret',
      'x-request-id': 'req_4422',
    },
    query: {
      page: '1',
      access_token: 'sample_query_token',
    },
    params: {
      id: 'usr_101',
    },
  };
}

const expressMiddleware = maskoraExpress();
const noopNext = () => undefined;
const noopRes = {};

// Capture Fastify preHandler hook directly to measure hook overhead cleanly without HTTP socket jitter
let fastifyPreHandler:
  ((request: MockHttpRequest, reply: unknown, done: (err?: Error) => void) => void) | undefined;

void maskoraFastify(
  {
    decorateRequest: () => undefined,
    hasRequestDecorator: () => false,
    addHook: (
      _name: string,
      fn: (request: MockHttpRequest, reply: unknown, done: (err?: Error) => void) => void,
    ) => {
      fastifyPreHandler = fn;
    },
  } as unknown as Parameters<typeof maskoraFastify>[0],
  {},
);

const nestInterceptor = new MaskoraInterceptor();
const nestHandler = {
  handle: () => of({ ok: true }),
};

const emptyQueryExpressReq = (): MockHttpRequest => ({
  body: { action: 'ping', status: 'ok' },
  headers: { 'content-type': 'application/json', 'x-request-id': 'req_1' },
  query: {},
  params: {},
});

export const frameworkBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'integrations',
    name: 'HTTP request baseline (no middleware)',
    datasetDescription: 'Request creation + no-op dispatch baseline',
    warmupIterations: 500,
    batchSize: 500,
    samples: 30,
    run: () => {
      const req = createSampleHttpRequest();
      noopNext();
      return req;
    },
  },
  {
    suite: 'integrations',
    name: 'Express middleware (maskoraExpress)',
    datasetDescription: 'Express middleware masking body/headers/query + lazy params',
    warmupIterations: 500,
    batchSize: 200,
    samples: 30,
    run: () => {
      const req = createSampleHttpRequest();
      expressMiddleware(req, noopRes, noopNext);
      return req.maskora;
    },
  },
  {
    suite: 'integrations',
    name: 'Express middleware (minimal clean GET/empty query/params)',
    datasetDescription: 'Middleware path with empty query/params containers',
    warmupIterations: 500,
    batchSize: 200,
    samples: 30,
    run: () => {
      const req = emptyQueryExpressReq();
      expressMiddleware(req, noopRes, noopNext);
      return req.maskora;
    },
  },
  {
    suite: 'integrations',
    name: 'Fastify preHandler (maskoraFastify)',
    datasetDescription: 'Fastify preHandler hook decorating request.maskora',
    warmupIterations: 500,
    batchSize: 200,
    samples: 30,
    run: () => {
      const req = createSampleHttpRequest();
      fastifyPreHandler?.(req, undefined, noopNext);
      return req.maskora;
    },
  },
  {
    suite: 'integrations',
    name: 'NestJS interceptor (MaskoraInterceptor)',
    datasetDescription: 'NestJS HTTP ExecutionContext interceptor (request masking)',
    warmupIterations: 500,
    batchSize: 200,
    samples: 30,
    run: () => {
      const req = createSampleHttpRequest();
      const context = {
        getType: () => 'http',
        switchToHttp: () => ({
          getRequest: () => req,
        }),
      } as unknown as Parameters<MaskoraInterceptor['intercept']>[0];
      nestInterceptor.intercept(context, nestHandler);
      return req.maskora;
    },
  },
];
