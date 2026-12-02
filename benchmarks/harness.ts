/**
 * Reproducible micro- and macro-benchmark harness for Maskora.
 * Uses high-resolution nanosecond timing (`process.hrtime.bigint()`), V8 warmup passes,
 * batched sample distributions (avg, median, p95), and optional `--expose-gc` heap deltas.
 */

import { performance } from 'node:perf_hooks';

export interface BenchmarkCase {
  readonly suite: string;
  readonly name: string;
  readonly datasetDescription: string;
  readonly warmupIterations: number;
  readonly batchSize: number;
  readonly samples: number;
  readonly run: () => unknown;
}

export interface BenchmarkResult {
  readonly suite: string;
  readonly name: string;
  readonly datasetDescription: string;
  readonly totalIterations: number;
  readonly warmupIterations: number;
  readonly batchSize: number;
  readonly samples: number;
  readonly opsPerSec: number;
  readonly avgNs: number;
  readonly medianNs: number;
  readonly p95Ns: number;
  readonly heapBytesPerOp: number | null;
  readonly peakRssMb: number;
}

export interface BenchmarkEnvironment {
  readonly nodeVersion: string;
  readonly platform: string;
  readonly arch: string;
  readonly cpuModel: string;
  readonly cpuCount: number;
  readonly gcExposed: boolean;
  readonly timestamp: string;
}

// Prevent V8 dead-code elimination by keeping the last returned reference observable
let blackhole: unknown;

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) {
    return 0;
  }
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? 0;
}

function maybeCollectGarbage(): boolean {
  const gc = (globalThis as { gc?: () => void }).gc;
  if (typeof gc === 'function') {
    gc();
    gc();
    return true;
  }
  return false;
}

/**
 * Executes a synchronous benchmark case synchronously with warmup, batched sampling,
 * and heap allocation estimation when Node `--expose-gc` is enabled.
 */
export function runBenchmarkCase(bench: BenchmarkCase): BenchmarkResult {
  for (let i = 0; i < bench.warmupIterations; i += 1) {
    blackhole = bench.run();
  }

  const perOpNsSamples: number[] = [];
  let totalElapsedNs = 0;
  const totalIterations = bench.samples * bench.batchSize;

  for (let s = 0; s < bench.samples; s += 1) {
    const start = process.hrtime.bigint();
    for (let b = 0; b < bench.batchSize; b += 1) {
      blackhole = bench.run();
    }
    const elapsedNs = Number(process.hrtime.bigint() - start);
    totalElapsedNs += elapsedNs;
    perOpNsSamples.push(elapsedNs / bench.batchSize);
  }

  perOpNsSamples.sort((a, b) => a - b);

  const avgNs = totalElapsedNs / totalIterations;
  const opsPerSec = avgNs > 0 ? 1_000_000_000 / avgNs : 0;
  const medianNs = percentile(perOpNsSamples, 50);
  const p95Ns = percentile(perOpNsSamples, 95);

  let heapBytesPerOp: number | null = null;
  if (maybeCollectGarbage()) {
    const memIterations = Math.max(100, Math.min(2000, bench.batchSize * 10));
    const beforeHeap = process.memoryUsage().heapUsed;
    for (let i = 0; i < memIterations; i += 1) {
      blackhole = bench.run();
    }
    const afterHeap = process.memoryUsage().heapUsed;
    heapBytesPerOp = Math.max(0, (afterHeap - beforeHeap) / memIterations);
    maybeCollectGarbage();
  }

  // Keep reference read so optimizer never elides `blackhole`
  if (blackhole === Symbol.for('maskora.never')) {
    throw new Error(String(performance.now()));
  }

  const peakRssMb = process.memoryUsage().rss / (1024 * 1024);

  return {
    suite: bench.suite,
    name: bench.name,
    datasetDescription: bench.datasetDescription,
    totalIterations,
    warmupIterations: bench.warmupIterations,
    batchSize: bench.batchSize,
    samples: bench.samples,
    opsPerSec,
    avgNs,
    medianNs,
    p95Ns,
    heapBytesPerOp,
    peakRssMb,
  };
}

export function formatDurationNs(ns: number): string {
  if (ns < 1_000) {
    return `${ns.toFixed(1)} ns`;
  }
  if (ns < 1_000_000) {
    return `${(ns / 1_000).toFixed(2)} us`;
  }
  return `${(ns / 1_000_000).toFixed(3)} ms`;
}

export function formatOpsPerSec(ops: number): string {
  if (ops >= 1_000_000) {
    return `${(ops / 1_000_000).toFixed(2)}M/s`;
  }
  if (ops >= 1_000) {
    return `${(ops / 1_000).toFixed(2)}k/s`;
  }
  return `${ops.toFixed(1)}/s`;
}
