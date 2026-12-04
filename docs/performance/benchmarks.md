---
title: Detailed Benchmarks & Phase 8 Results
description: Phase 8 benchmark methodology, dataset specifications, before-and-after throughput, latency, and heap deltas for Maskora.
---

# Maskora Benchmarks & Performance Results

> **Related Verification:** For performance regression guards (`tests/performance/`) and the full verification suite across supported Node.js LTS versions (`18`, `20`, `22`), see [docs/testing.md](../testing.md).

## 1. Benchmark Environment & Methodology

- **Node.js Version:** `v22.12.0`
- **Operating Environment:** `win32 (x64)`
- **CPU:** `8x Intel(R) Core(TM) i5-10200H CPU @ 2.40GHz`
- **Benchmark Commands:**
  - Full suite: `npm run benchmark` (bundles TypeScript benchmarks via `esbuild` and executes in `node --expose-gc`)
  - Filtered by suite: `npm run benchmark -- --suite core` / `detection` / `integrations` / `utils`
  - JSON export: `node benchmarks/run.mjs --report path/to/report.json`
- **Warmup Strategy & Sampling:** Each benchmark executes an unmeasured warmup pass (`20` to `5,000` iterations depending on dataset size) so V8 TurboFan JIT compiles hot paths before timing. Timed execution uses `process.hrtime.bigint()` across `30`–`40` batches (`batchSize` from `10` to `5,000` operations per sample) to compute mean throughput (`ops/sec`), average latency, median (`p50`), and tail (`p95`) latency.
- **Memory Measurement:** When launched with `--expose-gc` (automatic via `benchmarks/run.mjs`), two explicit GC passes run before and after a dedicated measurement loop to estimate retained/short-lived `heapUsed` delta per operation (`Heap/op`).

### Measurement Limitations

- Micro-benchmark heap numbers (`Heap/op`) reflect V8 young-generation (nursery/TLAB) allocation alignment at the moment `process.memoryUsage().heapUsed` is sampled and can fluctuate across runs even with `--expose-gc`.
- Logger and HTTP benchmarks use in-process mock transports/contexts (`Writable` null sinks and synchronous Express/Fastify/NestJS handler harnesses) so numbers isolate CPU/wrapper overhead from disk I/O or TCP socket contention.

## 2. Dataset Sizes

| Category                     | Dataset Description                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Small object (sensitive)     | 7 top-level keys + 6-key nested `user` object                                                                |
| Small object (non-sensitive) | 6 clean keys + 3-element string array                                                                        |
| Nested objects               | Depth 12 / breadth 6 (~100 keys) and Depth 40 / breadth 3 (~240 keys)                                        |
| Large array of objects       | 1,000 objects × 5 fields (`5,000` leaf properties)                                                           |
| Large array of strings       | 2,000 strings with periodic embedded email addresses                                                         |
| Large strings                | ~25 KB plain logs (`250` lines), ~11 KB mixed secrets (`100` lines), ~20 KB serialized JSON (`200` records)  |
| Circular / DAG               | Bidirectional cycle across objects/arrays; 50x fan-out shared reference                                      |
| Logger baselines             | Pino (`v10.4.0`) & Winston (`v3.19.0`) writing to synchronous null `Writable` sinks                          |
| Framework baselines          | Express `req/res/next`, Fastify `preHandler`, NestJS `MaskoraInterceptor` on realistic HTTP request payloads |

## 3. Core & Traversal Results (Before vs. After)

| Benchmark                                  |              Before |               After | Throughput Change | Latency Reduction | Heap/op (Before -> After) |
| ------------------------------------------ | ------------------: | ------------------: | ----------------: | ----------------: | ------------------------: |
| Small object (sensitive fields)            | 22.42k/s (44.60 us) | 173.78k/s (5.75 us) |           +675.1% |            -87.1% |        2,824 B -> 3,642 B |
| Small object (non-sensitive)               | 28.78k/s (34.75 us) | 247.62k/s (4.04 us) |           +760.4% |            -88.4% |        2,432 B -> 2,850 B |
| Small object (custom config)               | 44.21k/s (22.62 us) | 354.38k/s (2.82 us) |           +701.6% |            -87.5% |        3,138 B -> 1,530 B |
| Config initialization (`createMaskora`)    | 76.83k/s (13.02 us) | 138.72k/s (7.21 us) |            +80.6% |            -44.6% |          332 B -> 2,163 B |
| Nested object (depth 12, breadth 6)        | 2.71k/s (368.56 us) | 22.64k/s (44.17 us) |           +734.4% |            -88.0% |        6,170 B -> 5,588 B |
| Deeply nested object (depth 40, breadth 3) | 1.14k/s (878.13 us) | 11.45k/s (87.36 us) |           +905.2% |            -90.1% |       32,304 B -> 8,870 B |
| Large array of objects (1,000 items)       |  42.5/s (23.523 ms) |  400.4/s (2.498 ms) |           +841.8% |            -89.4% |      67,878 B -> 67,578 B |
| Large array of strings (2,000 items)       |  86.7/s (11.537 ms) |  396.0/s (2.525 ms) |           +356.9% |            -78.1% |     100,694 B -> 32,862 B |
| Large plain text (~25 KB, no secrets)      |  961.2/s (1.040 ms) | 1.54k/s (647.66 us) |            +60.6% |            -37.7% |      19,352 B -> 11,870 B |
| Large mixed log text (~11 KB)              | 2.25k/s (445.11 us) | 3.07k/s (325.26 us) |            +36.8% |            -26.9% |      20,752 B -> 68,476 B |
| Large serialized JSON (~20 KB)             |  470.0/s (2.127 ms) | 2.25k/s (445.03 us) |           +378.0% |            -79.1% |       71,812 B -> 4,000 B |
| Circular object graph                      | 23.81k/s (42.00 us) | 117.30k/s (8.53 us) |           +392.6% |            -79.7% |        1,670 B -> 1,125 B |
| DAG shared reference (50x fan-out)         | 1.29k/s (773.28 us) | 8.77k/s (113.99 us) |           +578.4% |            -85.3% |       3,100 B -> 11,549 B |

## 4. Key & Value Detection Results

| Benchmark                              |              Before |              After | Throughput Change | Latency Reduction | Heap/op (Before -> After) |
| -------------------------------------- | ------------------: | -----------------: | ----------------: | ----------------: | ------------------------: |
| `normalizeKey` (mixed naming styles)   |  2.59M/s (386.0 ns) | 20.46M/s (48.9 ns) |           +689.6% |            -87.3% |              798 B -> 0 B |
| `normalizeKey` (ASCII snake_case)      |  2.34M/s (427.7 ns) | 22.86M/s (43.8 ns) |           +877.6% |            -89.8% |              920 B -> 0 B |
| `matchSensitiveKey` (mixed keys)       |  2.33M/s (428.9 ns) | 32.14M/s (31.1 ns) |          +1278.6% |            -92.7% |              749 B -> 0 B |
| `matchCustomSensitiveKey`              |  2.25M/s (444.0 ns) | 23.68M/s (42.2 ns) |           +951.2% |            -90.5% |              744 B -> 0 B |
| `isEmailValue` (valid email)           |  1.68M/s (593.8 ns) | 3.49M/s (286.8 ns) |           +107.0% |            -51.7% |             208 B -> 56 B |
| `isEmailValue` (non-email string)      |  27.73M/s (36.1 ns) | 26.03M/s (38.4 ns) |             -6.1% |             -6.5% |                0 B -> 0 B |
| `isApiKeyValue` (non-matching 32-char) | 476.16k/s (2.10 us) | 43.60M/s (22.9 ns) |          +9055.9% |            -98.9% |              519 B -> 0 B |
| `isJwtLikeToken` (valid 3-part JWT)    |  2.83M/s (353.7 ns) | 2.89M/s (345.6 ns) |             +2.4% |             -2.3% |              80 B -> 96 B |
| `isJwtLikeToken` (non-JWT dotted)      |  9.48M/s (105.5 ns) | 34.69M/s (28.8 ns) |           +265.9% |            -72.7% |               80 B -> 0 B |
| `isCreditCardValue` (Luhn-valid)       |  1.67M/s (598.2 ns) | 10.87M/s (92.0 ns) |           +550.0% |            -84.6% |              456 B -> 0 B |
| `isCreditCardValue` (non-card string)  |  32.30M/s (31.0 ns) | 44.00M/s (22.7 ns) |            +36.2% |            -26.6% |                0 B -> 0 B |

## 5. Logger & Framework Integration Overhead

| Integration Benchmark                    |              Before |               After | Throughput Change |                       Baseline Comparison | Heap/op (Before -> After) |
| ---------------------------------------- | ------------------: | ------------------: | ----------------: | ----------------------------------------: | ------------------------: |
| Pino baseline (unwrapped)                | 260.70k/s (3.84 us) | 260.71k/s (3.84 us) |             +0.0% |                         1.00x (reference) |        1,512 B -> 1,512 B |
| Pino wrapped (`createMaskoraPino`)       | 37.22k/s (26.87 us) | 142.05k/s (7.04 us) |           +281.7% |                         +3.20 us overhead |        6,796 B -> 4,560 B |
| Winston baseline (unwrapped)             | 158.30k/s (6.32 us) | 139.92k/s (7.15 us) |            -11.6% |                                 reference |        2,745 B -> 2,734 B |
| Winston wrapped (`createMaskoraWinston`) | 55.66k/s (17.97 us) | 163.86k/s (6.10 us) |           +194.4% | within measurement noise / ~6.10 us total |       11,719 B -> 4,121 B |
| HTTP request baseline (no middleware)    |  7.67M/s (130.3 ns) |  5.76M/s (173.7 ns) |            -25.0% |                                 reference |            264 B -> 264 B |
| Express (`maskoraExpress`)               | 20.88k/s (47.90 us) | 127.48k/s (7.84 us) |           +510.7% |                            ~7.67 us added |        5,427 B -> 5,425 B |
| Express (minimal GET, empty params)      | 32.63k/s (30.65 us) | 223.75k/s (4.47 us) |           +585.8% |                            ~4.30 us added |        1,232 B -> 3,233 B |
| Fastify (`maskoraFastify`)               | 23.56k/s (42.44 us) | 198.60k/s (5.04 us) |           +742.8% |                            ~4.86 us added |        3,270 B -> 5,641 B |
| NestJS (`MaskoraInterceptor`)            | 22.87k/s (43.72 us) | 156.86k/s (6.38 us) |           +585.7% |                            ~6.20 us added |        3,942 B -> 6,393 B |

> **Honest Note on Winston Results:** Because logging masked tokens replaces longer credential payloads with fixed placeholders before Winston JSON formatting runs, wrapped Winston executes slightly faster than unwrapped Winston in the synchronous sink micro-benchmark. In real I/O transports, total throughput is dominated by transport serialization and I/O rather than Maskora wrappers.
