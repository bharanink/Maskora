# Runnable Examples

All examples live under [`examples/`](../examples/) and are verified against the TypeScript compiler, ESLint, and Node.js via `npm run examples:check`.

## Running the Example Suite

```bash
npm run examples:check
```

## Available Examples

| Category      | File                                                                                            | Demonstrates                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Basic         | [`examples/basic/simple-masking.ts`](../examples/basic/simple-masking.ts)                       | Zero-config `mask()` and `maskText()`                                         |
| Basic         | [`examples/basic/custom-keys.ts`](../examples/basic/custom-keys.ts)                             | `sensitiveKeys` and `isSensitiveKey()`                                        |
| Configuration | [`examples/configuration/custom-strategies.ts`](../examples/configuration/custom-strategies.ts) | Strategy overrides, `customStrategies`, `diagnostics()`, `getConfiguration()` |
| Configuration | [`examples/configuration/custom-patterns.ts`](../examples/configuration/custom-patterns.ts)     | Custom `RegExp` rules, `limits`, `failureMode: 'redact'`                      |
| Logging       | [`examples/logging/pino-example.ts`](../examples/logging/pino-example.ts)                       | `createMaskoraPino()` and child logger masking                                |
| Logging       | [`examples/logging/winston-example.ts`](../examples/logging/winston-example.ts)                 | `createMaskoraWinston()` JSON metadata masking                                |
| Logging       | [`examples/logging/console-example.ts`](../examples/logging/console-example.ts)                 | Opt-in `createMaskoraConsole()` wrapper                                       |
| Frameworks    | [`examples/frameworks/express-example.ts`](../examples/frameworks/express-example.ts)           | `maskoraExpress()` middleware attaching `req.maskora`                         |
| Frameworks    | [`examples/frameworks/fastify-example.ts`](../examples/frameworks/fastify-example.ts)           | `maskoraFastify` plugin and `request.maskora`                                 |
| Frameworks    | [`examples/frameworks/nestjs-example.ts`](../examples/frameworks/nestjs-example.ts)             | `MaskoraModule.forRoot()`, `MaskoraInterceptor`, `MaskoraService`             |
| Advanced      | [`examples/advanced/error-masking.ts`](../examples/advanced/error-masking.ts)                   | Sanitizing `Error` instances and catching `MaskoraConfigurationError`         |
| Advanced      | [`examples/advanced/circular-objects.ts`](../examples/advanced/circular-objects.ts)             | Safe handling of circular references and getter avoidance                     |
