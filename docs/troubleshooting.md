# Troubleshooting

## 1. Configuration Errors (`MaskoraConfigurationError`)

- **"`maxDepth`" and "`limits.maxDepth`" cannot both be specified:**
  Use `limits: { maxDepth: 32 }` (recommended) rather than setting both legacy `maxDepth` and `limits.maxDepth`.
- **"`unknown option '...' in options`":**
  Unknown keys are rejected at startup to catch typos early. Verify option names against `MaskoraOptions`.
- **`reserved prototype key is not permitted`:**
  `__proto__`, `constructor`, and `prototype` cannot be registered in `sensitiveKeys`, `customStrategies`, or `customPatterns[].name`.
- **"`option '...' must be a plain data property`":**
  Pass plain objects without property getters to `createMaskora()`.

## 2. Custom Strategy Errors (`MaskoraMaskingError`)

- **`custom masking strategy must return a non-empty string` / `must not return the original sensitive value`:**
  Under default `failureMode: 'throw'`, Maskora throws a sanitized `MaskoraMaskingError` instead of letting an empty, `undefined`, or unchanged value slip through. Return a non-empty redacted string (or set `failureMode: 'redact'` to automatically substitute `'[REDACTED]'`).

## 3. Secrets Still Appearing in Logs

- **Direct logger / console calls:** Wrapped loggers (`maskora/pino`, `maskora/winston`, `maskora/console`) only mask arguments sent through the wrapper, not direct `console.log()` or the unwrapped logger.
- **Logging `req.body` instead of `req.maskora`:** With `maskoraExpress`, `maskoraFastify`, and `MaskoraInterceptor`, always log `req.maskora.body` / `req.maskora.headers` (unless `replaceRequest: true` is explicitly enabled).
- **Custom field names or domain tokens:** Non-standard internal identifiers require explicit `sensitiveKeys`, `customStrategies`, or `customPatterns`.

## 4. Truncated Output (`'[REDACTED]'`) on Huge Inputs

- Inputs exceeding `limits.maxDepth` (`64`), `limits.maxNodes` (`10_000`), `limits.maxStringLength` (`100_000`), or `limits.maxArrayLength` (`5_000`) fail closed with `'[REDACTED]'`. Tune `limits` in `createMaskora({ limits: { ... } })` if larger payloads are expected in trusted workflows.
