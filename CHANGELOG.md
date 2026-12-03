# Changelog

All notable changes to **Maskora** (`maskora`) will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project intends to follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html) once `1.0.0` is released.

> **Status:** Maskora `v0.1.0` is currently in pre-release development (`[Unreleased]`) and has **not** yet been published to npm.

## [Unreleased] — `0.1.0`

### Added

- **Core Detection & Masking Engine:** Deep, non-mutating object, array, `Map`, `Set`, `URL`, `Headers`, typed buffer, and `Error` masking via `mask()`, `maskText()`, and `createMaskora()`.
- **Built-in Sensitive Key & Category Matching:** Normalized detection across `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, HTTP headers, and URL query strings (`password`, `email`, `phone`, `token`, `secret`, `apiCredential`, `creditCard`, `paymentSecret`, `identity`), with false-positive guards for boolean flags and counters (`hasPassword`, `passwordCount`, etc.).
- **Built-in Masking Strategies:** Category-specific formatting for `password`, `email`, `phone`, `token`, `creditCard`, and `generic` fallback (`[REDACTED]`), configurable `maskingCharacter`, partial visibility options, and field-level `customStrategies`.
- **Configuration Engine:** Immutable, validated `createMaskora(options)` instances with `sensitiveKeys`, `detectors`, `strategies`, `customPatterns`, `customStrategies`, `limits`, `failureMode`, `onError`, `isSensitiveKey()`, `getConfiguration()`, and `diagnostics()`.
- **Advanced Format & Value Detectors:** Structural 3-part JWT detection (non-verifying), Luhn-validated credit card detection, formatted/contextual phone detection, email detection, Bearer/API-key/PEM private-key detection, database connection string masking, URL query/userinfo sanitization, serialized JSON string sanitization, and multi-secret sentence/key-value text masking.
- **Logger Integrations:** Optional adapters for Pino (`maskora/pino`), Winston (`maskora/winston`), and opt-in Node.js console wrapper (`maskora/console`), preserving child loggers and `Error` serialization.
- **HTTP Framework Integrations:** Middleware, plugin, and module/interceptor support for Express (`maskora/express`), Fastify (`maskora/fastify`), and NestJS (`maskora/nestjs`), exposing sanitized `req.maskora` without mutating original requests by default.
- **Security Hardening:** Iterative stack-based traversal, circular reference protection (`"[Circular]"`), accessor/getter skipping (except verified native `Error.stack`), `__proto__` prototype-pollution prevention, bounded `RegExp` execution, `limits` enforcement (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`), and typed `MaskoraError` hierarchy with fail-closed `'throw'` / `'redact'` modes.
- **Performance Optimization & Benchmarks:** Zero-closure traversal, bounded key caches, precompiled detectors, and reproducible benchmark harness (`npm run benchmark`).
- **Developer Experience, Testing & Documentation:** Dual ESM/CJS builds with `.d.ts`/`.d.cts` declarations, comprehensive unit/traversal/integration/security/type/compatibility Vitest suites (`@vitest/coverage-v8`), multi-version Node LTS GitHub Actions CI (`18`, `20`, `22`), runnable TypeScript & JavaScript examples, and full documentation under `docs/`.
