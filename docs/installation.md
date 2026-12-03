---
title: Installation & Subpath Exports
description: Install Maskora in Node.js 18+, CommonJS, ESM, and TypeScript projects with zero mandatory runtime dependencies and optional logger/framework subpaths.
---

# Installation & Package Exports

> **Pre-Release Notice:** Maskora (`v0.1.0`) is currently in active pre-release development and has **not** yet been published to the npm registry. The installation commands below reflect the published package layout defined in `package.json`.

---

## 1. Runtime & Environment Requirements

- **Node.js:** `>= 18.0.0` (validated in CI across Node.js `18`, `20`, and `22` LTS)
- **Runtime Dependencies:** `0` mandatory dependencies (`sideEffects: false`)
- **Module Formats:** Dual **ESM** (`import`) and **CommonJS** (`require`)
- **TypeScript:** Bundled `.d.ts` (ESM) and `.d.cts` (CJS) declaration files (`typescript >= 5.0` recommended; verified with strict `moduleResolution: "NodeNext"` and `"Bundler"`)

---

## 2. Installing Maskora

### Standard Core Installation

```bash
npm install maskora
```

### Optional Integration Peer Dependencies

Maskora lists logger and framework integrations as **optional `peerDependencies`** so core users never install Express, Fastify, NestJS, Pino, or Winston unless they use them:

```bash
# Logger integrations (install only what your app uses)
npm install pino
npm install winston

# HTTP framework integrations (install only what your app uses)
npm install express
npm install fastify
npm install @nestjs/common @nestjs/core reflect-metadata rxjs
```

> **Note:** `maskora/console` wraps Node.js `console` (or custom console-like targets) and requires **no** extra packages.

---

## 3. Package Subpath Exports

Every import path below is explicitly declared in [`package.json`](https://github.com/bharanink/Maskora/blob/main/package.json):

| Subpath Import    | Exported Symbols                                                                                           | ESM File            | CJS File             | Optional Peer Version Requirements          |
| ----------------- | ---------------------------------------------------------------------------------------------------------- | ------------------- | -------------------- | ------------------------------------------- |
| `maskora`         | `mask`, `maskText`, `createMaskora`, `createMaskContext`, `resolveConfig`, `DEFAULT_*`, `MaskoraError` ... | `./dist/index.js`   | `./dist/index.cjs`   | None                                        |
| `maskora/pino`    | `createMaskoraPino`, types (`MaskoraPinoLogger`, `MaskoraPinoOptions`)                                     | `./dist/pino.js`    | `./dist/pino.cjs`    | `pino >= 8.0.0`                             |
| `maskora/winston` | `createMaskoraWinston`, types (`MaskoraWinstonLogger`, `MaskoraWinstonOptions`)                            | `./dist/winston.js` | `./dist/winston.cjs` | `winston >= 3.0.0`                          |
| `maskora/console` | `createMaskoraConsole`, types (`MaskoraConsole`, `MaskoraConsoleOptions`, `ConsoleLike`)                   | `./dist/console.js` | `./dist/console.cjs` | None                                        |
| `maskora/express` | `maskoraExpress`, `req.maskora` type augmentation                                                          | `./dist/express.js` | `./dist/express.cjs` | `express >= 4.18.0`                         |
| `maskora/fastify` | `maskoraFastify`, `request.maskora` type augmentation                                                      | `./dist/fastify.js` | `./dist/fastify.cjs` | `fastify >= 4.0.0`                          |
| `maskora/nestjs`  | `MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`, `MASKORA_INSTANCE`, `MASKORA_OPTIONS`             | `./dist/nestjs.js`  | `./dist/nestjs.cjs`  | `@nestjs/common >= 10.0.0`, `rxjs >= 7.0.0` |

Notice that importing deep internal files (for example `maskora/dist/...` or `maskora/src/...`) is blocked by Node.js package `exports` and unsupported.

---

## 4. ESM vs CommonJS Usage

### ES Modules (`import`)

Works when your project has `"type": "module"` in `package.json`, uses `.mjs` files, or compiles with TypeScript ESM settings:

```javascript
import { createMaskora, mask, maskText } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';
import { maskoraExpress } from 'maskora/express';
```

### CommonJS (`require`)

Works in standard CommonJS Node projects or `.cjs` files:

```javascript
const { createMaskora, mask, maskText } = require('maskora');
const { createMaskoraWinston } = require('maskora/winston');
const { maskoraFastify } = require('maskora/fastify');
```

---

## 5. Installing & Testing Locally From Source (Pre-Release)

If you cloned this repository prior to the npm release:

```bash
git clone https://github.com/bharanink/Maskora.git
cd Maskora
npm install
npm run build
npm test
```

Running `npm run build` generates ESM, CJS, and TypeScript declaration bundles inside `dist/` via `tsup`.

---

## 6. Version Compatibility Summary

| Dependency       | Supported Versions | Notes                                                                               |
| ---------------- | ------------------ | ----------------------------------------------------------------------------------- |
| `node`           | `>= 18.0.0`        | Validated on Node 18, 20, and 22 LTS                                                |
| `pino`           | `>= 8.0.0`         | Tested with Pino `v10.x`                                                            |
| `winston`        | `>= 3.0.0`         | Tested with Winston `v3.x`                                                          |
| `express`        | `>= 4.18.0`        | Tested with Express `v4.x` / `v5.x`                                                 |
| `fastify`        | `>= 4.0.0`         | Tested with Fastify `v5.x`                                                          |
| `@nestjs/common` | `>= 10.0.0`        | Tested with NestJS `v12.x`; under Node 22 CJS `require()`, see note below           |
| `rxjs`           | `>= 7.0.0`         | Required only when using `maskora/nestjs`                                           |
| `typescript`     | `>= 5.0`           | Works with `NodeNext`, `Bundler`, and `Node` resolution modes (`skipLibCheck` safe) |

> **Node 22 + CommonJS + NestJS Note:** Loading `dist/nestjs.cjs` with `require()` in Node 22 prints Node's built-in `ExperimentalWarning` about requiring ESM (`@nestjs/common`). Runtime behavior and types work properly.

---

## 7. Troubleshooting Installation & Import Problems

- **`ERR_PACKAGE_PATH_NOT_EXPORTED`:** Ensure you import from one of the documented subpaths (`maskora`, `maskora/pino`, `maskora/winston`, `maskora/console`, `maskora/express`, `maskora/fastify`, `maskora/nestjs`) rather than deep file paths.
- **TypeScript cannot resolve subpath imports (`Cannot find module 'maskora/pino'`):** Verify your `tsconfig.json` uses `"moduleResolution": "NodeNext"` (or `"Node16"` / `"Bundler"`), not legacy `"Node"` (Node10), which ignores `package.json` `exports`.
- **Missing peer dependency errors (`Cannot find package 'pino'` / `'@nestjs/common'`):** Install the optional peer dependency required by the specific integration subpath you imported.
- **Working in a local clone (`dist/` missing):** Run `npm run build` before testing consumer imports or running `npm run test:types`.

See [Troubleshooting](./troubleshooting.md) and [TypeScript Support](./typescript.md) for additional fixes.
