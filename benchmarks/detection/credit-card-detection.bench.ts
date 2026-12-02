import { isCreditCardValue } from '../../src/core/detector';
import { type BenchmarkCase } from '../harness';

export const creditCardDetectionBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'detection',
    name: 'isCreditCardValue (Luhn-valid card)',
    datasetDescription: '19-char hyphenated test PAN (4111-1111-1111-1111)',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => isCreditCardValue('4111-1111-1111-1111'),
  },
  {
    suite: 'detection',
    name: 'isCreditCardValue (non-card string)',
    datasetDescription: 'Ordinary alphanumeric status string rejection',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => isCreditCardValue('order-completed-200-ok'),
  },
];
