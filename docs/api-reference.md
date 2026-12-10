---
title: API Reference
description: Complete public API reference for mask(), maskText(), createMaskora(), MaskoraInstance diagnostics, constants, and typed MaskoraError classes.
---

# Core API Reference

This reference documents every public symbol exported by [`maskora`](https://github.com/bharanink/Maskora/blob/main/src/index.ts) and links to the optional integration subpaths. Internal helper modules (`src/core/traversal.ts`, `src/core/rules.ts`, `src/core/validator.ts`, `src/detectors/*`) are private implementation details and are not part of the supported public API.

---

## 1. Core Entry Points (`maskora`)

### `mask(data, options?)`

- **Purpose:** Returns a deeply sanitized copy of `data` without mutating the original value.
- **Parameters:**
  - `data`: `T` (or `Error`) — Any JavaScript value (primitives, plain objects, arrays, `Map`, `Set`, `URL`, `Headers`, `Buffer`, typed arrays, `Date`, `RegExp`, `Error`, class instances).
  - `options?`: `MaskOptions` (`{ config?: MaskoraConfig }`) — Optional basic configuration override (`replacement?: string`, `maxDepth?: number`). Prefer [`createMaskora(options)`](#createmaskoraoptions) for production applications and custom rules.
- **Return Value:** `T` (or `MaskedError` when `data` is an `Error`). Circular references become `"[Circular]"`.
- **Example:**

```typescript
import { mask, type MaskedError } from 'maskora';

const safeUser = mask({
  name: 'Arun',
  email: 'arun@example.com',
  password: 'example-only-password',
});
// { name: 'Arun', email: 'a***@example.com', password: '********' }

const safeErr: MaskedError = mask(new Error('Failed for john@example.com'));
// { name: 'Error', message: 'Failed for j***@example.com', stack: '...' }
```

- **Error Behavior:** Throws `MaskoraConfigurationError` if invalid `options.config` values are provided. Throws `MaskoraMaskingError` if an inspected `Proxy` throws during default traversal (`failureMode: 'throw'`).
- **Security Considerations:** Never invokes property getters on objects (except V8's verified native `Error.stack`), never mutates `data`, and neutralizes `__proto__` keys via `defineSafeProperty`.

---

### `maskText(text, options?)`

- **Purpose:** Scans a string and masks URLs, database connection strings, key-value pairs, API keys, PEM private keys, Bearer tokens, JWT-shaped tokens, emails, credit cards, and formatted/contextual phone numbers.
- **Parameters:**
  - `text`: `string`
  - `options?`: `MaskOptions` (`{ config?: MaskoraConfig }`)
- **Return Value:** `string` (non-string runtime inputs are returned unchanged; strings longer than `maxInputLength` / `100_000` fail closed to `replacement`).
- **Example:**

```typescript
import { maskText } from 'maskora';

const safe = maskText(
  'Failed connecting to postgres://admin:pass123@localhost:5432/app for arun@example.com',
);
// "Failed connecting to postgres://admin:[REDACTED]@localhost:5432/app for a***@example.com"
```

- **Error Behavior:** Throws `MaskoraConfigurationError` if invalid `options.config` values are supplied.
- **Security Considerations:** Enforces `limits.maxStringLength` (`100_000` characters by default) before pattern scanning so oversized log lines cannot cause unbounded scan times.

---

### `createMaskora(options?)`

- **Purpose:** Validates `MaskoraOptions` eagerly at creation time and returns an immutable, frozen `MaskoraInstance` with isolated per-instance rule caches.
- **Parameters:**
  - `options?`: `MaskoraOptions` — Plain object containing any combination of:
    - `sensitiveKeys?: readonly string[]`
    - `maskingCharacter?: string` (default `'*'`)
    - `replacement?: string` (default `'[REDACTED]'`)
    - `limits?: ResourceLimits` (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`)
    - `maxDepth?: number` / `maxInputLength?: number` (legacy aliases; cannot coexist with corresponding `limits.*` properties)
    - `failureMode?: 'throw' | 'redact'` (default `'throw'`)
    - `onError?: (error: MaskoraError) => void`
    - `detectors?: DetectorSettings`
    - `strategies?: StrategySettings`
    - `customPatterns?: readonly CustomPattern[]`
    - `rejectUnsafeCustomPatterns?: boolean` (default `false`)
    - `customStrategies?: Readonly<Record<string, CustomMaskingStrategy>>`
- **Return Value:** Frozen `MaskoraInstance`. Caller-supplied `options` object is never mutated or frozen.
- **Example:**

```typescript
import { createMaskora } from 'maskora';

const maskora = createMaskora({
  sensitiveKeys: ['employeeId'],
  failureMode: 'redact',
  strategies: { password: { replacement: '[HIDDEN]' } },
});
```

- **Error Behavior:** Throws `MaskoraConfigurationError` immediately on invalid option types, unknown keys, getter properties inside `options`, reserved prototype keys (`__proto__`, `constructor`, `prototype`), non-finite/out-of-range limits, invalid `RegExp` patterns, or conflicting legacy aliases.
- **Security Considerations:** Initialize once at startup and share the instance across your app. Never build `customPatterns` or `customStrategies` from untrusted user input.

---

## 2. `MaskoraInstance` Methods

Returned by `createMaskora(options?)`:

### `instance.mask(data)`

- **Signatures:**
  - `mask(data: Error): MaskedError`
  - `mask<T>(data: T): T`
- **Purpose:** Deeply sanitizes `data` using this instance's configured keys, detectors, strategies, patterns, resource limits, and failure policy.
- **Example:**

```typescript
const safe = maskora.mask({ employeeId: 'EMP-10234', token: 'abc123' });
```

### `instance.maskText(text)`

- **Signature:** `maskText(text: string): string`
- **Purpose:** Masks sensitive substrings in `text` using this instance's detectors, strategies, `customPatterns`, and `limits.maxStringLength`.

### `instance.isSensitiveKey(key)`

- **Signature:** `isSensitiveKey(key: string): boolean`
- **Purpose:** Checks whether `key` (field name, HTTP header, or query parameter) matches built-in rules, configured `sensitiveKeys`, or configured `customStrategies`.
- **Return Value:** `boolean` (`false` for empty strings or non-string runtime inputs).
- **Example:**

```typescript
maskora.isSensitiveKey('X-API-Key'); // true
maskora.isSensitiveKey('hasPassword'); // false (boolean flag guard)
```

### `instance.getConfiguration()`

- **Signature:** `getConfiguration(): MaskoraPublicConfiguration`
- **Purpose:** Returns a deeply frozen, safe summary of the instance's active settings:
  `{ replacement, maskingCharacter, failureMode, hasErrorHandler, limits, detectors, strategies, customSensitiveKeyCount, customPatternCount, customStrategyCount, rejectUnsafeCustomPatterns }`.
- **Security Considerations:** Deliberately omits raw `sensitiveKeys` strings, `customPatterns` regex bodies, and function references (`onError`, `customStrategies`) so inspecting config in telemetry never exposes sensitive rule internals.

### `instance.diagnostics()`

- **Signature:** `diagnostics(): MaskoraDiagnostics`
- **Purpose:** Returns a frozen diagnostic snapshot:
  `{ version, activeDetectors, customSensitiveKeyCount, customPatternCount, customStrategyCount, limits, failureMode, hasErrorHandler }`.
- **Example:**

```typescript
const info = maskora.diagnostics();
// {
//   version: '0.1.0',
//   activeDetectors: ['apiKey', 'connectionString', 'creditCard', ...],
//   customSensitiveKeyCount: 1,
//   customPatternCount: 0,
//   customStrategyCount: 0,
//   limits: { maxDepth: 64, maxNodes: 10000, maxStringLength: 100000, maxArrayLength: 5000 },
//   failureMode: 'throw',
//   hasErrorHandler: false
// }
```

---

## 3. Configuration Helpers & Constants (`maskora`)

| Export                      | Type / Value                                                                       | Purpose                                                       |
| --------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `DEFAULT_REDACTION_TEXT`    | `'[REDACTED]'`                                                                     | Default fixed redaction text                                  |
| `DEFAULT_MASKING_CHARACTER` | `'*'`                                                                              | Default character used in masked runs                         |
| `DEFAULT_MAX_DEPTH`         | `64`                                                                               | Default max traversal depth                                   |
| `DEFAULT_MAX_NODES`         | `10_000`                                                                           | Default max visited graph nodes per `mask()` call             |
| `DEFAULT_MAX_STRING_LENGTH` | `100_000`                                                                          | Default max scanned string length                             |
| `DEFAULT_MAX_ARRAY_LENGTH`  | `5_000`                                                                            | Default max elements inspected per array                      |
| `DEFAULT_MAX_INPUT_LENGTH`  | `100_000`                                                                          | Legacy alias of `DEFAULT_MAX_STRING_LENGTH`                   |
| `DEFAULT_CONFIG`            | `{ replacement: '[REDACTED]', maxDepth: 64 }`                                      | Frozen Phase 1/2 config defaults                              |
| `DEFAULT_LIMITS`            | `{ maxDepth: 64, maxNodes: 10000, maxStringLength: 100000, maxArrayLength: 5000 }` | Frozen default `ResolvedResourceLimits`                       |
| `DEFAULT_DETECTOR_SETTINGS` | All 10 detectors `true`                                                            | Frozen default `ResolvedDetectorSettings`                     |
| `PACKAGE_METADATA`          | `{ name: 'maskora', version: '0.1.0', description: ... }`                          | Frozen package identity constant                              |
| `resolveConfig(config?)`    | `(config?: MaskoraConfig) => ResolvedMaskoraConfig`                                | Normalizes basic Phase 1/2 `{ replacement, maxDepth }` config |
| `createMaskContext(opt?)`   | `(options?: MaskOptions) => MaskContext`                                           | Creates frozen `{ config }` context wrapping `resolveConfig`  |

---

## 4. Public Errors (`maskora`)

All Maskora runtime errors extend `MaskoraError` (`instanceof Error && instanceof MaskoraError`) and are designed never to interpolate raw sensitive input values into `.message`:

- `MaskoraError` — Base error class (`name = 'MaskoraError'`).
- `MaskoraConfigurationError` — Thrown by `createMaskora()`, `resolveConfig()`, `mask()`, and `maskText()` when options fail validation (`name = 'MaskoraConfigurationError'`).
- `MaskoraMaskingError` — Thrown under `failureMode: 'throw'` when a `customStrategies` callback throws, returns invalid/unmasked output, or a hostile `Proxy` throws during inspection (`name = 'MaskoraMaskingError'`).
- `MaskoraIntegrationError` — Thrown by logger and HTTP framework adapters when passed invalid targets, missing required methods (`child`), or invalid integration options (`name = 'MaskoraIntegrationError'`).

---

## 5. Exported TypeScript Types (`maskora`)

- Configuration types: `MaskoraOptions`, `MaskoraConfig`, `MaskOptions`, `MaskContext`, `ResolvedMaskoraConfig`, `ResourceLimits`, `ResolvedResourceLimits`, `DetectorName`, `DetectorSettings`, `ResolvedDetectorSettings`, `StrategySettings`, `ReplacementStrategyOptions`, `EmailStrategyOptions`, `DigitVisibilityStrategyOptions`, `CustomPattern`, `CustomMaskingStrategy`, `FailureMode`, `MaskoraErrorHandler`
- Instance & diagnostic types: `MaskoraInstance`, `MaskoraPublicConfiguration`, `MaskoraDiagnostics`, `PackageMetadata`, `PlainRecord`
- Core rule/detector/strategy types: `MaskedError`, `SensitiveCategory`, `RuleTarget`, `MaskRule`, `RuleMatch`, `DetectionFinding`, `Detector`, `MaskingStrategy`, `StrategyContext`

---

## 6. Integration Entry Points

- `maskora/pino` — `createMaskoraPinoOptions(options?, basePinoOptions?)`, `createMaskoraPino(logger, options?)` ([Guide](./integrations/pino.md))
- `maskora/winston` — `createMaskoraWinstonFormat(options?)`, `createMaskoraWinston(logger, options?)` ([Guide](./integrations/winston.md))
- `maskora/console` — `createSafeConsole(options?)`, `createMaskoraConsole(options?)` ([Guide](./integrations/console.md))
- `maskora/express` — `maskoraExpress(options?)` ([Guide](./integrations/express.md))
- `maskora/fastify` — `maskoraFastify` plugin ([Guide](./integrations/fastify.md))
- `maskora/nestjs` — `MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`, `MASKORA_INSTANCE`, `MASKORA_OPTIONS` ([Guide](./integrations/nestjs.md))
