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

## 9. Format Transform (`createMaskoraWinstonFormat`) — Native `winston.format.combine`

For standard Winston format pipelines, pass `createMaskoraWinstonFormat()` directly to `winston.format.combine(...)`:

```typescript
import winston from 'winston';
import { createMaskoraWinstonFormat } from 'maskora/winston';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    createMaskoraWinstonFormat({
      sensitiveKeys: ['employeeId'],
      strategies: { email: { visibleLocalCharacters: 2 } },
    }),
    winston.format.json(),
  ),
  transports: [new winston.transports.Console()],
});

logger.info('User login', {
  email: 'user@example.com',
  password: 'sample-password',
  employeeId: 'EMP-10234',
});
```

---

## 10. Supported Versions, Behavior & Troubleshooting

- **Supported Winston versions:** `winston >= 3.0.0` (verified on Winston `3.19.x` in CI; optional peer dependency—core `maskora` works without installing `winston`).
- **Format pipeline behavior:** Preserves `info.level`, `Symbol.for('level')`, and safe `timestamp` values while deeply masking metadata, arrays, `Error` instances, `stack` strings, `child()` default metadata, and `Symbol.for('splat')` arguments without mutating caller objects.
- **Fail-closed safety:** Under `failureMode: 'throw'`, transform failures raise a sanitized `MaskoraError` before logs reach transports. Under `failureMode: 'redact'`, failing fields (or the entire entry if info itself is invalid) redact fail-closed while preserving `Symbol.for('level')`.
- **Missing peer or invalid target:** Passing a non-object logger target to `createMaskoraWinston` throws `MaskoraIntegrationError` (with install hint `npm install winston` if `winston` is not installed).
- **Combining `{ maskora }` and inline `MaskoraOptions`:** Pass either `{ maskora }` OR inline `MaskoraOptions`, never both together.

---

## 11. Limitations & Troubleshooting

- **Bypassing the wrapper:** Calling `rawLogger.info(...)` or `winston.info(...)` directly bypasses `createMaskoraWinston`. Prefer configuring `createMaskoraWinstonFormat()` directly on the logger pipeline.
- **No global monkey-patching:** `createMaskoraWinston` and `createMaskoraWinstonFormat` leave global `winston` and caller objects untouched.
