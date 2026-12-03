# Runnable Examples

All runnable examples live under [`examples/`](../examples/) and cover both **JavaScript** (importing from the built `maskora` package exports) and **TypeScript** workflows. Every example uses **synthetic placeholder data only** and is validated locally and in CI via `npm run examples:check`.

## Verifying the Example Suite

Ensure `dist/` is built first, then run every example automatically:

```bash
npm run build
npm run examples:check
```

## Available Examples

### JavaScript Examples (`dist/` Package Exports)

| Category   | File                                                                              | Demonstrates                                                                 |
| ---------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Core       | [`examples/javascript/basic.js`](../examples/javascript/basic.js)                 | Default `mask()` and `maskText()` using synthetic credentials                |
| Core       | [`examples/javascript/nested-object.js`](../examples/javascript/nested-object.js) | Deep masking of nested objects, arrays, headers, URLs, and database URIs     |
| Config     | [`examples/javascript/custom-config.js`](../examples/javascript/custom-config.js) | `createMaskora()` custom `sensitiveKeys`, `strategies`, and `customPatterns` |
| Logging    | [`examples/logging/pino-example.js`](../examples/logging/pino-example.js)         | Pino wrapper (`createMaskoraPino`) + child logger in JavaScript              |
| Logging    | [`examples/logging/winston-example.js`](../examples/logging/winston-example.js)   | Winston wrapper (`createMaskoraWinston`) JSON logging in JavaScript          |
| Logging    | [`examples/logging/console-example.js`](../examples/logging/console-example.js)   | Opt-in `createMaskoraConsole()` wrapper in JavaScript                        |
| Frameworks | [`examples/express/example.js`](../examples/express/example.js)                   | Real Express server route using `maskora/express` (`req.maskora`)            |
| Frameworks | [`examples/fastify/example.js`](../examples/fastify/example.js)                   | Fastify `inject()` flow with `maskora/fastify` (`request.maskora`)           |
| Frameworks | [`examples/nestjs/README.md`](../examples/nestjs/README.md)                       | NestJS setup notes & link to verified TypeScript NestJS example              |

### TypeScript Examples

| Category      | File                                                                                            | Demonstrates                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Quick Start   | [`examples/basic.ts`](../examples/basic.ts)                                                     | Core `mask()`, `maskText()`, URLs, headers, and DB URIs                        |
| Basic         | [`examples/basic/simple-masking.ts`](../examples/basic/simple-masking.ts)                       | Zero-config object and text masking                                            |
| Basic         | [`examples/basic/custom-keys.ts`](../examples/basic/custom-keys.ts)                             | `sensitiveKeys` and `isSensitiveKey()`                                         |
| TypeScript    | [`examples/typescript/basic.ts`](../examples/typescript/basic.ts)                               | Generic `mask<T>()` and typed `MaskedError`                                    |
| TypeScript    | [`examples/typescript/custom-strategy.ts`](../examples/typescript/custom-strategy.ts)           | Typed `MaskoraOptions` with `customStrategies`, `diagnostics()`, `failureMode` |
| Configuration | [`examples/configuration/custom-strategies.ts`](../examples/configuration/custom-strategies.ts) | Strategy overrides, `customStrategies`, `diagnostics()`, `getConfiguration()`  |
| Configuration | [`examples/configuration/custom-patterns.ts`](../examples/configuration/custom-patterns.ts)     | Custom `RegExp` rules, `limits`, `failureMode: 'redact'`                       |
| Logging       | [`examples/logging/pino-example.ts`](../examples/logging/pino-example.ts)                       | TypeScript Pino wrapper + child logger                                         |
| Logging       | [`examples/logging/winston-example.ts`](../examples/logging/winston-example.ts)                 | TypeScript Winston JSON metadata masking                                       |
| Logging       | [`examples/logging/console-example.ts`](../examples/logging/console-example.ts)                 | TypeScript opt-in `createMaskoraConsole()` wrapper                             |
| Frameworks    | [`examples/frameworks/express-example.ts`](../examples/frameworks/express-example.ts)           | TypeScript Express middleware attaching `req.maskora`                          |
| Frameworks    | [`examples/frameworks/fastify-example.ts`](../examples/frameworks/fastify-example.ts)           | TypeScript Fastify plugin and `request.maskora`                                |
| Frameworks    | [`examples/frameworks/nestjs-example.ts`](../examples/frameworks/nestjs-example.ts)             | TypeScript NestJS `MaskoraModule.forRoot()`, `MaskoraInterceptor`, DI service  |
| Advanced      | [`examples/advanced/error-masking.ts`](../examples/advanced/error-masking.ts)                   | Sanitizing `Error` instances and catching `MaskoraConfigurationError`          |
| Advanced      | [`examples/advanced/circular-objects.ts`](../examples/advanced/circular-objects.ts)             | Safe handling of circular references and getter avoidance                      |
