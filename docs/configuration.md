# Configuration Guide

Use `createMaskora(options)` to customize keys, strategies, detectors, patterns, resource limits, and error handling. Configuration is validated and deeply frozen when `createMaskora()` is called—caller-owned option objects are never mutated or frozen, and each instance remains completely isolated.

## 1. Default Configuration

```typescript
import { createMaskora } from 'maskora';

const maskora = createMaskora();
```

## 2. Custom Sensitive Keys

Matches camelCase, PascalCase, snake_case, kebab-case, and uppercase field names, HTTP headers, and URL query parameters:

```typescript
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin'],
});
```

## 3. Custom Replacement Strategies

```typescript
const maskora = createMaskora({
  maskingCharacter: '*',
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
    creditCard: { visibleLastDigits: 4 },
    generic: { replacement: '[REDACTED]' },
  },
});
```

## 4. Detector Configuration

Disabling value detectors never disables explicit key-based masking (`sensitiveKeys`, `customStrategies`, or built-in sensitive keys).

```typescript
const maskora = createMaskora({
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
    text: true,
    url: true,
    apiKey: true,
    connectionString: true,
    jsonString: true,
    customPatterns: true,
  },
});
```

## 5. Combined Configuration Example

```typescript
import { createMaskora, type MaskoraOptions } from 'maskora';

const options: MaskoraOptions = {
  sensitiveKeys: ['employeeId', 'internalNote'],
  failureMode: 'redact',
  onError: (err) => {
    // Receives a sanitized MaskoraError only (zero raw secrets)
    console.error(err.name, err.message);
  },
  limits: {
    maxDepth: 32,
    maxNodes: 5_000,
    maxStringLength: 32_768,
    maxArrayLength: 1_000,
  },
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
    url: true,
    connectionString: true,
  },
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
  },
  customPatterns: [{ name: 'employeeCode', pattern: /\bEMP-\d{5}\b/g, replacement: '[EMP]' }],
  customStrategies: {
    internalNote: () => '[INTERNAL REDACTED]',
  },
};

const maskora = createMaskora(options);
```

## 6. Complete Option Reference

| Option                   | Default           | Notes                                                                                        |
| ------------------------ | ----------------- | -------------------------------------------------------------------------------------------- |
| `sensitiveKeys`          | `[]`              | Custom sensitive keys/headers/query params (rejects `__proto__`, `constructor`, `prototype`) |
| `maskingCharacter`       | `'*'`             | Single visible non-whitespace character                                                      |
| `replacement`            | `'[REDACTED]'`    | Default redaction text                                                                       |
| `limits.maxDepth`        | `64`              | Max object/array nesting depth (`maxDepth` legacy alias rejected if both specified)          |
| `limits.maxNodes`        | `10_000`          | Max visited nodes per `mask()` call                                                          |
| `limits.maxStringLength` | `100_000`         | Max string length scanned (`maxInputLength` legacy alias rejected if both specified)         |
| `limits.maxArrayLength`  | `5_000`           | Max elements inspected per array                                                             |
| `failureMode`            | `'throw'`         | `'throw'` throws sanitized `MaskoraMaskingError`; `'redact'` substitutes generic replacement |
| `onError`                | `undefined`       | Error observer invoked with sanitized `MaskoraError`                                         |
| `detectors.*`            | `true`            | Toggle individual built-in detectors or `customPatterns`                                     |
| `strategies.*`           | built-in defaults | Category-specific formatters                                                                 |
| `customPatterns`         | `[]`              | Array of `{ name, pattern, replacement? }`                                                   |
| `customStrategies`       | `{}`              | Map of normalized field name to `(value: unknown) => string`                                 |
