---
title: Configuration Guide
description: Configure Maskora custom sensitive keys, masking strategies, custom RegExp patterns, resource limits, and fail-closed failure modes.
---

# Configuration Guide

Use `createMaskora(options)` to customize sensitive field names, detectors, masking strategies, custom patterns, resource bounds, and failure behavior.

---

## 1. Default Configuration

Calling `createMaskora()` with no arguments uses Maskora's built-in defaults:

```typescript
import { createMaskora } from 'maskora';

const maskora = createMaskora();
console.log(maskora.getConfiguration());
```

Default settings:

- `maskingCharacter`: `'*'`
- `replacement`: `'[REDACTED]'`
- `failureMode`: `'throw'`
- `limits`: `{ maxDepth: 64, maxNodes: 10000, maxStringLength: 100000, maxArrayLength: 5000 }`
- `detectors`: 10 core value/format detectors enabled (`true`); `ipv4` and `ipv6` disabled by default (`false`) for backward compatibility
- `rejectUnsafeCustomPatterns`: `false`
- `strategies`:
  - `password`: `{ replacement: '********' }`
  - `token`: `{ replacement: '[REDACTED]' }`
  - `email`: `{ visibleLocalCharacters: 1 }`
  - `phone`: `{ visibleLastDigits: 4 }`
  - `creditCard`: `{ visibleLastDigits: 4 }`
  - `ip`: `{ replacement: '[REDACTED]' }`
  - `generic`: `{ replacement: '[REDACTED]' }`

---

## 2. Built-in vs Custom Sensitive Keys

Built-in rules automatically cover common credential categories (`password`, `email`, `phone`, `token`, `secret`, `apiCredential`, `creditCard`, `paymentSecret`, `identity`).

Add domain-specific field names, HTTP headers, or query parameters via `sensitiveKeys`:

```typescript
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin', 'X-Internal-Auth'],
});

maskora.isSensitiveKey('employee_id'); // true
maskora.isSensitiveKey('EMPLOYEE_ID'); // true
```

Keys are normalized across `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, and uppercase.

---

## 3. Detector Configuration (`detectors`)

Disable specific automatic value/format detectors without affecting explicit key matching:

```typescript
const maskora = createMaskora({
  detectors: {
    email: true,
    phone: false, // disable value-based phone scanning in strings
    jwt: true,
    creditCard: true,
    text: true,
    url: true,
    apiKey: true,
    connectionString: true,
    jsonString: false, // skip JSON.parse scanning if all payloads are already parsed objects
    customPatterns: true,
    ip: false, // shorthand to toggle both ipv4 and ipv6 (ipv4/ipv6 flags override ip)
    ipv4: true,
    ipv6: false,
  },
});
```

> **Important:** Turning off `detectors.email = false` stops emails inside arbitrary `note` or `bio` fields from being masked, while `{ email: 'arun@example.com' }` is still masked because `email` is a built-in sensitive key.

---

## 4. Masking Characters & Built-In Strategies (`maskingCharacter`, `replacement`, `strategies`)

Customize the mask character, default redaction text, or per-category formatting:

```typescript
const maskora = createMaskora({
  maskingCharacter: '#',
  replacement: '[MASKED]',
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN_REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
    creditCard: { visibleLastDigits: 4 },
    ip: { replacement: '[IP REDACTED]' },
    generic: { replacement: '[GENERIC_MASKED]' },
  },
});
```

How `maskingCharacter` and `replacement` interact:

- If you set `maskingCharacter: '#'` **without** `replacement`, both `password` and `generic` default to `'########'` (`maskingCharacter.repeat(8)`), while `token` remains `'[REDACTED]'`.
- If you set `replacement: '[MASKED]'`, `token`, `generic`, and default `customPatterns` inherit `'[MASKED]'`, while `password` keeps `maskingCharacter.repeat(8)` unless `strategies.password.replacement` is specified.
- `visibleLocalCharacters` (email) always hides at least one local-part character (so single-char local parts mask as `*@domain`).
- `visibleLastDigits` (phone / creditCard) falls back to full redaction when the input has `<= visibleLastDigits` digits.

---

## 5. Custom Masking Functions (`customStrategies`)

Register field-specific callbacks keyed by normalized field name:

```typescript
const maskora = createMaskora({
  customStrategies: {
    salary: (value) => (typeof value === 'number' ? '*** (confidential)' : '[REDACTED]'),
    nationalId: (value) =>
      typeof value === 'string' && value.length >= 4 ? `ID-***${value.slice(-4)}` : '[ID REDACTED]',
  },
});
```

Safety rules enforced on `customStrategies`:

- Keys match normalized field names (`nationalId` matches `national_id`, `NATIONAL_ID`, `NationalId`).
- Object inputs passed to your callback are shallow-cloned and `Object.freeze()`-ed so accidental mutations cannot alter caller inputs.
- Returning a non-string, empty/whitespace string, or the exact unmasked input string fails closed (throws `MaskoraMaskingError` in `failureMode: 'throw'`, or substitutes `generic.replacement` in `failureMode: 'redact'`).

---

## 6. Custom Regular Expressions (`customPatterns`)

Apply additional `RegExp` rules to standalone string values, `maskText()`, and unwrapped values inside nested fields:

```typescript
const maskora = createMaskora({
  customPatterns: [
    {
      name: 'employeeCode',
      pattern: /\bEMP-\d{5}\b/g,
      replacement: '[EMP]',
    },
    {
      name: 'internalTicket',
      pattern: /\bSEC-[A-Z0-9]{6}\b/,
      // Omitting `replacement` uses configured `strategies.generic.replacement`
    },
  ],
});
```

Safety behavior:

- Maskora copies each pattern's `source` and `flags` internally, resetting `lastIndex` safely so your original `RegExp` instance is never mutated.
- Zero-length regex matches are skipped cleanly to prevent infinite loops.
- Enable `rejectUnsafeCustomPatterns: true` (or call `isSafeCustomPattern(pattern)`) to reject nested-quantifier ReDoS hazards (`(a+)+`, `(.*a){2,}`, `.*.*`) upfront with `MaskoraConfigurationError`.

---

## 7. Resource Limits (`limits`)

Protect your event loop and heap against adversarial payloads:

| Limit Option             | Default   | Minimum | Behavior When Exceeded                                 |
| ------------------------ | --------- | ------: | ------------------------------------------------------ |
| `limits.maxDepth`        | `64`      |     `1` | Nested nodes beyond depth emit `generic.replacement`   |
| `limits.maxNodes`        | `10_000`  |     `1` | Subsequent container nodes emit `generic.replacement`  |
| `limits.maxStringLength` | `100_000` |     `1` | Oversized strings return `generic.replacement`         |
| `limits.maxArrayLength`  | `5_000`   |     `0` | Stops allocating/iterating excess tail elements safely |

Legacy top-level aliases `maxDepth` and `maxInputLength` are supported for Phase 1/2 compatibility, but specifying **both** `maxDepth` and `limits.maxDepth` (or `maxInputLength` and `limits.maxStringLength`) throws `MaskoraConfigurationError`.

---

## 8. Precedence & Strategy Priority

When inspecting an object property `(key, value)`:

1. **`customStrategies` (by normalized `key`):** Highest priority. If matched, executed directly on `value`.
2. **Custom `sensitiveKeys` (by normalized `key`):** Masks primitives via `generic.replacement` (or masks sensitive containers recursively while keeping `generic` context for children).
3. **Built-in key/header category (`matchSensitiveKey`):** Applies the category strategy (`password`, `email`, `phone`, `token`, `creditCard`, or `generic` for `secret` / `apiCredential` / `paymentSecret` / `identity`).
4. **Value & format detectors (when no key rule matched):** Both `mask()` and `maskText()` follow the same deterministic string pipeline: `maxStringLength` guard -> `jsonString` -> `customPatterns` -> standalone exact checks (`jwt`, `email`, `creditCard`, `phone`, `ipv6`, `ipv4`, `apiKey`, `connectionString`, `url`) -> free-text multi-secret scan (`detectors.text`, or PEM fallback if `text: false`).

---

## 9. Configuration Validation, Immutability & Multiple Instances

- **Strict validation:** `createMaskora()` rejects non-plain `options`, getter properties inside `options`, unknown option names (catching typos early), and reserved prototype keys (`__proto__`, `constructor`, `prototype`) with `MaskoraConfigurationError`.
- **Immutability:** Caller-owned `options` objects, arrays (`sensitiveKeys`), and `RegExp` instances are neither mutated nor frozen; Maskora freezes its internal resolved snapshot.
- **Multiple instances:** Every `createMaskora()` call creates a completely isolated instance with its own per-instance `WeakMap` key-rule cache (`512` short keys max) and independent settings—ideal for multi-tenant policies or stricter public vs internal logging levels:

```typescript
const publicApiMaskora = createMaskora({
  failureMode: 'redact',
  limits: { maxDepth: 20, maxNodes: 2_000, maxStringLength: 16_384 },
});

const internalAuditMaskora = createMaskora({
  sensitiveKeys: ['salary'],
  strategies: { email: { visibleLocalCharacters: 2 } },
});
```
