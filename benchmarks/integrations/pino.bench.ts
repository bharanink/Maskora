import { Writable } from 'node:stream';
import pino from 'pino';
import { createMaskoraPino } from '../../src/integrations/pino/index';
import { type BenchmarkCase } from '../harness';

const sinkStream = new Writable({
  write(_chunk: Buffer | string, _encoding, callback) {
    callback();
  },
});

const rawPino = pino({ level: 'info' }, sinkStream);
const safePino = createMaskoraPino(rawPino);

const logPayload = {
  requestId: 'req_771234',
  user: {
    id: 'usr_9821',
    email: 'alice@example.com',
    password: 'sample_password_val',
  },
  accessToken: 'tok_sample_value_123',
};

export const pinoBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'integrations',
    name: 'Pino baseline (unwrapped)',
    datasetDescription: 'Unwrapped Pino info(obj, msg) writing to null Writable sink',
    warmupIterations: 500,
    batchSize: 200,
    samples: 30,
    run: () => {
      rawPino.info(logPayload, 'User login processed');
      return 1;
    },
  },
  {
    suite: 'integrations',
    name: 'Pino wrapped (createMaskoraPino)',
    datasetDescription: 'Maskora-wrapped Pino info(obj, msg) with nested secrets',
    warmupIterations: 500,
    batchSize: 200,
    samples: 30,
    run: () => {
      safePino.info(logPayload, 'User login processed');
      return 1;
    },
  },
];
