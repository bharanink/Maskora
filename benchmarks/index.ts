import { cpus } from 'node:os';
import { writeFileSync } from 'node:fs';
import { circularObjectBenchmarks } from './core/circular-object.bench';
import { largeArrayBenchmarks } from './core/large-array.bench';
import { largeStringBenchmarks } from './core/large-string.bench';
import { nestedObjectBenchmarks } from './core/nested-object.bench';
import { smallObjectBenchmarks } from './core/small-object.bench';
import { creditCardDetectionBenchmarks } from './detection/credit-card-detection.bench';
import { emailDetectionBenchmarks } from './detection/email-detection.bench';
import { jwtDetectionBenchmarks } from './detection/jwt-detection.bench';
import { keyDetectionBenchmarks } from './detection/key-detection.bench';
import {
  formatDurationNs,
  formatOpsPerSec,
  runBenchmarkCase,
  type BenchmarkCase,
  type BenchmarkEnvironment,
  type BenchmarkResult,
} from './harness';
import { frameworkBenchmarks } from './integrations/framework.bench';
import { pinoOptionsBenchmarks } from './integrations/logger-options.bench';
import { pinoBenchmarks } from './integrations/pino.bench';
import { winstonBenchmarks } from './integrations/winston.bench';
import { normalizeKeyBenchmarks } from './utils/normalize-key.bench';

const ALL_BENCHMARKS: readonly BenchmarkCase[] = [
  ...smallObjectBenchmarks,
  ...nestedObjectBenchmarks,
  ...largeArrayBenchmarks,
  ...largeStringBenchmarks,
  ...circularObjectBenchmarks,
  ...normalizeKeyBenchmarks,
  ...keyDetectionBenchmarks,
  ...emailDetectionBenchmarks,
  ...jwtDetectionBenchmarks,
  ...creditCardDetectionBenchmarks,
  ...pinoBenchmarks,
  ...pinoOptionsBenchmarks,
  ...winstonBenchmarks,
  ...frameworkBenchmarks,
];

function padRight(text: string, width: number): string {
  return text.length >= width ? text : `${text}${' '.repeat(width - text.length)}`;
}

function padLeft(text: string, width: number): string {
  return text.length >= width ? text : `${' '.repeat(width - text.length)}${text}`;
}

function getEnvironment(): BenchmarkEnvironment {
  const cpuList = cpus();
  return {
    nodeVersion: process.version,
    platform: `${process.platform} (${process.arch})`,
    arch: process.arch,
    cpuModel: cpuList[0]?.model.trim() ?? 'unknown',
    cpuCount: cpuList.length,
    gcExposed: typeof (globalThis as { gc?: unknown }).gc === 'function',
    timestamp: new Date().toISOString(),
  };
}

function main(): void {
  const args = process.argv.slice(2);
  let suiteFilter: string | undefined;
  let jsonOutPath: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--suite' && args[i + 1]) {
      suiteFilter = args[i + 1];
      i += 1;
    } else if (arg === '--report' && args[i + 1]) {
      jsonOutPath = args[i + 1];
      i += 1;
    }
  }

  const selected = suiteFilter
    ? ALL_BENCHMARKS.filter((b) => b.suite === suiteFilter)
    : ALL_BENCHMARKS;

  const env = getEnvironment();
  const results: BenchmarkResult[] = [];

  for (const benchCase of selected) {
    results.push(runBenchmarkCase(benchCase));
  }

  if (jsonOutPath) {
    writeFileSync(jsonOutPath, JSON.stringify({ environment: env, results }, null, 2), 'utf8');
  }

  console.log('=== Maskora Benchmark Suite ===');
  console.log(
    `Node: ${env.nodeVersion} | OS: ${env.platform} | CPUs: ${String(env.cpuCount)}x ${env.cpuModel}`,
  );
  console.log(`GC Exposed: ${String(env.gcExposed)} | Timestamp: ${env.timestamp}`);
  console.log('');
  console.log(
    `${padRight('Benchmark', 52)} | ${padLeft('Ops/sec', 10)} | ${padLeft('Avg', 11)} | ${padLeft('Median', 11)} | ${padLeft('p95', 11)} | ${padLeft('Heap/op', 10)}`,
  );
  console.log('-'.repeat(118));

  for (const r of results) {
    const heapStr = r.heapBytesPerOp === null ? 'n/a' : `${r.heapBytesPerOp.toFixed(0)} B`;
    console.log(
      `${padRight(r.name, 52)} | ${padLeft(formatOpsPerSec(r.opsPerSec), 10)} | ${padLeft(formatDurationNs(r.avgNs), 11)} | ${padLeft(formatDurationNs(r.medianNs), 11)} | ${padLeft(formatDurationNs(r.p95Ns), 11)} | ${padLeft(heapStr, 10)}`,
    );
  }

  console.log('');
  console.log('=== Input Descriptions ===');
  for (const r of results) {
    console.log(`- ${r.name}: ${r.datasetDescription}`);
  }
}

main();
