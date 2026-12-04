---
title: Frequently Asked Questions
description: Answers to common questions about Maskora immutability, JWT structural checks, credit card Luhn detection, TypeScript, and integrations.
---

# Frequently Asked Questions (FAQ)

## What is data masking?

Data masking replaces or partially obscures confidential fields (passwords, access tokens, API keys, emails, phone numbers, payment cards, database URIs) with safe placeholders before payloads are printed to console logs, HTTP audit records, or monitoring tools.

## Does Maskora modify the original object?

No. `mask()`, `maskText()`, and `maskora.mask()` always return a newly sanitized copy without mutating the original object, array, `Map`, `Set`, `URL`, `Headers`, or `Error` (even when `replaceRequest` is `false` on HTTP integrations, original `req.body` and `req.headers` remain untouched).

## Does Maskora detect every secret automatically?

No. Automated detection relies on built-in sensitive field names (`password`, `token`, `apiKey`, `authorization`, etc.) and recognizable structural patterns (emails, Luhn-validated cards, JWT shapes, supported API-key prefixes, PEM private keys, database connection strings). Custom internal keys or arbitrary high-entropy secrets must be registered explicitly with `sensitiveKeys`, `customPatterns`, or `customStrategies`.

## Does Maskora validate JWT signatures?

No. Maskora's `jwt` detector only checks whether a string structurally resembles a 3-part base64url JSON token (`header.payload.signature`). It does **not** verify cryptographic signatures, expiration (`exp`), or issuer (`iss`).

## How does Maskora detect credit card numbers?

Candidate strings matching 13–19 digits (digits optionally separated by single spaces or hyphens) are checked against the **Luhn checksum algorithm** (`detectors.creditCard`), avoiding false positives on random reference numbers that fail Luhn validation. Built-in keys such as `cardNumber` and `creditCard` also trigger masking regardless of value.

## Can I add custom sensitive keys?

Yes. Pass `sensitiveKeys: ['employeeId', 'salary', 'transactionPin']` to `createMaskora(options)`. Maskora normalizes keys across `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, and uppercase, and checks HTTP headers and URL query parameters using the same rules.

## Can I disable a built-in value detector?

Yes. Toggle individual flags in `detectors` (for example `detectors: { phone: false, jsonString: false }`). Disabling a value detector never disables explicit sensitive key matching (`sensitiveKeys`, `customStrategies`, or built-in key rules).

## Does Maskora support TypeScript?

Yes. Maskora is written in strict TypeScript and ships `.d.ts` (ESM) and `.d.cts` (CJS) declarations for every subpath export (`maskora`, `maskora/pino`, `maskora/winston`, `maskora/console`, `maskora/express`, `maskora/fastify`, `maskora/nestjs`), including `req.maskora` type augmentations for Express and Fastify. See [TypeScript Support](./typescript.md).

## Does it work with Pino and Winston?

Yes. Use `createMaskoraPino(logger, { maskora })` from `maskora/pino` and `createMaskoraWinston(logger, { maskora })` from `maskora/winston`. Both wrap leveled log calls, structured metadata, multiple arguments, `Error` instances, and `child()` loggers cleanly.

## Does Maskora automatically secure `console.log`?

No. Maskora never modifies or monkey-patches `globalThis.console`. To log safely with Node.js console semantics, create an opt-in wrapper via `createMaskoraConsole({ maskora })` from `maskora/console` and log through `safeConsole`.

## Does Maskora support Express, Fastify, and NestJS?

Yes:

- **Express (`maskora/express`):** `maskoraExpress({ maskora })` attaches `req.maskora` (`{ body, headers, query, params }`).
- **Fastify (`maskora/fastify`):** `maskoraFastify` decorates `request.maskora` during `preHandler`.
- **NestJS (`maskora/nestjs`):** `MaskoraModule`, `MaskoraInterceptor`, and `MaskoraService` provide dependency-injected masking and request sanitization (`maskResponse` is `false` by default).

Original `req.body` and `req.headers` remain unmasked unless you explicitly set `replaceRequest: true`.

## What happens when a custom strategy throws (or returns an empty/unmasked value)?

Maskora always **fails closed**:

- Under default `failureMode: 'throw'`, Maskora throws a sanitized `MaskoraMaskingError` (containing no raw secrets) and invokes `onError` if configured.
- Under `failureMode: 'redact'`, Maskora substitutes `'[REDACTED]'` (or configured `generic.replacement`) and invokes `onError` if configured.

## Can I use Maskora in production?

Maskora (`0.1.x`) is tested across unit, integration, security, TypeScript, and compatibility suites and designed for production use when configured appropriately. Follow the guidelines in [Security & Hardening](./security.md) and [Performance & Benchmarks](./performance.md)—reuse a single `createMaskora()` instance, tune `limits` for untrusted endpoints, avoid backtracking `customPatterns`, and never assume automatic interception of unwrapped loggers. See [Release Process](./release-process.md) for versioning and release checks.

## How do I report a security vulnerability?

**Do not open public GitHub issues or pull requests for security vulnerabilities.** Report privately through GitHub Security Advisories (`https://github.com/bharanink/Maskora/security/advisories/new`) following [SECURITY.md](https://github.com/bharanink/Maskora/blob/main/SECURITY.md).
