import { isJwtLikeToken } from '../../src/core/detector';
import { type BenchmarkCase } from '../harness';

const sampleJwt =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
  'eyJzdWIiOiJ1c3JfMTAyMyIsInJvbGUiOiJhZG1pbiJ9.' +
  'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';

const innocentDotted = 'v2.14.0-production-build-artifact';

export const jwtDetectionBenchmarks: readonly BenchmarkCase[] = [
  {
    suite: 'detection',
    name: 'isJwtLikeToken (valid 3-part JWT)',
    datasetDescription: '122-char Base64URL JWT-like string',
    warmupIterations: 3_000,
    batchSize: 3_000,
    samples: 40,
    run: () => isJwtLikeToken(sampleJwt),
  },
  {
    suite: 'detection',
    name: 'isJwtLikeToken (non-JWT dotted string)',
    datasetDescription: '3-segment non-JWT release version string',
    warmupIterations: 5_000,
    batchSize: 5_000,
    samples: 40,
    run: () => isJwtLikeToken(innocentDotted),
  },
];
