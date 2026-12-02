# Fastify Integration (`maskora/fastify`)

`maskoraFastify` is a Fastify plugin that decorates requests with `request.maskora` (`{ body, headers, query, params }`) during the `preHandler` hook without mutating original request properties by default.

## Installation

```bash
npm install maskora fastify
```

## Basic Usage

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
  request.log.info({ requestData: request.maskora?.body }, 'Login attempt');
  return { message: 'Login successful' };
});
```

## Encapsulation

`maskoraFastify` uses Fastify's `skip-override` symbol so registering it on `app` applies across routes on `app`, while registering it inside a scoped plugin encapsulates it strictly within that scope:

```typescript
await app.register(async (adminScope) => {
  await adminScope.register(maskoraFastify, { maskora });
  adminScope.post('/audit', async (request) => request.maskora);
});
```

## Opt-In Request Replacement

Set `replaceRequest: true` only when routes do not require unmasked request values:

```typescript
await app.register(maskoraFastify, { maskora, replaceRequest: true });
```

## Security & Limitations

- Does not modify Fastify's body parsers, JSON schema validation, or response serialization.
- Only protects data accessed through `request.maskora` unless `replaceRequest: true` is enabled.
- Errors during masking propagate a sanitized `MaskoraError` to Fastify's error handler without exposing raw request secrets.
