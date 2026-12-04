---
title: TypeScript Guide
description: Use Maskora with strict TypeScript, generics, MaskedError, and typed Express and Fastify request augmentations.
---

# TypeScript Support

Maskora is written in strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `verbatimModuleSyntax: true`) and ships complete `.d.ts` (ESM) and `.d.cts` (CJS) declaration files for every entry point.

## 1. Typed Configuration

```typescript
import { createMaskora, type MaskoraOptions } from 'maskora';

const options: MaskoraOptions = {
  sensitiveKeys: ['employeeId', 'salary'],
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
  },
  strategies: {
    password: { replacement: '[HIDDEN]' },
    email: { visibleLocalCharacters: 2 },
  },
  customPatterns: [{ name: 'emp', pattern: /\bEMP-\d{5}\b/g, replacement: '[EMP]' }],
  customStrategies: {
    salary: (value) => (typeof value === 'number' ? '***' : '[REDACTED]'),
  },
};

const maskora = createMaskora(options);
```

## 2. Generics & Overload Inference

- `maskora.mask<T>(data: T): T` preserves structural types for objects, arrays, `Map`, `Set`, `URL`, `Headers`, and primitives.
- `maskora.mask(error: Error): MaskedError` returns a typed `MaskedError` plain object (`{ name, message, cause?, stack?, ... }`).

```typescript
import { mask, type MaskedError } from 'maskora';

interface UserDto {
  id: number;
  email: string;
  password: string;
}

const safeUser: UserDto = mask<UserDto>({
  id: 1,
  email: 'john@example.com',
  password: 'sample-password',
});

const safeError: MaskedError = mask(new Error('Failed for john@example.com'));
```

## 3. Typed Integration Subpaths

- `maskora/express` augments `Express.Request` with `maskora?: MaskedHttpRequest`.
- `maskora/fastify` augments `FastifyRequest` with `maskora?: MaskedHttpRequest`.
- `maskora/nestjs` exports `MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`, `MaskoraNestModuleOptions`, `MaskoraNestAsyncOptions`, and `NestRequestLike`.
- `maskora/pino`, `maskora/winston`, and `maskora/console` export typed wrapper interfaces (`MaskoraPinoLogger`, `MaskoraWinstonLogger`, `MaskoraConsole`).

> **Note:** Compile-time TypeScript checks improve autocomplete and catch invalid options early, while runtime validation in `createMaskora()` enforces security invariants even when called from untyped JavaScript or dynamic JSON inputs.
