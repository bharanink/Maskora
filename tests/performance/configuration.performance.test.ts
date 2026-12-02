import { describe, expect, it } from 'vitest';
import { createMaskora, mask } from '../../src/index';

describe('Performance regression: Configuration & instance isolation', () => {
  it('isolates cached key rules completely across concurrent Maskora instances', () => {
    const instanceA = createMaskora({
      sensitiveKeys: ['employeeId'],
      customStrategies: {
        tenantRef: () => '[A_MASKED]',
      },
    });

    const instanceB = createMaskora({
      sensitiveKeys: ['tenantRef'],
      customStrategies: {
        employeeId: () => '[B_MASKED]',
      },
    });

    const payload = {
      employeeId: 'EMP-1001',
      tenantRef: 'TEN-2002',
      status: 'active',
    };

    for (let i = 0; i < 10; i += 1) {
      expect(instanceA.mask(payload)).toEqual({
        employeeId: '[REDACTED]',
        tenantRef: '[A_MASKED]',
        status: 'active',
      });

      expect(instanceB.mask(payload)).toEqual({
        employeeId: '[B_MASKED]',
        tenantRef: '[REDACTED]',
        status: 'active',
      });

      expect(mask(payload)).toEqual(payload);
    }

    // Originals remain untouched
    expect(payload).toEqual({
      employeeId: 'EMP-1001',
      tenantRef: 'TEN-2002',
      status: 'active',
    });
  });

  it('creates multiple independent instances cleanly without shared mutable state', () => {
    const instances = Array.from({ length: 50 }, (_, idx) =>
      createMaskora({
        sensitiveKeys: [`customField_${String(idx)}`],
        replacement: `[MASK_${String(idx)}]`,
      }),
    );

    expect(instances[0]?.mask({ customField_0: 'sec', customField_1: 'pub' })).toEqual({
      customField_0: '[MASK_0]',
      customField_1: 'pub',
    });
    expect(instances[1]?.mask({ customField_0: 'pub', customField_1: 'sec' })).toEqual({
      customField_0: 'pub',
      customField_1: '[MASK_1]',
    });
  });
});
