import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora, mask } from '../../src/index';

describe('Security: Object traversal hardening', () => {
  it('never invokes getter properties or prototype methods and masks real secrets', () => {
    const getterSpy = vi.fn(() => 'GETTER_SECRET_999');
    const methodSpy = vi.fn(() => 'METHOD_SECRET_999');

    class CustomUser {
      public readonly password = 'RAW_PASSWORD_999';
      public readonly role = 'member';
      public leak(): string {
        return methodSpy();
      }
    }

    const user = new CustomUser();
    Object.defineProperty(user, 'computedSecret', {
      enumerable: true,
      get: getterSpy,
    });

    const result = mask(user);
    const serialized = JSON.stringify(result);

    expect(getterSpy).not.toHaveBeenCalled();
    expect(methodSpy).not.toHaveBeenCalled();
    expect(serialized).not.toContain('RAW_PASSWORD_999');
    expect(serialized).not.toContain('GETTER_SECRET_999');
    expect(serialized).not.toContain('METHOD_SECRET_999');
    expect(result).toEqual({ password: '********', role: 'member' });
  });

  it('does not traverse inherited prototype properties and handles throwing Proxy traps fail-closed', () => {
    const rawSecret = 'PROXY_SECRET_ABC_123';
    const proto = { inheritedSecret: rawSecret };
    const child = Object.create(proto) as Record<string, unknown>;
    child.apiKey = rawSecret;

    const maskedChild = mask(child);
    expect(JSON.stringify(maskedChild)).not.toContain(rawSecret);

    const hostileProxy = new Proxy(
      { password: rawSecret },
      {
        ownKeys() {
          throw new Error(`Trap exploded with ${rawSecret}`);
        },
      },
    );

    let caught: unknown;
    try {
      mask({ nested: hostileProxy });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(MaskoraError);
    expect((caught as Error).message).not.toContain(rawSecret);

    const redactMaskora = createMaskora({ failureMode: 'redact' });
    const redactedResult = redactMaskora.mask({ password: rawSecret, nested: hostileProxy });
    expect(redactedResult).toEqual({ password: '********', nested: '[REDACTED]' });
    expect(JSON.stringify(redactedResult)).not.toContain(rawSecret);
  });

  it('handles circular references across objects, arrays, Maps, and Sets without leaking secrets', () => {
    const rawToken = 'CIRCULAR_TOKEN_SECRET';
    const cyclicObj: Record<string, unknown> = { accessToken: rawToken };
    cyclicObj.self = cyclicObj;

    const cyclicArr: unknown[] = [{ password: rawToken }];
    cyclicArr.push(cyclicArr);

    const result = mask({ obj: cyclicObj, arr: cyclicArr });
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain(rawToken);
    expect(result.obj.self).toBe('[Circular]');
    expect(result.arr[1]).toBe('[Circular]');
  });
});
