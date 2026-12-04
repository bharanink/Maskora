---
title: NestJS Data Masking Module & Interceptor
description: Integrate Maskora into NestJS with MaskoraModule, MaskoraService DI, and MaskoraInterceptor for sanitized request logging.
---

# NestJS Integration (`maskora/nestjs`)

`maskora/nestjs` integrates Maskora into NestJS dependency injection and HTTP request pipelines via `MaskoraModule`, `MaskoraInterceptor`, `MaskoraService`, `MASKORA_INSTANCE`, and `MASKORA_OPTIONS`.

> **Important:** `MaskoraInterceptor` attaches sanitized request data to `req.maskora` without modifying `req.body` or outgoing controller responses by default (`replaceRequest: false`, `maskResponse: false`).

---

## 1. Installation Requirements

`@nestjs/common` (`>= 10.0.0`), `@nestjs/core`, `reflect-metadata`, and `rxjs` (`>= 7.0.0`) are optional peer dependencies:

```bash
npm install maskora @nestjs/common @nestjs/core reflect-metadata rxjs
```

---

## 2. Import Statement

```typescript
import { Controller, Get, Module, Post, Req, UseInterceptors } from '@nestjs/common';
import {
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
  type NestRequestLike,
} from 'maskora/nestjs';
```

---

## 3. Synchronous & Asynchronous Module Setup

### Synchronous (`MaskoraModule.forRoot`)

```typescript
@Module({
  imports: [
    MaskoraModule.forRoot({
      options: {
        sensitiveKeys: ['employeeId'],
        strategies: { password: { replacement: '[HIDDEN]' } },
      },
      // Optional settings (both default to false):
      replaceRequest: false,
      maskResponse: false,
      global: false,
    }),
  ],
})
export class AppModule {}
```

### Asynchronous (`MaskoraModule.forRootAsync`)

```typescript
MaskoraModule.forRootAsync({
  imports: [ConfigModule],
  inject: [ConfigService],
  useFactory: (config: ConfigService) => ({
    options: {
      sensitiveKeys: config.get<string[]>('MASKORA_KEYS') ?? [],
    },
    maskResponse: false,
  }),
  global: true,
});
```

---

## 4. Interceptor & `MaskoraService` Usage

```typescript
@Controller('users')
@UseInterceptors(MaskoraInterceptor)
export class UsersController {
  constructor(private readonly maskoraService: MaskoraService) {}

  @Post('login')
  login(@Req() req: NestRequestLike) {
    // Original req.body remains unmasked unless replaceRequest: true
    return {
      safeAuditPayload: req.maskora?.body,
      maskedManually: this.maskoraService.mask({ token: 'tok_sample_123' }),
    };
  }

  @Get('status')
  status() {
    // Response masking is disabled by default (`maskResponse: false`)
    return { ok: true };
  }
}
```

`MaskoraService` exposes `mask()`, `maskText()`, `isSensitiveKey()`, `getConfiguration()`, and `diagnostics()` backed by the module's configured instance.

---

## 5. Safe Request Properties & Opt-In Response Masking

- **Request masking (`req.maskora`):** Sanitizes HTTP `body`, `headers`, `query`, and `params`. Non-HTTP RPC/WebSocket execution contexts pass through cleanly without errors.
- **Opt-in `replaceRequest: true`:** Replaces `req.body`, `req.headers`, `req.query`, and `req.params` with masked copies before controller execution. Do not enable on routes needing raw credentials.
- **Opt-in `maskResponse: true`:** Disabled (`false`) by default so controllers returning legitimate tokens, emails, or client payloads are not altered unexpectedly. Only enable on dedicated audit/export endpoints or modules where response redaction is desired.

---

## 6. Custom Configuration, Error Handling & TypeScript

- Providing both an invalid `MaskoraModule` config option and invalid `MaskoraOptions` throws `MaskoraConfigurationError` / `MaskoraIntegrationError` at module bootstrap without exposing secret data.
- Runtime errors inside `MaskoraInterceptor` throw sanitized `MaskoraError` instances.
- Exports typed tokens `MASKORA_INSTANCE`, `MASKORA_OPTIONS`, `MaskoraNestModuleOptions`, `MaskoraNestAsyncOptions`, `NestRequestLike`, and `MaskedHttpRequest`.

---

## 7. Security Limitations & Troubleshooting

- **Module scope:** Set `global: true` in `MaskoraModule.forRoot({ ..., global: true })` (or import `MaskoraModule`) wherever `MaskoraInterceptor` or `MaskoraService` is injected.
- **Raw `req.body` logging:** Logging `req.body` instead of `req.maskora.body` bypasses Maskora unless `replaceRequest: true`.
- **Node 22 CommonJS warning:** Using `require('maskora/nestjs')` under Node 22 logs Node's `ExperimentalWarning` about requiring ESM (`@nestjs/common`), without breaking functionality.
