---
title: Performance & Benchmarks
description: Understand Maskora execution model, bounded key caches, Phase 8 micro-benchmark measurements, and Node.js memory tuning.
---

# Performance & Benchmarks

Maskora is engineered for low-overhead synchronous masking on Node.js (`>= 18.0.0`). This page explains how Maskora processes payloads, summarizes measured Phase 8 benchmark results, and gives tuning recommendations for latency-sensitive services.

For complete methodology, dataset specs, and detailed architecture notes, see:

- [Detailed Benchmarks & Phase 8 Report](./performance/benchmarks.md)
- [Optimization Guide](./performance/optimization-guide.md)
- [Performance Limitations](./performance/performance-limitations.md)

---

## 1. How Maskora Processes Objects & Strings

1. **Zero-closure iterative traversal:** Avoids JS call-stack growth and per-property closures by walking nested containers (`Object`, `Array`, `Map`, `Set`, `URL`, `Headers`, `Error`) on an explicit stack with inline primitive assignment.
2. **Lazy cycle tracking & O(1) key caching:** `WeakSet` tracking allocates only when nested containers exist. Key normalization (`normalizeKey`) avoids regex overhead on ASCII `snake_case` keys and caches short key classifications cleanly (`1,024`-entry built-in FIFO cache + `512`-entry per-instance `WeakMap` cache, storing key names only—never secret values).
3. **Zero-recompilation detectors:** Built-in value/API-key checks execute precompiled patterns gated by linear prefix/character checks without allocating temporary regexes per call.

---

## 2. Benchmark Environment & How to Run

Measured in Phase 8 on **Node.js `v22.12.0`**, **`win32 (x64)`**, **`8x Intel(R) Core(TM) i5-10200H CPU @ 2.40GHz`** (`node --expose-gc` via `benchmarks/run.mjs` with JIT warmup passes and `process.hrtime.bigint()` batch timing):

```bash
# Run full benchmark suite
npm run benchmark

# Run a specific suite
npm run benchmark -- --suite core
npm run benchmark -- --suite detection
npm run benchmark -- --suite integrations
npm run benchmark -- --suite utils
```

---

## 3. Summary of Measured Results

Selected Phase 8 measurements (full tables in [docs/performance/benchmarks.md](./performance/benchmarks.md)):

| Workload                               | Throughput (`ops/sec`) | Avg Latency |           Heap/op Delta |
| -------------------------------------- | ---------------------: | ----------: | ----------------------: |
| Small object (sensitive fields)        |            `173.78k/s` |   `5.75 us` |               `3,642 B` |
| Small object (non-sensitive)           |            `247.62k/s` |   `4.04 us` |               `2,850 B` |
| Small object (custom config)           |            `354.38k/s` |   `2.82 us` |               `1,530 B` |
| Nested object (depth 12, breadth 6)    |             `22.64k/s` |  `44.17 us` |               `5,588 B` |
| Large array of objects (`1,000` items) |              `400.4/s` |  `2.498 ms` |              `67,578 B` |
| Large serialized JSON (`~20 KB`)       |              `2.25k/s` | `445.03 us` |               `4,000 B` |
| Pino wrapped (`createMaskoraPino`)     |            `142.05k/s` |   `7.04 us` | `+3.20 us` vs unwrapped |
| Express (`maskoraExpress`)             |            `127.48k/s` |   `7.84 us` |        `~7.67 us` added |
| Fastify (`maskoraFastify`)             |            `198.60k/s` |   `5.04 us` |        `~4.86 us` added |
| NestJS (`MaskoraInterceptor`)          |            `156.86k/s` |   `6.38 us` |        `~6.20 us` added |

### Honest Measurement Caveats

- Numbers depend on CPU hardware, payload shape, and V8 GC timing; treat micro-benchmarks as comparative baselines rather than fixed SLA guarantees.
- Logger and framework benchmarks use in-memory sinks/mock handlers to isolate wrapper CPU time from real network or disk I/O.

---

## 4. Memory, Large Payloads & Resource Limits

Because Maskora guarantees **non-mutation**, sanitizing large graphs allocates sanitized containers proportional to visited nodes until `limits` cap traversal:

- `limits.maxDepth`: `64`
- `limits.maxNodes`: `10_000`
- `limits.maxStringLength`: `100_000`
- `limits.maxArrayLength`: `5_000` (giant sparse arrays like `arr[50_000_000]` never iterate empty gaps beyond `maxArrayLength`)

---

## 5. Performance Tuning Recommendations

1. **Create instances once:** Call `createMaskora(options)` at module/app startup—never inside per-request middleware or tight loops.
2. **Disable unnecessary detectors:** If strings never hold serialized JSON, set `detectors: { jsonString: false }` to skip `JSON.parse()` + re-serialization on `{...}` / `[...]` strings.
3. **Keep `limits` tight on untrusted endpoints:** Reducing `maxDepth`, `maxNodes`, and `maxStringLength` guarantees bounded worst-case event-loop latency.
4. **Keep NestJS `maskResponse: false` (default):** Only mask outgoing HTTP responses where needed, and avoid constructing/logging `Error` stacks on expected hot code paths (V8 stack symbolization is inherently expensive).
5. **Pre-frame large log streams:** Maskora `v0.1.0` runs synchronously and does not expose an async `maskStream()` API yet; split multi-MB streams by line/record before masking.
