/**
 * NestJS module and interceptor integration using `MaskoraModule` and `MaskoraInterceptor`.
 *
 * Package installation (once published):
 *   npm install maskora @nestjs/common @nestjs/core reflect-metadata rxjs
 *   // import { MaskoraModule, MaskoraInterceptor } from 'maskora/nestjs';
 */

import 'reflect-metadata';
import { Controller, Inject, Logger, Module, Post, Req, UseInterceptors } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
  type NestRequestLike,
} from '../../src/integrations/nestjs/index';

class UsersController {
  constructor(private readonly maskoraService: MaskoraService) {}

  public login(req: NestRequestLike) {
    return {
      maskedRequestBody: req.maskora?.body,
      directServiceCheck: this.maskoraService.mask({ token: 'sample-token' }),
    };
  }
}

Inject(MaskoraService)(UsersController, undefined, 0);
Controller('users')(UsersController);
UseInterceptors(MaskoraInterceptor)(UsersController);

const loginDescriptor = Object.getOwnPropertyDescriptor(UsersController.prototype, 'login');
if (loginDescriptor) {
  Post('login')(UsersController.prototype, 'login', loginDescriptor);
  Req()(UsersController.prototype, 'login', 0);
}

class AppModule {
  public readonly moduleName = 'AppModule';
}
Module({
  imports: [MaskoraModule.forRoot({ options: { sensitiveKeys: ['employeeId'] } })],
  controllers: [UsersController],
})(AppModule);

async function main(): Promise<void> {
  Logger.overrideLogger(false);
  const app = await NestFactory.create(AppModule);
  await app.listen(0, '127.0.0.1');

  try {
    const baseUrl = await app.getUrl();
    const res = await fetch(`${baseUrl}/users/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: 'john@example.com',
        password: 'sample-password',
        employeeId: 'EMP-10234',
      }),
    });

    console.info('NestJS response:', await res.json());
  } finally {
    await app.close();
  }
}

await main();
