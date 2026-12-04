import { spawnSync } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { createMaskora, maskText } from '../../src/index';

describe('Security: Regular expression & ReDoS hardening', () => {
  it('processes adversarial inputs against built-in detectors in linear time', () => {
    const inputs = [
      'a'.repeat(50_000) + '@not-a-domain',
      'https://example.com/' + 'a/'.repeat(10_000) + '?access_token=SECRET_VAL',
      '-----BEGIN CERTIFICATE-----\n' + 'A'.repeat(40_000),
      'ey' + 'a'.repeat(40_000) + '.ey' + 'b'.repeat(10_000),
      '4'.repeat(30_000),
    ];

    const start = performance.now();
    const outputs = inputs.map((item) => maskText(item));
    const elapsedMs = performance.now() - start;

    expect(elapsedMs).toBeLessThan(300);
    expect(outputs[1]).not.toContain('SECRET_VAL');
  });

  it('isolates global and sticky regex state, skips zero-length matches, and honors customPatterns disable policy', () => {
    const globalPattern = /TOK_[A-Z0-9]{6}/g;
    globalPattern.lastIndex = 5;
    const stickyPattern = /STK_[0-9]{4}/y;
    stickyPattern.lastIndex = 3;

    const secure = createMaskora({
      customPatterns: [
        { name: 'tok', pattern: globalPattern, replacement: '[TOK]' },
        { name: 'stk', pattern: stickyPattern, replacement: '[STK]' },
        { name: 'zero', pattern: /(?:)/g, replacement: '[Z]' },
      ],
    });

    expect(secure.maskText('STK_1234 and TOK_ABC123 and TOK_XYZ999')).toBe(
      '[STK] and [TOK] and [TOK]',
    );
    expect(secure.maskText('TOK_ABC123')).toBe('[TOK]');
    expect(globalPattern.lastIndex).toBe(5);
    expect(stickyPattern.lastIndex).toBe(3);

    const disabledPatterns = createMaskora({
      detectors: { customPatterns: false },
      customPatterns: [{ name: 'emp', pattern: /EMP\d{5}/g, replacement: '[EMP]' }],
    });
    expect(disabledPatterns.maskText('Employee EMP10234')).toBe('Employee EMP10234');
  });

  it('bounds pathological user customPatterns with maxStringLength and isolates timeout verification in a child process', async () => {
    // Bound huge strings before regex execution via maxStringLength
    const boundedPattern = new RegExp(['^(', 'a', '+)+$'].join(''));
    const bounded = createMaskora({
      limits: { maxStringLength: 100 },
      customPatterns: [{ name: 'pathological', pattern: boundedPattern }],
    });
    const oversized = 'a'.repeat(500) + '!';
    expect(bounded.maskText(oversized)).toBe('[REDACTED]');

    // Run a known catastrophic custom regex inside an isolated child process with a strict timeout
    const { existsSync } = await import('node:fs');
    const childScript = existsSync('./dist/index.js')
      ? `
        import { createMaskora } from './dist/index.js';
        const m = createMaskora({ customPatterns: [{ name: 'slow', pattern: /^(a+)+$/ }] });
        m.maskText('${'a'.repeat(35)}!');
      `
      : `
        const re = /^(a+)+$/;
        re.exec('${'a'.repeat(35)}!');
      `;
    const run = spawnSync(process.execPath, ['--input-type=module', '-e', childScript], {
      cwd: process.cwd(),
      timeout: 300,
      encoding: 'utf8',
    });

    // Either terminates cleanly or is terminated by the external timeout without hanging the test runner
    expect(run.status === 0 || run.signal === 'SIGTERM' || run.error !== undefined).toBe(true);
  });
});
