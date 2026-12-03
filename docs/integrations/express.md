---
title: Express Request Data Masking
description: Sanitize Express request bodies, headers, query strings, and route params on req.maskora without mutating original requests.
---

# Express.js Integration (`maskora/express`)

`maskoraExpress` is an Express middleware that attaches sanitized copies of request `body`, `headers`, `query`, and `params` to `req.maskora` without mutating the original Express request by default.

> **Important:** Registering `maskoraExpress` does **not** automatically redact direct accesses or logs of `req.body`, `req.headers`, `req.query`, or `req.params` unless `replaceRequest: true` is intentionally configured.

---

## 1. Installation Requirements

`express` (`>= 4.18.0`) is an optional peer dependency:

```bash
npm install maskora express
```

---

## 2. Import Statement

### ESM / TypeScript

```typescript
import express from 'express';
import { createMaskora } from 'maskora';
import { maskoraExpress } from 'maskora/express';
```

### CommonJS

```javascript
const express = require('express');
const { createMaskora } = require('maskora');
const { maskoraExpress } = require('maskora/express');
```

---

## 3. Middleware Registration & Request Masking

Register `maskoraExpress` **after** body-parsing middleware (`express.json()`, `express.urlencoded()`) so `req.body` is already parsed:

```typescript
import express from 'express';
import { createMaskora } from 'maskora';
import { maskoraExpress } from 'maskora/express';

const app = express();
const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'customerReference'],
});

app.use(express.json());
app.use(maskoraExpress({ maskora }));

app.post('/users/:tenantId/login', (req, res) => {
  // Original unmasked data remains intact for business/auth logic:
  const { email, password } = req.body;

  // Masked snapshot is safe to log:
  console.info('Safe login audit:', {
    body: req.maskora?.body,
    headers: req.maskora?.headers,
    query: req.maskora?.query,
    params: req.maskora?.params,
  });

  res.json({ ok: Boolean(email && password) });
});
```

Expected values on `req.maskora` when sending `{ email: 'arun@example.com', password: 'demo', employeeId: 'EMP-10234' }` with header `Authorization: Bearer eyJhbGciOi...`:

- `req.maskora.body` -> `{ email: 'a***@example.com', password: '********', employeeId: '[REDACTED]' }`
- `req.maskora.headers.authorization` -> `'[REDACTED]'`
- `req.maskora.params` -> Lazily masked on access so app-level `app.use(maskoraExpress())` covers Express route params populated later during route matching.

---

## 4. Safe vs Original Request Properties (`replaceRequest`)

| Setting                           | `req.body` / `req.headers`  | `req.maskora` | Best For                                            |
| --------------------------------- | --------------------------- | ------------- | --------------------------------------------------- |
| `replaceRequest: false` (default) | Unmodified (original)       | Masked copies | Auth/payment endpoints & general APIs               |
| `replaceRequest: true`            | Replaced with masked copies | Masked copies | Endpoints where handlers must never see raw secrets |

```typescript
// Opt-in replacement (use carefully):
app.use('/audit', maskoraExpress({ maskora, replaceRequest: true }));
```

> **Warning:** Never enable `replaceRequest: true` globally if login, webhook-signature verification, or payment routes need raw passwords, headers, or bodies.

---

## 5. Response Masking

`maskoraExpress` masks incoming request surfaces (`body`, `headers`, `query`, `params`). It does **not** alter outgoing Express `res.json()` / `res.send()` payloads; call `maskora.mask(responseDto)` explicitly before logging or returning sanitized audit objects if needed.

---

## 6. Custom Configuration & TypeScript Support

Importing `maskora/express` automatically augments Express `Request` with `maskora?: MaskedHttpRequest` in TypeScript (`@types/express` supported).

```typescript
app.use(
  maskoraExpress({
    maskora: createMaskora({
      failureMode: 'redact',
      limits: { maxDepth: 24, maxNodes: 2_000 },
    }),
  }),
);
```

---

## 7. Error Handling, Limitations & Troubleshooting

- **Error propagation:** If masking fails (e.g. a throwing `customStrategies` callback under `failureMode: 'throw'`), `maskoraExpress` invokes `next(err)` with a sanitized `MaskoraError` containing no raw secrets. Invalid options passed to `maskoraExpress(...)` throw `MaskoraIntegrationError` immediately.
- **`req.maskora.body` is `undefined`:** Ensure `app.use(express.json())` runs **before** `app.use(maskoraExpress(...))`. `maskoraExpress` never consumes HTTP request streams directly.
- **Why did raw `req.body` still log secrets?** Your logger logged `req.body` instead of `req.maskora.body`.
