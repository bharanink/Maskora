import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, mask } from '../../src/index';

describe('mask() core detection and masking engine', () => {
  it('1. masks password fields (password, passwd, pwd)', () => {
    const result = mask({
      password: 'demo-password-1',
      passwd: 'demo-password-2',
      pwd: 'demo-password-3',
    });

    expect(result).toEqual({
      password: '********',
      passwd: '********',
      pwd: '********',
    });
  });

  it('2. detects and masks emails by key and by value', () => {
    const result = mask({
      email: 'arun@gmail.com',
      contact: 'arun@gmail.com',
    });

    expect(result).toEqual({
      email: 'a***@gmail.com',
      contact: 'a***@gmail.com',
    });
  });

  it('3. detects and masks phone numbers while ignoring arbitrary numeric values', () => {
    const result = mask({
      phone: '9876543210',
      mobile: 9876543210,
      contact: '+1 (555) 123-4567',
      orderId: 9876543210,
      timestamp: 1700000000,
      referenceCode: '1234567890',
    });

    expect(result).toEqual({
      phone: '******3210',
      mobile: '******3210',
      contact: '*******4567',
      orderId: 9876543210,
      timestamp: 1700000000,
      referenceCode: '1234567890',
    });
  });

  it('4. detects and redacts JWT-like three-part tokens', () => {
    const sampleJwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

    const result = mask({
      payload: sampleJwt,
      header: `Bearer ${sampleJwt}`,
      hostname: 'api.service.local',
    });

    expect(result).toEqual({
      payload: '[REDACTED]',
      header: '[REDACTED]',
      hostname: 'api.service.local',
    });
  });

  it('5. detects and masks Luhn-valid credit card numbers', () => {
    const result = mask({
      payment: '4111111111111111',
      formatted: '4111-1111-1111-1111',
    });

    expect(result).toEqual({
      payment: '************1111',
      formatted: '************1111',
    });
  });

  it('6. does not mask invalid card numbers by value, but masks explicit cardNumber keys', () => {
    const result = mask({
      trackingNumber: '4111111111111112',
      allZeros: '0000000000000000',
      cardNumber: '4111111111111112',
    });

    expect(result).toEqual({
      trackingNumber: '4111111111111112',
      allZeros: '0000000000000000',
      cardNumber: '************1112',
    });
  });

  it('7. masks nested objects cleanly', () => {
    const customer = {
      name: 'Arun',
      email: 'arun@gmail.com',
      password: 'Secret123',
      account: {
        accessToken: 'secret-token',
        phone: '9876543210',
      },
    };

    expect(mask(customer)).toEqual({
      name: 'Arun',
      email: 'a***@gmail.com',
      password: '********',
      account: {
        accessToken: '[REDACTED]',
        phone: '******3210',
      },
    });
  });

  it('8. masks arrays of objects', () => {
    const users = [
      { id: 1, email: 'arun@gmail.com', apiKey: 'key-1' },
      { id: 2, email: 'maya@example.com', apiSecret: 'sec-2' },
    ];

    expect(mask(users)).toEqual([
      { id: 1, email: 'a***@gmail.com', apiKey: '[REDACTED]' },
      { id: 2, email: 'm***@example.com', apiSecret: '[REDACTED]' },
    ]);
  });

  it('9. masks sensitive items inside arrays of primitives', () => {
    const items = ['public-label', 'arun@gmail.com', '4111111111111111', 42];

    expect(mask(items)).toEqual(['public-label', 'a***@gmail.com', '************1111', 42]);
  });

  it('10. normalizes and masks camelCase keys', () => {
    const result = mask({
      emailAddress: 'arun@gmail.com',
      userEmail: 'user@example.com',
      phoneNumber: '9876543210',
      accessToken: 'tok-1',
      refreshToken: 'tok-2',
      authToken: 'tok-3',
      clientSecret: 'sec-1',
      appSecret: 'sec-2',
      apiKey: 'key-1',
      apiSecret: 'key-2',
      cardNumber: '4111111111111111',
      creditCard: '4111111111111111',
      securityCode: '123',
      accountNumber: 'ACC998877',
      passportNumber: 'P1234567',
      nationalId: 'NID9988',
    });

    expect(result).toEqual({
      emailAddress: 'a***@gmail.com',
      userEmail: 'u***@example.com',
      phoneNumber: '******3210',
      accessToken: '[REDACTED]',
      refreshToken: '[REDACTED]',
      authToken: '[REDACTED]',
      clientSecret: '[REDACTED]',
      appSecret: '[REDACTED]',
      apiKey: '[REDACTED]',
      apiSecret: '[REDACTED]',
      cardNumber: '************1111',
      creditCard: '************1111',
      securityCode: '[REDACTED]',
      accountNumber: '[REDACTED]',
      passportNumber: '[REDACTED]',
      nationalId: '[REDACTED]',
    });
  });

  it('11. normalizes and masks snake_case keys', () => {
    const result = mask({
      email_address: 'arun@gmail.com',
      phone_number: '9876543210',
      access_token: 'tok-1',
      client_secret: 'sec-1',
      api_key: 'key-1',
      card_number: '4111111111111111',
      security_code: '999',
      national_id: 'ID-01',
    });

    expect(result).toEqual({
      email_address: 'a***@gmail.com',
      phone_number: '******3210',
      access_token: '[REDACTED]',
      client_secret: '[REDACTED]',
      api_key: '[REDACTED]',
      card_number: '************1111',
      security_code: '[REDACTED]',
      national_id: '[REDACTED]',
    });
  });

  it('12. normalizes and masks kebab-case keys', () => {
    const result = mask({
      'email-address': 'arun@gmail.com',
      'phone-number': '9876543210',
      'access-token': 'tok-1',
      'api-key': 'key-1',
      'card-number': '4111111111111111',
      'passport-number': 'PASS-1',
    });

    expect(result).toEqual({
      'email-address': 'a***@gmail.com',
      'phone-number': '******3210',
      'access-token': '[REDACTED]',
      'api-key': '[REDACTED]',
      'card-number': '************1111',
      'passport-number': '[REDACTED]',
    });
  });

  it('13. normalizes and masks UPPERCASE keys', () => {
    const result = mask({
      PASSWORD: 'pw',
      AUTHORIZATION: 'Bearer abc',
      IBAN: 'DE89370400440532013000',
      CVV: '321',
      TELEPHONE: '9876543210',
    });

    expect(result).toEqual({
      PASSWORD: '********',
      AUTHORIZATION: '[REDACTED]',
      IBAN: '[REDACTED]',
      CVV: '[REDACTED]',
      TELEPHONE: '******3210',
    });
  });

  it('14. preserves non-sensitive fields untouched', () => {
    const data = {
      id: 'usr_101',
      name: 'Arun',
      role: 'developer',
      retries: 3,
      active: true,
    };

    expect(mask(data)).toEqual(data);
  });

  it('15. prevents false positives on tokenCount', () => {
    const data = { tokenCount: 5, activeTokenCount: '12' };
    expect(mask(data)).toEqual(data);
  });

  it('16. prevents false positives on passwordEnabled and emailNotificationsEnabled', () => {
    const data = {
      passwordEnabled: true,
      emailNotificationsEnabled: false,
      hasPassword: true,
    };
    expect(mask(data)).toEqual(data);
  });

  it('17. handles circular references with [Circular] while cloning shared non-circular references', () => {
    const shared = { email: 'arun@gmail.com' };
    const cyclic: Record<string, unknown> = {
      name: 'root',
      first: shared,
      second: shared,
    };
    cyclic.self = cyclic;

    const result = mask(cyclic);

    expect(result.name).toBe('root');
    expect(result.self).toBe('[Circular]');
    expect(result.first).toEqual({ email: 'a***@gmail.com' });
    expect(result.second).toEqual({ email: 'a***@gmail.com' });
    expect(result.first).not.toBe(result.second);
  });

  it('18. never mutates the original input object or nested structures', () => {
    const originalBuffer = Buffer.from('buffer-content');
    const originalDate = new Date('2026-01-01T00:00:00.000Z');
    const originalMap = new Map<string, string>([['password', 'demo-pass']]);
    const originalSet = new Set<string>(['arun@gmail.com']);
    const original = {
      password: 'demo-password',
      nested: { token: 'demo-token' },
      tags: ['arun@gmail.com'],
      createdAt: originalDate,
      raw: originalBuffer,
      meta: originalMap,
      emails: originalSet,
    };

    const result = mask(original);

    expect(result).not.toBe(original);
    expect(result.nested).not.toBe(original.nested);
    expect(result.tags).not.toBe(original.tags);
    expect(result.createdAt).not.toBe(originalDate);
    expect(result.raw).not.toBe(originalBuffer);
    expect(result.meta).not.toBe(originalMap);
    expect(result.emails).not.toBe(originalSet);

    expect(original.password).toBe('demo-password');
    expect(original.nested.token).toBe('demo-token');
    expect(original.tags[0]).toBe('arun@gmail.com');
    expect(originalMap.get('password')).toBe('demo-pass');
    expect(originalSet.has('arun@gmail.com')).toBe(true);
  });

  it('19. preserves null and undefined top-level and nested values', () => {
    expect(mask(null)).toBeNull();
    expect(mask<unknown>(undefined)).toBeUndefined();
    expect(mask({ password: null, email: undefined, note: null })).toEqual({
      password: null,
      email: undefined,
      note: null,
    });
  });

  it('20. clones Date and Buffer safely and redacts Buffer under sensitive keys', () => {
    const date = new Date('2026-06-01T12:00:00.000Z');
    const publicBuf = Buffer.from('public-bytes');
    const secretBuf = Buffer.from('secret-bytes');

    const result = mask({
      timestamp: date,
      payload: publicBuf,
      secret: secretBuf,
    });

    expect(result.timestamp).toBeInstanceOf(Date);
    expect(result.timestamp.getTime()).toBe(date.getTime());
    expect(result.timestamp).not.toBe(date);

    expect(Buffer.isBuffer(result.payload)).toBe(true);
    expect(result.payload).not.toBe(publicBuf);
    expect(result.payload.equals(publicBuf)).toBe(true);

    expect(result.secret).toBe('[REDACTED]');
  });

  it('21. never invokes getters during inspection', () => {
    const getterSpy = vi.fn(() => 'getter-secret-value');
    const obj: Record<string, unknown> = { user: 'Arun' };
    Object.defineProperty(obj, 'password', {
      enumerable: true,
      get: getterSpy,
    });

    const result = mask(obj);

    expect(getterSpy).not.toHaveBeenCalled();
    expect(result).toEqual({ user: 'Arun' });
  });

  it('22. sanitizes Error instances without mutating them and handles hostile Proxies safely', () => {
    const err = new TypeError('Auth failed for arun@gmail.com');
    Object.assign(err, {
      apiKey: 'secret-key-value',
      details: { phone: '9876543210' },
    });

    const maskedErr = mask(err);

    expect(maskedErr).toEqual({
      name: 'TypeError',
      message: 'Auth failed for a***@gmail.com',
      apiKey: '[REDACTED]',
      details: { phone: '******3210' },
    });
    expect(err.message).toBe('Auth failed for arun@gmail.com');
  });

  it('23. never leaks raw secret values in thrown MaskoraError messages', () => {
    const rawSecret = 'SUPER_RAW_SECRET_TOKEN_XYZ';
    const hostile = new Proxy(
      { password: rawSecret },
      {
        ownKeys() {
          throw new Error(`Boom: ${rawSecret}`);
        },
      },
    );

    let caught: unknown;
    try {
      mask(hostile);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MaskoraError);
    expect((caught as Error).message).not.toContain(rawSecret);
  });

  it('24. handles deeply nested objects safely and guards against maxDepth overflow', () => {
    let deep: Record<string, unknown> = { password: 'bottom-secret', name: 'leaf' };
    for (let i = 0; i < 40; i += 1) {
      deep = { child: deep };
    }

    const result = mask(deep);
    let cursor: Record<string, unknown> = result;
    for (let i = 0; i < 40; i += 1) {
      cursor = cursor.child as Record<string, unknown>;
    }
    expect(cursor).toEqual({ password: '********', name: 'leaf' });

    const capped = mask(
      { level1: { level2: { password: 'hidden' } } },
      { config: { maxDepth: 2 } },
    );
    expect(capped).toEqual({ level1: { level2: '[REDACTED]' } });
  });

  it('25. handles BigInt, Map, Set, RegExp, URL, custom prototypes, and opaque types safely', () => {
    class CustomAccount {
      public readonly name = 'Arun';
      public readonly secret = 'custom-proto-secret';
      public getToken(): string {
        throw new Error('method should not be called');
      }
    }

    const instance = new CustomAccount();
    const map = new Map<unknown, unknown>([
      ['accessToken', 'tok-value'],
      ['arun@gmail.com', 'public'],
    ]);
    const set = new Set<unknown>(['arun@gmail.com', 'safe-tag']);
    const url = new URL('https://user:rawpass@example.com/path');
    const regex = /mask-test/i;
    const big = 9007199254740993n;

    const result = mask({
      big,
      map,
      set,
      url,
      regex,
      instance,
      weakMap: new WeakMap(),
      weakSet: new WeakSet(),
      pending: Promise.resolve('ok'),
      fn: () => 'should-not-run',
    });

    expect(result.big).toBe(big);
    expect(result.map).toBeInstanceOf(Map);
    expect(result.map.get('accessToken')).toBe('[REDACTED]');
    expect(result.map.get('a***@gmail.com')).toBe('public');
    expect(result.set).toBeInstanceOf(Set);
    expect(result.set.has('a***@gmail.com')).toBe(true);
    expect(result.set.has('safe-tag')).toBe(true);
    expect(result.url).toBeInstanceOf(URL);
    expect(result.url.password).toBe('********');
    expect(url.password).toBe('rawpass');
    expect(result.regex).toBeInstanceOf(RegExp);
    expect(result.regex).not.toBe(regex);
    expect(result.instance).toEqual({ name: 'Arun', secret: '[REDACTED]' });
    expect(result.weakMap).toBe('[WeakMap]');
    expect(result.weakSet).toBe('[WeakSet]');
    expect(result.pending).toBe('[Promise]');
    expect(result.fn).toBe('[Function]');
  });
});
