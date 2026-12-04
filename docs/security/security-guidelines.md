---
title: Production Security Guidelines
description: Configure Maskora resource limits, fail-closed policies, prototype-pollution protections, custom patterns, and safe integrations in production.
---

# Maskora Security Guidelines

## 1. Fail-Closed Behavior

Maskora is designed to fail closed whenever a masking failure occurs:

- **Built-in category failures:** If any built-in masking strategy encounters an unexpected error or produces an invalid/empty/unchanged result, Maskora falls back to `'[REDACTED]'` (or the configured generic replacement) and notifies `onError` if provided.
- **Custom strategy / Proxy inspection failures:**
  - `failureMode: 'throw'` (default): throws a sanitized `MaskoraError` containing **no raw secret values** so callers never receive silently unmasked objects.
  - `failureMode: 'redact'`: replaces the failing field or node with `'[REDACTED]'` and reports the sanitized `MaskoraError` to `onError`.
- **Error reporting (`onError`):** Receives only a sanitized `MaskoraError`—never raw input data or secrets. Never log the original unmasked input inside a `catch` block if `mask()` throws.

## 2. Resource Limits & Trade-offs

Default limits balance normal application logging payloads against CPU/memory DoS risks:

| Limit                    | Default   | Trade-off                                                                                 |
| ------------------------ | --------- | ----------------------------------------------------------------------------------------- |
| `limits.maxDepth`        | `64`      | Sufficient for deep API/ORM objects while capping excessive nesting to `'[REDACTED]'`.    |
| `limits.maxNodes`        | `10_000`  | Protects against wide objects and exponential DAGs; excess nodes become `'[REDACTED]'`.   |
| `limits.maxStringLength` | `100_000` | Covers typical ~100 KB logs/JSON blobs while capping oversized strings to `'[REDACTED]'`. |
| `limits.maxArrayLength`  | `5_000`   | Prevents OOM on giant or sparse arrays (`arr[1e8]`); truncates tail with `'[REDACTED]'`.  |

Tighten these limits (for example `maxDepth: 20`, `maxNodes: 2000`, `maxStringLength: 16_384`) on public-facing endpoints accepting untrusted payloads.

## 3. Prototype Pollution & Dangerous Keys

- Application inputs containing `__proto__`, `constructor`, or `prototype` are traversed safely using `Object.keys()` + `Object.getOwnPropertyDescriptor()` and written onto fresh containers using `Object.defineProperty()` (`defineSafeProperty`), never mutating `Object.prototype` or `Array.prototype`.
- Configuration inputs (`sensitiveKeys`, `customStrategies`, `customPatterns[i].name`) reject `__proto__`, `constructor`, and `prototype` at `createMaskora()` initialization time.

## 4. Regular Expression Security

- Never construct `customPatterns` from untrusted user input.
- Avoid nested quantifiers (such as `(a+)+`, `(.*a){n}`) in `customPatterns`—JavaScript's `RegExp` engine has no reliable per-match timeout.
- Maskora clones `RegExp` flags/sources internally (never mutating caller `lastIndex`), skips zero-length matches, and caps strings with `limits.maxStringLength` before running patterns.
- You can disable custom patterns in an instance policy using `detectors: { customPatterns: false }`.

## 5. Custom Strategy Trust Requirements

- `customStrategies` execute as trusted application code.
- Maskora passes a shallow frozen snapshot of object inputs to custom strategies so mutations throw in strict mode instead of corrupting caller inputs.
- Never return `undefined`, empty strings, or the original secret from a custom strategy.

## 6. Safe Integration Practices

- Always log `req.maskora` (Express/Fastify/NestJS) rather than `req.body` or `req.headers`.
- Always log through `safeLogger` (`maskora/pino`, `maskora/winston`, `maskora/console`) rather than the unwrapped logger or global `console`.
- Keep `replaceRequest: false` and `maskResponse: false` unless routes intentionally require masked request/response objects.
- Keep `MaskoraOptions` private to application startup; Maskora validates and freezes an internal copy without freezing or mutating your input configuration object.
