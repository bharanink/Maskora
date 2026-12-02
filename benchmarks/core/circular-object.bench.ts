import { mask } from '../../src/index';
import { type BenchmarkCase } from '../harness';

const circularGraph: Record<string, unknown> = {
  id: 'node_root',
  token: 'sample_circular_token',
  children: [] as unknown[],
};
const childA: Record<string, unknown> = {
  name: 'childA',
  password: 'sample_child_pw',
  parent: circularGraph,
};
const childB: Record<string, unknown> = {
  name: 'childB',
  email: 'childb@example.com',
  sibling: childA,
  parent: circularGraph,
};
childA.sibling = childB;
(circularGraph.children as unknown[]).push(childA, childB, circularGraph);

const sharedLeaf = {
  region: 'ap-south-1',
  service: 'orders',
  email: 'ops@example.com',
};
const dagPayload = {
  items: Array.from({ length: 50 }, (_, i) => ({
    index: i,
    shared: sharedLeaf,
  })),
};

export const circularObjectBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'core',
    name: 'Circular object graph',
    datasetDescription: 'Bidirectional sibling/parent cycles across objects and arrays',
    warmupIterations: 500,
    batchSize: 200,
    samples: 40,
    run: () => mask(circularGraph),
  },
  {
    suite: 'core',
    name: 'DAG with shared nested reference (50x fan-out)',
    datasetDescription: 'Non-cyclic shared leaf object referenced 50 times',
    warmupIterations: 200,
    batchSize: 100,
    samples: 40,
    run: () => mask(dagPayload),
  },
];
