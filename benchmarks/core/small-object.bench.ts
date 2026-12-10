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

const mediumMixedPayload: Record<string, unknown> = {
  requestId: 'req_medium_0192',
  method: 'POST',
  path: '/v2/orders/checkout',
  status: 200,
  region: 'us-east-1',
  user: {
    id: 'usr_5521',
    name: 'Alice Johnson',
    email: 'alice.johnson@example.com',
    phone: '+1-555-345-6789',
    password: 'sample_password_123',
  },
  payment: {
    currency: 'USD',
    amount: 14900,
    token: 'tok_sample_medium_9911',
  },
  metadata: {
    featureFlag: true,
    retryCount: 1,
    hasPassword: false,
    apiKey: 'sk_test_example_medium_1234',
    dbUri: 'postgresql://app:sample_pw@db.example.com:5432/orders',
  },
};
for (let i = 0; i < 15; i += 1) {
  mediumMixedPayload[`metric_${String(i)}`] = `ok_${String(i)}`;
}

const mostlySensitivePayload: Record<string, unknown> = {};
for (let i = 0; i < 50; i += 1) {
  mostlySensitivePayload[`secret_field_${String(i)}`] = `secret_value_${String(i)}`;
}
mostlySensitivePayload.service = 'vault-proxy';
mostlySensitivePayload.ok = true;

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
    name: 'Medium object (~30 mixed fields)',
    datasetDescription:
      '30 fields across nested user/payment/metadata objects with sensitive and clean keys',
    warmupIterations: 500,
    batchSize: 200,
    samples: 35,
    run: () => mask(mediumMixedPayload),
  },
  {
    suite: 'core',
    name: 'Sensitive-heavy object (50 secret keys)',
    datasetDescription: '50 secret-named keys + 2 non-sensitive baseline properties',
    warmupIterations: 200,
    batchSize: 100,
    samples: 30,
    run: () => mask(mostlySensitivePayload),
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
