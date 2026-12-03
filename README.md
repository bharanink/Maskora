# Maskora

> **Protect Sensitive Data. Simplify Development.**

> **Project Status: Early Development (Phase 10 — Comprehensive Testing)**
> Maskora (`v0.1.0`) is an open-source, zero-dependency data masking and redaction library for Node.js and TypeScript. It is currently in active development and has **not** yet been published to npm.

---

## 1. What Is Maskora?

Maskora is a lightweight developer-focused utility that detects and masks sensitive information in JavaScript objects, arrays, strings, errors, HTTP requests, and log arguments—before those values reach application logs, debugging tools, or monitoring pipelines.

## 2. Why Developers Need It

Application logs, error reporters, and request tracers frequently capture `req.body`, `headers`, `Error` objects, or serialized payloads containing passwords, `Authorization` headers, API keys, JWT-shaped tokens, emails, phone numbers, credit card numbers, or database connection strings. Maskora provides an immutable, fail-closed defensive layer around logging and HTTP workflows without altering your original application data.

> **Important Security Note:** Maskora uses best-effort explicit key rules and recognizable structural patterns. It does **not** detect every possible secret format automatically, and does not replace secret management, access controls, encryption, or secure coding practices.

---

## 3. Installation (Pre-Release Placeholder)

Maskora requires **Node.js >= 18.0.0** and has **zero mandatory runtime dependencies**. Once published to npm:

```bash
npm install maskora
```

Install only the optional logger or framework peer packages your project uses:

```bash
# Optional logger adapters
npm install pino
npm install winston

# Optional HTTP framework adapters
npm install express
npm install fastify
npm install @nestjs/common @nestjs/core reflect-metadata rxjs
```

---

## 4. Quick Start

```typescript
import { mask, maskText, createMaskora } from 'maskora';

// 1. Default zero-configuration object masking
const safeUser = mask({
  name: 'Arun',
  email: 'arun@example.com',
  password: 'example-only-password',
  accessToken: 'tok_sample_123',
});
// {
//   name: 'Arun',
//   email: 'a***@example.com',
//   password: '********',
//   accessToken: '[REDACTED]'
// }

// 2. Standalone text masking
const safeMessage = maskText('Login failed for john@example.com with password mySecret123');
// "Login failed for j***@example.com with password [REDACTED]"

// 3. Configured reusable instance
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'salary'],
});
const safeRecord = maskora.mask({ employeeId: 'EMP-10234', role: 'engineer' });
```

---

## 5. Basic Masking & Instance Utilities

A `createMaskora()` instance stays immutable after creation and provides:

- `maskora.mask(data)` — Returns a deeply sanitized copy without mutating `data`. Converts `Error` instances into `MaskedError` plain objects and replaces cycles with `"[Circular]"`.
- `maskora.maskText(text)` — Masks sensitive tokens inside URLs, connection strings, serialized JSON, key-value pairs, and prose.
- `maskora.isSensitiveKey(key)` — Safely checks whether a key, header, or query parameter is treated as sensitive.
- `maskora.getConfiguration()` — Returns a frozen, sanitized configuration summary (no callbacks, raw key lists, or regex bodies).
- `maskora.diagnostics()` — Returns a read-only `MaskoraDiagnostics` snapshot (`version`, `activeDetectors`, rule counts, `limits`, `failureMode`).

---

## 6. Custom Configuration

### Default Configuration

```typescript
const maskora = createMaskora();
```

### Custom Sensitive Keys

```typescript
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin'],
});
```

### Custom Replacement Strategies

```typescript
const maskora = createMaskora({
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
  },
});
```

### Detector Configuration

```typescript
const maskora = createMaskora({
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

### Combined Configuration

```typescript
import { createMaskora, type MaskoraOptions } from 'maskora';

const options: MaskoraOptions = {
  sensitiveKeys: ['employeeId', 'internalToken'],
  failureMode: 'redact',
  limits: { maxDepth: 32, maxNodes: 5_000, maxStringLength: 32_768, maxArrayLength: 1_000 },
  detectors: { email: true, phone: true, jwt: true, creditCard: true },
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
  },
  customPatterns: [{ name: 'employeeCode', pattern: /\bEMP-\d{5}\b/g, replacement: '[EMP]' }],
};

const maskora = createMaskora(options);
```

See [docs/configuration.md](./docs/configuration.md) for the complete option reference.

---

## 7. Sensitive Key Detection

Detects built-in categories (`password`, `email`, `phone`, `token`, `secret`, `apiCredential`, `creditCard`, `paymentSecret`, `identity`) and custom `sensitiveKeys` across `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, and uppercase keys, HTTP headers (`Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`), and URL query parameters—while guarding against false positives like `hasPassword`, `passwordCount`, or `Cookie-Consent`.

---

## 8. Value-Based Detection

- **Emails, Phones & Credit Cards:** Best-effort value detection, formatting-aware phone detection (ignoring context-free numbers), and Luhn-validated card numbers.
- **JWT-Shaped Tokens & API Keys:** Structural 3-part base64url JWT detection (not cryptographic verification), Bearer tokens, PEM private-key blocks, and recognizable key prefixes (`sk_live_...`, `sk-...`, `ghp_...`, `AKIA...`, `xoxb-...`, `AIza...`).
- **URLs, Connection Strings & Serialized JSON:** Masks passwords in database URIs (`mongodb`, `postgres`, `mysql`, `redis`, `amqp`, etc.), sensitive URL query parameters, and `{...}` / `[...]` JSON payloads safely without prototype pollution.
- **Errors:** Sanitizes `Error.message`, native `Error.stack` frames, `cause`, and own properties without invoking custom getters.

---

## 9. Logger Integrations

- **Pino (`maskora/pino`):** [`createMaskoraPino(logger, { maskora? })`](./docs/integrations/pino.md)
- **Winston (`maskora/winston`):** [`createMaskoraWinston(logger, { maskora? })`](./docs/integrations/winston.md)
- **Node.js Console (`maskora/console`):** Opt-in [`createMaskoraConsole({ maskora?, target? })`](./docs/integrations/console.md) (never patches `globalThis.console`)

> Wrapped loggers only protect calls sent through the wrapper (`safeLogger`); direct calls to unwrapped loggers or `console.log` are never intercepted.

---

## 10. Framework Integrations

- **Express (`maskora/express`):** [`maskoraExpress({ maskora?, replaceRequest? })`](./docs/integrations/express.md) attaches `req.maskora` with lazy route-param support.
- **Fastify (`maskora/fastify`):** [`maskoraFastify`](./docs/integrations/fastify.md) decorates `request.maskora` inside `preHandler` with plugin encapsulation support.
- **NestJS (`maskora/nestjs`):** [`MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`](./docs/integrations/nestjs.md) with response masking disabled by default (`maskResponse: false`).

> Always log `request.maskora` rather than raw `req.body` or `req.headers` unless `replaceRequest: true` is intentionally configured.

---

## 11. Security Features

- **Typed Error Hierarchy:** `MaskoraConfigurationError`, `MaskoraMaskingError`, and `MaskoraIntegrationError` all extend `MaskoraError` with actionable messages and zero leaked secret values.
- **Fail-Closed & Non-Mutation:** Never mutates inputs; never invokes getter properties (except V8's verified native `Error.stack`); prevents `__proto__` prototype pollution; protects against ReDoS and unbounded recursion/node/array/string bombs via `limits`.
- **Docs:** [Threat Model](./docs/security/threat-model.md) · [Security Guidelines](./docs/security/security-guidelines.md)

---

## 12. Performance

Maskora uses closure-free iterative traversal, lazy cycle tracking, strictly bounded key/instance rule caches, precompiled pattern matching, zero-allocation Luhn/prefix scans, and fast logger/HTTP wrapper paths.

- Run benchmarks locally: `npm run benchmark`
- Inspect measured results, optimization details, and limitations:
  [Benchmarks](./docs/performance/benchmarks.md) · [Optimization Guide](./docs/performance/optimization-guide.md) · [Performance Limitations](./docs/performance/performance-limitations.md)

---

## 13. TypeScript Support

Supports both ESM (`import`) and CommonJS (`require`) with bundled `.d.ts` and `.d.cts` declaration files, JSDoc hover examples, strict `MaskoraOptions` autocomplete, and typed module augmentations for Express and Fastify requests. See [docs/typescript.md](./docs/typescript.md).

---

## 14. Documentation & API Reference

- [Getting Started](./docs/getting-started.md)
- [Installation & Exports](./docs/installation.md)
- [Configuration Guide](./docs/configuration.md)
- [API Reference](./docs/api-reference.md)
- [TypeScript Guide](./docs/typescript.md)
- [Runnable Examples](./docs/examples.md)
- [Testing & Verification Guide](./docs/testing.md)
- [Security & Hardening](./docs/security.md)
- [Benchmarks & Performance](./docs/performance/benchmarks.md)
- [Troubleshooting](./docs/troubleshooting.md)
- [Developer Guide](./docs/developer-guide.md)

---

## 15. Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [docs/developer-guide.md](./docs/developer-guide.md) for local setup, PR guidelines, and verification commands (`npm run check`, `npm run test:coverage`, `npm run test:security`, `npm run test:integration`, `npm run test:types`, `npm run examples:check`, `npm run build`).

---

## 16. Security Reporting

**Please do not report security vulnerabilities publicly.** Follow [SECURITY.md](./SECURITY.md) and [docs/security/vulnerability-reporting.md](./docs/security/vulnerability-reporting.md) to submit private reports via GitHub Security Advisories (`https://github.com/bharanink/Maskora/security/advisories/new`).

---

## 17. License

[MIT](./LICENSE)
