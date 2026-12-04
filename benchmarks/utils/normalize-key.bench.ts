import { normalizeKey } from '../../src/utils/normalize-key';
import { type BenchmarkCase } from '../harness';

const sampleKeys = [
  'password',
  'Password',
  'PASSWORD',
  'accessToken',
  'access_token',
  'access-token',
  'clientSecret',
  'X-Api-Key',
  'createdAt',
  'request_id',
];

let keyIdx = 0;

export const normalizeKeyBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'utils',
    name: 'normalizeKey (mixed naming styles)',
    datasetDescription: 'Rotating 10 keys (snake_case, camelCase, PascalCase, kebab-case, UPPER)',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => {
      const k = sampleKeys[keyIdx % sampleKeys.length] ?? 'password';
      keyIdx += 1;
      return normalizeKey(k);
    },
  },
  {
    suite: 'utils',
    name: 'normalizeKey (already snake_case ASCII)',
    datasetDescription: 'Fast-path ASCII snake_case keys (access_token, user_id, etc.)',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => normalizeKey('access_token'),
  },
];
