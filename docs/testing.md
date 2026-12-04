---
title: Testing & Verification Guide
description: Run Maskora unit, traversal, detector, logger/framework integration, security, TypeScript, and consumer compatibility tests.
---

# Testing & Verification Guide

Maskora maintains comprehensive unit, traversal, detection, strategy, integration, security, performance, TypeScript, and installed-consumer compatibility suites using **Vitest** (`v2.1.x`) and `@vitest/coverage-v8`.

## 1. Running Tests Locally

| Command                    | Scope                                                                               |
| -------------------------- | ----------------------------------------------------------------------------------- |
| `npm test`                 | Run all Vitest test suites under `tests/**/*.test.ts`                               |
| `npm run test:watch`       | Run Vitest in interactive watch mode                                                |
| `npm run test:coverage`    | Run all suites with V8 coverage (`text`, `json-summary`, `lcov`)                    |
| `npm run test:security`    | Run dedicated security regression tests (`tests/security`)                          |
| `npm run test:integration` | Run logger & framework integration tests (`tests/integrations`)                     |
| `npm run test:types`       | Run strict `tsc --noEmit` plus `tests/types`, `tests/dx`, and `tests/compatibility` |
| `npm run examples:check`   | Compile and run every TypeScript example under `examples/`                          |
| `npm run benchmark`        | Run the reproducible Phase 8 benchmark suite (`node benchmarks/run.mjs`)            |
| `npm run check`            | Run `typecheck`, `lint`, `format:check`, `build`, `test`, and `examples:check`      |

> **Important:** Build `dist/` (`npm run build`) before running `npm test` or `npm run test:types` when validating package exports and temporary consumer compatibility projects (`tests/dx/package-exports.dx.test.ts` and `tests/compatibility/consumer-project.compatibility.test.ts`).

## 2. Test Suite Organization

- `tests/core/` — Core `mask()`, `maskText()`, `createMaskora()`, configuration validation, detectors, and key utilities
- `tests/traversal/` — Exhaustive JS built-in types, circular graphs, getters, `Proxy` traps, resource budgets
- `tests/detection/` — Sensitive key normalization categories, value detectors, custom patterns, and edge cases
- `tests/strategies/` — Built-in masking strategy formatters (`password`, `email`, `phone`, `token`, `creditCard`, `generic`)
- `tests/detectors/` — Phase 4 text, header, URL, API key, PEM, connection string, Error, and JSON string detectors
- `tests/integrations/` — Real Pino, Winston, Console wrapper, Express, Fastify, NestJS, and leak-boundary tests
- `tests/security/` — Prototype pollution, unsafe traversal, child-process-isolated ReDoS tests, custom strategy/proxy fail-closed behavior, resource limits, error leakage, and integration sanitization
- `tests/performance/` — Non-flaky traversal, detection, cache isolation, logger, and memory regression checks
- `tests/types/` & `tests/dx/` — Public TypeScript generics, `@ts-expect-error` compile checks, diagnostics, and subpath ESM/CJS tests
- `tests/compatibility/` — Isolated consumer project verifying installed package imports across ESM, CJS, and strict TypeScript (`NodeNext`)
- `tests/fixtures/` — Shared synthetic placeholder credentials (`FAKE_CREDENTIALS`, `FAKE_NON_SENSITIVE`)

## 3. Supported Node.js Versions

- Engines target: `>= 18.0.0`
- CI validates the full suite (including optional third-party peer integrations) on Node.js **`20`** and **`22`**, plus a dedicated **Node `18` Core Compatibility** job running all zero-dependency core, detector, strategy, traversal, and core security suites against the `node18`-targeted `dist/` bundles.

## 4. Known Testing Limitations

- **Upstream peer `devDependencies` on Node 18:** Test/integration devDependencies pinned in `package-lock.json` (`fastify@5`, `pino@10`, `@nestjs/core@12`) require Node `>= 20` or `>= 22`, whereas Maskora's zero-dependency `dist/` runtime bundles compile to `target: 'node18'` and pass core & CJS/ESM tests on Node 18 cleanly.
- **Single-process performance thresholds:** Micro-benchmarks vary across CPU hardware; CI relies on deterministic correctness, security, and broad allocation/regression checks rather than brittle millisecond assertions.
- **Node 22 CJS `require(esm)` experimental warning:** When loading `dist/nestjs.cjs` alongside NestJS v12 under Node 22, Node prints an `ExperimentalWarning` on stderr; functionality and assertions succeed cleanly.
- **Optional ReDoS timeout tests:** Child-process timeout tests (`tests/security/regex.security.test.ts`) verify bounded catastrophic backtracking outside the main Vitest runner because native JS `RegExp` lacks a per-match built-in timeout.
