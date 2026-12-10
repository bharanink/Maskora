# Maskora

[![CI](https://github.com/bharanink/Maskora/actions/workflows/ci.yml/badge.svg)](https://github.com/bharanink/Maskora/actions/workflows/ci.yml)
[![npm version](https://img.shields.io/npm/v/maskora.svg)](https://www.npmjs.com/package/maskora)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18.0.0-0f766e)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Documentation](https://img.shields.io/badge/docs-maskora-0f766e)](https://bharanink.github.io/Maskora/)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-ffdd00?logo=buymeacoffee&logoColor=111827)](https://buymeacoffee.com/bharanink)

> **Protect Sensitive Data. Simplify Development.**

> **Release `v0.1.2`:** Zero-dependency sensitive-data masking and redaction library for Node.js (`>= 18.0.0`) and TypeScript. Built for logs, API payloads, HTTP middleware, and error reporting.

> **Website:** https://bharanink.github.io/Maskora/ · **Support:** [Buy Me a Coffee](https://buymeacoffee.com/bharanink)

---

## 1. What Is Maskora & What Problem It Solves

Application logs, error reporters, request tracers, and debugging tools routinely serialize objects, HTTP requests, `Error` instances, and plain strings. When passwords, `Authorization` headers, cookies, API keys, JWT-shaped tokens, emails, phone numbers, payment cards, or database credentials appear inside those payloads, they can leak into log aggregators and monitoring dashboards.

Maskora solves this by accepting JavaScript values—objects, arrays, strings, `Map`, `Set`, `URL`, `Headers`, typed buffers, and `Error` objects—and returning a deeply sanitized copy without mutating the original application data.

---

## 2. Key Features

- **Zero mandatory runtime dependencies:** Lightweight library targeting **Node.js >= 18.0.0**.
- **Strict immutability:** Never modifies caller objects, arrays, headers, or requests in place.
- **Built-in key normalization:** Recognizes sensitive keys across `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, uppercase, HTTP headers, and URL query parameters while avoiding false positives such as `hasPassword` or `passwordCount`.
- **Advanced format & value detection:** Detects emails, formatted/contextual phone numbers, structural JWT-like tokens, Luhn-validated credit card numbers, recognizable API-key prefixes, Bearer tokens, PEM private keys, database connection strings, URL query credentials, and serialized JSON blobs.
- **Configurable engine (`createMaskora`):** Add custom `sensitiveKeys`, custom masking formatters (`strategies` and `customStrategies`), custom `RegExp` rules (`customPatterns`), `detectors` toggles, `limits`, `failureMode`, and `onError` callbacks.
- **Logger & HTTP framework integrations:** Optional subpaths for `maskora/pino`, `maskora/winston`, `maskora/console`, `maskora/express`, `maskora/fastify`, and `maskora/nestjs`.
- **Security hardening:** Iterative traversal (no recursion stack overflow), circular reference replacement (`"[Circular]"`), accessor/getter skipping (except verified native `Error.stack`), prototype-pollution defense, bounded regex handling, and fail-closed `MaskoraError` handling.
- **Dual ESM & CommonJS + TypeScript:** Ships `.js`, `.cjs`, `.d.ts`, and `.d.cts` entry points for every subpath.

---

## 3. Requirements & Installation

- **Node.js:** `>= 18.0.0` (verified across Node.js `18`, `20`, and `22` LTS in CI)
- **TypeScript (optional):** `>= 5.0` recommended for strict declaration support

Install the core package from npm:

```bash
npm install maskora
```

Install only the optional logger or framework peer packages your application uses:

```bash
# Optional logger integrations
npm install pino
npm install winston

# Optional HTTP framework integrations
npm install express
npm install fastify
npm install @nestjs/common @nestjs/core reflect-metadata rxjs
```

See [docs/installation.md](./docs/installation.md) for subpath exports (`maskora`, `maskora/pino`, `maskora/winston`, `maskora/console`, `maskora/express`, `maskora/fastify`, `maskora/nestjs`), CommonJS/ESM usage, and building locally from source.

---

## 4. Quick Start

### JavaScript (ESM & CommonJS)

```javascript
// ESM (`import`)
import { mask, maskText } from 'maskora';

// Or CommonJS (`require`):
// const { mask, maskText } = require('maskora');

const userPayload = {
  name: 'Arun',
  email: 'arun@example.com',
  password: 'example-only-password',
  accessToken: 'tok_sample_123',
};

const safePayload = mask(userPayload);
console.log(safePayload);
// {
//   name: 'Arun',
//   email: 'a***@example.com',
//   password: '********',
//   accessToken: '[REDACTED]'
// }

// Original object is untouched:
console.log(userPayload.password); // 'example-only-password'

// Standalone text masking:
const safeMessage = maskText('Login failed for john@example.com with password mySecret123');
console.log(safeMessage);
// "Login failed for j***@example.com with password [REDACTED]"
```

### TypeScript

```typescript
import { createMaskora, mask, type MaskedError, type MaskoraOptions } from 'maskora';

interface LoginInput {
  email: string;
  password: string;
  employeeId: string;
  rememberMe: boolean;
}

const safeDefault = mask({
  email: 'arun@example.com',
  password: 'example-only-password',
});

const options: MaskoraOptions = {
  sensitiveKeys: ['employeeId'],
  strategies: {
    email: { visibleLocalCharacters: 2 },
    password: { replacement: '[HIDDEN]' },
  },
};

const appMaskora = createMaskora(options);

const safeInput: LoginInput = appMaskora.mask({
  email: 'arun@example.com',
  password: 'example-only-password',
  employeeId: 'EMP-10234',
  rememberMe: true,
});
// { email: 'ar***@example.com', password: '[HIDDEN]', employeeId: '[REDACTED]', rememberMe: true }

const safeError: MaskedError = appMaskora.mask(new Error('Auth failed for arun@example.com'));
```

---

## 5. Configuration, Custom Keys & Custom Strategies

Create reusable, immutable instances with `createMaskora(options)`:

```typescript
import { createMaskora } from 'maskora';

const maskora = createMaskora({
  // 1. Custom field names, headers, or query params
  sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin'],

  // 2. Built-in strategy formatting overrides
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
    creditCard: { visibleLastDigits: 4 },
  },

  // 3. Field-specific custom strategy callbacks
  customStrategies: {
    salary: (value) => (typeof value === 'number' ? '[COMPENSATION REDACTED]' : '[REDACTED]'),
  },

  // 4. Custom RegExp value/text patterns
  customPatterns: [{ name: 'employeeCode', pattern: /\bEMP-\d{5}\b/g, replacement: '[EMP]' }],

  // 5. Built-in value/format detector toggles
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
    url: true,
    apiKey: true,
    connectionString: true,
    jsonString: true,
  },
});
```

Instance helpers exposed on `maskora`:

- `maskora.mask(data)` — Deeply masks objects, arrays, `Map`, `Set`, `URL`, `Headers`, typed buffers, and `Error` instances.
- `maskora.maskText(text)` — Masks sensitive secrets inside strings, URLs, connection strings, serialized JSON, and key-value text.
- `maskora.isSensitiveKey(key)` — Checks whether a key, HTTP header, or query param matches built-in rules, `sensitiveKeys`, or `customStrategies`.
- `maskora.getConfiguration()` — Returns a frozen, sanitized configuration summary.
- `maskora.diagnostics()` — Returns a frozen `MaskoraDiagnostics` summary (`version`, `activeDetectors`, rule counts, `limits`, `failureMode`, `hasErrorHandler`).

See [docs/configuration.md](./docs/configuration.md) and [docs/masking-strategies.md](./docs/masking-strategies.md) for full details.

---

## 6. Built-In Masking Rules, Nested Structures & Value Detection

Even when a property key is generic (such as `note`, `message`, or `payload`), Maskora applies normalized field rules plus structural detectors cleanly across **nested objects, arrays, `Map`, `Set`, `URL`, `Headers`, typed buffers, `Error` instances, and circular graphs**:

```typescript
import { mask } from 'maskora';

const payload = {
  requestId: 'req_101',
  user: {
    email: 'john.doe@example.com',
    phone: '+1-555-345-6789',
    password: 'sample-password',
  },
  connections: [
    'postgresql://app:demo_pw@db.example.com:5432/app',
    'mongodb://user:demo_pw@mongo.example.com:27017/app',
  ],
  headers: {
    authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.dGVzdA.c2lnX2V4YW1wbGVfZmFrZQ',
  },
  note: 'Key sk_test_example_123456 paired with client 192.168.10.25',
};

const safe = mask(payload);
// user.email -> 'j***@example.com', user.phone -> '*******6789', user.password -> '********'
// connections -> passwords in Postgres & MongoDB URIs redacted
// headers.authorization -> '[REDACTED]'
// payload itself remains unmutated; circular references emit '[Circular]'
```

- **Built-in categories:** Passwords, emails, formatted/contextual phone numbers, structural 3-part JWT-like strings, `Bearer` tokens, API-key prefixes (`sk_live_...`, `sk-...`, `ghp_...`, `AKIA...`, `xoxb-...`, `AIza...`), Luhn-validated credit cards, PEM private-key blocks (`-----BEGIN ... PRIVATE KEY-----`), database URIs (`postgres://`, `mongodb://`, `redis://`, `mysql://`), sensitive URL query parameters, serialized `{...}` / `[...]` JSON blobs, and **opt-in IPv4 / IPv6 detection** (`detectors: { ip: true }` or `{ ipv4: true, ipv6: true }`).
- **Rule precedence:** `customStrategies` -> `sensitiveKeys` / `customFields` -> built-in field/header/query rules -> value/format detectors -> `customPatterns`.

See [docs/detection.md](./docs/detection.md) for all detection rules, false-positive guards, and limitations.

---

## 7. Logger & Framework Integrations

All logger and framework integrations are **optional** (`pino >= 8.0.0` and `winston >= 3.0.0` are optional peer dependencies). Core `import { mask } from 'maskora'` works with zero runtime dependencies.

- **Loggers:**
  - [Pino (`maskora/pino`)](./docs/integrations/pino.md) — `createMaskoraPinoOptions(options?, basePinoOptions?)` for native `pino(...)` configuration (`hooks.logMethod`, `formatters.bindings`, `onChild`), plus `createMaskoraPino(logger, options?)`
  - [Winston (`maskora/winston`)](./docs/integrations/winston.md) — `createMaskoraWinstonFormat(options?)` for `winston.format.combine(...)`, plus `createMaskoraWinston(logger, options?)`
  - [Node.js Console (`maskora/console`)](./docs/integrations/console.md) — opt-in `createSafeConsole(options?)` / `createMaskoraConsole(options?)` (`log`, `info`, `warn`, `error`, `debug`, `trace`, `dir`; never modifies `globalThis.console`)
- **HTTP Frameworks:**
  - [Express (`maskora/express`)](./docs/integrations/express.md) — `maskoraExpress({ maskora?, replaceRequest? })` attaches `req.maskora`
  - [Fastify (`maskora/fastify`)](./docs/integrations/fastify.md) — `maskoraFastify` decorates `request.maskora` in `preHandler`
  - [NestJS (`maskora/nestjs`)](./docs/integrations/nestjs.md) — `MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`

### Logger Integration Quick Examples

```typescript
// Pino (pino >= 8.0.0)
import pino from 'pino';
import { createMaskoraPinoOptions } from 'maskora/pino';

const pinoLogger = pino(createMaskoraPinoOptions({ sensitiveKeys: ['employeeId'] }));
pinoLogger.info({ email: 'user@example.com', password: 'demo-password' }, 'User login');

// Winston (winston >= 3.0.0)
import winston from 'winston';
import { createMaskoraWinstonFormat } from 'maskora/winston';

const winstonLogger = winston.createLogger({
  format: winston.format.combine(
    winston.format.timestamp(),
    createMaskoraWinstonFormat({ sensitiveKeys: ['employeeId'] }),
    winston.format.json(),
  ),
  transports: [new winston.transports.Console()],
});
winstonLogger.info('User login', { email: 'user@example.com', password: 'demo-password' });

// Opt-in Safe Console (zero extra packages required)
import { createSafeConsole } from 'maskora/console';

const safeConsole = createSafeConsole({ replacement: '[MASKED]' });
safeConsole.log({ email: 'user@example.com', apiKey: 'sk_example_123456' });
```

> **Opt-In Security Boundary:** Wrapped or configured loggers only mask events passing through that integration pipeline, and Express/Fastify/NestJS leave `req.body` and `req.headers` untouched unless `replaceRequest: true` is configured. Direct calls to `console.log()` bypass Maskora. All integrations fail closed without leaking original secrets into error messages or fallback output.

---

## 8. Security Considerations, Benchmarks, Limitations & Troubleshooting

- **Security design:** Never logs sensitive input internally, never embeds original secrets in `MaskoraError` messages, avoids ReDoS-prone regexes, skips getter accessors cleanly, protects `__proto__`/`constructor`/`prototype`, enforces fail-closed `'throw'` / `'redact'` modes, never modifies global prototypes or `globalThis.console`, has zero runtime dependencies, and emits zero telemetry or external network calls.
- **Security limitations:** Automated detection is best-effort using normalized field names, structural patterns, and built-in detectors; it **cannot guarantee automatic detection of every arbitrary custom token or high-entropy string** without explicit `sensitiveKeys` / `customFields` or `customPatterns`. All logger and HTTP middleware integrations remain strictly opt-in.
- **Reproducible benchmarks:** Run `npm run benchmark` (`node benchmarks/run.mjs`) to measure throughput and per-operation allocations across small/medium/sensitive-heavy/large objects, deep trees, arrays, Pino, Winston, Express, Fastify, and NestJS (representative `Node v22.12.0` / `win32 x64` sample results are published in [docs/performance.md](./docs/performance.md) and printed with dataset descriptions by `npm run benchmark`).
- **Troubleshooting quick tips:**
  - _`MaskoraIntegrationError` on `createMaskoraPino` / `createMaskoraWinston`:_ Verify optional peer dependency (`pino >= 8.0.0` or `winston >= 3.0.0`) is installed and pass either `{ maskora }` OR inline `MaskoraOptions`, not both.
  - _Original data appears unmasked in Express/Fastify:_ Read `req.maskora` (or configure explicit `replaceRequest: true` opt-in).
  - _`MaskoraConfigurationError` on custom `RegExp`:_ Ensure patterns use valid flags and pass ReDoS safety checks (`isSafeCustomPattern`).

Read [docs/security.md](./docs/security.md), [docs/performance.md](./docs/performance.md), and [docs/troubleshooting.md](./docs/troubleshooting.md) for details.

---

## 9. Official Website & Documentation

- **Documentation Website:** https://bharanink.github.io/Maskora/
- [Getting Started](./docs/getting-started.md)
- [Installation & Subpath Exports](./docs/installation.md)
- [API Reference](./docs/api-reference.md)
- [Configuration Guide](./docs/configuration.md)
- [Detection Guide](./docs/detection.md)
- [Masking Strategies](./docs/masking-strategies.md)
- **Logger & Framework Integration Guides:**
  [Pino](./docs/integrations/pino.md) · [Winston](./docs/integrations/winston.md) · [Console](./docs/integrations/console.md) · [Express](./docs/integrations/express.md) · [Fastify](./docs/integrations/fastify.md) · [NestJS](./docs/integrations/nestjs.md)
- [Security & Threat Model](./docs/security.md) · [Threat Model](./docs/security/threat-model.md) · [Security Guidelines](./docs/security/security-guidelines.md)
- [Performance & Benchmarks](./docs/performance.md) · [Detailed Benchmarks](./docs/performance/benchmarks.md)
- [TypeScript Guide](./docs/typescript.md)
- [FAQ](./docs/faq.md) · [Troubleshooting](./docs/troubleshooting.md)
- [Runnable Examples (`examples/`)](./examples/) · [Examples Index](./docs/examples.md)
- [Testing Guide](./docs/testing.md) · [Developer Guide](./docs/developer-guide.md)
- [Release Process](./docs/release-process.md) · [Release Recovery](./docs/release-recovery.md)
- [Changelog](./CHANGELOG.md)

---

## 10. Contributing, Feedback, Security Reporting, Support & License

- **GitHub Repository:** https://github.com/bharanink/Maskora
- **Using Maskora in your project?** We collect zero telemetry or usage tracking—if Maskora helps your team, feel free to share voluntary feedback, integration requests, or real-world edge cases in [GitHub Discussions](https://github.com/bharanink/Maskora/discussions) or open a pull request!
- **Issue Reporting (Non-Security Bugs & Requests):** https://github.com/bharanink/Maskora/issues (using `.github/ISSUE_TEMPLATE/` bug/feature templates)
- **Contributing:** See [CONTRIBUTING.md](./CONTRIBUTING.md) for branch naming, commit guidelines, pull request checks, and running `npm run check`.
- **Governance & Code of Conduct:** See [GOVERNANCE.md](./GOVERNANCE.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).
- **Vulnerability Reporting:** **Please do not report security vulnerabilities publicly.** Follow [SECURITY.md](./SECURITY.md) for coordinated private disclosure via GitHub Security Advisories (`https://github.com/bharanink/Maskora/security/advisories/new`).
- **Support Maskora:** If Maskora helps protect sensitive data in your projects, you can support maintenance via [Buy Me a Coffee](https://buymeacoffee.com/bharanink).
- **License:** [MIT](./LICENSE)
