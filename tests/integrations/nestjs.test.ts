import 'reflect-metadata';
import {
  Controller,
  Get,
  Inject,
  Logger,
  Module,
  Post,
  Req,
  UseInterceptors,
  type INestApplication,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { afterEach, describe, expect, it } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import {
  MASKORA_INSTANCE,
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
  type NestRequestLike,
} from '../../src/integrations/nestjs/index';

describe('NestJS integration (MaskoraModule & MaskoraInterceptor)', () => {
  const apps: INestApplication[] = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) {
        await app.close();
      }
    }
  });

  async function startNestApp(moduleCls: new () => unknown): Promise<string> {
    Logger.overrideLogger(false);
    const app = await NestFactory.create(moduleCls);
    await app.listen(0, '127.0.0.1');
    apps.push(app);
    return app.getUrl();
  }

  it('supports MaskoraModule.forRoot(), DI via MaskoraService, request masking, and response masking disabled by default', async () => {
    class UserController {
      constructor(private readonly maskoraService: MaskoraService) {}

      public login(req: NestRequestLike) {
        return {
          maskedReq: req.maskora,
          rawPasswordPreserved: (req.body as Record<string, unknown>).password === 'secret123',
          serviceCheck: this.maskoraService.mask({ token: 'abc' }),
        };
      }

      public findUsers() {
        return {
          email: 'john@gmail.com',
          password: 'secret123',
        };
      }
    }

    Inject(MaskoraService)(UserController, undefined, 0);
    Controller('users')(UserController);
    UseInterceptors(MaskoraInterceptor)(UserController);

    const loginDesc = Object.getOwnPropertyDescriptor(UserController.prototype, 'login');
    if (loginDesc) {
      Post('login')(UserController.prototype, 'login', loginDesc);
      Req()(UserController.prototype, 'login', 0);
    }

    const findDesc = Object.getOwnPropertyDescriptor(UserController.prototype, 'findUsers');
    if (findDesc) {
      Get()(UserController.prototype, 'findUsers', findDesc);
    }

    class AppModule {
      public readonly moduleName = 'AppModule';
    }
    Module({
      imports: [
        MaskoraModule.forRoot({
          options: { sensitiveKeys: ['employeeId'] },
        }),
      ],
      controllers: [UserController],
    })(AppModule);

    const baseUrl = await startNestApp(AppModule);

    const loginRes = await fetch(`${baseUrl}/users/login?access_token=qtok`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer sample-secret-value',
      },
      body: JSON.stringify({
        email: 'john@gmail.com',
        password: 'secret123',
        employeeId: 'EMP10234',
        nested: { tags: ['4111111111111111'] },
      }),
    });
    const loginData = (await loginRes.json()) as {
      maskedReq: {
        body: Record<string, unknown>;
        headers: Record<string, unknown>;
        query: Record<string, unknown>;
      };
      rawPasswordPreserved: boolean;
      serviceCheck: Record<string, unknown>;
    };

    expect(loginRes.status).toBe(201);
    expect(loginData.rawPasswordPreserved).toBe(true);
    expect(loginData.serviceCheck).toEqual({ token: '[REDACTED]' });
    expect(loginData.maskedReq.body).toEqual({
      email: 'j***@gmail.com',
      password: '********',
      employeeId: '[REDACTED]',
      nested: { tags: ['************1111'] },
    });
    expect(loginData.maskedReq.headers.authorization).toBe('[REDACTED]');
    expect(loginData.maskedReq.query).toEqual({ access_token: '[REDACTED]' });

    // Response masking is disabled by default so controller payloads are untouched
    const usersRes = await fetch(`${baseUrl}/users`);
    expect(await usersRes.json()).toEqual({
      email: 'john@gmail.com',
      password: 'secret123',
    });
  });

  it('supports MaskoraModule.forRootAsync() and explicit opt-in maskResponse: true', async () => {
    const CONFIG_TOKEN = Symbol('CONFIG_TOKEN');

    class ConfigModule {
      public readonly moduleName = 'ConfigModule';
    }
    Module({
      providers: [{ provide: CONFIG_TOKEN, useValue: { key: 'customerReference' } }],
      exports: [CONFIG_TOKEN],
    })(ConfigModule);

    class SafeResponseController {
      public getProfile() {
        return {
          email: 'john@gmail.com',
          password: 'secret123',
          customerReference: 'CUST-99',
          items: [{ accessToken: 'tok-123' }],
        };
      }
    }

    Controller('profile')(SafeResponseController);
    UseInterceptors(MaskoraInterceptor)(SafeResponseController);
    const desc = Object.getOwnPropertyDescriptor(SafeResponseController.prototype, 'getProfile');
    if (desc) {
      Get()(SafeResponseController.prototype, 'getProfile', desc);
    }

    class AsyncAppModule {
      public readonly moduleName = 'AsyncAppModule';
    }
    Module({
      imports: [
        MaskoraModule.forRootAsync({
          imports: [ConfigModule],
          inject: [CONFIG_TOKEN],
          useFactory: async (cfg: { key: string }) => {
            await Promise.resolve();
            return {
              maskora: createMaskora({ sensitiveKeys: [cfg.key] }),
              maskResponse: true,
            };
          },
        }),
      ],
      controllers: [SafeResponseController],
    })(AsyncAppModule);

    const baseUrl = await startNestApp(AsyncAppModule);
    const res = await fetch(`${baseUrl}/profile`);

    expect(await res.json()).toEqual({
      email: 'j***@gmail.com',
      password: '********',
      customerReference: '[REDACTED]',
      items: [{ accessToken: '[REDACTED]' }],
    });

    const app = apps[apps.length - 1];
    expect(app?.get(MASKORA_INSTANCE)).toBeDefined();
  });

  it('validates invalid NestJS options and fails safely when response masking throws', async () => {
    expect(() =>
      MaskoraModule.forRoot({ unknownFlag: true } as unknown as Record<string, unknown>),
    ).toThrow(MaskoraError);

    expect(() =>
      MaskoraModule.forRoot({
        maskora: createMaskora(),
        options: {},
      }),
    ).toThrow(MaskoraError);

    expect(() =>
      MaskoraModule.forRootAsync({
        useFactory: 'not-a-fn' as unknown as () => Record<string, unknown>,
      }),
    ).toThrow(MaskoraError);

    class ThrowingController {
      public trigger() {
        return { secret: 'NEST_RAW_SECRET' };
      }
    }
    Controller('throw')(ThrowingController);
    UseInterceptors(MaskoraInterceptor)(ThrowingController);
    const desc = Object.getOwnPropertyDescriptor(ThrowingController.prototype, 'trigger');
    if (desc) {
      Get()(ThrowingController.prototype, 'trigger', desc);
    }

    class ThrowingModule {
      public readonly moduleName = 'ThrowingModule';
    }
    Module({
      imports: [
        MaskoraModule.forRoot({
          maskResponse: true,
          maskora: createMaskora({
            customStrategies: {
              secret: () => {
                throw new Error('Leaked NEST_RAW_SECRET');
              },
            },
          }),
        }),
      ],
      controllers: [ThrowingController],
    })(ThrowingModule);

    const baseUrl = await startNestApp(ThrowingModule);
    const res = await fetch(`${baseUrl}/throw`);
    const bodyText = await res.text();

    expect(res.status).toBe(500);
    expect(bodyText).not.toContain('NEST_RAW_SECRET');
  });
});
