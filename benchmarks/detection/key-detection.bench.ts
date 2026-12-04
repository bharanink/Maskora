import { matchCustomSensitiveKey, matchSensitiveKey } from '../../src/core/rules';
import { type BenchmarkCase } from '../harness';

const builtInMixedKeys = [
  'password',
  'Password',
  'PASSWORD',
  'accessToken',
  'access_token',
  'access-token',
  'clientSecret',
  'client_secret',
  'userId',
  'status',
  'createdAt',
  'hasPassword',
];

const customKeySet = new Set([
  'employee_code',
  'tenant_secret',
  'tax_id',
  'internal_ref',
  'session_hash',
]);

let mixedIdx = 0;

export const keyDetectionBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'detection',
    name: 'matchSensitiveKey (mixed built-in + non-sensitive)',
    datasetDescription: '12 rotating keys across Pascal/camel/snake/kebab + false-positive checks',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => {
      const key = builtInMixedKeys[mixedIdx % builtInMixedKeys.length] ?? 'password';
      mixedIdx += 1;
      return matchSensitiveKey(key);
    },
  },
  {
    suite: 'detection',
    name: 'matchCustomSensitiveKey (custom Set lookup)',
    datasetDescription: '5 normalized custom sensitive keys',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => matchCustomSensitiveKey('employeeCode', customKeySet),
  },
];
