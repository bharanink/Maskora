---
title: Winston Sensitive Data Masking
description: Redact passwords, tokens, and PII in Winston metadata, log entries, Errors, and child loggers with maskora/winston.
---

# Winston Integration (`maskora/winston`)

`createMaskoraWinston` wraps an existing Winston logger so messages, metadata objects, splat arguments, `Error` objects, and `child()` bindings are masked before reaching Winston formats and transports.

> **Important:** Wrapping a logger (`safeLogger`) does **not** automatically protect direct calls made to the original `logger` or global `winston` helpers.

---

## 1. Installation Requirements

`winston` (`>= 3.0.0`) is an optional peer dependency:

```bash
npm install maskora winston
```

---

## 2. Import Statement

### ESM / TypeScript

```typescript
import winston from 'winston';
import { createMaskora } from 'maskora';
import { createMaskoraWinston } from 'maskora/winston';
```

### CommonJS

```javascript
const winston = require('winston');
const { createMaskora } = require('maskora');
const { createMaskoraWinston } = require('maskora/winston');
```

---

## 3. Basic Setup & Expected Output

```typescript
import winston from 'winston';
import { createMaskora } from 'maskora';
import { createMaskoraWinston } from 'maskora/winston';

const maskora = createMaskora();

const rawLogger = winston.createLogger({
  format: winston.format.combine(
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json(),
  ),
  transports: [new winston.transports.Console()],
});

const safeLogger = createMaskoraWinston(rawLogger, { maskora });

safeLogger.info('User login', {
  email: 'john@example.com',
  password: 'example-only-password',
});
```

Expected Winston JSON output:

```json
{
  "level": "info",
  "message": "User login",
  "email": "j***@example.com",
  "password": "********"
}
```

---

## 4. Configuration (`MaskoraWinstonOptions`)

Reuse a configured `createMaskora()` instance across your application:

```typescript
const appMaskora = createMaskora({
  sensitiveKeys: ['employeeId', 'clientSecret'],
  failureMode: 'redact',
});

const safeLogger = createMaskoraWinston(rawLogger, { maskora: appMaskora });
```

---

## 5. Nested Object Handling & Child Loggers

Nested objects, arrays, and `safeLogger.child(defaultMeta)` metadata are sanitized deeply before reaching Winston. Returned child wrappers support Winston method chaining:

```typescript
const childLogger = safeLogger.child({
  service: 'auth-service',
  clientSecret: 'sample-secret-value',
});

childLogger
  .warn('Token refreshed', {
    request: { accessToken: 'tok_sample_123', phone: '9876543210' },
  })
  .info('Audit recorded');
```

---

## 6. Multiple Arguments & Entry Objects

All Winston call styles are sanitized:

- `safeLogger.info('Message', { meta: 'secret' })`
- `safeLogger.info('User %s logged in', 'john@example.com')`
- `safeLogger.log('warn', 'Auth error', { password: 'demo' })`
- `safeLogger.log({ level: 'error', message: 'Failed', apiKey: 'sk_example_1234567890' })`

---

## 7. Error Handling

- `Error` objects passed directly or in metadata are sanitized (`message`, `stack`, `cause`, custom properties) without mutating the original `Error`.
- Invalid targets or `.child()` calls on loggers lacking `.child()` throw `MaskoraIntegrationError`.
- Masking failures under `failureMode: 'throw'` propagate a sanitized `MaskoraMaskingError` without invoking underlying Winston transports.

---

## 8. Supported Methods

- Leveled methods: `error`, `warn`, `info`, `debug`, plus optional `http`, `verbose`, `silly` when present on the underlying logger
- `log(level, message, ...meta)` and `log(entry)`
- `child(defaultMeta)`
- `level` (forwarded getter)

---

## 9. Limitations & Troubleshooting

- **Bypassing the wrapper:** Calling `rawLogger.info(...)` or `winston.info(...)` directly bypasses Maskora. Export and inject `safeLogger` only.
- **No global monkey-patching:** `createMaskoraWinston` leaves global `winston` and original `rawLogger` methods untouched.
