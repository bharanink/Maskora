import { describe, expect, it, vi } from 'vitest';
import { extractDigits, isValidLuhn } from '../../src/utils/luhn';
import { normalizeKey, tokenizeKey } from '../../src/utils/normalize-key';
import {
  MaskoraError,
  defineSafeProperty,
  getOwnEnumerableDataEntries,
} from '../../src/utils/safe-object';

describe('Utility modules', () => {
  describe('normalizeKey and tokenizeKey', () => {
    it('normalizes camelCase, snake_case, kebab-case, and uppercase names', () => {
      expect(normalizeKey('accessToken')).toBe('access_token');
      expect(normalizeKey('access_token')).toBe('access_token');
      expect(normalizeKey('access-token')).toBe('access_token');
      expect(normalizeKey('ACCESS_TOKEN')).toBe('access_token');
      expect(normalizeKey('APIKey')).toBe('api_key');
      expect(tokenizeKey('emailNotificationsEnabled')).toEqual([
        'email',
        'notifications',
        'enabled',
      ]);
    });
  });

  describe('Luhn validation', () => {
    it('validates Luhn checksums and rejects invalid or uniform digit strings', () => {
      expect(isValidLuhn(extractDigits('4111 1111 1111 1111'))).toBe(true);
      expect(isValidLuhn('4111111111111112')).toBe(false);
      expect(isValidLuhn('0000000000000000')).toBe(false);
      expect(isValidLuhn('123456')).toBe(false);
    });
  });

  describe('Safe object helpers', () => {
    it('reads own enumerable data entries without invoking getters', () => {
      const getterSpy = vi.fn(() => 'should-not-run');
      const obj: Record<string, unknown> = { safe: 'ok' };
      Object.defineProperty(obj, 'secretGetter', {
        enumerable: true,
        get: getterSpy,
      });
      Object.defineProperty(obj, 'hidden', {
        enumerable: false,
        value: 'ignored',
      });

      const entries = getOwnEnumerableDataEntries(obj);

      expect(getterSpy).not.toHaveBeenCalled();
      expect(entries).toEqual([['safe', 'ok']]);
    });

    it('defines __proto__ safely without mutating object prototypes', () => {
      const target: Record<string, unknown> = {};
      defineSafeProperty(target, '__proto__', { polluted: true });

      expect(Object.getPrototypeOf(target)).toBe(Object.prototype);
      expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      expect(Object.getOwnPropertyDescriptor(target, '__proto__')?.value).toEqual({
        polluted: true,
      });
    });

    it('throws MaskoraError when inspecting a throwing Proxy', () => {
      const hostileProxy = new Proxy(
        {},
        {
          ownKeys() {
            throw new Error('secret-value-leak');
          },
        },
      );

      expect(() => getOwnEnumerableDataEntries(hostileProxy)).toThrow(MaskoraError);
    });
  });
});
