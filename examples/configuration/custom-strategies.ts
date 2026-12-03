/**
 * Custom category replacements, email/phone visibility options, and field-specific
 * `customStrategies` combined with `diagnostics()`.
 *
 * Expected output:
 *   Password -> '[HIDDEN]'
 *   Token    -> '[TOKEN REDACTED]'
 *   Email    -> 'jo***@example.com'
 *   Phone    -> '******3210'
 *   Salary   -> '$***,***'
 */

import { createMaskora, type MaskoraOptions } from '../../src/index';

const options: MaskoraOptions = {
  sensitiveKeys: ['employeeId'],
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
  },
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
  },
  customStrategies: {
    salaryBand: () => '$***,***',
  },
};

const maskora = createMaskora(options);

const masked = maskora.mask({
  employeeId: 'EMP-10234',
  email: 'john@example.com',
  phone: '9876543210',
  password: 'example-password',
  accessToken: 'sample-access-token',
  salaryBand: 'L5-185000',
});

console.info('Masked result:', masked);
console.info('Diagnostics:', maskora.diagnostics());
console.info('Sanitized configuration summary:', maskora.getConfiguration());
