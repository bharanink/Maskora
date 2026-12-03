---
title: Threat Model
description: Trust boundaries, adversarial scenarios A through F, security mitigations, and residual risks in Maskora.
---

# Maskora Security Threat Model

## 1. Scope & Purpose

Maskora (`v0.1.0`) is a defensive data masking and redaction library for Node.js and TypeScript applications. It provides an additional protection layer before data is written to logs, diagnostic outputs, or error reports.

### What Maskora Protects

- Explicit sensitive fields (built-in keys and user-defined `sensitiveKeys`) across objects, arrays, maps, HTTP headers, query parameters, and key-value text.
- Recognizable structural patterns (emails, formatted/contextual phones, 3-part JWT-like tokens, Luhn-valid credit cards, recognizable API-key prefixes, PEM private-key blocks, and supported database connection strings).
- Application runtime stability during sanitization via iterative traversal, `WeakSet` circular-reference tracking, getter avoidance, prototype-pollution protection, resource limits, and fail-closed failure handling.

### What Maskora Does Not Protect

- **Bypassed code paths:** Data logged directly through an unwrapped logger, `console.log`, `process.stdout.write`, or raw `req.body` instead of `req.maskora` / `safeLogger` is never seen by Maskora.
- **Data exposed prior to masking:** Secrets already sent over the network, written to disk, or stored in unencrypted crash dumps before `mask()` runs.
- **Unrecognized custom secrets:** Arbitrary high-entropy strings or domain-specific tokens without recognizable structure or matching `sensitiveKeys` / `customPatterns`.
- **Cryptographic verification:** Structural JWT detection does not validate signatures, expiration, or issuer authenticity.
- **Arbitrary `Proxy` side effects:** JavaScript `Proxy` traps (`ownKeys`, `getOwnPropertyDescriptor`, `getPrototypeOf`) can execute arbitrary synchronous code when inspected.

## 2. Trust Boundaries & Security Assumptions

1. **Untrusted input data:** Request bodies, headers, query strings, serialized JSON, error payloads, and log arguments are treated as untrusted input.
2. **Trusted configuration & code extensions:** Developer-supplied `customStrategies`, `customPatterns`, and `onError` callbacks are trusted application code running in the same Node.js process. External/request-supplied strings or functions must never be passed into `customPatterns` or `customStrategies`.
3. **Host runtime assumptions:** Maskora assumes the underlying Node.js runtime (`>=18.0.0`) and built-in prototypes (`Object`, `Array`, `Map`, `Set`) have not already been compromised prior to Maskora initialization.

## 3. Threat Scenarios

### Scenario A – Accidental Secret Leakage

- **Attack / Failure Path:** A developer logs a request payload, `Error` object, or serialized JSON string containing a password, `Authorization: Bearer ...` header, or database URI.
- **Impact:** Credentials persist in log aggregators, CI logs, or monitoring dashboards.
- **Mitigation:** Key normalization (`password`, `authorization`, `cookie`, `accessToken`, etc.), advanced text/URL/connection-string/header/JSON detection, and `Error` sanitization (`message`, non-enumerable `stack`, `cause`, `errors`, and own properties) mask sensitive values before logging.
- **Residual Risk:** Domain-specific secret field names not in built-in rules or `sensitiveKeys` will not be masked automatically; arbitrary free-text stack variables are not guaranteed to be detected.

### Scenario B – Malicious Input (Resource Exhaustion)

- **Attack Path:** An attacker submits deeply nested JSON (`{ a: { a: ... } }`), a 50-million-element sparse array (`arr[50000000] = 'x'`), a massive object/DAG graph, or a multi-megabyte string.
- **Impact:** Call-stack overflow (`RangeError`), V8 heap exhaustion (OOM), or event-loop blocking.
- **Mitigation:** Iterative stack-based traversal (zero JS recursion) combined with configurable `limits` (`maxDepth: 64`, `maxNodes: 10_000`, `maxStringLength: 100_000`, `maxArrayLength: 5_000`). Giant sparse arrays are never allocated at `value.length` when exceeding `maxArrayLength`; excess strings, subtrees, nodes, and array tails are capped to `'[REDACTED]'`.
- **Residual Risk:** Configuring excessively high `limits` on untrusted public endpoints can still consume proportional CPU and memory.

### Scenario C – Unsafe Custom Pattern (ReDoS)

- **Attack Path:** A developer configures a `customPatterns` `RegExp` containing nested quantifiers (e.g. `(a+)+$`), and an attacker sends a crafted non-matching string.
- **Impact:** Catastrophic regex backtracking stalls the Node.js single-threaded event loop.
- **Mitigation:** Built-in detectors avoid backtracking-prone quantifiers and use linear `@`/`indexOf` scans where practical; caller `RegExp` objects are never mutated (`lastIndex` isolated); zero-length matches are skipped; `limits.maxStringLength` bounds input size before regex matching; and `detectors.customPatterns: false` can disable custom patterns globally per instance.
- **Residual Risk:** JavaScript's native `RegExp` engine has no reliable per-match timeout. Pathological user-supplied `customPatterns` can still stall matching within `maxStringLength`.

### Scenario D – Malicious Object (Getters, Proxies, Prototypes, Cycles)

- **Attack Path:** An input contains getter side effects (`Object.defineProperty(..., { get })`), throwing `Proxy` traps, `__proto__` / `constructor` / `prototype` keys, or circular references.
- **Impact:** Unintended getter execution, prototype pollution (`Object.prototype` modification), infinite traversal loops, or raw secrets leaked in thrown exceptions.
- **Mitigation:** Inspection uses `Object.keys()` + `Object.getOwnPropertyDescriptor()` checking `'value' in descriptor` (skipping accessors so getters are never invoked, except V8's verified native `Error.stack` getter); properties are written via `Object.defineProperty` (`defineSafeProperty`), neutralizing `__proto__` pollution; `WeakSet` active-ancestor tracking emits `'[Circular]'`; and `Proxy` trap exceptions are caught and fail closed (`MaskoraError` or `'[REDACTED]'` in `failureMode: 'redact'`).
- **Residual Risk:** JavaScript cannot guarantee completely side-effect-free inspection of arbitrary `Proxy` instances whose `ownKeys` or `getOwnPropertyDescriptor` traps run custom code before throwing.

### Scenario E – Masking Failure (Custom Strategy or Internal Error)

- **Attack Path:** A `customStrategies` function throws an exception containing raw data (`throw new Error(secret)`), mutates the passed object, or returns `undefined`, `""`, or the original unmasked value.
- **Impact:** Raw secret leaks into crash logs or passes through unmasked.
- **Mitigation:** Object arguments passed to custom strategies are shallow-cloned and frozen; exceptions, non-string/empty outputs, and identity returns are caught and fail closed (`failureMode: 'throw'` throws a sanitized `MaskoraError` with zero raw secrets; `failureMode: 'redact'` substitutes `'[REDACTED]'`); built-in strategy failures always fail closed to `'[REDACTED]'`; and `onError` receives only a sanitized `MaskoraError`.
- **Residual Risk:** If an application catches `MaskoraError` in `failureMode: 'throw'` and logs the original unmasked payload in its `catch` block, the caller bypasses Maskora's protection.

### Scenario F – Integration Bypass

- **Attack Path:** An application registers `maskoraExpress`, `maskoraFastify`, `MaskoraInterceptor`, or `createMaskoraPino`, but a developer logs `req.body` or calls `console.log` / the unwrapped logger directly.
- **Impact:** Unmasked sensitive data reaches logs despite Maskora being installed.
- **Mitigation:** Documentation and TypeScript types clearly distinguish `req.maskora` vs `req.body` and wrapped loggers vs global `console`; opt-in `replaceRequest: true` and `maskResponse: true` exist with explicit warnings.
- **Residual Risk:** Maskora never patches global objects or framework internals, so consistent use of `req.maskora` and wrapped loggers remains a developer responsibility.
