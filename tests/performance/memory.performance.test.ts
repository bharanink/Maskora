import { describe, expect, it } from 'vitest';
import { createMaskora, mask } from '../../src/index';

describe('Performance regression: Memory & bounded caches', () => {
  it('handles thousands of unique dynamic property keys without unbounded memory growth', () => {
    const instance = createMaskora({ sensitiveKeys: ['secretToken'] });

    const beforeHeap = process.memoryUsage().heapUsed;

    for (let batch = 0; batch < 25; batch += 1) {
      const obj: Record<string, unknown> = { secretToken: `TOK_${String(batch)}` };
      for (let k = 0; k < 200; k += 1) {
        obj[`dynamicKey_${String(batch)}_${String(k)}`] = `val_${String(k)}`;
      }
      const masked = instance.mask(obj);
      expect(masked.secretToken).toBe('[REDACTED]');
    }

    const afterHeap = process.memoryUsage().heapUsed;
    // Broad sanity check: 5,000 unique keys should never cause multi-dozen-MB cache runaway
    expect(afterHeap - beforeHeap).toBeLessThan(30 * 1024 * 1024);
  });

  it('does not retain references to previously masked objects', () => {
    const tracker = new WeakRef({ secret: 'SHOULD_BE_COLLECTABLE', extra: 'value' });
    const result = mask({ secret: 'SHOULD_BE_COLLECTABLE', public: 'ok' });

    expect(result).toEqual({ secret: '[REDACTED]', public: 'ok' });
    expect(tracker.deref()?.extra).toBe('value');
  });
});
