import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora, mask } from '../../src/index';

describe('Phase 3 configuration engine (createMaskora)', () => {
  it('1. uses default configuration matching mask()', () => {
    const secure = createMaskora();
    const input = {
      name: 'Arun',
      email: 'arun@gmail.com',
      password: 'example-password',
      account: {
        accessToken: 'example-token',
        phone: '9876543210',
      },
    };

    expect(secure.mask(input)).toEqual(mask(input));
  });

  it('2. masks custom sensitive keys regardless of value type while preserving unrelated fields', () => {
    const secure = createMaskora({
      sensitiveKeys: [
        'employeeId',
        'salary',
        'aadhaarNumber',
        'transactionPin',
        'customerReference',
      ],
    });

    const employee = {
      name: 'Arun',
      employeeId: 'EMP10234',
      salary: 75000,
      transactionPin: 4321n,
      aadhaarNumber: '123456789012',
      customerReference: true,
      department: 'Engineering',
      employeeIdCount: 3,
    };

    expect(secure.mask(employee)).toEqual({
      name: 'Arun',
      employeeId: '[REDACTED]',
      salary: '[REDACTED]',
      transactionPin: '[REDACTED]',
      aadhaarNumber: '[REDACTED]',
      customerReference: '[REDACTED]',
      department: 'Engineering',
      employeeIdCount: 3,
    });
  });

  it('3. normalizes custom sensitive keys across camelCase, snake_case, kebab-case, and UPPERCASE', () => {
    const secure = createMaskora({
      sensitiveKeys: ['employeeId', 'tax_code'],
    });

    const result = secure.mask({
      employeeId: 'E1',
      employee_id: 'E2',
      'employee-id': 'E3',
      EMPLOYEE_ID: 'E4',
      taxCode: 'T1',
      tax_code: 'T2',
      'tax-code': 'T3',
      TAX_CODE: 'T4',
      employeeIdVerified: true,
    });

    expect(result).toEqual({
      employeeId: '[REDACTED]',
      employee_id: '[REDACTED]',
      'employee-id': '[REDACTED]',
      EMPLOYEE_ID: '[REDACTED]',
      taxCode: '[REDACTED]',
      tax_code: '[REDACTED]',
      'tax-code': '[REDACTED]',
      TAX_CODE: '[REDACTED]',
      employeeIdVerified: true,
    });
  });

  it('4. supports custom masking characters including Unicode and validates invalid characters', () => {
    const hashSecure = createMaskora({
      maskingCharacter: '#',
      sensitiveKeys: ['salary'],
    });

    expect(
      hashSecure.mask({
        salary: 75000,
        secret: 'demo-secret',
        password: 'demo-password',
        email: 'arun@gmail.com',
        phone: '9876543210',
        cardNumber: '4111111111111111',
      }),
    ).toEqual({
      salary: '########',
      secret: '########',
      password: '########',
      email: 'a###@gmail.com',
      phone: '######3210',
      cardNumber: '############1111',
    });

    const unicodeSecure = createMaskora({ maskingCharacter: '•' });
    expect(unicodeSecure.mask({ password: 'pw', email: 'arun@gmail.com' })).toEqual({
      password: '••••••••',
      email: 'a•••@gmail.com',
    });

    const emojiSecure = createMaskora({ maskingCharacter: '🔒' });
    expect(emojiSecure.mask({ phone: '9876543210' })).toEqual({
      phone: '🔒🔒🔒🔒🔒🔒3210',
    });

    expect(() => createMaskora({ maskingCharacter: '' })).toThrow(MaskoraError);
    expect(() => createMaskora({ maskingCharacter: ' ' })).toThrow(MaskoraError);
    expect(() => createMaskora({ maskingCharacter: '##' })).toThrow(MaskoraError);
  });

  it('5. applies custom password replacement', () => {
    const secure = createMaskora({
      strategies: {
        password: {
          replacement: '[HIDDEN]',
        },
      },
    });

    expect(secure.mask({ password: 'demo-password', passwd: 'x' })).toEqual({
      password: '[HIDDEN]',
      passwd: '[HIDDEN]',
    });
  });

  it('6. applies custom token replacement', () => {
    const secure = createMaskora({
      strategies: {
        token: {
          replacement: '[TOKEN REDACTED]',
        },
      },
    });

    const sampleJwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

    expect(
      secure.mask({
        accessToken: 'tok-123',
        payload: sampleJwt,
      }),
    ).toEqual({
      accessToken: '[TOKEN REDACTED]',
      payload: '[TOKEN REDACTED]',
    });
  });

  it('7. configures email local-part visibility safely without exposing full local parts', () => {
    const secureTwo = createMaskora({
      strategies: {
        email: {
          visibleLocalCharacters: 2,
        },
      },
    });

    expect(
      secureTwo.mask({
        email: 'arun@gmail.com',
        shortTwo: 'ab@gmail.com',
        shortOne: 'a@gmail.com',
      }),
    ).toEqual({
      email: 'ar***@gmail.com',
      shortTwo: 'a***@gmail.com',
      shortOne: '*@gmail.com',
    });

    const secureZero = createMaskora({
      strategies: {
        email: {
          visibleLocalCharacters: 0,
        },
      },
    });

    expect(secureZero.mask({ email: 'arun@gmail.com' })).toEqual({
      email: '***@gmail.com',
    });
  });

  it('8. configures phone trailing digit visibility safely without exposing full numbers', () => {
    const secureTwo = createMaskora({
      strategies: {
        phone: {
          visibleLastDigits: 2,
        },
      },
    });

    expect(secureTwo.mask({ phone: '9876543210' })).toEqual({
      phone: '********10',
    });

    const secureZero = createMaskora({
      strategies: {
        phone: {
          visibleLastDigits: 0,
        },
      },
    });

    expect(secureZero.mask({ phone: '9876543210' })).toEqual({
      phone: '**********',
    });

    const secureExcess = createMaskora({
      strategies: {
        phone: {
          visibleLastDigits: 10,
        },
      },
    });

    expect(secureExcess.mask({ phone: '9876543210' })).toEqual({
      phone: '[REDACTED]',
    });
  });

  it('9. disables email value detector when detectors.email is false', () => {
    const secure = createMaskora({
      detectors: { email: false },
    });

    expect(
      secure.mask({
        contact: 'arun@gmail.com',
        email: 'arun@gmail.com',
      }),
    ).toEqual({
      contact: 'arun@gmail.com',
      email: 'a***@gmail.com',
    });
  });

  it('10. disables phone value detector when detectors.phone is false', () => {
    const secure = createMaskora({
      detectors: { phone: false },
    });

    expect(
      secure.mask({
        contact: '+1 (555) 123-4567',
        phone: '9876543210',
      }),
    ).toEqual({
      contact: '+1 (555) 123-4567',
      phone: '******3210',
    });
  });

  it('11. disables JWT value detector when detectors.jwt is false', () => {
    const secure = createMaskora({
      detectors: { jwt: false },
    });
    const sampleJwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';

    expect(
      secure.mask({
        note: sampleJwt,
        accessToken: sampleJwt,
      }),
    ).toEqual({
      note: sampleJwt,
      accessToken: '[REDACTED]',
    });
  });

  it('12. disables credit card value detector when detectors.creditCard is false', () => {
    const secure = createMaskora({
      detectors: { creditCard: false },
    });

    expect(
      secure.mask({
        reference: '4111111111111111',
        cardNumber: '4111111111111111',
      }),
    ).toEqual({
      reference: '4111111111111111',
      cardNumber: '************1111',
    });
  });

  it('13. keeps all sensitive keys masked even when all value detectors are disabled', () => {
    const secure = createMaskora({
      sensitiveKeys: ['employeeId'],
      detectors: {
        email: false,
        phone: false,
        jwt: false,
        creditCard: false,
      },
    });

    const result = secure.mask({
      employeeId: 'EMP10234',
      password: 'demo-password',
      email: 'arun@gmail.com',
      phone: '9876543210',
      token: 'tok-123',
      cardNumber: '4111111111111111',
      secret: 'sec-123',
      contact: 'arun@gmail.com',
    });

    expect(result).toEqual({
      employeeId: '[REDACTED]',
      password: '********',
      email: 'a***@gmail.com',
      phone: '******3210',
      token: '[REDACTED]',
      cardNumber: '************1111',
      secret: '[REDACTED]',
      contact: 'arun@gmail.com',
    });
  });

  it('14. applies custom detection patterns without bypassing explicit sensitive keys', () => {
    const secure = createMaskora({
      customPatterns: [
        {
          name: 'employee-id',
          pattern: /EMP\d{5}/g,
          replacement: '[EMPLOYEE ID]',
        },
        {
          name: 'internal-key',
          pattern: /INT-[A-Z]{3}/,
        },
      ],
    });

    expect(
      secure.mask({
        summary: 'Assigned EMP10234 with key INT-XYZ and backup EMP99999',
        password: 'EMP10234',
        secret: 'INT-XYZ',
      }),
    ).toEqual({
      summary: 'Assigned [EMPLOYEE ID] with key [REDACTED] and backup [EMPLOYEE ID]',
      password: '********',
      secret: '[REDACTED]',
    });
  });

  it('15. handles global and sticky RegExp patterns safely without mutating caller RegExp state', () => {
    const globalRegex = /EMP\d{5}/g;
    globalRegex.lastIndex = 7;

    const stickyRegex = /STK-\d{3}/y;
    stickyRegex.lastIndex = 4;

    const secure = createMaskora({
      customPatterns: [
        { name: 'global-emp', pattern: globalRegex, replacement: '[EMP]' },
        { name: 'sticky-tok', pattern: stickyRegex, replacement: '[STK]' },
      ],
    });

    const first = secure.mask({ a: 'EMP10234', b: 'STK-123 tail' });
    const second = secure.mask({ a: 'EMP10234', b: 'STK-123 tail' });

    expect(first).toEqual({ a: '[EMP]', b: '[STK] tail' });
    expect(second).toEqual({ a: '[EMP]', b: '[STK] tail' });
    expect(globalRegex.lastIndex).toBe(7);
    expect(stickyRegex.lastIndex).toBe(4);
  });

  it('16. handles zero-length RegExp matches safely without hanging or corrupting strings', () => {
    const secure = createMaskora({
      customPatterns: [
        { name: 'empty-group', pattern: /(?:)/g, replacement: '[X]' },
        { name: 'optional-digits', pattern: /\d*/g, replacement: '[NUM]' },
        { name: 'sticky-zero', pattern: /z*/y, replacement: '[Z]' },
      ],
    });

    expect(secure.mask({ text: 'abc123def', plain: 'hello' })).toEqual({
      text: 'abc[NUM]def',
      plain: 'hello',
    });
  });

  it('17. executes field-specific custom masking strategies with normalized key precedence', () => {
    const secure = createMaskora({
      sensitiveKeys: ['employeeId'],
      customStrategies: {
        employeeId: (value) =>
          typeof value === 'string' ? `[EMPLOYEE:${value.slice(0, 3)}]` : '[EMPLOYEE]',
        password: () => '[CUSTOM PW]',
      },
    });

    expect(
      secure.mask({
        employeeId: 'EMP10234',
        employee_id: 'EMP99999',
        password: 'demo-password',
        name: 'Arun',
      }),
    ).toEqual({
      employeeId: '[EMPLOYEE:EMP]',
      employee_id: '[EMPLOYEE:EMP]',
      password: '[CUSTOM PW]',
      name: 'Arun',
    });
  });

  it('18. fails safely when custom strategies throw or return invalid/original values without leaking secrets', () => {
    const rawSecret = 'RAW_SECRET_999';

    const throwingSecure = createMaskora({
      customStrategies: {
        apiKey: (value) => {
          throw new Error(`Failed for ${String(value)}`);
        },
      },
    });

    let thrownErr: unknown;
    try {
      throwingSecure.mask({ apiKey: rawSecret });
    } catch (err) {
      thrownErr = err;
    }
    expect(thrownErr).toBeInstanceOf(MaskoraError);
    expect((thrownErr as Error).message).not.toContain(rawSecret);

    const emptyReturnSecure = createMaskora({
      customStrategies: {
        apiKey: () => '   ',
      },
    });
    expect(() => emptyReturnSecure.mask({ apiKey: rawSecret })).toThrow(MaskoraError);

    const identityReturnSecure = createMaskora({
      customStrategies: {
        apiKey: (value) => String(value),
      },
    });
    expect(() => identityReturnSecure.mask({ apiKey: rawSecret })).toThrow(MaskoraError);
  });

  it('19. validates invalid configuration values', () => {
    expect(() => createMaskora(null as unknown as Record<string, unknown>)).toThrow(MaskoraError);
    expect(() => createMaskora({ replacement: '' })).toThrow(MaskoraError);
    expect(() => createMaskora({ maxDepth: 0 })).toThrow(MaskoraError);
    expect(() => createMaskora({ maxDepth: 1.5 })).toThrow(MaskoraError);
    expect(() => createMaskora({ sensitiveKeys: [''] })).toThrow(MaskoraError);
    expect(() => createMaskora({ sensitiveKeys: ['---'] })).toThrow(MaskoraError);
    expect(() => createMaskora({ sensitiveKeys: 'password' as unknown as string[] })).toThrow(
      MaskoraError,
    );
    expect(() => createMaskora({ detectors: { email: 'yes' as unknown as boolean } })).toThrow(
      MaskoraError,
    );
    expect(() =>
      createMaskora({
        customPatterns: [{ name: '', pattern: /abc/ }],
      }),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        customPatterns: [{ name: 'bad', pattern: 'abc' as unknown as RegExp }],
      }),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        customStrategies: {
          badKey: 'not-a-function' as unknown as (v: unknown) => string,
        },
      }),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        customStrategies: {
          employeeId: () => '[A]',
          employee_id: () => '[B]',
        },
      }),
    ).toThrow(MaskoraError);
  });

  it('20. rejects negative and non-integer visibility counts', () => {
    expect(() => createMaskora({ strategies: { email: { visibleLocalCharacters: -1 } } })).toThrow(
      MaskoraError,
    );
    expect(() => createMaskora({ strategies: { email: { visibleLocalCharacters: 1.5 } } })).toThrow(
      MaskoraError,
    );
    expect(() => createMaskora({ strategies: { phone: { visibleLastDigits: -2 } } })).toThrow(
      MaskoraError,
    );
    expect(() => createMaskora({ strategies: { creditCard: { visibleLastDigits: -1 } } })).toThrow(
      MaskoraError,
    );
  });

  it('21. rejects unknown configuration properties and getter options', () => {
    expect(() =>
      createMaskora({ unknownOption: true } as unknown as Record<string, unknown>),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        detectors: { ssn: true } as unknown as Record<string, boolean>,
      }),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        strategies: { unknownCategory: { replacement: '[X]' } } as unknown as Record<
          string,
          unknown
        >,
      }),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        strategies: { email: { unknownField: 1 } } as unknown as Record<string, unknown>,
      }),
    ).toThrow(MaskoraError);
    expect(() =>
      createMaskora({
        customPatterns: [
          { name: 'emp', pattern: /EMP\d+/, extra: true } as unknown as {
            name: string;
            pattern: RegExp;
          },
        ],
      }),
    ).toThrow(MaskoraError);

    const optionsWithGetter = {};
    Object.defineProperty(optionsWithGetter, 'replacement', {
      enumerable: true,
      get: () => '[X]',
    });
    expect(() => createMaskora(optionsWithGetter)).toThrow(MaskoraError);
  });

  it('22. keeps instance configuration immutable against post-creation caller mutations', () => {
    const sensitiveKeys = ['employeeId'];
    const detectors = { email: true, phone: true, jwt: true, creditCard: true };
    const pattern = /EMP\d{5}/g;
    const customPatterns = [{ name: 'emp', pattern, replacement: '[EMP]' }];
    const customStrategies = {
      badgeCode: () => '[BADGE]',
    };
    const options = {
      sensitiveKeys,
      detectors,
      customPatterns,
      customStrategies,
    };

    const secure = createMaskora(options);
    expect(Object.isFrozen(secure)).toBe(true);

    sensitiveKeys.push('department');
    detectors.email = false;
    pattern.lastIndex = 9;
    customPatterns.push({ name: 'dept', pattern: /Engineering/g, replacement: '[DEPT]' });
    customStrategies.badgeCode = () => '[TAMPERED]';

    const result = secure.mask({
      employeeId: 'EMP10234',
      department: 'Engineering',
      contact: 'arun@gmail.com',
      badgeCode: 'B-99',
      note: 'EMP10234',
    });

    expect(result).toEqual({
      employeeId: '[REDACTED]',
      department: 'Engineering',
      contact: 'a***@gmail.com',
      badgeCode: '[BADGE]',
      note: '[EMP]',
    });
  });

  it('23. never mutates original input objects when using createMaskora', () => {
    const secure = createMaskora({ sensitiveKeys: ['salary'] });
    const original = {
      name: 'Arun',
      salary: 75000,
      nested: { email: 'arun@gmail.com' },
    };

    const result = secure.mask(original);

    expect(result).not.toBe(original);
    expect(result.nested).not.toBe(original.nested);
    expect(original.salary).toBe(75000);
    expect(original.nested.email).toBe('arun@gmail.com');
  });

  it('24. handles security edge cases: getters, circular refs, __proto__, and Error messages', () => {
    const getterSpy = vi.fn(() => 'should-never-run');
    const secure = createMaskora({
      sensitiveKeys: ['salary'],
      detectors: { email: false },
      customPatterns: [{ name: 'emp', pattern: /EMP\d{5}/g, replacement: '[EMP]' }],
    });

    const payload: Record<string, unknown> = {
      salary: 75000,
      err: new Error('Failure for EMP10234 and arun@gmail.com'),
    };
    payload.self = payload;
    Object.defineProperty(payload, 'secretGetter', {
      enumerable: true,
      get: getterSpy,
    });

    const result = secure.mask(payload);

    expect(getterSpy).not.toHaveBeenCalled();
    expect(result.salary).toBe('[REDACTED]');
    expect(result.self).toBe('[Circular]');
    expect(result.err).toEqual({
      name: 'Error',
      message: 'Failure for [EMP] and arun@gmail.com',
    });
  });
});
