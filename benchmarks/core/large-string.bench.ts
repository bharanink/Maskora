import { mask, maskText } from '../../src/index';
import { type BenchmarkCase } from '../harness';

const largePlainLogBlock = Array.from(
  { length: 250 },
  (_, i) =>
    `2026-12-03T01:00:00Z INFO worker-${String(i)} processed event id=evt_${String(i)} region=us-east-1 status=ok durationMs=12`,
).join('\n');

const largeMixedSecretBlock = Array.from({ length: 100 }, (_, i) =>
  i % 5 === 0
    ? `2026-12-03 INFO login email=user${String(i)}@example.com Authorization: Bearer sample_tok_${String(i)} url=https://api.example.com/cb?token=secret_${String(i)}`
    : `2026-12-03 INFO healthcheck service=api-gateway instance=pod-${String(i)} status=ready`,
).join('\n');

const largeJsonPayload = JSON.stringify({
  batchId: 'batch_1001',
  records: Array.from({ length: 200 }, (_, i) => ({
    id: i,
    username: `member_${String(i)}`,
    email: `member${String(i)}@example.com`,
    password: `pw_sample_${String(i)}`,
  })),
});

export const largeStringBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'core',
    name: 'Large plain text (~25 KB, no secrets)',
    datasetDescription: '250 structured log lines (~27 KB) via maskText()',
    warmupIterations: 50,
    batchSize: 20,
    samples: 30,
    run: () => maskText(largePlainLogBlock),
  },
  {
    suite: 'core',
    name: 'Large mixed log text (~11 KB, emails/URLs/tokens)',
    datasetDescription: '100 log lines with embedded emails, Bearer tokens, and URLs',
    warmupIterations: 50,
    batchSize: 20,
    samples: 30,
    run: () => maskText(largeMixedSecretBlock),
  },
  {
    suite: 'core',
    name: 'Large serialized JSON string (~20 KB, 200 objects)',
    datasetDescription: 'Serialized JSON string passed through mask()',
    warmupIterations: 30,
    batchSize: 10,
    samples: 30,
    run: () => mask(largeJsonPayload),
  },
];
