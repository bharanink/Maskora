import type { Request as ExpressRequest } from 'express';
import type { FastifyRequest } from 'fastify';
import pino from 'pino';
import { describe, expect, expectTypeOf, it } from 'vitest';
import winston from 'winston';
import {
  MaskoraConfigurationError,
  MaskoraIntegrationError,
  MaskoraMaskingError,
  createMaskora,
  isSafeCustomPattern,
  mask,
  maskText,
  type CustomMaskingStrategy,
  type CustomPattern,
  type DetectorSettings,
  type MaskedError,
  type MaskoraDiagnostics,
  type MaskoraError,
  type MaskoraInstance,
  type MaskoraOptions,
  type MaskoraPublicConfiguration,
  type ResourceLimits,
  type StrategySettings,
} from '../../src/index';
import {
  createMaskoraConsole,
  createSafeConsole,
  type MaskoraConsoleOptions,
  type SafeConsole,
  type SafeConsoleOptions,
} from '../../src/integrations/console/index';
import {
  maskoraExpress,
  type ExpressMiddleware,
  type MaskedHttpRequest,
  type MaskoraExpressOptions,
} from '../../src/integrations/express/index';
import {
  maskoraFastify,
  type MaskoraFastifyOptions,
  type MaskoraFastifyPlugin,
} from '../../src/integrations/fastify/index';
import {
  MaskoraInterceptor,
  MaskoraModule,
  MaskoraService,
  type MaskoraNestModuleOptions,
} from '../../src/integrations/nestjs/index';
import {
  createMaskoraPino,
  createMaskoraPinoOptions,
  type MaskoraPinoLoggerOptions,
  type MaskoraPinoOptions,
} from '../../src/integrations/pino/index';
import {
  createMaskoraWinston,
  createMaskoraWinstonFormat,
  type MaskoraWinstonFormat,
  type MaskoraWinstonOptions,
} from '../../src/integrations/winston/index';

describe('TypeScript Public API & Compile-Time Contract Checks', () => {
  it('infers public functions, instance methods, configuration types, and integrations accurately', () => {
    const limits: ResourceLimits = { maxDepth: 32, maxNodes: 5_000 };
    const detectors: DetectorSettings = {
      email: true,
      jwt: true,
      ip: true,
      ipv4: true,
      ipv6: false,
    };
    const strategies: StrategySettings = {
      password: { replacement: '[HIDDEN]' },
      email: { visibleLocalCharacters: 2 },
      ip: { replacement: '[IP]' },
    };
    const pattern: CustomPattern = { name: 'emp', pattern: /EMP-\d+/g, replacement: '[EMP]' };
    const customStrategy: CustomMaskingStrategy = (val) =>
      typeof val === 'string' ? '***' : '[X]';

    const options: MaskoraOptions = {
      sensitiveKeys: ['employeeId'],
      limits,
      detectors,
      strategies,
      customPatterns: [pattern],
      rejectUnsafeCustomPatterns: true,
      customStrategies: { badge: customStrategy },
      failureMode: 'redact',
    };

    expectTypeOf(isSafeCustomPattern).toEqualTypeOf<(pattern: RegExp) => boolean>();

    const instance = createMaskora(options);
    expectTypeOf(instance).toEqualTypeOf<MaskoraInstance>();
    expectTypeOf(instance.diagnostics()).toEqualTypeOf<MaskoraDiagnostics>();
    expectTypeOf(instance.getConfiguration()).toEqualTypeOf<MaskoraPublicConfiguration>();
    expectTypeOf(instance.isSensitiveKey('password')).toEqualTypeOf<boolean>();

    interface SampleRecord {
      id: number;
      password: string;
    }
    const maskedObj = mask<SampleRecord>({ id: 1, password: 'pw' });
    expectTypeOf(maskedObj).toEqualTypeOf<SampleRecord>();
    expectTypeOf(mask(new Error('err'))).toEqualTypeOf<MaskedError>();
    expectTypeOf(maskText('hello')).toEqualTypeOf<string>();

    expectTypeOf(MaskoraConfigurationError).toExtend<typeof MaskoraError>();
    expectTypeOf(MaskoraMaskingError).toExtend<typeof MaskoraError>();
    expectTypeOf(MaskoraIntegrationError).toExtend<typeof MaskoraError>();

    expectTypeOf<MaskoraPinoOptions['maskora']>().toEqualTypeOf<MaskoraInstance | undefined>();
    expectTypeOf<MaskoraWinstonOptions['maskora']>().toEqualTypeOf<MaskoraInstance | undefined>();
    expectTypeOf<MaskoraConsoleOptions['maskora']>().toEqualTypeOf<MaskoraInstance | undefined>();
    expectTypeOf<MaskoraExpressOptions['replaceRequest']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<MaskoraFastifyOptions['replaceRequest']>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<MaskoraNestModuleOptions['maskResponse']>().toEqualTypeOf<boolean | undefined>();

    expectTypeOf(createMaskoraPino).toBeFunction();
    expectTypeOf(createMaskoraPinoOptions).toBeFunction();
    expectTypeOf(createMaskoraWinston).toBeFunction();
    expectTypeOf(createMaskoraWinstonFormat).toBeFunction();
    expectTypeOf(createMaskoraConsole).toBeFunction();
    expectTypeOf(createSafeConsole).toBeFunction();

    const pinoOpts: MaskoraPinoLoggerOptions = createMaskoraPinoOptions({
      sensitiveKeys: ['employeeId'],
    });
    const nativePinoLogger = pino(pinoOpts);
    expectTypeOf(nativePinoLogger.info).toBeFunction();

    const winstonFmt: MaskoraWinstonFormat = createMaskoraWinstonFormat({
      sensitiveKeys: ['employeeId'],
    });
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    const combinedFormat = winston.format.combine(winstonFmt, winston.format.json());
    expectTypeOf(combinedFormat).toBeObject();

    const safeConsole: SafeConsole = createSafeConsole({
      replacement: '[MASKED]',
    } satisfies SafeConsoleOptions);
    expectTypeOf(safeConsole.log).toBeFunction();
    expectTypeOf(maskoraExpress()).toEqualTypeOf<ExpressMiddleware>();
    expectTypeOf(maskoraFastify).toEqualTypeOf<MaskoraFastifyPlugin>();
    expectTypeOf<ExpressRequest['maskora']>().toEqualTypeOf<MaskedHttpRequest | undefined>();
    expectTypeOf<FastifyRequest['maskora']>().toEqualTypeOf<MaskedHttpRequest | undefined>();
    expectTypeOf(MaskoraModule).toBeObject();
    expectTypeOf(MaskoraInterceptor).toBeConstructibleWith();
    expectTypeOf(MaskoraService).toBeConstructibleWith();

    expect(instance.isSensitiveKey('password')).toBe(true);
  });

  it('enforces compile-time errors on invalid configurations via @ts-expect-error', () => {
    const _badFailureMode: MaskoraOptions = {
      // @ts-expect-error Invalid failureMode literal
      failureMode: 'ignore',
    };

    const _badDetectorValue: MaskoraOptions = {
      // @ts-expect-error detectors.email expects boolean
      detectors: { email: 'true' },
    };

    const _badRejectUnsafe: MaskoraOptions = {
      // @ts-expect-error rejectUnsafeCustomPatterns expects boolean
      rejectUnsafeCustomPatterns: 'true',
    };

    const _badLimitType: MaskoraOptions = {
      // @ts-expect-error limits.maxDepth expects number
      limits: { maxDepth: '64' },
    };

    const _badPatternType: CustomPattern = {
      name: 'bad',
      // @ts-expect-error pattern expects RegExp
      pattern: 'secret',
    };

    expect(_badFailureMode).toBeDefined();
    expect(_badDetectorValue).toBeDefined();
    expect(_badRejectUnsafe).toBeDefined();
    expect(_badLimitType).toBeDefined();
    expect(_badPatternType).toBeDefined();
  });
});
