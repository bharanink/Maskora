# Installation & Compatibility

> **Note:** Maskora (`v0.1.0`) is currently in early development and has **not** yet been published to npm. The commands below document the intended installation experience.

## 1. Runtime Requirements

- **Node.js:** `>= 18.0.0`
- **Module Formats:** Native **ESM** (`import`) and **CommonJS** (`require`)
- **TypeScript:** Bundled `.d.ts` (ESM) and `.d.cts` (CJS) declaration files (`typescript >= 5.0` recommended)
- **Runtime Dependencies:** `0` mandatory runtime dependencies

## 2. Core Installation (Placeholder)

```bash
npm install maskora
```

Optional integrations only require the framework or logger library your application already uses:

```bash
# Logger integrations (install only what you use)
npm install pino
npm install winston

# HTTP framework integrations (install only what you use)
npm install express
npm install fastify
npm install @nestjs/common @nestjs/core reflect-metadata rxjs
```

## 3. Package Subpath Exports

| Import Subpath    | Description                                                                           | Optional Peer Dependencies          |
| ----------------- | ------------------------------------------------------------------------------------- | ----------------------------------- |
| `maskora`         | Core engine (`mask`, `maskText`, `createMaskora`, errors, types)                      | None                                |
| `maskora/pino`    | Pino logger wrapper (`createMaskoraPino`)                                             | `pino >= 8`                         |
| `maskora/winston` | Winston logger wrapper (`createMaskoraWinston`)                                       | `winston >= 3`                      |
| `maskora/console` | Opt-in safe console wrapper (`createMaskoraConsole`)                                  | None                                |
| `maskora/express` | Express middleware (`maskoraExpress`)                                                 | `express >= 4.18`                   |
| `maskora/fastify` | Fastify plugin (`maskoraFastify`)                                                     | `fastify >= 4`                      |
| `maskora/nestjs`  | NestJS module & interceptor (`MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`) | `@nestjs/common >= 10`, `rxjs >= 7` |

## 4. ESM vs CommonJS Usage

### ES Modules

```typescript
import { createMaskora, mask } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';
```

### CommonJS

```javascript
const { createMaskora, mask } = require('maskora');
const { createMaskoraPino } = require('maskora/pino');
```
