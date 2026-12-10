# Changelog

All notable changes to **Maskora** (`maskora`) will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.2] — Core Masking Engine, Logger Integrations & Release Readiness

### Added

- **Core Masking Engine Enhancements:**
  - Configurable IPv4 and IPv6 value detection (`detectors.ip`, `detectors.ipv4`, `detectors.ipv6`) with `ip` strategy formatting (`[IP]` / custom replacement), preserving non-IP version strings and port suffixes cleanly.
  - `customFields` alias in `MaskoraOptions` alongside `sensitiveKeys`, unified key-normalization cache, and documented rule evaluation order (`customStrategies` -> `sensitiveKeys`/`customFields` -> built-in key/category rules -> structural value detectors -> `customPatterns`).
  - Typed `Buffer` masking safety and expanded unit, security, and performance tests for IPv4/IPv6, private keys, database URIs, nested structures, and ReDoS bounds.
- **Logger Integration Upgrades (`maskora/pino`, `maskora/winston`, `maskora/console`):**
  - `createMaskoraPinoOptions(options?, basePinoOptions?)` for native `pino(...)` configuration with `hooks.logMethod`, `formatters.bindings`, and `onChild` sanitization of `.child(bindings)` metadata.
  - `createMaskoraWinstonFormat(options?)` for native `winston.format.combine(...)` pipelines preserving log levels, symbols (`Symbol.for('level')`, `Symbol.for('splat')`), timestamps, errors, and stack traces fail-closed.
  - `createSafeConsole` alias (plus `SafeConsole` and `SafeConsoleOptions` types) on `maskora/console` without modifying `globalThis.console`.
  - Inline `MaskoraOptions` support directly in logger integration option objects alongside `{ maskora }` and actionable optional peer error messages when `pino` or `winston` is not installed.
- **Release Quality & CI/CD Hardening:**
  - Added `.github/workflows/release-validation.yml`, added `npm audit --omit=dev` to CI, added `.github/ISSUE_TEMPLATE/config.yml`, and expanded medium/sensitive-heavy benchmark coverage.

### Fixed

- Cross-subpath `instanceof` identification across `maskora` and `maskora/*` entry bundles via non-enumerable `Symbol.for('maskora.errorTags')` and `[Symbol.hasInstance]`.
- Eliminated build warnings from unused `createRequire` imports in non-logger bundles via dedicated `optional-peer.ts` helper.
- Preserved HTTP `replaceRequest` option compatibility when resolving inline `MaskoraOptions` in `resolveHttpIntegrationOptions`.

## [0.1.1] — Website Link & CI Compatibility Patch

### Changed

- Updated `package.json` `homepage` metadata to the live VitePress documentation site (`https://bharanink.github.io/Maskora/`).
- Added `.gitattributes` enforcing LF line endings consistently across Linux and Windows CI environments.
- Fixed Node 18 compatibility in repository scripts (`dirname(fileURLToPath(import.meta.url))`) and added a dedicated Node 18 Core Compatibility job alongside the full Node 20 and 22 CI matrix.

## [0.1.0] — Initial Public Release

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
