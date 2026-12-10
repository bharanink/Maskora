import { createMaskora, mask } from '../../src/index';
import { type BenchmarkCase } from '../harness';

const smallSensitivePayload = {
  requestId: 'req_01928374',
  method: 'POST',
  path: '/v1/auth/login',
  status: 200,
  user: {
    id: 'usr_9823',
    name: 'Alice Johnson',
    email: 'alice.johnson@example.com',
    password: 'sample_password_123',
    role: 'member',
  },
  token: 'tok_sample_99118822',
};

const smallInnocentPayload = {
  service: 'checkout-api',
  region: 'ap-south-1',
  status: 'healthy',
  latencyMs: 14,
  retries: 0,
  tags: ['http', 'production', 'v2'],
};

const customMaskora = createMaskora({
  sensitiveKeys: ['employeeCode', 'tenantSecret'],
  customPatterns: [{ name: 'emp', pattern: /EMP-\d{5}/g, replacement: '[EMP]' }],
  customStrategies: {
    tenantSecret: () => '[CUSTOM_TENANT]',
  },
});

const smallCustomPayload = {
  service: 'hr-sync',
  employeeCode: 'EMP-90214',
  tenantSecret: 'tenant-secret-val',
  message: 'Synced record EMP-90214 successfully',
};

const largeNonSensitivePayload: Record<string, unknown> = {};
for (let i = 0; i < 200; i += 1) {
  largeNonSensitivePayload[`metric_${String(i)}`] = i % 2 === 0 ? `status_${String(i)}` : i;
}

export const smallObjectBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'core',
    name: 'Small object (sensitive fields)',
    datasetDescription: '7 top-level keys, nested user object (6 keys), mixed sensitive/clean',
    warmupIterations: 1_000,
    batchSize: 500,
    samples: 40,
    run: () => mask(smallSensitivePayload),
  },
  {
    suite: 'core',
    name: 'Small object (non-sensitive)',
    datasetDescription: '6 clean keys + 3-item tag array',
    warmupIterations: 1_000,
    batchSize: 500,
    samples: 40,
    run: () => mask(smallInnocentPayload),
  },
  {
    suite: 'core',
    name: 'Large object (200 non-sensitive fields)',
    datasetDescription: '200 neutral keys with scalar values (throughput baseline)',
    warmupIterations: 100,
    batchSize: 50,
    samples: 30,
    run: () => mask(largeNonSensitivePayload),
  },
  {
    suite: 'core',
    name: 'Small object (custom config)',
    datasetDescription: '4 keys exercising sensitiveKeys, customStrategies, customPatterns',
    warmupIterations: 1_000,
    batchSize: 500,
    samples: 40,
    run: () => customMaskora.mask(smallCustomPayload),
  },
  {
    suite: 'core',
    name: 'Config initialization (createMaskora)',
    datasetDescription: 'Repeated createMaskora() with 5 custom keys, 2 patterns, 2 strategies',
    warmupIterations: 500,
    batchSize: 200,
    samples: 40,
    run: () =>
      createMaskora({
        sensitiveKeys: ['employeeId', 'sessionHash', 'taxId', 'deviceToken', 'internalRef'],
        customPatterns: [
          { name: 'emp', pattern: /EMP-\d{5}/g, replacement: '[EMP]' },
          { name: 'acct', pattern: /ACC-[A-Z0-9]{8}/g, replacement: '[ACC]' },
        ],
        customStrategies: {
          employeeId: () => '[EMP_MASKED]',
          taxId: () => '[TAX_MASKED]',
        },
      }),
  },
];
