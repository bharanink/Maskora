import { Writable } from 'node:stream';
import winston from 'winston';
import {
  createMaskoraWinston,
  createMaskoraWinstonFormat,
} from '../../src/integrations/winston/index';
import { type BenchmarkCase } from '../harness';

const sinkStream = new Writable({
  objectMode: true,
  write(_chunk: unknown, _encoding, callback) {
    callback();
  },
});

const rawWinston = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
});
rawWinston.pipe(sinkStream);

const safeWinston = createMaskoraWinston(rawWinston);

const formattedWinston = winston.createLogger({
  level: 'info',
  // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
  format: winston.format.combine(createMaskoraWinstonFormat(), winston.format.json()),
});
formattedWinston.pipe(sinkStream);

const logMeta = {
  requestId: 'req_771234',
  email: 'alice@example.com',
  password: 'sample_password_val',
  accessToken: 'tok_sample_value_123',
};

export const winstonBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'integrations',
    name: 'Winston baseline (unwrapped)',
    datasetDescription: 'Unwrapped Winston info(msg, meta) writing JSON to null sink',
    warmupIterations: 500,
    batchSize: 100,
    samples: 30,
    run: () => {
      rawWinston.info('User login processed', logMeta);
      return 1;
    },
  },
  {
    suite: 'integrations',
    name: 'Winston wrapped (createMaskoraWinston)',
    datasetDescription: 'Maskora-wrapped Winston info(msg, meta) with sensitive fields',
    warmupIterations: 500,
    batchSize: 100,
    samples: 30,
    run: () => {
      safeWinston.info('User login processed', logMeta);
      return 1;
    },
  },
  {
    suite: 'integrations',
    name: 'Winston format (createMaskoraWinstonFormat)',
    datasetDescription: 'Winston with createMaskoraWinstonFormat() + json() formatting',
    warmupIterations: 500,
    batchSize: 100,
    samples: 30,
    run: () => {
      formattedWinston.info('User login processed', logMeta);
      return 1;
    },
  },
];
