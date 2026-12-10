import { describe, expect, it } from 'vitest';
import {
  MaskoraConfigurationError,
  createMaskora,
  isSafeCustomPattern,
  mask,
  maskText,
} from '../../src/index';
import { isIpv4Value, isIpv6Value } from '../../src/detectors/ip-detector';

describe('Phase 1 v0.1.2 Core Masking Engine Upgrades', () => {
  it('keeps IPv4 and IPv6 masking disabled by default for v0.1.1 backward compatibility', () => {
    const defaultPayload = {
      host: '127.0.0.1',
      loopback6: '::1',
      note: 'Listening on 10.0.0.1 and 2001:db8::1',
    };

    const masked = mask(defaultPayload);
    expect(masked).toEqual(defaultPayload);
    expect(maskText(defaultPayload.note)).toBe(defaultPayload.note);
    expect(createMaskora().diagnostics().activeDetectors).not.toContain('ipv4');
    expect(createMaskora().diagnostics().activeDetectors).not.toContain('ipv6');
  });

  it('masks valid IPv4 addresses when detectors.ipv4 or detectors.ip is enabled and rejects non-IPv4 strings', () => {
    expect(isIpv4Value('0.0.0.0')).toBe(true);
    expect(isIpv4Value('192.168.1.10')).toBe(true);
    expect(isIpv4Value('255.255.255.255')).toBe(true);

    expect(isIpv4Value('256.1.1.1')).toBe(false);
    expect(isIpv4Value('192.168.01.1')).toBe(false);
    expect(isIpv4Value('1.2.3')).toBe(false);
    expect(isIpv4Value('1.2.3.4.5')).toBe(false);
    expect(isIpv4Value('v1.2.3.4')).toBe(false);

    const ipMaskora = createMaskora({
      detectors: { ipv4: true },
      strategies: { ip: { replacement: '[IP]' } },
    });

    expect(ipMaskora.diagnostics().activeDetectors).toContain('ipv4');
    expect(ipMaskora.diagnostics().activeDetectors).not.toContain('ipv6');

    expect(
      ipMaskora.mask({
        clientIp: '192.168.1.42',
        invalidIp: '999.1.1.1',
        semver: 'v1.2.3.4',
        extended: '1.2.3.4.5',
        nested: [{ endpoint: 'https://10.20.30.40:8443/api?client_ip=172.16.0.5&page=1' }],
        loopback6: '::1',
      }),
    ).toEqual({
      clientIp: '[IP]',
      invalidIp: '999.1.1.1',
      semver: 'v1.2.3.4',
      extended: '1.2.3.4.5',
      nested: [{ endpoint: 'https://[IP]:8443/api?client_ip=[IP]&page=1' }],
      loopback6: '::1',
    });

    expect(
      ipMaskora.maskText('Client 192.168.1.10:8080 vs release v1.2.3.4 and bad 300.1.1.1'),
    ).toBe('Client [IP]:8080 vs release v1.2.3.4 and bad 300.1.1.1');
  });

  it('masks valid IPv6 addresses when detectors.ipv6 or detectors.ip is enabled while ignoring timestamps and MACs', () => {
    expect(isIpv6Value('::1')).toBe(true);
    expect(isIpv6Value('2001:0db8:85a3:0000:0000:8a2e:0370:7334')).toBe(true);
    expect(isIpv6Value('2001:db8::1')).toBe(true);
    expect(isIpv6Value('[2001:db8::1]')).toBe(true);
    expect(isIpv6Value('fe80::1%eth0')).toBe(true);
    expect(isIpv6Value('::ffff:192.0.2.128')).toBe(true);

    // Reject timestamps, MAC addresses, malformed double compression, and oversized groups
    expect(isIpv6Value('12:30:00')).toBe(false);
    expect(isIpv6Value('aa:bb:cc:dd:ee:ff')).toBe(false);
    expect(isIpv6Value('fe80::1::2')).toBe(false);
    expect(isIpv6Value('2001:db8:85a3:0:0:8a2e:0370:7334:9999')).toBe(false);
    expect(isIpv6Value('std::vector')).toBe(false);

    const both = createMaskora({
      detectors: { ip: true },
      replacement: '[MASKED]',
    });

    expect(both.diagnostics().activeDetectors).toContain('ipv4');
    expect(both.diagnostics().activeDetectors).toContain('ipv6');

    expect(
      both.mask({
        v6: '2001:db8::1',
        mapped: '::ffff:192.0.2.128',
        v4: '10.10.0.5',
        mac: 'aa:bb:cc:dd:ee:ff',
        clock: '12:30:00',
        msg: 'Bind http://[::1]:8080 and host:2001:db8::9 at 12:30:00 for std::vector',
      }),
    ).toEqual({
      v6: '[MASKED]',
      mapped: '[MASKED]',
      v4: '[MASKED]',
      mac: 'aa:bb:cc:dd:ee:ff',
      clock: '12:30:00',
      msg: 'Bind http://[MASKED]:8080 and host:[MASKED] at 12:30:00 for std::vector',
    });

    // Specific ipv4/ipv6 flag overrides detectors.ip shorthand
    const v6Only = createMaskora({ detectors: { ip: true, ipv4: false } });
    expect(v6Only.mask({ a: '10.0.0.1', b: '::1' })).toEqual({ a: '10.0.0.1', b: '[REDACTED]' });
  });

  it('maintains consistent behavior between mask() and maskText() even when detectors.text is false', () => {
    const standaloneOnly = createMaskora({
      detectors: { text: false, ip: true },
    });

    const dbUri = 'postgres://app:SecretPass123@db.example.test:5432/orders';
    const singleLinePem =
      'Prefix -----BEGIN PRIVATE KEY----- MIIEvgIBADANBgkqhki -----END PRIVATE KEY----- Suffix';
    const cases = [
      'arun@example.com',
      dbUri,
      'https://example.com/callback?token=tok_abc&page=2',
      'sk_example_1234567890abcd',
      '192.168.10.25',
      '2001:db8::42',
      singleLinePem,
      'User arun@example.com logged in cleanly',
    ];

    for (const input of cases) {
      expect(standaloneOnly.mask(input)).toBe(standaloneOnly.maskText(input));
    }

    expect(standaloneOnly.maskText(dbUri)).toBe(
      'postgres://app:[REDACTED]@db.example.test:5432/orders',
    );
    expect(standaloneOnly.maskText(singleLinePem)).toBe('Prefix [REDACTED] Suffix');
    expect(standaloneOnly.maskText('User arun@example.com logged in cleanly')).toBe(
      'User arun@example.com logged in cleanly',
    );
  });

  it('masks extended sensitive keys (passphrase, privateKey, sshKey, pinCode, npm tokens) without false positives', () => {
    const npmTok = ['npm', 'ExampleSyntheticToken1234567890'].join('_');
    const result = mask({
      passphrase: 'vault-passphrase-value',
      sshPassphrase: 'ssh-passphrase-value',
      privateKey: 'raw-private-material',
      signingKey: 'raw-signing-material',
      encryptionKey: 'raw-encryption-material',
      sshKey: 'ssh-ed25519-sample-secret',
      pinCode: '8492',
      npmTokenField: npmTok,
      primaryKey: 'id',
      foreignKey: 'user_id',
      cacheKey: 'users:list:v1',
    });

    expect(result).toEqual({
      passphrase: '********',
      sshPassphrase: '********',
      privateKey: '[REDACTED]',
      signingKey: '[REDACTED]',
      encryptionKey: '[REDACTED]',
      sshKey: '[REDACTED]',
      pinCode: '[REDACTED]',
      npmTokenField: '[REDACTED]',
      primaryKey: 'id',
      foreignKey: 'user_id',
      cacheKey: 'users:list:v1',
    });
  });

  it('safely clones or falls back for URLs with non-URL-safe custom replacements', () => {
    const custom = createMaskora({
      replacement: '[MASKED VALUE]',
      strategies: { password: { replacement: '[PW MASKED]' } },
    });

    const inputUrl = new URL('https://alice:rawpass@example.com/auth?token=abc&page=1');
    const result = custom.mask({ url: inputUrl });

    expect(typeof result.url === 'string' || result.url instanceof URL).toBe(true);
    expect(JSON.stringify(result)).not.toContain('rawpass');
    expect(JSON.stringify(result)).not.toContain('token=abc');
    expect(inputUrl.password).toBe('rawpass');
  });

  it('provides linear-time ReDoS pattern checking and optional strict rejection via rejectUnsafeCustomPatterns', () => {
    const nestedQuantifier = new RegExp(['^(', 'a', '+)+$'].join(''));
    const consecutiveWildcards = new RegExp(['.*', '.*secret'].join(''));

    expect(isSafeCustomPattern(/\bEMP-\d{5}\b/g)).toBe(true);
    expect(isSafeCustomPattern(/^(?:foo|bar)+$/)).toBe(true);
    expect(isSafeCustomPattern(nestedQuantifier)).toBe(false);
    expect(isSafeCustomPattern(consecutiveWildcards)).toBe(false);
    expect(isSafeCustomPattern(new RegExp(['([a-z]+', ')+'].join('')))).toBe(false);

    // Invalid non-boolean rejectUnsafeCustomPatterns fails validation
    expect(() =>
      createMaskora({
        rejectUnsafeCustomPatterns: 'yes' as unknown as boolean,
      }),
    ).toThrow(MaskoraConfigurationError);

    // Unsafe custom pattern rejected cleanly without leaking regex body when strict flag is enabled
    const secretBody = 'TOP_SECRET_NESTED_TOKEN';
    const unsafeWithSecret = new RegExp(`(${secretBody}+)+`);
    let thrown: unknown;
    try {
      createMaskora({
        rejectUnsafeCustomPatterns: true,
        customPatterns: [{ name: 'unsafeRule', pattern: unsafeWithSecret }],
      });
    } catch (err) {
      thrown = err;
    }

    expect(thrown).toBeInstanceOf(MaskoraConfigurationError);
    expect((thrown as Error).message).toContain('customPatterns[0].pattern');
    expect((thrown as Error).message).not.toContain(secretBody);

    // Safe custom patterns succeed cleanly with rejectUnsafeCustomPatterns: true
    const strictSafe = createMaskora({
      rejectUnsafeCustomPatterns: true,
      customPatterns: [{ name: 'emp', pattern: /\bEMP-\d{5}\b/g, replacement: '[EMP]' }],
    });
    expect(strictSafe.getConfiguration().rejectUnsafeCustomPatterns).toBe(true);
    expect(strictSafe.maskText('Worker EMP-12345 logged in')).toBe('Worker [EMP] logged in');
  });
});
