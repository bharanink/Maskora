---
title: Pino Sensitive Data Redaction
description: Mask sensitive fields, errors, and child logger bindings in Pino before structured JSON logs are emitted using maskora/pino.
---

# Pino Integration (`maskora/pino`)

`createMaskoraPino` wraps a Pino logger instance so structured log objects, log messages, format arguments, `Error` instances, and `child()` bindings are masked before Pino serializes them.

> **Important:** Wrapping a logger (`safeLogger`) does **not** automatically protect direct calls made to the original unwrapped `logger` or to unrelated `pino()` instances.

---

## 1. Installation Requirements

`pino` (`>= 8.0.0`) is an optional peer dependency:

```bash
npm install maskora pino
```

---

## 2. Import Statement

### ESM / TypeScript

```typescript
import pino from 'pino';
import { createMaskora } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';
```

### CommonJS

```javascript
const pino = require('pino');
const { createMaskora } = require('maskora');
const { createMaskoraPino } = require('maskora/pino');
```

---

## 3. Basic Setup & Expected Output

```typescript
import pino from 'pino';
import { createMaskora } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';

const maskora = createMaskora();
const rawLogger = pino();
const safeLogger = createMaskoraPino(rawLogger, { maskora });

safeLogger.info(
  {
    email: 'john@example.com',
    password: 'example-only-password',
    accessToken: 'tok_sample_123',
  },
  'User login',
);
```

Expected Pino JSON output:

```json
{
  "level": 30,
  "msg": "User login",
  "email": "j***@example.com",
  "password": "********",
  "accessToken": "[REDACTED]"
}
```

---

## 4. Configuration (`MaskoraPinoOptions`)

Pass `{ maskora }` to share your application's `createMaskora()` rules, or omit options to use Maskora's default instance:

```typescript
const appMaskora = createMaskora({
  sensitiveKeys: ['employeeId', 'tenantSecret'],
  strategies: { password: { replacement: '[HIDDEN]' } },
});

const safeLogger = createMaskoraPino(rawLogger, { maskora: appMaskora });
```

---

## 5. Nested Object Handling & Child Loggers

Deep objects, arrays, and `safeLogger.child(bindings, options?)` metadata are masked recursively before forwarding to Pino. `child()` also wraps the returned child logger with the same `maskora` policy:

```typescript
const childLogger = safeLogger.child({
  service: 'billing-service',
  apiKey: 'sk_example_1234567890',
});

childLogger.warn(
  {
    customer: { email: 'buyer@example.com', phone: '9876543210' },
  },
  'Payment retry',
);
```

---

## 6. Multiple Logging Arguments & String Interpolation

Both Pino argument shapes (`logger.info(obj, msg, ...args)` and `logger.info(msg, ...args)`) mask all arguments cleanly:

```typescript
safeLogger.info('Login failed for %s', 'john@example.com');
// Message argument becomes 'j***@example.com' before Pino formats the message
```

---

## 7. Error Handling

- Top-level `Error` instances passed to `safeLogger.error(err, ...)` are converted into sanitized `Error` copies preserving `name`, masked `message`, sanitized `stack`, masked `cause`, and masked custom fields so Pino's `err` serializer emits clean logs without crashing.
- If masking fails (`failureMode: 'throw'`) or an invalid logger target is passed, `createMaskoraPino` / logging throws a sanitized `MaskoraError` (`MaskoraIntegrationError` or `MaskoraMaskingError`) without logging unmasked arguments.
- Calling `.child()` when the wrapped logger does not implement `.child()` throws `MaskoraIntegrationError`.

---

## 8. Supported Methods

- `trace`, `debug`, `info`, `warn`, `error`, `fatal`
- `silent` (forwarded when defined on the underlying logger)
- `child(bindings, options?)`
- `level` (forwarded getter)

---

## 9. Limitations & Troubleshooting

- **Bypassing the wrapper:** Calling `rawLogger.info(...)` directly bypasses Maskora completely. Share `safeLogger` across modules rather than keeping references to `rawLogger`.
- **Original logger untouched:** `createMaskoraPino` does not mutate `rawLogger`'s prototype or methods and preserves `rawLogger` as `this`.
- **Invalid logger target:** Passing `null`, primitives, or an object missing standard Pino leveled methods throws `MaskoraIntegrationError`.
