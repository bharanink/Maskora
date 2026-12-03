# API Reference

## Core Functions (`maskora`)

### `mask(data, options?)`

Returns a deeply sanitized copy of `data` using default rules (`MaskOptions` supports Phase 1/2 `{ config: { replacement, maxDepth } }`). Never mutates the original input, never invokes getters, converts `Error` instances into `MaskedError`, and replaces circular references with `"[Circular]"`.

### `maskText(text, options?)`

Scans a string for URLs, database connection strings, key-value pairs, API keys, PEM private keys, Bearer tokens, JWT-shaped tokens, emails, credit cards, and contextual/formatted phone numbers.

### `createMaskora(options?)`

Validates options at creation time and returns a frozen `MaskoraInstance`:

- `maskora.mask(data)` — Deeply masks objects, arrays, `Map`, `Set`, `URL`, `Headers`, typed buffers, and `Error` objects.
- `maskora.maskText(text)` — Masks sensitive tokens inside strings using this instance's configured rules and custom patterns.
- `maskora.isSensitiveKey(key)` — Returns `true` if `key` matches built-in rules, `sensitiveKeys`, or `customStrategies`.
- `maskora.getConfiguration()` — Returns a frozen, sanitized configuration snapshot (no callbacks, raw key lists, or regex bodies).
- `maskora.diagnostics()` — Returns a frozen `MaskoraDiagnostics` snapshot (`version`, `activeDetectors`, `customSensitiveKeyCount`, `customPatternCount`, `customStrategyCount`, `limits`, `failureMode`, `hasErrorHandler`).

## Error Hierarchy (`maskora`)

All Maskora runtime errors inherit from `MaskoraError` (`instanceof MaskoraError === true`) and never include raw sensitive input values:

- `MaskoraError` — Base error class.
- `MaskoraConfigurationError` — Thrown on invalid `createMaskora()` or `resolveConfig()` options.
- `MaskoraMaskingError` — Thrown on hostile object (`Proxy`) inspection failures or invalid custom strategy behavior under `failureMode: 'throw'`.
- `MaskoraIntegrationError` — Thrown on invalid logger/HTTP framework integration targets or options.

## Integration Subpaths

- `maskora/pino`: `createMaskoraPino(logger, { maskora? })` — See [docs/integrations/pino.md](./integrations/pino.md)
- `maskora/winston`: `createMaskoraWinston(logger, { maskora? })` — See [docs/integrations/winston.md](./integrations/winston.md)
- `maskora/console`: `createMaskoraConsole({ maskora?, target? })` — See [docs/integrations/console.md](./integrations/console.md)
- `maskora/express`: `maskoraExpress({ maskora?, replaceRequest? })` — See [docs/integrations/express.md](./integrations/express.md)
- `maskora/fastify`: `maskoraFastify` plugin (`{ maskora?, replaceRequest? }`) — See [docs/integrations/fastify.md](./integrations/fastify.md)
- `maskora/nestjs`: `MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`, `MASKORA_INSTANCE`, `MASKORA_OPTIONS` — See [docs/integrations/nestjs.md](./integrations/nestjs.md)
