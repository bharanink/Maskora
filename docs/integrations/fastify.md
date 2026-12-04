---
title: Fastify Sensitive Data Masking
description: Decorate Fastify requests with masked body, headers, query, and params via maskora/fastify with plugin encapsulation support.
---

# Fastify Integration (`maskora/fastify`)

`maskoraFastify` is a Fastify plugin that registers a `preHandler` hook decorating incoming requests with `request.maskora` (`{ body, headers, query, params }`) without modifying original request fields by default.

> **Important:** Decorating `request.maskora` does **not** automatically mask direct logs of `request.body` or `request.headers` unless `replaceRequest: true` is explicitly configured.

---

## 1. Installation Requirements

`fastify` (`>= 4.0.0`) is an optional peer dependency:

```bash
npm install maskora fastify
```

---

## 2. Import Statement

### ESM / TypeScript

```typescript
import Fastify from 'fastify';
import { createMaskora } from 'maskora';
import { maskoraFastify } from 'maskora/fastify';
```

### CommonJS

```javascript
const Fastify = require('fastify');
const { createMaskora } = require('maskora');
const { maskoraFastify } = require('maskora/fastify');
```

---

## 3. Plugin Registration & Request Masking

```typescript
import Fastify from 'fastify';
import { createMaskora } from 'maskora';
import { maskoraFastify } from 'maskora/fastify';

const app = Fastify();
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'transactionPin'],
});

await app.register(maskoraFastify, { maskora });

app.post('/login', async (request) => {
  // Safe masked snapshot:
  request.log.info(
    {
      body: request.maskora?.body,
      headers: request.maskora?.headers,
    },
    'Login attempt',
  );

  // Original request.body remains unmasked for authentication
  return { ok: true };
});
```

Expected `request.maskora` properties:

- `request.maskora.body`
- `request.maskora.headers`
- `request.maskora.query`
- `request.maskora.params`

---

## 4. Plugin Encapsulation

`maskoraFastify` includes Fastify's `skip-override` symbol so registering it at the root instance applies globally across your Fastify app, while registering inside an isolated plugin scope limits decoration cleanly or lets you supply per-scope configurations:

```typescript
await app.register(async (adminScope) => {
  await adminScope.register(maskoraFastify, { maskora });
  adminScope.post('/audit', async (request) => request.maskora);
});
```

If `maskoraFastify` is registered in a parent/sibling context where `request.maskora` is already decorated, it avoids duplicate `decorateRequest` errors cleanly.

---

## 5. Opt-In Request Replacement (`replaceRequest`)

Default is `replaceRequest: false` (original request preserved):

```typescript
await app.register(maskoraFastify, { maskora, replaceRequest: true });
```

> **Warning:** Only enable `replaceRequest: true` for scopes where handlers and validators never need raw passwords, signatures, or credentials.

---

## 6. Response Masking

`maskoraFastify` sanitizes request inputs only. It does not wrap Fastify response serialization or schemas; use `maskora.mask(replyPayload)` explicitly if returning or logging redacted audit DTOs.

---

## 7. TypeScript Support, Error Handling & Limitations

- **TypeScript:** Importing `maskora/fastify` augments `FastifyRequest` with `maskora?: MaskedHttpRequest`.
- **Error handling:** Invalid plugin options throw `MaskoraIntegrationError` on registration. Runtime masking failures propagate a sanitized `MaskoraError` to Fastify's error pipeline without leaking raw request fields.
- **Fastify `preHandler` timing:** `maskoraFastify` runs in `preHandler`, meaning schema validation and body parsing complete first. Schema validation failure logs from before `preHandler` are not touched by `maskoraFastify`.
