import { isEmailValue } from '../../src/core/detector';
import { isApiKeyValue } from '../../src/detectors/api-key-detector';
import { type BenchmarkCase } from '../harness';

export const emailDetectionBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'detection',
    name: 'isEmailValue (valid email)',
    datasetDescription: 'Standard email address check',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => isEmailValue('john.doe@enterprise.example.com'),
  },
  {
    suite: 'detection',
    name: 'isEmailValue (non-email string)',
    datasetDescription: 'Ordinary non-email string fast rejection',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => isEmailValue('checkout-service-ap-south-1'),
  },
  {
    suite: 'detection',
    name: 'isApiKeyValue (non-matching 32-char string)',
    datasetDescription: 'Innocent 32-char string checked against API key patterns',
    warmupIterations: 2_000,
    batchSize: 2_000,
    samples: 40,
    run: () => isApiKeyValue('order_processing_completed_successfully'),
  },
];
