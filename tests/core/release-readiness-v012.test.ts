import { Writable } from 'node:stream';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  DEFAULT_REDACTION_TEXT,
  MaskoraError,
  MaskoraIntegrationError,
  createMaskContext,
  createMaskora,
  mask,
  maskText,
  resolveConfig,
} from '../../src/index';
import { createSafeConsole } from '../../src/integrations/console/index';
import { createMaskoraPinoOptions } from '../../src/integrations/pino/index';
import { isOptionalPeerAvailable } from '../../src/integrations/shared/optional-peer';
import { createMaskoraWinstonFormat } from '../../src/integrations/winston/index';

describe('Release Readiness: v0.1.1 Backward Compatibility & v0.1.2 Core/Integration Hardening', () => {
  it('preserves v0.1.1 core APIs, defaults, immutability, and built-in detector behavior', () => {
    expect(DEFAULT_REDACTION_TEXT).toBe('[REDACTED]');
    expect(DEFAULT_CONFIG).toEqual({ replacement: '[REDACTED]', maxDepth: 64 });

    const resolved = resolveConfig({ replacement: '[X]', maxDepth: 16 });
    expect(resolved).toEqual({ replacement: '[X]', maxDepth: 16 });
    const ctx = createMaskContext({ config: { maxDepth: 12 } });
    expect(ctx.config.maxDepth).toBe(12);

    const original = {
      password: 'Demo_Password_012!',
      email: 'alice.ops@example.com',
      phone: '+1-555-345-6789',
      jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnX2V4YW1wbGVfZmFrZQ',
      bearer: 'Bearer eyJhbGciOiJIUzI1NiJ9.dGVzdA.c2lnX2V4YW1wbGVfZmFrZQ',
      apiKey: 'sk_test_example_readiness_01234',
      postgres: 'postgresql://dbadmin:DemoPass_123@db.example.com:5432/app',
      mongo: 'mongodb://appuser:DemoPass_456@mongo.example.com:27017/app',
      pemKey:
        '-----BEGIN PRIVATE KEY-----\nMIIBVQIBADANBgkqhkiG9w0BAQEFAA==\n-----END PRIVATE KEY-----',
      safeCount: 42,
      emptyNote: '',
      nullable: null,
      optional: undefined,
      nested: {
        items: [{ token: 'tok_sample_item_999', ok: true }],
      },
    };
    const before = {
      password: original.password,
      nestedToken: original.nested.items[0]?.token,
    };

    const masked = mask(original);

    expect(original.password).toBe(before.password);
    expect(original.nested.items[0]?.token).toBe(before.nestedToken);
    expect(masked.password).toBe('********');
    expect(masked.email).toBe('a***@example.com');
    expect(masked.phone).toMatch(/^\*+6789$/);
    expect(masked.jwt).toBe('[REDACTED]');
    expect(masked.bearer).not.toContain('dGVzdA');
    expect(masked.apiKey).toBe('[REDACTED]');
    expect(masked.postgres).not.toContain('DemoPass_123');
    expect(masked.mongo).not.toContain('DemoPass_456');
    expect(masked.pemKey).toBe('[REDACTED]');
    expect(masked.safeCount).toBe(42);
    expect(masked.emptyNote).toBe('');
    expect(masked.nullable).toBeNull();
    expect(masked.optional).toBeUndefined();
    expect(masked.nested.items[0]).toEqual({ token: '[REDACTED]', ok: true });
  });

  it('supports configurable IPv4/IPv6 masking and custom rules cleanly', () => {
    const ipv6Only = createMaskora({
      detectors: { ipv6: true, ipv4: false },
      sensitiveKeys: ['customerSecret'],
      replacement: '[MASKED]',
      customPatterns: [{ name: 'ticket', pattern: /\bTKT-\d{4}\b/g, replacement: '[TKT]' }],
    });

    const out = ipv6Only.mask({
      customerSecret: 'secret_val',
      clientIpv4: '192.168.10.25',
      clientIpv6: '2001:0db8:85a3:0000:0000:8a2e:0370:7334',
      note: 'Ticket TKT-9081 from 2001:db8::1',
    });

    expect(out.customerSecret).toBe('[MASKED]');
    expect(out.clientIpv4).toBe('192.168.10.25');
    expect(out.clientIpv6).toBe('[MASKED]');
    expect(out.note).toBe('Ticket [TKT] from [MASKED]');
    expect(maskText('Check host 10.0.0.1')).toBe('Check host 10.0.0.1');
  });

  it('handles optional peer detection and fail-closed Pino/Winston edge paths cleanly', () => {
    expect(isOptionalPeerAvailable('maskora-nonexistent-peer-pkg-v012')).toBe(false);
    expect(isOptionalPeerAvailable('pino')).toBe(true);

    // Pino empty-base & child-onChild edge paths including base: null and throwing user onChild
    const sinkLines: string[] = [];
    const dest = new Writable({
      write(chunk: Buffer | string, _enc, cb) {
        sinkLines.push(chunk.toString().trim());
        cb();
      },
    });
    const observedChilds: unknown[] = [];
    const logger = pino(
      createMaskoraPinoOptions(
        { replacement: '[MASKED]' },
        {
          base: null,
          onChild(child) {
            observedChilds.push(child.bindings?.());
          },
        },
      ),
      dest,
    );
    const child = logger.child({ apiKey: 'sk_test_example_child_123' });
    child.info('Ping');
    expect(observedChilds).toHaveLength(1);
    expect(sinkLines[0]).not.toContain('sk_test_example_child_123');
    expect(sinkLines[0]).toContain('[MASKED]');

    // Winston direct Error with enumerable Symbol.for('message') and Symbol.for('level')
    const winstonFmt = createMaskoraWinstonFormat({ replacement: '[MASKED]' });
    const messageSym = Symbol.for('message');
    const levelSym = Symbol.for('level');
    const errEntry = Object.assign(new Error('Failure with token sk_test_example_err_555'), {
      level: 'error',
      apiKey: 'sk_test_example_prop_666',
      [levelSym]: 'error',
      [messageSym]: 'error: Failure with token sk_test_example_err_555',
    });
    const safeErrEntry = winstonFmt.transform(errEntry);
    expect(safeErrEntry).toBeInstanceOf(Error);
    expect(safeErrEntry[levelSym]).toBe('error');
    expect(String(safeErrEntry[messageSym])).not.toContain('sk_test_example_err_555');
    expect((safeErrEntry as unknown as { apiKey: string }).apiKey).toBe('[MASKED]');

    // SafeConsole zero-dependency smoke assertion
    const logs: unknown[][] = [];
    const safeConsole = createSafeConsole({
      target: {
        log: (...args) => logs.push(args),
        info: (...args) => logs.push(args),
        warn: (...args) => logs.push(args),
        error: (...args) => logs.push(args),
        debug: (...args) => logs.push(args),
      },
    });
    safeConsole.debug({ password: 'demo' });
    expect(logs[0]?.[0]).toEqual({ password: '********' });

    // Validate Pino onChild failureMode: 'throw' vs invalid hook
    expect(() =>
      createMaskoraPinoOptions(undefined, {
        onChild: 'invalid' as unknown as () => void,
      }),
    ).toThrow(MaskoraIntegrationError);

    expect(() =>
      createMaskoraPinoOptions({
        failureMode: 'throw',
        customStrategies: {
          password: () => {
            throw new Error('leak Demo_Password_012!');
          },
        },
      }),
    ).not.toThrow(MaskoraError);
  });
});
