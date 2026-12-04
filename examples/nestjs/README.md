# NestJS Integration Example (`maskora/nestjs`)

NestJS modules, controllers, and interceptors rely on TypeScript decorators/metadata (`reflect-metadata`, `@nestjs/common`, `@nestjs/core`, `rxjs`).

## Installation

```bash
npm install maskora @nestjs/common @nestjs/core reflect-metadata rxjs
```

## Runnable TypeScript Example

See the verified end-to-end NestJS HTTP application example in:

- [`../frameworks/nestjs-example.ts`](../frameworks/nestjs-example.ts)

Run it directly via:

```bash
npm run build
npm run examples:check
```

## Typical NestJS Controller & Module Pattern

```typescript
import { Controller, Module, Post, Req, UseInterceptors } from '@nestjs/common';
import {
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
  type NestRequestLike,
} from 'maskora/nestjs';

@Module({
  imports: [
    MaskoraModule.forRoot({
      options: { sensitiveKeys: ['employeeId'] },
      maskResponse: false,
    }),
  ],
})
export class AppModule {}

@Controller('users')
@UseInterceptors(MaskoraInterceptor)
export class UsersController {
  constructor(private readonly maskoraService: MaskoraService) {}

  @Post('login')
  login(@Req() req: NestRequestLike) {
    return {
      safeRequest: req.maskora?.body,
      directCheck: this.maskoraService.mask({ token: 'tok_sample_123' }),
    };
  }
}
```

See [docs/integrations/nestjs.md](../../docs/integrations/nestjs.md) for `forRootAsync`, `replaceRequest`, and opt-in `maskResponse` guidance.
