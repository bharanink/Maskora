---
title: Performance Optimization Guide
description: Internal architectural optimizations, bounded caching rules, instance reuse patterns, and streaming evaluation for Maskora.
---

# Maskora Optimization Guide

## 1. Key Phase 8 Optimizations

Maskora's Phase 8 optimization pass focused on eliminating redundant allocations, avoiding per-call regex compilation, and minimizing wrapper overhead while keeping all Phase 1–7 correctness and security controls intact:

1. **Zero-Closure Iterative Traversal (`src/core/traversal.ts`, `src/utils/safe-object.ts`):**
   - Primitive leaves are masked and stored inline during container inspection without pushing stack frames or closure callbacks.
   - Non-primitive stack frames store structured assign targets (`root`, `object`, `array`, `set`, `map-key`, `map-value`) instead of per-property closure functions.
   - `WeakSet` cycle tracking is allocated lazily only when an object graph contains nested objects, arrays, `Map`, `Set`, or `Error` children.
   - Plain prototypes (`Object.prototype` / `null`) and `Array.isArray()` fast-path past `instanceof` chains safely inside `try/catch`.
   - `setSafePlainProperty` uses fast property stores on fresh plain containers and reserves `Object.defineProperty` strictly for `'__proto__'`.
2. **Bounded Key-Rule Caching (`src/utils/normalize-key.ts`, `src/core/rules.ts`):**
   - `normalizeKey()` skips regex splitting on already-canonical ASCII `snake_case` keys and inspects characters linearly.
   - `matchSensitiveKey()` performs direct O(1) lookup in `EXACT_SENSITIVE_KEY_MAP` and uses a strictly bounded FIFO cache (`1,024` entries max, keys `<= 64` chars).
   - `resolveKeyRules()` resolves built-in, custom key, and custom strategy rules in a single pass with pre-allocated frozen resolutions for built-in defaults and per-instance `WeakMap` caches (`512` entries max) for custom instances.
3. **Zero-Recompilation Value Detectors (`src/core/detector.ts`, `src/detectors/*`, `src/utils/luhn.ts`):**
   - Combined 9 per-call `new RegExp(...)` API-key instantiations into precompiled static patterns gated by fast prefix/character hints.
   - Compiled `RegExp` instances for user `customPatterns` are cached per compiled pattern object in a `WeakMap` with `lastIndex = 0` reset in `finally`, leaving caller `RegExp` instances untouched.
   - Non-JWT, non-email, non-JSON, non-URL, and non-card strings reject cleanly in linear char checks without unnecessary `.split()`, `.trim()`, or digit-string allocations.
   - Eliminated `{ ...options, customPatterns: [] }` shallow cloning inside unmatched string scanning via an explicit `skipCustomPatterns` flag.
4. **Fast Configuration Reuse (`src/core/validator.ts`):**
   - `createMaskora()` reuses frozen module constants (`DEFAULT_LIMITS`, `DEFAULT_DETECTOR_SETTINGS`, `DEFAULT_RESOLVED_STRATEGIES`, empty frozen sets/maps) whenever sections are omitted.
5. **Reduced Logger & Framework Wrapper Overhead (`src/integrations/shared/*`):**
   - `invokeMaskedLogMethod()` calls wrapped 0/1/2-argument logger methods directly via `.call(...)` without allocating intermediate `maskedArgs` arrays.
   - `toSafeError()` iterates own keys on freshly constructed `MaskedError` objects directly instead of re-inspecting descriptors.
   - `createMaskedRequestData()` truly defers Express lazy `req.params` masking until `req.maskora.params` is accessed (or `replaceRequest: true` reads it).

## 2. Recommended High-Throughput Patterns

### Reuse `createMaskora()` Instances

Create your `MaskoraInstance` once at application startup and pass it across HTTP middlewares, loggers, and services:

```ts
import { createMaskora } from 'maskora';

export const appMaskora = createMaskora({
  sensitiveKeys: ['employeeCode', 'tenantSecret'],
  limits: {
    maxDepth: 32,
    maxNodes: 5_000,
    maxStringLength: 32_768,
    maxArrayLength: 1_000,
  },
});
```

Avoid calling `createMaskora(...)` or `mask(data, { config })` inside per-request handlers or tight loops.

### Tune Detectors & Limits to Your Workload

- If you already parse JSON before passing objects to `mask()`, and string fields do not hold serialized JSON blobs, disabling `detectors: { jsonString: false }` avoids unnecessary JSON structural scanning.
- If your application uses tight `limits` on untrusted public payloads (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`), worst-case CPU and memory stay strictly bounded.
- Use `req.maskora` selectively for logging/auditing, and disable unneeded NestJS response masking (`maskResponse: false` default) unless responses require runtime sanitization.

### Cache Behavior & Multi-Instance Isolation

- **Zero raw secret caching:** Maskora never caches secret values, masked outputs, or HTTP payloads across calls or requests.
- **Built-in key name cache:** Stores only short property _names_ (`<= 64` chars, max `1,024` entries with FIFO eviction) mapped to built-in `SensitiveCategory | null`.
- **Instance cache isolation:** Custom `sensitiveKeys` / `customStrategies` caches are stored in a `WeakMap<ResolvedMaskoraOptions, Map<...>>` capped at `512` short keys (`<= 64` chars) per instance—ensuring full isolation between `MaskoraInstance` instances and zero retained heap references after GC.

## 3. Streaming Support Evaluation (`maskStream`)

We evaluated adding an asynchronous streaming API such as `await maskora.maskStream(readableStream)` in Phase 8:

- **Architecture Fit:** Maskora's core traversal (`traverseAndMask`) requires an in-memory object graph with parent/cycle visibility (`WeakSet`), key inheritance across nested containers, and synchronous property inspection (`Object.getOwnPropertyDescriptor`). Raw Node.js byte/string streams emit arbitrary partial chunks rather than object graphs.
- **Boundary & Security Risks:**
  - Secrets in plain text logs (emails, Bearer tokens, PEM blocks `-----BEGIN ... PRIVATE KEY-----`) can straddle chunk boundaries (`"Authoriz"` + `"ation: Bearer ..."`). Masking each chunk independently would leak credentials split across chunk boundaries; safe cross-chunk buffering requires bounded overlap windows and newline/delimiter framing.
  - Incremental JSON streaming requires stateful token/brace tracking while handling `inherited.category` and oversized unclosed JSON payloads safely without unbounded buffer growth.
- **Recommendation:** Do **not** implement `maskStream()` in Phase 8. Keep synchronous masking deterministic and dependency-free, and design `maskStream()` as a dedicated future feature scoped specifically around bounded line-delimited framing (NDJSON / log lines) with explicit chunk-size limits and fail-closed backpressure semantics.
