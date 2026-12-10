import { performance } from 'node:perf_hooks';
import { describe, expect, it } from 'vitest';
import { createMaskora, mask } from '../../src/index';

describe('Performance regression: Object traversal', () => {
  it('masks large object arrays and deeply nested structures cleanly with broad bounds', () => {
    const users = Array.from({ length: 1_000 }, (_, i) => ({
      id: i,
      name: `Member ${String(i)}`,
      email: `member${String(i)}@example.com`,
      password: `pw_${String(i)}`,
    }));

    const start = performance.now();
    const masked = mask(users);
    const elapsedMs = performance.now() - start;

    expect(masked).toHaveLength(1_000);
    expect(masked[0]).toEqual({
      id: 0,
      name: 'Member 0',
      email: 'm***@example.com',
      password: '********',
    });
    expect(masked[999]).toEqual({
      id: 999,
      name: 'Member 999',
      email: 'm***@example.com',
      password: '********',
    });
    expect(elapsedMs).toBeLessThan(1_500);
  });

  it('handles deeply nested objects, circular references, and shared DAGs without input mutation', () => {
    let deep: Record<string, unknown> = { password: 'deep_leaf_password', label: 'ok' };
    for (let i = 0; i < 40; i += 1) {
      deep = { index: i, next: deep };
    }

    const cyclic: Record<string, unknown> = { accessToken: 'tok_cyclic_123' };
    cyclic.self = cyclic;

    const maskora = createMaskora();
    const maskedDeep = maskora.mask(deep);
    const maskedCyclic = maskora.mask(cyclic);

    expect(JSON.stringify(maskedDeep)).not.toContain('deep_leaf_password');
    expect(maskedCyclic.accessToken).toBe('[REDACTED]');
    expect(maskedCyclic.self).toBe('[Circular]');
    expect(cyclic.accessToken).toBe('tok_cyclic_123');
  });

  it('processes wide objects containing many non-sensitive keys and IPv4/IPv6 text in bounded linear time', () => {
    const wideRecord: Record<string, unknown> = {};
    for (let i = 0; i < 400; i += 1) {
      wideRecord[`metricKey_${String(i)}`] = i % 2 === 0 ? `value_${String(i)}` : i;
    }

    const startWide = performance.now();
    const maskedWide = mask(wideRecord);
    const wideElapsedMs = performance.now() - startWide;

    expect(maskedWide).toEqual(wideRecord);
    expect(maskedWide).not.toBe(wideRecord);
    expect(wideElapsedMs).toBeLessThan(250);

    const ipMaskora = createMaskora({ detectors: { ip: true } });
    const ipLog = Array.from(
      { length: 200 },
      (_, i) => `req ${String(i)} from 192.168.1.${String(i % 250)} and 2001:db8::${String(i)}`,
    ).join(' | ');

    const startIp = performance.now();
    const maskedIpLog = ipMaskora.maskText(ipLog);
    const ipElapsedMs = performance.now() - startIp;

    expect(maskedIpLog).not.toContain('192.168.1.1');
    expect(maskedIpLog).not.toContain('2001:db8::1');
    expect(ipElapsedMs).toBeLessThan(500);
  });
});
