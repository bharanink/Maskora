import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  MaskoraConfigurationError,
  MaskoraError,
  MaskoraIntegrationError,
  MaskoraMaskingError,
  PACKAGE_METADATA,
  createMaskContext,
  createMaskora,
  mask,
  maskText,
  type MaskoraDiagnostics,
  type MaskoraInstance,
  type MaskoraOptions,
  type MaskoraPublicConfiguration,
  type MaskedError,
} from '../../src/index';
import { createMaskoraConsole } from '../../src/integrations/console/index';
import { createMaskoraPino } from '../../src/integrations/pino/index';

describe('DX: Public API ergonomics, types, errors, and diagnostics', () => {
  it('supports all Section 4 configuration patterns cleanly with TypeScript inference', () => {
    const defaultInstance = createMaskora();
    expect(defaultInstance.mask({ password: 'secret', ok: 1 })).toEqual({
      password: '********',
      ok: 1,
    });

    const keysInstance = createMaskora({
      sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin'],
    });
    expect(keysInstance.isSensitiveKey('employeeId')).toBe(true);
    expect(keysInstance.isSensitiveKey('transaction_pin')).toBe(true);
    expect(keysInstance.isSensitiveKey('department')).toBe(false);

    const strategyInstance = createMaskora({
      strategies: {
        password: { replacement: '[HIDDEN]' },
        token: { replacement: '[TOKEN REDACTED]' },
      },
    });
    expect(strategyInstance.mask({ password: 'demo', accessToken: 'tok' })).toEqual({
      password: '[HIDDEN]',
      accessToken: '[TOKEN REDACTED]',
    });

    const detectorOptions: MaskoraOptions = {
      detectors: {
        email: true,
        phone: true,
        jwt: true,
        creditCard: true,
      },
    };
    const detectorInstance = createMaskora(detectorOptions);
    expect(detectorInstance.mask({ note: 'Email john@example.com' })).toEqual({
      note: 'Email j***@example.com',
    });

    const combined = createMaskora({
      sensitiveKeys: ['employeeId'],
      failureMode: 'redact',
      limits: { maxDepth: 24, maxNodes: 2_000 },
      strategies: { password: { replacement: '[HIDDEN]' } },
      customPatterns: [{ name: 'emp', pattern: /EMP-\d{5}/g, replacement: '[EMP]' }],
    });
    expect(
      combined.mask({ employeeId: 'EMP-10234', password: 'demo', text: 'ID EMP-10234' }),
    ).toEqual({
      employeeId: '[REDACTED]',
      password: '[HIDDEN]',
      text: 'ID [EMP]',
    });

    expectTypeOf(combined).toEqualTypeOf<MaskoraInstance>();
    expectTypeOf(combined.diagnostics()).toEqualTypeOf<MaskoraDiagnostics>();
    expectTypeOf(combined.getConfiguration()).toEqualTypeOf<MaskoraPublicConfiguration>();
    expectTypeOf(combined.mask(new Error('boom'))).toEqualTypeOf<MaskedError>();
  });

  it('provides read-only diagnostics() and getConfiguration() with zero secret or regex leakage', () => {
    const secretKeyName = 'superSecretInternalKey';
    const patternBody = 'TOP_SECRET_REGEX_TOKEN_XYZ';
    const strategyMarker = 'CUSTOM_STRATEGY_MARKER';

    const instance = createMaskora({
      sensitiveKeys: [secretKeyName],
      detectors: { jsonString: false },
      limits: { maxDepth: 20, maxNodes: 3_000, maxStringLength: 10_000, maxArrayLength: 500 },
      failureMode: 'redact',
      onError: () => undefined,
      customPatterns: [{ name: 'secretPat', pattern: new RegExp(patternBody, 'g') }],
      customStrategies: { [secretKeyName]: () => strategyMarker },
    });

    const diag = instance.diagnostics();
    const config = instance.getConfiguration();

    expect(Object.isFrozen(diag)).toBe(true);
    expect(Object.isFrozen(diag.activeDetectors)).toBe(true);
    expect(Object.isFrozen(diag.limits)).toBe(true);
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.limits)).toBe(true);
    expect(Object.isFrozen(config.detectors)).toBe(true);
    expect(Object.isFrozen(config.strategies)).toBe(true);

    expect(diag.version).toBe(PACKAGE_METADATA.version);
    expect(diag.customSensitiveKeyCount).toBe(1);
    expect(diag.customPatternCount).toBe(1);
    expect(diag.customStrategyCount).toBe(1);
    expect(diag.failureMode).toBe('redact');
    expect(diag.hasErrorHandler).toBe(true);
    expect(diag.activeDetectors).not.toContain('jsonString');
    expect(diag.activeDetectors).toContain('email');

    const serializedDiag = JSON.stringify(diag);
    const serializedConfig = JSON.stringify(config);
    expect(serializedDiag).not.toContain(secretKeyName);
    expect(serializedDiag).not.toContain(patternBody);
    expect(serializedDiag).not.toContain(strategyMarker);
    expect(serializedConfig).not.toContain(secretKeyName);
    expect(serializedConfig).not.toContain(patternBody);
    expect(serializedConfig).not.toContain(strategyMarker);
  });

  it('throws clear, typed errors without exposing raw secret values', () => {
    const rawSecret = 'SECRET_VALUE_MUST_NOT_LEAK';

    let configErr: unknown;
    try {
      createMaskora({ maxDepth: 0 });
    } catch (err) {
      configErr = err;
    }
    expect(configErr).toBeInstanceOf(MaskoraError);
    expect(configErr).toBeInstanceOf(MaskoraConfigurationError);
    expect((configErr as Error).message).toContain('maxDepth');
    expect((configErr as Error).message).toContain('positive integer');

    let patternErr: unknown;
    try {
      createMaskora({ customPatterns: [{ name: ' ', pattern: /abc/ }] });
    } catch (err) {
      patternErr = err;
    }
    expect(patternErr).toBeInstanceOf(MaskoraConfigurationError);
    expect((patternErr as Error).message).toContain('customPatterns[0].name');

    let maskingErr: unknown;
    const throwingMaskora = createMaskora({
      customStrategies: {
        secret: () => {
          throw new Error(`Leaked ${rawSecret}`);
        },
      },
    });
    try {
      throwingMaskora.mask({ secret: rawSecret });
    } catch (err) {
      maskingErr = err;
    }
    expect(maskingErr).toBeInstanceOf(MaskoraError);
    expect(maskingErr).toBeInstanceOf(MaskoraMaskingError);
    expect((maskingErr as Error).message).not.toContain(rawSecret);

    let integrationErr: unknown;
    try {
      createMaskoraPino(null as unknown as Parameters<typeof createMaskoraPino>[0]);
    } catch (err) {
      integrationErr = err;
    }
    expect(integrationErr).toBeInstanceOf(MaskoraError);
    expect(integrationErr).toBeInstanceOf(MaskoraIntegrationError);

    expect(() => createMaskoraConsole({ target: {} as unknown as Console })).toThrow(
      MaskoraIntegrationError,
    );
  });

  it('preserves Phase 1-8 backward compatibility for mask(), maskText(), and createMaskContext()', () => {
    const ctx = createMaskContext({ config: { replacement: '[CUSTOM]', maxDepth: 10 } });
    expect(ctx.config).toEqual({ replacement: '[CUSTOM]', maxDepth: 10 });

    expect(mask({ email: 'arun@example.com', password: 'secret' })).toEqual({
      email: 'a***@example.com',
      password: '********',
    });
    expect(maskText('token=abc12345')).toBe('token=[REDACTED]');
  });
});
