# Pino Integration (`maskora/pino`)

`createMaskoraPino` wraps an existing Pino logger so objects, messages, format arguments, `Error` instances, and `child()` bindings are masked before reaching Pino.

## Installation

`pino` is optional and not installed by Maskora as a runtime dependency:

```bash
npm install maskora pino
```

## Basic Usage

```typescript
import pino from 'pino';
import { createMaskora } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';

const maskora = createMaskora();
const logger = pino();
const safeLogger = createMaskoraPino(logger, { maskora });

safeLogger.info(
  {
    email: 'john@gmail.com',
    password: 'secret123',
    accessToken: 'abc123',
  },
  'User login',
);
```

## Child Loggers

`safeLogger.child(bindings, options?)` masks `bindings` before calling Pino's `child()` and wraps the returned child logger with the same Maskora configuration:

```typescript
const childLogger = safeLogger.child({
  service: 'payment-service',
  apiKey: 'sk_example_123456789',
});

childLogger.warn({ phone: '9876543210' }, 'Payment retry');
```

## Supported Methods

- `trace`, `debug`, `info`, `warn`, `error`, `fatal`
- `silent` (exposed when present on the underlying logger)
- `child(bindings, options?)`
- `level` (forwarded getter)

## Limitations & Security Notes

- Only calls made through the wrapped `safeLogger` (or its wrapped children) are masked. Calling the original `logger` directly bypasses Maskora.
- `createMaskoraPino` does not mutate the original Pino logger's methods and preserves `logger` as the `this` context.
- Top-level `Error` arguments are converted into sanitized `Error` copies so Pino's `err` serializer preserves `name`, `message`, sanitized `stack`, and masked custom fields.
