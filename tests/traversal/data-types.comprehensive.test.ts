import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_CONFIG,
  DEFAULT_REDACTION_TEXT,
  MaskoraConfigurationError,
  MaskoraMaskingError,
  createMaskora,
  mask,
  resolveConfig,
} from '../../src/index';
import { FAKE_CREDENTIALS } from '../fixtures/sensitive-fixtures';

describe('Comprehensive Traversal & Built-in Data Type Handling', () => {
  it('safely handles all JS primitive, binary, built-in, and opaque runtime types without mutating inputs', () => {
    const rawDate = new Date('2026-01-15T10:30:00.000Z');
    const rawRegex = /sample-[a-z]+/gi;
    const rawBuf = Buffer.from('binary-sample-payload');
    const rawArrayBuf = new Uint8Array([1, 2, 3, 4]).buffer;
    const rawView = new DataView(new ArrayBuffer(8));
    rawView.setInt32(0, 42);
    const rawWeakMap = new WeakMap();
    const rawWeakSet = new WeakSet();
    const rawPromise = Promise.resolve('ok');
    const rawFn = (): string => 'secret-return';
    const rawUrl = new URL(
      'https://admin:UrlSecret99@api.example.test/v1/auth?access_token=UrlTok123&page=2',
    );
    const rawHeaders = new Headers({
      Authorization: FAKE_CREDENTIALS.bearerAuth,
      'X-Custom-Header': 'custom-val',
      'X-Trace-Token': 'TraceTok77',
      'Content-Type': 'application/json',
    });

    const instance = createMaskora({
      sensitiveKeys: ['xCustomHeader'],
      customStrategies: {
        xTraceToken: () => '[TRACE_CUSTOM]',
      },
    });

    const input = {
      nullVal: null,
      undefVal: undefined,
      numVal: 42,
      boolVal: true,
      bigIntVal: 9007199254740993n,
      fnVal: rawFn,
      password: rawFn,
      emptyObj: {},
      emptyArr: [],
      dateVal: rawDate,
      clientSecret: rawDate,
      regexVal: rawRegex,
      regexSecret: rawRegex,
      bufVal: rawBuf,
      bufSecret: rawBuf,
      arrayBuf: rawArrayBuf,
      arrayBufSecret: rawArrayBuf,
      dataView: rawView,
      weakMap: rawWeakMap,
      weakSet: rawWeakSet,
      promiseVal: rawPromise,
      promiseSecret: rawPromise,
      urlVal: rawUrl,
      headersVal: rawHeaders,
    };

    const masked = instance.mask(input);

    expect(masked.nullVal).toBeNull();
    expect(masked.undefVal).toBeUndefined();
    expect(masked.numVal).toBe(42);
    expect(masked.boolVal).toBe(true);
    expect(masked.bigIntVal).toBe(9007199254740993n);
    expect(masked.fnVal).toBe('[Function]');
    expect(masked.password).toBe('********');
    expect(masked.emptyObj).toEqual({});
    expect(masked.emptyObj).not.toBe(input.emptyObj);
    expect(masked.emptyArr).toEqual([]);
    expect(masked.emptyArr).not.toBe(input.emptyArr);

    expect(masked.dateVal).toBeInstanceOf(Date);
    expect(masked.dateVal).not.toBe(rawDate);
    expect(masked.dateVal.getTime()).toBe(rawDate.getTime());
    expect(masked.clientSecret).toBe('[REDACTED]');

    expect(masked.regexVal).toBeInstanceOf(RegExp);
    expect(masked.regexVal).not.toBe(rawRegex);
    expect(masked.regexVal.source).toBe(rawRegex.source);
    expect(masked.regexSecret).toBe('[REDACTED]');

    expect(Buffer.isBuffer(masked.bufVal)).toBe(true);
    expect(masked.bufVal).not.toBe(rawBuf);
    expect(masked.bufSecret).toBe('[REDACTED]');

    expect(masked.arrayBuf).toBeInstanceOf(ArrayBuffer);
    expect(masked.arrayBuf).not.toBe(rawArrayBuf);
    expect(masked.arrayBufSecret).toBe('[REDACTED]');

    expect(masked.dataView).toBeInstanceOf(DataView);
    expect(masked.dataView.getInt32(0)).toBe(42);

    expect(masked.weakMap).toBe('[WeakMap]');
    expect(masked.weakSet).toBe('[WeakSet]');
    expect(masked.promiseVal).toBe('[Promise]');
    expect(masked.promiseSecret).toBe('[REDACTED]');

    expect(masked.urlVal).toBeInstanceOf(URL);
    expect(masked.urlVal.password).toBe('********');
    expect(masked.urlVal.searchParams.get('access_token')).toBe('[REDACTED]');
    expect(masked.urlVal.searchParams.get('page')).toBe('2');
    expect(rawUrl.password).toBe('UrlSecret99');

    expect(masked.headersVal).toBeInstanceOf(Headers);
    expect(masked.headersVal.get('authorization')).toBe('[REDACTED]');
    expect(masked.headersVal.get('x-custom-header')).toBe('[REDACTED]');
    expect(masked.headersVal.get('x-trace-token')).toBe('[TRACE_CUSTOM]');
    expect(masked.headersVal.get('content-type')).toBe('application/json');
  });

  it('handles Map, Set, custom classes, non-enumerable props, getters, and budget limits safely', () => {
    const mapInput = new Map<unknown, unknown>([
      ['password', FAKE_CREDENTIALS.password],
      ['email', FAKE_CREDENTIALS.email],
      ['count', 5],
    ]);
    const setInput = new Set<unknown>([FAKE_CREDENTIALS.email, FAKE_CREDENTIALS.jwt, 'ok']);

    class AccountEntity {
      public readonly owner = 'Arun';
      public readonly apiKey = FAKE_CREDENTIALS.stripeKey;
    }
    const entity = new AccountEntity();
    const getterSpy = vi.fn(() => 'SHOULD_NEVER_EXECUTE');
    Object.defineProperty(entity, 'hiddenToken', {
      enumerable: false,
      value: 'NON_ENUM_SECRET',
    });
    Object.defineProperty(entity, 'computed', {
      enumerable: true,
      get: getterSpy,
    });

    const maskedMap = mask(mapInput);
    const maskedSet = mask(setInput);
    const maskedEntity = mask(entity) as unknown as Record<string, unknown>;

    expect(maskedMap).toBeInstanceOf(Map);
    expect(maskedMap.get('password')).toBe('********');
    expect(maskedMap.get('email')).toBe('q***@example.test');
    expect(maskedMap.get('count')).toBe(5);

    expect(maskedSet).toBeInstanceOf(Set);
    expect(Array.from(maskedSet)).toEqual(['q***@example.test', '[REDACTED]', 'ok']);

    expect(getterSpy).not.toHaveBeenCalled();
    expect(maskedEntity).toEqual({ owner: 'Arun', apiKey: '[REDACTED]' });
    expect('hiddenToken' in maskedEntity).toBe(false);

    // Budget overflow on Map, Set, and plain objects triggers fail-closed redaction
    const bounded = createMaskora({ limits: { maxNodes: 3 } });
    const bigMap = new Map([
      ['a', 1],
      ['b', 2],
      ['c', 3],
      ['d', 4],
    ]);
    const bigSet = new Set([1, 2, 3, 4]);
    const bigObj = { a: 1, b: 2, c: 3, d: 4 };
    expect(bounded.mask({ bigMap })).toEqual({ bigMap: DEFAULT_REDACTION_TEXT });
    expect(bounded.mask({ bigSet })).toEqual({ bigSet: DEFAULT_REDACTION_TEXT });
    expect(bounded.mask({ bigObj })).toEqual({ bigObj: DEFAULT_REDACTION_TEXT });
  });

  it('sanitizes AggregateError, nested error causes, custom Error subclasses, and throwing Proxy traps', () => {
    const innerErr = new Error(`Nested DB error ${FAKE_CREDENTIALS.mongoUri}`);
    const aggErr = new AggregateError([innerErr], `Top error for ${FAKE_CREDENTIALS.email}`, {
      cause: { password: FAKE_CREDENTIALS.password },
    });

    const maskedAgg = mask(aggErr);
    expect(maskedAgg.name).toBe('AggregateError');
    expect(maskedAgg.message).toBe('Top error for q***@example.test');
    expect(maskedAgg.cause).toEqual({ password: '********' });
    const errorsList = maskedAgg.errors as { message: string }[];
    expect(errorsList[0]?.message).not.toContain('TestMongoPass123');

    // Throwing Proxy getPrototypeOf & Map/Set iterators fail closed
    const badProtoProxy = new Proxy(
      {},
      {
        getPrototypeOf() {
          throw new Error('RAW_PROTO_SECRET');
        },
      },
    );
    expect(() => mask(badProtoProxy)).toThrow(MaskoraMaskingError);
    const redactInstance = createMaskora({ failureMode: 'redact' });
    expect(redactInstance.mask({ bad: badProtoProxy })).toEqual({ bad: '[REDACTED]' });

    // Oversized root primitive string caps to replacement
    const shortLimit = createMaskora({ limits: { maxStringLength: 10 } });
    expect(shortLimit.mask('this string exceeds ten chars')).toBe(DEFAULT_REDACTION_TEXT);

    // Phase 1/2 resolveConfig edge errors
    expect(resolveConfig()).toEqual(DEFAULT_CONFIG);
    expect(() => resolveConfig({ replacement: ' ' })).toThrow(MaskoraConfigurationError);
    expect(() => resolveConfig({ maxDepth: 0 })).toThrow(MaskoraConfigurationError);
  });

  it('covers customStrategies on special objects, Arrays with extra named keys, and throwing Map/Set iterators', () => {
    const customSpecial = createMaskora({
      customStrategies: {
        tokenObj: () => '[CUSTOM_SPECIAL]',
        arrProp: () => '[CUSTOM_ARR_PROP]',
      },
    });

    const arrWithExtra: unknown[] & { arrProp?: string; password?: string } = [
      { password: 'pw1' },
      'normal',
    ];
    arrWithExtra.arrProp = 'secretProp';
    arrWithExtra.password = 'pwProp';

    const maskedSpecial = customSpecial.mask({
      tokenObj: new Date('2026-01-01T00:00:00.000Z'),
      arrWithExtra,
    });
    expect(maskedSpecial.tokenObj).toBe('[CUSTOM_SPECIAL]');
    const maskedArr = maskedSpecial.arrWithExtra;
    expect(maskedArr[0]).toEqual({ password: '********' });
    expect(maskedArr.arrProp).toBe('[CUSTOM_ARR_PROP]');
    expect(maskedArr.password).toBe('********');

    const hostileMap = new Proxy(new Map([['password', 'pw']]), {
      get() {
        throw new Error('RAW_MAP_TRAP_SECRET');
      },
    });
    const hostileSet = new Proxy(new Set(['a@example.test']), {
      get() {
        throw new Error('RAW_SET_TRAP_SECRET');
      },
    });
    expect(() => mask(hostileMap)).toThrow(MaskoraMaskingError);
    expect(() => mask(hostileSet)).toThrow(MaskoraMaskingError);

    // Circular Map and Set references + empty isSensitiveKey checks
    const selfMap = new Map<unknown, unknown>();
    selfMap.set('password', 'pw');
    selfMap.set('self', selfMap);
    const maskedSelfMap = mask(selfMap);
    expect(maskedSelfMap.get('password')).toBe('********');
    expect(maskedSelfMap.get('self')).toBe('[Circular]');

    const selfSet = new Set<unknown>(['a@example.test']);
    selfSet.add(selfSet);
    const maskedSelfSet = Array.from(mask(selfSet));
    expect(maskedSelfSet).toContain('*@example.test');
    expect(maskedSelfSet).toContain('[Circular]');

    expect(customSpecial.isSensitiveKey('')).toBe(false);
    expect(customSpecial.isSensitiveKey(null as unknown as string)).toBe(false);
  });
});
