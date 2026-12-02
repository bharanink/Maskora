# NestJS Integration (`maskora/nestjs`)

`maskora/nestjs` provides `MaskoraModule` (`forRoot` and `forRootAsync`), `MaskoraService`, `MaskoraInterceptor`, `MASKORA_INSTANCE`, and `MASKORA_OPTIONS`.

## Installation

```bash
npm install maskora @nestjs/common @nestjs/core reflect-metadata rxjs
```

## Basic Usage

```typescript
import { Controller, Get, Module, Post, Req, UseInterceptors } from '@nestjs/common';
import {
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
  type NestRequestLike,
} from 'maskora/nestjs';

@Module({
  imports: [
    MaskoraModule.forRoot({
      options: {
        sensitiveKeys: ['employeeId'],
      },
    }),
  ],
})
export class AppModule {}

@Controller('users')
@UseInterceptors(MaskoraInterceptor)
export class UserController {
  constructor(private readonly maskoraService: MaskoraService) {}

  @Post('login')
  login(@Req() req: NestRequestLike) {
    const safeRequest = req.maskora;
    return {
      maskedBody: safeRequest?.body,
      customMasked: this.maskoraService.mask({ token: 'secret' }),
    };
  }

  @Get()
  findUsers() {
    // Response masking is disabled by default (`maskResponse: false`)
    return { status: 'ok' };
  }
}
```

## Async Module Configuration (`forRootAsync`)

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
});
```

## Response Masking (Opt-In Only)

`maskResponse` is **`false` by default**. Enabling `maskResponse: true` globally can break endpoints that legitimately return tokens or user fields. Only enable `maskResponse: true` on modules/controllers whose responses are intended for redacted output:

```typescript
MaskoraModule.forRoot({
  maskResponse: true,
});
```

## Security & Limitations

- Attaching `req.maskora` does not stop handlers or external loggers from reading or logging `req.body` directly.
- `MaskoraModule` exports `MaskoraService`, `MaskoraInterceptor`, `MASKORA_INSTANCE`, and `MASKORA_OPTIONS`; set `global: true` if needed across feature modules.
- Invalid configuration options throw `MaskoraError`, and runtime masking errors never include raw secrets.
