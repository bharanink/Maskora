import { createMaskora, mask } from '../src/index';

/**
 * Basic Phase 3 example demonstrating both `mask()` and `createMaskora()` using synthetic values.
 */
const customerRecord = {
  name: 'Arun',
  email: 'arun@gmail.com',
  password: 'example-only-password',
  employeeId: 'EMP10234',
  salary: 75000,
  tokenCount: 2,
  account: {
    accessToken: 'example-only-token',
    phone: '9876543210',
  },
};

// Default zero-config masking
const defaultSafe = mask(customerRecord);

// Configured Maskora instance
const secure = createMaskora({
  sensitiveKeys: ['employeeId', 'salary'],
  strategies: {
    password: { replacement: '[HIDDEN]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
  },
  customPatterns: [
    {
      name: 'employee-id',
      pattern: /EMP\d{5}/g,
      replacement: '[EMPLOYEE ID]',
    },
  ],
});

const customSafe = secure.mask(customerRecord);

console.info('Default mask output:', defaultSafe);
console.info('Configured mask output:', customSafe);
