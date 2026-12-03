---
title: Troubleshooting Guide
description: Resolve package export resolution, configuration validation, custom strategy failures, and unwrapped logger bypass issues in Maskora.
---

# Troubleshooting

## 1. Installation & Module Resolution Errors

### `ERR_PACKAGE_PATH_NOT_EXPORTED` when importing a file

Only import public entry points declared in `package.json`:

- `maskora`
- `maskora/pino`
- `maskora/winston`
- `maskora/console`
- `maskora/express`
- `maskora/fastify`
- `maskora/nestjs`

Deep paths like `maskora/dist/index.js` or `maskora/src/core/mask` are blocked by `exports`.

### TypeScript cannot find `'maskora/pino'` or other subpaths

Check `tsconfig.json`. Legacy `"moduleResolution": "node"` (Node10) ignores modern `package.json` `"exports"` subpaths. Set `"moduleResolution": "NodeNext"` (or `"Node16"` / `"Bundler"`).

### Missing optional peer package (`Cannot find package 'pino'` / `'express'` / `'@nestjs/common'`)

Maskora has zero mandatory runtime dependencies. Install the specific logger or HTTP framework package required by the subpath you import (`npm install pino`, `npm install express`, etc.).

### Local clone fails tests or imports because `dist/` is missing

If you cloned the repository from GitHub before an npm release, build `dist/` first:

```bash
npm install && npm run build
```

### Node 22 `ExperimentalWarning` when using `maskora/nestjs` in CommonJS

On Node 22, calling `require('maskora/nestjs')` alongside NestJS `v12.x` prints `ExperimentalWarning: CommonJS module ... is loading ES Module @nestjs/common using require()`. Functionality and types still operate normally.

---

## 2. Configuration Errors (`MaskoraConfigurationError`)

- **"`maxDepth`" and "`limits.maxDepth`" cannot both be specified** (or `maxInputLength` + `limits.maxStringLength`):
  Use `limits: { maxDepth: 32, maxStringLength: 32_768 }` and remove the legacy top-level alias.
- **`Invalid Maskora configuration: unknown option "..." in "options"`:**
  Unknown option keys are rejected strictly at startup to catch typos. Check spelling against [`MaskoraOptions`](./configuration.md).
- **`reserved prototype key is not permitted`:**
  `__proto__`, `constructor`, and `prototype` cannot be added to `sensitiveKeys`, `customStrategies`, or `customPatterns[].name`.
- **`option "..." must be a plain data property (getters are not allowed)`:**
  Pass plain objects without `get` accessors to `createMaskora()`.
- **`"maskingCharacter" must be a single non-whitespace character`:**
  Provide exactly one visible character such as `'*'` or `'#'` (multi-character strings or spaces are rejected; use `replacement` for multi-character strings).

---

## 3. Custom Strategy & Proxy Errors (`MaskoraMaskingError`)

- **`custom masking strategy must return a non-empty string` / `must not return the original sensitive value`:**
  Under default `failureMode: 'throw'`, Maskora refuses to let a custom strategy return `""`, `undefined`, or the unmasked original string. Return a non-empty redacted string, or configure `failureMode: 'redact'` to substitute `'[REDACTED]'` automatically.
- **`custom masking strategy threw during execution`:**
  Maskora catches exceptions from `customStrategies` and throws a sanitized `MaskoraMaskingError` (without secret values) or redacts to `'[REDACTED]'` in `failureMode: 'redact'`.
- **Hostile `Proxy` objects throwing in `ownKeys` / `getOwnPropertyDescriptor`:**
  Maskora catches inspection failures and fails closed cleanly instead of crashing with raw error details.

---

## 4. Integration Validation Errors (`MaskoraIntegrationError`)

- **`createMaskoraPino` / `createMaskoraWinston` errors:**
  Ensure you pass a real logger instance implementing the required leveled methods (`info`, `warn`, `error`, `debug`), and only call `.child(...)` if the underlying logger defines `.child`.
- **Invalid `replaceRequest` / `maskResponse` / `target` options:**
  Verify `replaceRequest` and `maskResponse` are booleans, and `target` in `createMaskoraConsole` defines console methods (`log`, `info`, `warn`, `error`).

---

## 5. Secrets Still Appearing in Logs

1. **Direct logger / console calls:** Wrapped loggers (`maskora/pino`, `maskora/winston`, `maskora/console`) only mask arguments passed through the wrapper (`safeLogger` / `safeConsole`), never `console.log()` or the original unwrapped logger.
2. **Logging `req.body` instead of `req.maskora`:** With `maskoraExpress`, `maskoraFastify`, and `MaskoraInterceptor`, log `req.maskora.body` / `req.maskora.headers` (unless `replaceRequest: true` is intentionally configured).
3. **Express middleware ordering:** Register `app.use(maskoraExpress({ maskora }))` **after** `app.use(express.json())` so `req.body` is already parsed.
4. **Domain-specific field names or custom secrets:** Unrecognized property names and unstructured random strings require `sensitiveKeys`, `customStrategies`, or `customPatterns`.

---

## 6. Unexpected `'[REDACTED]'` on Large Payloads

Inputs exceeding `limits.maxDepth` (`64`), `limits.maxNodes` (`10_000`), `limits.maxStringLength` (`100_000`), or `limits.maxArrayLength` (`5_000`) fail closed to `'[REDACTED]'` to protect memory and event-loop latency. Increase specific values inside `createMaskora({ limits: { ... } })` if trusted payloads legitimately require larger bounds.
