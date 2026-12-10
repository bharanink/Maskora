---
title: Security & Threat Model
description: Learn how Maskora defends against prototype pollution, unsafe getters, resource exhaustion, and masking failures—and understand its trust boundaries.
---

# Security & Hardening Guide

Maskora is designed as a defensive, fail-closed data sanitization layer for Node.js and TypeScript applications. This page summarizes the security controls built into Maskora and what developers remain responsible for.

For detailed analysis, see:

- [Security Policy (`SECURITY.md`)](https://github.com/bharanink/Maskora/blob/main/SECURITY.md)
- [Threat Model (Scenarios A–F)](./security/threat-model.md)
- [Production Security Guidelines](./security/security-guidelines.md)
- [Vulnerability Reporting Guide](./security/vulnerability-reporting.md)
- [Security Regression Suite (`tests/security/`)](https://github.com/bharanink/Maskora/tree/main/tests/security)

---

## 1. What Maskora Protects Against vs What It Does Not

### Protects Against

- Accidental logging of common credential keys (`password`, `token`, `apiKey`, `authorization`, `cookie`, `secret`, `cvv`, `iban`, etc.) and custom `sensitiveKeys`.
- Exposure of recognizable structured formats inside strings, URLs, database URIs, headers, serialized JSON, and `Error` objects.
- Prototype pollution from `__proto__`, `constructor`, or `prototype` payload keys.
- Getter side effects during inspection (getters are never invoked except V8's verified native `Error.stack` descriptor).
- Infinite recursion / stack overflow and memory bombs via iterative traversal, `WeakSet` circular detection (`"[Circular]"`), and `limits`.
- Secret leakage through Maskora runtime errors (`MaskoraError` subclasses contain no raw secret values).

### Does Not Protect Against

- **Bypassed code paths:** Calling unwrapped `console.log()`, logging directly with an unwrapped Pino/Winston instance, or logging raw `req.body` instead of `req.maskora` bypasses Maskora completely.
- **Unrecognized domain secrets:** Arbitrary high-entropy strings or undocumented internal field names without matching `sensitiveKeys` or `customPatterns`.
- **Cryptographic verification:** Structural JWT-like detection does **not** verify JWT signatures, expiration, or claims.
- **Arbitrary `Proxy` side effects:** JavaScript `Proxy` traps (`ownKeys`, `getOwnPropertyDescriptor`, `getPrototypeOf`) can execute custom synchronous code when any library inspects an object.
- **Post-hoc storage leaks:** Maskora only protects data passed through it before writing logs or diagnostics—it does not encrypt databases, sanitize crash core dumps, or replace secret management.

---

## 2. Core Security Controls

### Safe Object Traversal & Getters

- Traversal inspects own enumerable data properties via `Object.keys()` + `Object.getOwnPropertyDescriptor()`, verifying `'value' in descriptor`. Accessor properties (`get` / `set`) are skipped safely (except V8's verified native `Error.stack` getter) without triggering side effects.
- Original inputs (`objects`, `arrays`, `Map`, `Set`, `URL`, `Headers`, `Error`) are never mutated.
- Circular references emit `"[Circular]"`.

### Prototype Pollution Protection

- Malicious keys like `__proto__`, `constructor`, and `prototype` inside runtime inputs are written safely onto fresh plain containers using `Object.defineProperty` (`defineSafeProperty`) when needed—never corrupting `Object.prototype` or `Array.prototype`.
- Configuration options (`sensitiveKeys`, `customStrategies`, `customPatterns[].name`) strictly reject `__proto__`, `constructor`, and `prototype` with `MaskoraConfigurationError`.

### Regex & Custom Pattern Hardening

- Built-in value detectors avoid nested-quantifier backtracking regexes and reject non-matching candidates in linear character scans.
- User `customPatterns` are cloned internally per instance (`lastIndex` isolated) and bounded by `limits.maxStringLength` (`100_000` chars by default).
- Set `rejectUnsafeCustomPatterns: true` (or check patterns upfront with `isSafeCustomPattern(pattern)`) to reject nested-quantifier ReDoS patterns such as `(a+)+` or consecutive unbounded wildcards (`.*.*`) at configuration time. Because JavaScript's `RegExp` engine has no built-in per-match timeout, `customPatterns` can also be disabled per instance via `detectors: { customPatterns: false }`.

### Custom Strategy Hardening

- Object inputs passed to `customStrategies` callbacks are shallow-cloned and frozen so callbacks cannot mutate caller objects.
- Throwing callbacks, empty/non-string returns, and identity returns (returning the exact unmasked input) fail closed (`MaskoraMaskingError` in `failureMode: 'throw'`, or `'[REDACTED]'` in `failureMode: 'redact'`).

### Resource Limits & Error Sanitization

- Default resource limits (`maxDepth: 64`, `maxNodes: 10_000`, `maxStringLength: 100_000`, `maxArrayLength: 5_000`) guard against deep nesting, DAG amplification, oversized strings, and giant sparse arrays (`arr[1e8]`).
- `Error` objects are converted into sanitized `MaskedError` plain objects masking `.message`, `.stack` lines, `.cause`, `.errors` (`AggregateError`), and own properties.
- Always tighten `limits` on untrusted public endpoints (e.g. `maxDepth: 20`, `maxNodes: 2_000`, `maxStringLength: 16_384`).

---

## 3. Fail-Closed Behavior & Secure Logging Practices

1. Under `failureMode: 'throw'` (default), never log the original raw payload inside a `catch` block if `mask()` throws `MaskoraMaskingError`.
2. In production availability-first pipelines, configure `failureMode: 'redact'` alongside `onError: (err) => ...` so errors emit `'[REDACTED]'` and report only a sanitized `MaskoraError`.
3. Never rely on automatic patching: always log `req.maskora` (Express/Fastify/NestJS) and log through `safeLogger` (`maskora/pino`, `maskora/winston`, `maskora/console`).

---

## 4. Responsible Vulnerability Reporting

**Please do not report security vulnerabilities in public GitHub issues or pull requests.** Follow [SECURITY.md](https://github.com/bharanink/Maskora/blob/main/SECURITY.md) to submit private reports via GitHub Security Advisories (`https://github.com/bharanink/Maskora/security/advisories/new`) using synthetic data only.
