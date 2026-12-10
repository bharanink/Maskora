import { Writable } from 'node:stream';
import pino from 'pino';
import { createMaskoraPinoOptions } from '../../src/integrations/pino/index';
import { type BenchmarkCase } from '../harness';

const sinkStream = new Writable({
  write(_chunk: Buffer | string, _encoding, callback) {
    callback();
  },
});

const rawPino = pino({ level: 'info' }, sinkStream);
const nativeMaskoraPino = pino(createMaskoraPinoOptions(), sinkStream);

const logPayload = {
  requestId: 'req_981234',
  email: 'alice@example.com',
  password: 'sample_password_val',
  accessToken: 'tok_sample_value_123',
};

export const pinoOptionsBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'integrations',
    name: 'Pino baseline (createMaskoraPinoOptions pair)',
    datasetDescription: 'Unwrapped Pino info(obj, msg) paired against createMaskoraPinoOptions()',
    warmupIterations: 500,
    batchSize: 100,
    samples: 30,
    run: () => {
      rawPino.info(logPayload, 'User login processed');
      return 1;
    },
  },
  {
    suite: 'integrations',
    name: 'Pino native options (createMaskoraPinoOptions)',
    datasetDescription: 'Native Pino initialized with createMaskoraPinoOptions()',
    warmupIterations: 500,
    batchSize: 100,
    samples: 30,
    run: () => {
      nativeMaskoraPino.info(logPayload, 'User login processed');
      return 1;
    },
  },
];
