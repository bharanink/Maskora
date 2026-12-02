import { mask } from '../../src/index';
import { type BenchmarkCase } from '../harness';

function buildNestedObject(depth: number, breadth: number): Record<string, unknown> {
  if (depth <= 0) {
    return {
      email: 'nested.user@example.com',
      password: 'nested_password_value',
      label: 'leaf-node',
      count: 42,
    };
  }

  const node: Record<string, unknown> = {
    level: depth,
    status: 'ok',
    child: buildNestedObject(depth - 1, breadth),
  };

  for (let i = 0; i < breadth; i += 1) {
    node[`meta_${String(i)}`] = i % 2 === 0 ? `value_${String(i)}` : i * 10;
  }

  return node;
}

const mediumNested = buildNestedObject(12, 6);
const deepNested = buildNestedObject(40, 3);

export const nestedObjectBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'core',
    name: 'Nested object (depth 12, breadth 6)',
    datasetDescription: '12-level tree (~100 properties) with nested secrets',
    warmupIterations: 300,
    batchSize: 100,
    samples: 40,
    run: () => mask(mediumNested),
  },
  {
    suite: 'core',
    name: 'Deeply nested object (depth 40, breadth 3)',
    datasetDescription: '40-level nested tree (~240 properties)',
    warmupIterations: 200,
    batchSize: 50,
    samples: 40,
    run: () => mask(deepNested),
  },
];
