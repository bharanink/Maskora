import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, MaskoraError, createMaskora } from '../../src/index';

describe('Security: Resource exhaustion protection and limits', () => {
  it('validates limits configuration and rejects invalid or duplicate limit values', () => {
    expect(DEFAULT_LIMITS).toEqual({
      maxDepth: 64,
      maxNodes: 10_000,
      maxStringLength: 100_000,
      maxArrayLength: 5_000,
    });

    expect(() => createMaskora({ limits: { maxDepth: 0 } })).toThrow(MaskoraError);
    expect(() => createMaskora({ limits: { maxNodes: -1 } })).toThrow(MaskoraError);
    expect(() => createMaskora({ limits: { maxStringLength: 1.5 } })).toThrow(MaskoraError);
    expect(() => createMaskora({ limits: { maxArrayLength: -10 } })).toThrow(MaskoraError);
    expect(() =>
      createMaskora({ limits: { unknownLimit: 10 } as unknown as Record<string, number> }),
    ).toThrow(MaskoraError);
    expect(() => createMaskora({ maxDepth: 10, limits: { maxDepth: 10 } })).toThrow(MaskoraError);
    expect(() => createMaskora({ maxInputLength: 100, limits: { maxStringLength: 100 } })).toThrow(
      MaskoraError,
    );
  });

  it('enforces maxDepth on deeply nested objects without stack overflow or secret exposure', () => {
    const maskora = createMaskora({ limits: { maxDepth: 25 } });
    let deep: Record<string, unknown> = { password: 'DEEP_SECRET_VALUE' };
    for (let i = 0; i < 100; i += 1) {
      deep = { next: deep };
    }

    const result = maskora.mask(deep);
    const serialized = JSON.stringify(result);

    expect(serialized).not.toContain('DEEP_SECRET_VALUE');
    expect(serialized).toContain('[REDACTED]');
  });

  it('enforces maxArrayLength on dense and giant sparse arrays without OOM or secret leakage', () => {
    const maskora = createMaskora({ limits: { maxArrayLength: 50 } });

    const dense = new Array<string>(200)
      .fill('public')
      .map((val, idx) => (idx === 199 ? { password: 'TAIL_ARRAY_SECRET' } : val));
    const maskedDense = maskora.mask(dense);

    expect(maskedDense.length).toBe(51);
    expect(maskedDense[50]).toBe('[REDACTED]');
    expect(JSON.stringify(maskedDense)).not.toContain('TAIL_ARRAY_SECRET');

    const giantSparse: unknown[] = [];
    giantSparse[50_000_000] = { accessToken: 'SPARSE_SECRET_VALUE' };

    const maskedSparse = maskora.mask(giantSparse);
    expect(maskedSparse.length).toBe(51);
    expect(maskedSparse[50]).toBe('[REDACTED]');
    expect(JSON.stringify(maskedSparse)).not.toContain('SPARSE_SECRET_VALUE');
  });

  it('enforces maxNodes and maxStringLength safely without exposing tail secrets', () => {
    const maskora = createMaskora({
      limits: {
        maxNodes: 20,
        maxStringLength: 120,
      },
    });

    const wideObject: Record<string, unknown> = {};
    for (let i = 0; i < 100; i += 1) {
      wideObject[`field_${String(i)}`] = `SECRET_${String(i)}`;
    }
    const maskedWide = maskora.mask(wideObject);
    expect(maskedWide).toBe('[REDACTED]');

    const longString = `${'x'.repeat(200)} password=LONG_STR_SECRET`;
    const maskedLong = maskora.maskText(longString);
    expect(maskedLong).toBe('[REDACTED]');
    expect(maskedLong).not.toContain('LONG_STR_SECRET');
  });
});
