import { describe, expect, it } from 'vitest';
import { MaskoraError, createMaskora, mask } from '../../src/index';

describe('Security: Prototype pollution protection', () => {
  it('handles nested __proto__, constructor, and prototype keys safely without polluting prototypes', () => {
    const payload = JSON.parse(
      '{"__proto__":{"pollutedProp":true,"password":"SECRET_IN_PROTO"},"constructor":{"prototype":{"pollutedProp":true,"apiKey":"SECRET_IN_CTOR"}}}',
    ) as Record<string, unknown>;

    const result = mask(payload);
    const serialized = JSON.stringify(result);

    expect(({} as Record<string, unknown>).pollutedProp).toBeUndefined();
    expect((Object.prototype as Record<string, unknown>).pollutedProp).toBeUndefined();
    expect(serialized).not.toContain('SECRET_IN_PROTO');
    expect(serialized).not.toContain('SECRET_IN_CTOR');
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
  });

  it('masks malicious JSON strings attempting prototype pollution without mutating Object.prototype', () => {
    const maliciousJson =
      '{"__proto__":{"isAdmin":true,"accessToken":"SECRET_JSON_TOKEN"},"constructor":{"prototype":{"pwned":true}},"password":"SECRET_JSON_PW"}';

    const maskedJson = mask(maliciousJson);

    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
    expect(({} as Record<string, unknown>).pwned).toBeUndefined();
    expect(maskedJson).not.toContain('SECRET_JSON_TOKEN');
    expect(maskedJson).not.toContain('SECRET_JSON_PW');
  });

  it('rejects dangerous prototype keys in configuration and never freezes or mutates caller config', () => {
    expect(() => createMaskora({ sensitiveKeys: ['__proto__'] })).toThrow(MaskoraError);
    expect(() => createMaskora({ sensitiveKeys: ['constructor'] })).toThrow(MaskoraError);
    expect(() => createMaskora({ sensitiveKeys: ['prototype'] })).toThrow(MaskoraError);

    expect(() =>
      createMaskora({
        customPatterns: [{ name: 'constructor', pattern: /abc/ }],
      }),
    ).toThrow(MaskoraError);

    const badStrategies: Record<string, (v: unknown) => string> = {};
    Object.defineProperty(badStrategies, '__proto__', {
      enumerable: true,
      value: () => '[X]',
    });
    expect(() => createMaskora({ customStrategies: badStrategies })).toThrow(MaskoraError);

    const callerOptions = {
      sensitiveKeys: ['employeeId'],
      detectors: { email: true },
    };
    const instance = createMaskora(callerOptions);
    expect(Object.isFrozen(callerOptions)).toBe(false);
    expect(Object.isFrozen(callerOptions.sensitiveKeys)).toBe(false);
    expect(instance.mask({ employeeId: 'EMP10001' })).toEqual({ employeeId: '[REDACTED]' });
  });
});
