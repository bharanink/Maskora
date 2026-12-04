---
title: Runnable Examples
description: Copy-ready, locally verified JavaScript and TypeScript examples for Maskora core APIs, loggers, and HTTP frameworks.
---

# Runnable Examples

All runnable examples live under [`examples/`](https://github.com/bharanink/Maskora/tree/main/examples) and cover both **JavaScript** (importing from the built `maskora` package exports) and **TypeScript** workflows. Every example uses **synthetic placeholder data only** and is validated locally and in CI via `npm run examples:check`.

## Verifying the Example Suite

Ensure `dist/` is built first, then run every example automatically:

```bash
npm run build
npm run examples:check
```

## Available Examples

### JavaScript Examples (`dist/` Package Exports)

| Category   | File                                                                                                                          | Demonstrates                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Core       | [`examples/javascript/basic.js`](https://github.com/bharanink/Maskora/blob/main/examples/javascript/basic.js)                 | Default `mask()` and `maskText()` using synthetic credentials                |
| Core       | [`examples/javascript/nested-object.js`](https://github.com/bharanink/Maskora/blob/main/examples/javascript/nested-object.js) | Deep masking of nested objects, arrays, headers, URLs, and database URIs     |
| Config     | [`examples/javascript/custom-config.js`](https://github.com/bharanink/Maskora/blob/main/examples/javascript/custom-config.js) | `createMaskora()` custom `sensitiveKeys`, `strategies`, and `customPatterns` |
| Logging    | [`examples/logging/pino-example.js`](https://github.com/bharanink/Maskora/blob/main/examples/logging/pino-example.js)         | Pino wrapper (`createMaskoraPino`) + child logger in JavaScript              |
| Logging    | [`examples/logging/winston-example.js`](https://github.com/bharanink/Maskora/blob/main/examples/logging/winston-example.js)   | Winston wrapper (`createMaskoraWinston`) JSON logging in JavaScript          |
| Logging    | [`examples/logging/console-example.js`](https://github.com/bharanink/Maskora/blob/main/examples/logging/console-example.js)   | Opt-in `createMaskoraConsole()` wrapper in JavaScript                        |
| Frameworks | [`examples/express/example.js`](https://github.com/bharanink/Maskora/blob/main/examples/express/example.js)                   | Real Express server route using `maskora/express` (`req.maskora`)            |
| Frameworks | [`examples/fastify/example.js`](https://github.com/bharanink/Maskora/blob/main/examples/fastify/example.js)                   | Fastify `inject()` flow with `maskora/fastify` (`request.maskora`)           |
| Frameworks | [`examples/nestjs/README.md`](https://github.com/bharanink/Maskora/blob/main/examples/nestjs/README.md)                       | NestJS setup notes & link to verified TypeScript NestJS example              |

### TypeScript Examples

| Category      | File                                                                                                                                        | Demonstrates                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Quick Start   | [`examples/basic.ts`](https://github.com/bharanink/Maskora/blob/main/examples/basic.ts)                                                     | Core `mask()`, `maskText()`, URLs, headers, and DB URIs                        |
| Basic         | [`examples/basic/simple-masking.ts`](https://github.com/bharanink/Maskora/blob/main/examples/basic/simple-masking.ts)                       | Zero-config object and text masking                                            |
| Basic         | [`examples/basic/custom-keys.ts`](https://github.com/bharanink/Maskora/blob/main/examples/basic/custom-keys.ts)                             | `sensitiveKeys` and `isSensitiveKey()`                                         |
| TypeScript    | [`examples/typescript/basic.ts`](https://github.com/bharanink/Maskora/blob/main/examples/typescript/basic.ts)                               | Generic `mask<T>()` and typed `MaskedError`                                    |
| TypeScript    | [`examples/typescript/custom-strategy.ts`](https://github.com/bharanink/Maskora/blob/main/examples/typescript/custom-strategy.ts)           | Typed `MaskoraOptions` with `customStrategies`, `diagnostics()`, `failureMode` |
| Configuration | [`examples/configuration/custom-strategies.ts`](https://github.com/bharanink/Maskora/blob/main/examples/configuration/custom-strategies.ts) | Strategy overrides, `customStrategies`, `diagnostics()`, `getConfiguration()`  |
| Configuration | [`examples/configuration/custom-patterns.ts`](https://github.com/bharanink/Maskora/blob/main/examples/configuration/custom-patterns.ts)     | Custom `RegExp` rules, `limits`, `failureMode: 'redact'`                       |
| Logging       | [`examples/logging/pino-example.ts`](https://github.com/bharanink/Maskora/blob/main/examples/logging/pino-example.ts)                       | TypeScript Pino wrapper + child logger                                         |
| Logging       | [`examples/logging/winston-example.ts`](https://github.com/bharanink/Maskora/blob/main/examples/logging/winston-example.ts)                 | TypeScript Winston JSON metadata masking                                       |
| Logging       | [`examples/logging/console-example.ts`](https://github.com/bharanink/Maskora/blob/main/examples/logging/console-example.ts)                 | TypeScript opt-in `createMaskoraConsole()` wrapper                             |
| Frameworks    | [`examples/frameworks/express-example.ts`](https://github.com/bharanink/Maskora/blob/main/examples/frameworks/express-example.ts)           | TypeScript Express middleware attaching `req.maskora`                          |
| Frameworks    | [`examples/frameworks/fastify-example.ts`](https://github.com/bharanink/Maskora/blob/main/examples/frameworks/fastify-example.ts)           | TypeScript Fastify plugin and `request.maskora`                                |
| Frameworks    | [`examples/frameworks/nestjs-example.ts`](https://github.com/bharanink/Maskora/blob/main/examples/frameworks/nestjs-example.ts)             | TypeScript NestJS `MaskoraModule.forRoot()`, `MaskoraInterceptor`, DI service  |
| Advanced      | [`examples/advanced/error-masking.ts`](https://github.com/bharanink/Maskora/blob/main/examples/advanced/error-masking.ts)                   | Sanitizing `Error` instances and catching `MaskoraConfigurationError`          |
| Advanced      | [`examples/advanced/circular-objects.ts`](https://github.com/bharanink/Maskora/blob/main/examples/advanced/circular-objects.ts)             | Safe handling of circular references and getter avoidance                      |
