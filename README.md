# Maskora

> **Protect Sensitive Data. Simplify Development.**

> **Project Status: Early Development (Phase 8 — Performance Optimization)**
> Maskora (`v0.1.0`) provides immutable object masking, `createMaskora()` configuration, best-effort advanced detection, logger adapters (`maskora/pino`, `maskora/winston`, `maskora/console`), framework integrations (`maskora/express`, `maskora/fastify`, `maskora/nestjs`), Phase 7 security hardening, and Phase 8 throughput and memory optimizations. It is not yet published to npm.

## What is Maskora?

**Maskora** is an open-source, zero-dependency data masking and redaction library for Node.js and TypeScript applications.

> **Important:** Maskora is a sensitive-data masking utility. It is an additional protection layer, not a replacement for secure coding, access controls, secure log storage, or secret-management systems. Maskora uses best-effort built-in rules and user-defined configuration and cannot guarantee complete detection of every possible secret.

## Installation (Placeholder)

Maskora is not yet published to npm. Once released, installation will be:

```bash
npm install maskora
```

## Public APIs

```typescript
import { mask, maskText, createMaskora } from 'maskora';
```

### Zero-Configuration `mask()`

```typescript
const safeData = mask({
  name: 'Arun',
  email: 'arun@gmail.com',
  password: 'Secret123',
  message: 'Contact john@gmail.com',
  status: 'Login failed',
});
```

### Text Masking `maskText()`

```typescript
const message = 'Login failed for user john@gmail.com with password mySecret123';
const safeMessage = maskText(message);
// "Login failed for user j***@gmail.com with password [REDACTED]"
```

### Configured `createMaskora()`

```typescript
const secure = createMaskora({
  sensitiveKeys: ['employeeId', 'salary'],
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
    text: true,
    url: true,
    apiKey: true,
    connectionString: true,
    jsonString: true,
  },
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
  },
});

const safeResult = secure.mask({
  employeeId: 'EMP10234',
  email: 'john@gmail.com',
});

const safeUrl = secure.maskText('https://example.com?access_token=abc123&redirect=/home');
```

Configuration is validated and deeply frozen at `createMaskora()` creation time and cannot be mutated afterward.

## Advanced Detection Features

### 1. Text Detection (`maskText` & string fields)

- Masks multiple sensitive items in one string: emails, contextual/formatted phone numbers, JWT-shaped tokens, recognizable API keys, sensitive key-value pairs (`apiKey=sk_example_123456789`, `with password mySecret123`), URLs, and database connection strings.
- Preserves ordinary prose such as `"Login failed"` or `"The API key detection feature is enabled."`.
- Handles empty strings safely and caps strings exceeding `maxInputLength` (default `1_000_000` characters) to `[REDACTED]`.

### 2. HTTP Header Detection

- Detects sensitive headers case-insensitively using token normalization: `Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`, `X-Auth-Token`, `X-CSRF-Token`, and custom headers registered via `sensitiveKeys`.
- Supports both plain header objects and Fetch/Web `Headers` instances (including `Set-Cookie` string arrays) without mutating originals.
- Preserves harmless headers (`Content-Type`, `Accept`, `X-Token-Count`, `Cookie-Consent`).

### 3. URL & Query Parameter Masking

- Detects sensitive query parameters (`password`, `access_token`, `refresh_token`, `api_key`, `client_secret`, `authorization`, `session_id`, `auth`, `card_number`, `cvv`, `email`, `phone`, plus custom `sensitiveKeys`) in both absolute (`https://...`) and relative (`/login?...`) URLs.
- Decodes URL-encoded parameter values before masking, handles repeated query parameters, masks URL userinfo passwords, preserves harmless parameters (`redirect=/home`), and handles malformed URLs/invalid `%` escapes without throwing.

### 4. API-Key, Secret & PEM Private-Key Detection (Best-Effort)

Supported recognizable patterns:

- **PEM private-key blocks:** `-----BEGIN ... PRIVATE KEY-----` through `-----END ... PRIVATE KEY-----` (plus truncated blocks). Public keys and certificates are preserved.
- **Bearer credentials:** `Bearer <token>` values.
- **JWT-shaped tokens:** Three-part base64url JSON token structure (structural check only; does **not** verify signatures or claims).
- **Recognizable prefixes:** Stripe/OpenAI-style (`sk_live_...`, `sk_test_...`, `sk-...`, `rk_live_...`, `whsec_...`), GitHub (`ghp_...`, `gho_...`, `ghu_...`, `ghs_...`, `ghr_...`, `github_pat_...`), AWS access key IDs (`AKIA...`, `ASIA...`), Slack (`xoxb-...`, etc.), and Google API keys (`AIza...`).

### 5. Database Connection String Detection

- Recognizes explicit database/broker schemes (`mongodb`, `mongodb+srv`, `postgres`, `postgresql`, `mysql`, `mysql2`, `mariadb`, `redis`, `rediss`, `amqp`, `amqps`, `mssql`, `sqlserver`, `cockroachdb`, `clickhouse`, `neo4j`, `neo4j+s`).
- Masks embedded passwords (including URL-encoded passwords) while preserving protocol, username, host, port, and database path (e.g. `mongodb://admin:[REDACTED]@localhost:27017/shop`), plus sensitive query parameters.
- Ignores arbitrary non-database `scheme://` strings.

### 6. Error Message & Stack Trace Masking

- Sanitizes `Error.message`, non-enumerable `Error.stack` (only invoking V8's verified native `stack` getter, never arbitrary user getters), nested `cause`, and own enumerable data properties into a `MaskedError` plain object without mutating the original `Error`.
- Also masks enumerable `message` and `stack` fields on serialized error objects.
- **Limitation:** Stack trace masking is best-effort for recognizable values/patterns inside stack text and cannot guarantee detection of arbitrary variables in stack frames.

### 7. Serialized JSON Detection

- Enabled via `detectors.jsonString` (default: `true`).
- Only attempts `JSON.parse` on strings bounded by `{...}` or `[...]` (within `maxInputLength` / 256 KB) containing `"` so ordinary text is never parsed as JSON.
- Recursively sanitizes parsed objects/arrays using `defineSafeProperty` (preventing `__proto__` prototype pollution) and re-serializes cleanly.
- Malformed JSON never throws and never returns partially transformed objects.

## Configuration Reference

| Option                       | Default        | Description                                                                             |
| ---------------------------- | -------------- | --------------------------------------------------------------------------------------- |
| `maskingCharacter`           | `'*'`          | Single visible Unicode code point for mask runs                                         |
| `replacement`                | `'[REDACTED]'` | Default replacement text for tokens, generic secrets, and custom keys                   |
| `maxDepth`                   | `64`           | Maximum object/array nesting depth                                                      |
| `maxInputLength`             | `1_000_000`    | Maximum string length scanned before capping to generic replacement                     |
| `sensitiveKeys`              | `[]`           | Custom sensitive field/header/query-param names (normalized)                            |
| `detectors.email`            | `true`         | Value-based email detection                                                             |
| `detectors.phone`            | `true`         | Value-based formatted/contextual phone detection                                        |
| `detectors.jwt`              | `true`         | Value-based 3-part JWT structure detection                                              |
| `detectors.creditCard`       | `true`         | Value-based Luhn credit card detection                                                  |
| `detectors.text`             | `true`         | Free-text key-value and inline secret scanning                                          |
| `detectors.url`              | `true`         | URL and query-parameter masking                                                         |
| `detectors.apiKey`           | `true`         | Recognizable API-key prefixes, Bearer tokens, and PEM private keys                      |
| `detectors.connectionString` | `true`         | Database connection-string password masking                                             |
| `detectors.jsonString`       | `true`         | Serialized JSON object/array string masking                                             |
| `strategies`                 | see below      | Per-category overrides (`password`, `token`, `email`, `phone`, `creditCard`, `generic`) |
| `customPatterns`             | `[]`           | Custom `{ name, pattern, replacement? }` RegExp rules                                   |
| `customStrategies`           | `{}`           | Field-specific `(value) => string` formatters                                           |

Configuration is immutable after `createMaskora()` returns, and unknown configuration options are strictly rejected with `MaskoraError`.

## Detection Priority

1. Field-specific `customStrategies`
2. Explicit custom `sensitiveKeys`
3. Built-in sensitive keys (objects, headers, query parameters)
4. Built-in category masking strategies (`password`, `email`, `phone`, `token`, `creditCard`, etc.)
5. Built-in standalone value detectors and advanced format/text detectors (`jsonString`, `customPatterns`, `connectionString`, `url`, `apiKey`, text key-value pairs, inline JWT/email/card/contextual phone)
6. Unrelated values preserved untouched

Disabling value detectors in `detectors` never disables explicit key-based masking (rules 1–3).

# Logger Integrations

## Why Logging Sensitive Data Is Dangerous

Application logs are frequently forwarded to centralized log aggregators, error trackers, CI outputs, and third-party monitoring tools where credentials, tokens, payment card numbers, and personal data persist long after a request finishes. Accidentally logging an unmasked password, authorization header, or session cookie can lead to credential exposure and compliance issues.

## Why Maskora Provides Logger Integrations

Manually calling `mask()` at every log call site is error-prone. Maskora provides lightweight, dependency-free adapters for **Pino**, **Winston**, and **Node.js Console** that wrap an existing logger instance and sanitize arguments before they reach the underlying logger.

> **Important:** Logger integrations only protect log calls routed through the wrapped logger (`safeLogger`, `safeConsole`). Direct calls to the original unwrapped logger, `globalThis.console`, or `process.stdout.write` are not intercepted.

## Pino Integration (`maskora/pino`)

Install `pino` in your application alongside Maskora (neither `pino` nor `winston` is required by Maskora's core):

```typescript
import pino from 'pino';
import { createMaskora } from 'maskora';
import { createMaskoraPino } from 'maskora/pino';

const maskora = createMaskora();
const logger = pino();
const safeLogger = createMaskoraPino(logger, { maskora });

safeLogger.info(
  {
    email: 'john@gmail.com',
    password: 'secret123',
    accessToken: 'abc123',
  },
  'User login',
);

const childLogger = safeLogger.child({ service: 'payment-service' });
childLogger.warn({ phone: '9876543210' }, 'Retry scheduled');
```

See [docs/integrations/pino.md](./docs/integrations/pino.md) for full details.

## Winston Integration (`maskora/winston`)

```typescript
import winston from 'winston';
import { createMaskora } from 'maskora';
import { createMaskoraWinston } from 'maskora/winston';

const maskora = createMaskora();
const logger = winston.createLogger({
  transports: [new winston.transports.Console()],
});

const safeLogger = createMaskoraWinston(logger, { maskora });

safeLogger.info('User login', {
  email: 'john@gmail.com',
  password: 'secret123',
});
```

See [docs/integrations/winston.md](./docs/integrations/winston.md) for full details.

## Node.js Console Integration (`maskora/console`)

```typescript
import { createMaskora } from 'maskora';
import { createMaskoraConsole } from 'maskora/console';

const maskora = createMaskora();
const safeConsole = createMaskoraConsole({ maskora });

safeConsole.log('User data:', {
  email: 'john@gmail.com',
  password: 'secret123',
});

safeConsole.error('Authentication failed:', {
  accessToken: 'secret-token',
});
```

See [docs/integrations/console.md](./docs/integrations/console.md) for full details.

## Custom Maskora Configuration with Logger Integrations

Pass any configured `createMaskora(...)` instance to any adapter:

```typescript
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'salary'],
  strategies: {
    password: { replacement: '[HIDDEN]' },
  },
  customPatterns: [{ name: 'emp', pattern: /EMP\d{5}/g, replacement: '[EMP]' }],
});

const safeLogger = createMaskoraPino(logger, { maskora });
```

## Supported Methods & Limitations

- **Pino (`createMaskoraPino`):** `trace`, `debug`, `info`, `warn`, `error`, `fatal`, optional `silent`, `child(bindings, options?)`, and `level`. Preserves `this` context and never mutates the underlying logger.
- **Winston (`createMaskoraWinston`):** `error`, `warn`, `info`, `http`, `verbose`, `debug`, `silly`, `log`, `child(defaultMeta)`, and `level`. Preserves `this` context and method chaining.
- **Console (`createMaskoraConsole`):** Opt-in wrapper supporting `log`, `info`, `warn`, `error`, `debug`, `trace`, and `dir`. Never modifies `globalThis.console`.
- **Security & Performance Considerations:** Arguments are masked synchronously via `mask()` / `maskText()` / `toSafeError()` before forwarding, without JSON-stringifying every argument or mutating caller inputs. If masking fails (e.g. hostile Proxy or throwing custom strategy), a sanitized `MaskoraError` is thrown without forwarding unmasked data or leaking secrets. Note that synchronous masking adds per-log CPU work proportional to payload size; keep `maxInputLength` and `maxDepth` bounded on high-throughput logging paths.

# Framework Integrations

## Why Framework Integrations Are Useful

HTTP frameworks receive sensitive data across request bodies, headers (`Authorization`, `Cookie`, `X-API-Key`), query parameters, and route parameters. Framework integrations attach a sanitized `request.maskora` object (`{ body, headers, query, params }`) automatically on incoming requests so route handlers, audit logs, and error reporters can inspect or log request metadata safely without mutating the original request needed for authentication or business logic.

> **Important:** Providing a sanitized `request.maskora` object does **not** automatically prevent application code from logging the original unmasked `req.body`, `req.headers`, `req.query`, or `req.params`. Developers must log `request.maskora` (or combine with a Maskora logger integration) to protect log output.

## Framework-Specific Installation Requirements

Express, Fastify, and NestJS are optional peer dependencies—none are required by core `maskora`:

- **Express (`maskora/express`):** requires `express` (`>=4.18.0`).
- **Fastify (`maskora/fastify`):** requires `fastify` (`>=4.0.0`).
- **NestJS (`maskora/nestjs`):** requires `@nestjs/common` (`>=10.0.0`), `@nestjs/core`, `reflect-metadata`, and `rxjs` (`>=7.0.0`).

## Express.js Integration (`maskora/express`)

```typescript
import express from 'express';
import { createMaskora } from 'maskora';
import { maskoraExpress } from 'maskora/express';

const app = express();
const maskora = createMaskora();

app.use(express.json());
app.use(maskoraExpress({ maskora }));

app.post('/login', (req, res) => {
  console.log(req.maskora?.body);
  res.json({ message: 'Login successful' });
});
```

- Masks `body`, `headers`, `query`, and `params` (with lazy route-param masking so app-level `app.use(maskoraExpress())` still masks route parameters populated downstream).
- Does **not** mutate `req.body`, `req.headers`, `req.query`, or `req.params` by default.
- Opt-in `replaceRequest: true` is disabled by default; see [docs/integrations/express.md](./docs/integrations/express.md).

## Fastify Integration (`maskora/fastify`)

```typescript
import Fastify from 'fastify';
import { createMaskora } from 'maskora';
import { maskoraFastify } from 'maskora/fastify';

const app = Fastify();
const maskora = createMaskora();

await app.register(maskoraFastify, { maskora });

app.post('/login', async (request) => {
  console.log(request.maskora?.body);
  return { message: 'Login successful' };
});
```

- Uses Fastify's `decorateRequest` and `preHandler` lifecycle hook and respects Fastify plugin encapsulation scopes.
- See [docs/integrations/fastify.md](./docs/integrations/fastify.md).

## NestJS Integration (`maskora/nestjs`)

```typescript
import { Controller, Get, Module, Req, UseInterceptors } from '@nestjs/common';
import { MaskoraInterceptor, MaskoraModule, type NestRequestLike } from 'maskora/nestjs';

@Module({
  imports: [MaskoraModule.forRoot()],
})
export class AppModule {}

@Controller('users')
@UseInterceptors(MaskoraInterceptor)
export class UserController {
  @Get()
  findUsers(@Req() req: NestRequestLike) {
    console.log(req.maskora?.headers);
    return { status: 'ok' };
  }
}
```

- Supports `MaskoraModule.forRoot()`, `MaskoraModule.forRootAsync()`, `MaskoraService`, `MASKORA_INSTANCE`, `MASKORA_OPTIONS`, and `MaskoraInterceptor`.
- **Response masking is disabled by default (`maskResponse: false`):** masking HTTP responses indiscriminately can break authentication endpoints that return tokens or session data. Enable `maskResponse: true` only when intentionally sanitizing response payloads.
- See [docs/integrations/nestjs.md](./docs/integrations/nestjs.md).

## Custom Configuration & Security / Performance Considerations

- Pass any `createMaskora({ sensitiveKeys, strategies, customPatterns, ... })` instance to `maskoraExpress({ maskora })`, `app.register(maskoraFastify, { maskora })`, or `MaskoraModule.forRoot({ maskora })`.
- Request parts are masked once per request without re-reading streams, without JSON-stringifying objects, and without retaining request references after the request ends.
- Invalid configuration options throw `MaskoraError` at setup time; runtime masking failures propagate a sanitized `MaskoraError` without leaking raw request secrets.

# Security

Maskora is built as a defensive masking layer with strict fail-closed and safe-traversal guarantees, while remaining transparent about what it does and does not protect.

- **What Maskora protects:** Built-in and custom `sensitiveKeys`, structural secrets (emails, contextual phones, 3-part JWT-like tokens, Luhn credit cards, recognizable API keys/PEM private keys, DB connection strings, HTTP headers, URLs, serialized JSON), and runtime safety against getter execution, prototype pollution, circular references, and bounded resource exhaustion.
- **What Maskora does not protect:** Calls bypassing Maskora APIs (unwrapped loggers, direct `console.log`, logging `req.body` instead of `req.maskora`), secrets already exposed prior to masking, unrecognized domain-specific secret formats without explicit rules, or arbitrary `Proxy` traps executing side effects on inspection.
- **Fail-closed behavior:** Built-in strategy failures fall back to `'[REDACTED]'`. Custom strategy or hostile object inspection failures default to `failureMode: 'throw'` (throwing a sanitized `MaskoraError` with zero raw secrets) or can be configured with `failureMode: 'redact'` (replacing failing fields with `'[REDACTED]'`), optionally reporting sanitized `MaskoraError` instances to `onError`.
- **Resource limits (`limits`):** Configurable `maxDepth` (`64`), `maxNodes` (`10_000`), `maxStringLength` (`100_000`), and `maxArrayLength` (`5_000`) guard against deep nesting, node-graph bombs, oversized strings, and giant sparse arrays (`arr[1e8]`), capping excess data to `'[REDACTED]'`.
- **Custom regex & custom strategy trust:** `customStrategies` receive a shallow frozen snapshot of object inputs so accidental mutations cannot affect caller data, and `customPatterns` run with isolated `RegExp` clones and `maxStringLength` bounds (and can be disabled via `detectors: { customPatterns: false }`). JavaScript's `RegExp` engine has no reliable per-match timeout—avoid pathological custom patterns and never accept patterns from untrusted input.
- **Safe logging & framework usage:** Always log through wrapped loggers (`maskora/pino`, `maskora/winston`, `maskora/console`) and read `req.maskora` instead of `req.body` / `req.headers`.
- **Security documentation & reporting:** See [SECURITY.md](./SECURITY.md), [docs/security/threat-model.md](./docs/security/threat-model.md), [docs/security/security-guidelines.md](./docs/security/security-guidelines.md), and [docs/security/vulnerability-reporting.md](./docs/security/vulnerability-reporting.md).

# Performance

Maskora is optimized for high-throughput Node.js workloads while keeping non-mutation, fail-closed guarantees, and all security limits active:

- **Closure-free iterative traversal:** Inline primitive masking, direct target assignment, lazy `WeakSet` cycle tracking, and fast plain-object checks avoid intermediate tuple/closure allocations.
- **Bounded key & pattern caching:** ASCII key normalization, built-in key matching (bounded FIFO cache `<= 1,024` short keys), per-instance rule caches (`WeakMap`), and per-pattern compiled `RegExp` clones preserve strict multi-instance isolation with zero caching of raw secret values.
- **Linear-time pre-checks:** API key, Luhn credit card, email, JWT, JSON, and URL detectors reject non-matching strings before regex/parsing work.
- **Integration fast paths:** Logger argument wrappers avoid array allocations on 0/1/2-argument calls, and Express app-level `req.params` masking executes lazily on access.
- **Reproducible benchmarks:** Run `npm run benchmark` (or `npm run benchmark -- --suite core`) and inspect methodology, before/after measurements, streaming evaluation, and limitations in [docs/performance/benchmarks.md](./docs/performance/benchmarks.md), [docs/performance/optimization-guide.md](./docs/performance/optimization-guide.md), and [docs/performance/performance-limitations.md](./docs/performance/performance-limitations.md).

## Performance & Security Limitations

- **Performance:** Built-in string, email, PEM, URL, and Luhn checks use linear-time scanning and fast pre-checks (e.g. `@`, `?`, `://`, `{...}`) to avoid unnecessary parsing or regex work. Large strings are bounded by `maxInputLength`.
- **Custom RegExp risks:** User-supplied `customPatterns` run directly via `RegExp.exec`; avoid nested quantifiers that can cause catastrophic backtracking (ReDoS). Maskora clones caller `RegExp` flags/sources internally so `lastIndex` is never mutated and skips zero-length matches.
- **False-positive limits:** Pattern-based detection is inherently best-effort. Generic context-free numbers and ordinary English phrases are intentionally ignored to reduce false positives, meaning non-standard secret formats require explicit `sensitiveKeys` or `customPatterns`.
- **Getter omission:** Getter properties on objects and `Error` instances (other than V8's verified native `Error.stack` getter) are never executed and are excluded from masked output.

## Development Setup

```bash
npm install
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

## License

[MIT](./LICENSE)
