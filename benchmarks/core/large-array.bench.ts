import { mask } from '../../src/index';
import { type BenchmarkCase } from '../harness';

const largeUserArray = Array.from({ length: 1_000 }, (_, i) => ({
  id: i + 1,
  name: `User ${String(i)}`,
  email: `user${String(i)}@example.com`,
  status: i % 2 === 0 ? 'active' : 'pending',
  role: 'customer',
}));

const primitiveArray = Array.from({ length: 2_000 }, (_, i) =>
  i % 50 === 0 ? `user${String(i)}@example.com` : `item-value-${String(i)}`,
);

export const largeArrayBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'core',
    name: 'Large array of objects (1,000 items)',
    datasetDescription: '1,000 objects with 5 fields each (5,000 leaf fields)',
    warmupIterations: 20,
    batchSize: 10,
    samples: 30,
    run: () => mask(largeUserArray),
  },
  {
    suite: 'core',
    name: 'Large array of strings (2,000 items)',
    datasetDescription: '2,000 strings with periodic embedded email addresses',
    warmupIterations: 20,
    batchSize: 10,
    samples: 30,
    run: () => mask(primitiveArray),
  },
];
