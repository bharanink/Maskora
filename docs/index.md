---
layout: home
title: Maskora — Node.js Sensitive Data Masking and Redaction
titleTemplate: false
description: Protect sensitive data in Node.js and TypeScript logs with Maskora. Zero-dependency sensitive data masking for passwords, API keys, PII, emails, cards, Pino, Winston, Express, Fastify, and NestJS.

hero:
  name: Maskora
  text: Node.js Sensitive Data Masking & Redaction
  tagline: Protect Sensitive Data. Simplify Development. Detect and mask secrets in JavaScript objects, strings, HTTP requests, and logs without mutating your original data.
  image:
    src: /logo.svg
    alt: Maskora shield emblem logo representing sensitive data masking and redaction
  actions:
    - theme: brand
      text: Get Started
      link: /getting-started
    - theme: alt
      text: API Reference
      link: /api-reference
    - theme: alt
      text: GitHub
      link: https://github.com/bharanink/Maskora
    - theme: alt
      text: Buy Me a Coffee
      link: https://buymeacoffee.com/bharanink

features:
  - title: Zero Runtime Dependencies
    details: Built in strict TypeScript targeting Node.js >= 18 with dual ESM/CJS exports and zero mandatory runtime packages.
  - title: Non-Mutating & Fail-Closed
    details: Returns sanitized copies without altering inputs, skips object getters, blocks prototype pollution, and fails closed to [REDACTED].
  - title: Key & Structural Detection
    details: Normalizes camelCase, snake_case, and HTTP headers while detecting emails, Luhn-validated cards, JWT shapes, API keys, and DB URIs.
  - title: Logger & HTTP Adapters
    details: Optional subpaths for Pino, Winston, Node Console, Express, Fastify, and NestJS with explicit opt-in security boundaries.
---

<div class="mk-home-content vp-doc">

## Why Developers Need Sensitive Data Masking

Application logs, error reporters, and request tracers frequently capture `req.body`, `headers`, `Error` instances, or serialized payloads. Without sanitization, passwords, `Authorization` headers, cookies, API keys, JWT-shaped tokens, emails, phone numbers, payment cards, and database credentials can accidentally leak into log files and monitoring dashboards.

**Maskora** provides an immutable, zero-dependency JavaScript and TypeScript layer that cleans structured objects, nested arrays, strings, URLs, and errors before they leave your application. Source code and issue tracking live on [GitHub](https://github.com/bharanink/Maskora).

## What Maskora Does & How It Works

When you call `mask(data)` or `maskora.mask(data)`, Maskora walks containers iteratively (avoiding deep recursion limits), resolves custom strategies, `sensitiveKeys`, built-in key rules, and structural value detectors, and returns a newly sanitized structure while leaving the original input untouched.

### Before and After Masking Example

```javascript
import { mask } from 'maskora';

const originalPayload = {
  userId: 'usr_101',
  email: 'arun@example.com',
  password: 'example-only-password',
  accessToken: 'tok_sample_123',
  apiKey: 'sk_example_1234567890',
  hasPassword: true,
};

const safePayload = mask(originalPayload);
```

Expected masked output (original `originalPayload` stays intact):

```json
{
  "userId": "usr_101",
  "email": "a***@example.com",
  "password": "********",
  "accessToken": "[REDACTED]",
  "apiKey": "[REDACTED]",
  "hasPassword": true
}
```

## Installation

Requires **Node.js >= 18.0.0**:

```bash
npm install maskora
```

Install only the optional peer packages used by your project (`pino`, `winston`, `express`, `fastify`, or `@nestjs/common` + `@nestjs/core` + `reflect-metadata` + `rxjs`). Read [Installation & Subpath Exports](./installation.md) for subpath details and CommonJS/ESM setup.

## Quick Start in JavaScript and TypeScript

::: code-group

```javascript [JavaScript (ESM / CommonJS)]
import { mask, maskText } from 'maskora';
// CommonJS: const { mask, maskText } = require('maskora');

const safeOrder = mask({
  orderId: 'ORD-502',
  customer: {
    email: 'buyer@example.com',
    phone: '+1-555-123-4567',
  },
  databaseUri: 'postgres://appUser:samplePass@db.local:5432/orders',
});

console.log(safeOrder);
// email -> "b***@example.com", phone -> "*******4567", DB password -> "[REDACTED]"

const safeLine = maskText('Auth failed for john@example.com with password mySecret123');
// "Auth failed for j***@example.com with password [REDACTED]"
```

```typescript [TypeScript]
import { createMaskora, mask, type MaskedError, type MaskoraOptions } from 'maskora';

const options: MaskoraOptions = {
  sensitiveKeys: ['employeeId', 'transactionPin'],
  strategies: {
    email: { visibleLocalCharacters: 2 },
    password: { replacement: '[HIDDEN]' },
  },
};

const appMaskora = createMaskora(options);

const safeUser = appMaskora.mask({
  email: 'arun@example.com',
  password: 'example-only-password',
  employeeId: 'EMP-10234',
});
// { email: 'ar***@example.com', password: '[HIDDEN]', employeeId: '[REDACTED]' }

const safeError: MaskedError = mask(new Error('Failed for john@example.com'));
```

:::

## Supported Logger & Framework Integrations

- **Loggers:**
  - [Pino (`maskora/pino`)](./integrations/pino.md) — `createMaskoraPino(logger, { maskora? })` masks objects, log arguments, `Error` instances, and `child()` bindings.
  - [Winston (`maskora/winston`)](./integrations/winston.md) — `createMaskoraWinston(logger, { maskora? })` masks leveled calls, splat arguments, metadata, and child loggers.
  - [Node.js Console (`maskora/console`)](./integrations/console.md) — Opt-in `createMaskoraConsole({ maskora?, target? })` without patching `globalThis.console`.
- **HTTP Frameworks:**
  - [Express (`maskora/express`)](./integrations/express.md) — `maskoraExpress()` attaches sanitized `req.maskora` (`body`, `headers`, `query`, lazy `params`).
  - [Fastify (`maskora/fastify`)](./integrations/fastify.md) — `maskoraFastify` decorates `request.maskora` during `preHandler` with encapsulation support.
  - [NestJS (`maskora/nestjs`)](./integrations/nestjs.md) — `MaskoraModule`, `MaskoraInterceptor`, and `MaskoraService` (`maskResponse: false` default).

## Custom Detection and Masking

Tailor Maskora to domain-specific fields and token formats via `createMaskora(options)`:

- **`sensitiveKeys`:** Add internal field names, HTTP headers, or URL query parameters (`employeeId`, `salary`, `X-Internal-Secret`).
- **`strategies`:** Customize `visibleLocalCharacters`, `visibleLastDigits`, `maskingCharacter`, or replacement text per category.
- **`customStrategies`:** Provide validated field-level callbacks receiving frozen object snapshots.
- **`customPatterns`:** Apply instance-isolated `RegExp` rules with `lastIndex` safety across strings and free text.

Explore [Configuration](./configuration.md), [Detection](./detection.md), and [Masking Strategies](./masking-strategies.md).

## Security Limitations & Best Practices

Maskora provides defense-in-depth, not automatic global protection:

- Wrapped loggers and HTTP middlewares only protect data routed through `safeLogger` or `req.maskora` (unless `replaceRequest: true` is intentionally configured).
- Structural JWT detection inspects 3-part base64url structure and does **not** verify cryptographic signatures.
- Unrecognized random strings without matching `sensitiveKeys` or `customPatterns` are not detected automatically.
- Traversal, regex matching, and string scanning enforce configurable `limits` (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`) to protect against event-loop exhaustion.

Review the [Security & Threat Model](./security.md) and [Performance Guide](./performance.md) before deploying to production.

## Explore the Documentation

- [Getting Started Guide](./getting-started.md) — Step-by-step introduction for JavaScript and TypeScript
- [Installation & Subpath Exports](./installation.md) — Module formats, peer dependencies, and compatibility
- [API Reference](./api-reference.md) — Complete API signatures, options, constants, and `MaskoraError` classes
- [FAQ](./faq.md) & [Troubleshooting](./troubleshooting.md) — Quick answers and runtime diagnostics
- [Runnable Examples](./examples.md) — Locally verified JavaScript and TypeScript examples

## Support Maskora

<div class="mk-support-card">
  <p class="mk-support-card__copy"><strong>Maskora is open source and MIT-licensed.</strong> If it helps keep secrets and PII out of your Node.js logs, consider supporting ongoing development.</p>
  <a class="mk-coffee-btn" href="https://buymeacoffee.com/bharanink" target="_blank" rel="noopener noreferrer">☕ Buy Me a Coffee</a>
</div>

</div>
