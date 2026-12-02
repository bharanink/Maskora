# Winston Integration (`maskora/winston`)

`createMaskoraWinston` wraps an existing Winston logger so structured metadata, log messages, splat arguments, `Error` instances, and `child()` default metadata are masked before Winston processes them.

## Installation

`winston` is optional and not installed by Maskora as a runtime dependency:

```bash
npm install maskora winston
```

## Basic Usage

```typescript
import winston from 'winston';
import { createMaskora } from 'maskora';
import { createMaskoraWinston } from 'maskora/winston';

const maskora = createMaskora();

const logger = winston.createLogger({
  format: winston.format.combine(
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json(),
  ),
  transports: [new winston.transports.Console()],
});

const safeLogger = createMaskoraWinston(logger, { maskora });

safeLogger.info('User login', {
  email: 'john@gmail.com',
  password: 'secret123',
});
```

## Child Loggers & Chaining

```typescript
const child = safeLogger.child({
  service: 'auth-service',
  clientSecret: 'secret-value',
});

child.warn('Token refreshed', { accessToken: 'tok-123' }).info('Done');
```

## Supported Methods

- Leveled methods: `error`, `warn`, `info`, `debug`, plus optional `http`, `verbose`, `silly` when present on the underlying logger
- `log(level, message, ...meta)` and `log(entry)`
- `child(defaultMeta)`
- `level` (forwarded getter)

## Limitations & Security Notes

- Only calls made through `safeLogger` (and wrapped children) are masked. Direct calls to the original `logger` or global `winston` helpers bypass Maskora.
- Does not modify global `winston` configuration or mutate the original `logger`.
- If masking fails, a sanitized `MaskoraError` is thrown and unmasked metadata is never forwarded.
