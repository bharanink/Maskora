# Express.js Integration (`maskora/express`)

`maskoraExpress` is an Express middleware that attaches sanitized copies of `body`, `headers`, `query`, and `params` to `req.maskora` without mutating the original request by default.

## Installation

```bash
npm install maskora express
```

## Basic Usage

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

app.post('/login', (req, res) => {
  // Original credentials remain available for authentication:
  const { email, password } = req.body;

  // Masked copy is safe to log:
  console.log('Login request:', req.maskora?.body, req.maskora?.headers);

  res.json({ message: 'Login processed', hasEmail: Boolean(email && password) });
});
```

## What Is Masked

- `req.maskora.body` — Request body (objects, arrays, strings, or JSON strings)
- `req.maskora.headers` — HTTP headers (`Authorization`, `Cookie`, `X-API-Key`, etc.)
- `req.maskora.query` — Query string parameters
- `req.maskora.params` — Route parameters (resolved lazily when accessed so app-level `app.use(maskoraExpress())` masks route params populated during route matching)

## Opt-In Request Replacement

By default, `replaceRequest` is `false` so original request objects are never modified. You can explicitly opt in when downstream handlers do not need raw credentials:

```typescript
app.use(maskoraExpress({ maskora, replaceRequest: true }));
```

> **Warning:** Never enable `replaceRequest: true` on authentication or payment routes that require the original unmasked values.

## Security & Limitations

- Register `maskoraExpress` **after** body-parsing middleware (`express.json()`, `express.urlencoded()`) so `req.body` is populated when masking runs. `maskoraExpress` never reads the request stream itself.
- Masking `req.maskora` does **not** automatically protect code that logs `req.body`, `req.headers`, `req.query`, or `req.params` directly.
- If masking fails (for example, on a throwing `Proxy` or throwing custom strategy), `next(MaskoraError)` is invoked with a sanitized error containing no raw secrets.
