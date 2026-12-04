import { createMaskora, mask, maskText } from '../src/index';

/**
 * Basic Phase 4 example demonstrating `mask()`, `maskText()`, and `createMaskora()`
 * using synthetic placeholder values.
 */
const customerRecord = {
  name: 'Arun',
  email: 'arun@gmail.com',
  password: 'example-only-password',
  employeeId: 'EMP10234',
  headers: {
    Authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
    'Content-Type': 'application/json',
  },
  callbackUrl: 'https://example.com/login?email=john@gmail.com&access_token=abc123&redirect=/home',
  databaseUri: 'mongodb://admin:examplePass123@localhost:27017/shop',
};

const safeRecord = mask(customerRecord);
const safeLog = maskText('Login failed for user john@gmail.com with password mySecret123');

const secure = createMaskora({
  sensitiveKeys: ['employeeId'],
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: true,
    url: true,
    connectionString: true,
  },
});

const safeCustomRecord = secure.mask(customerRecord);
const safeUrl = secure.maskText('https://example.com?access_token=abc123&redirect=/home');

console.info('Default mask output:', safeRecord);
console.info('Masked text output:', safeLog);
console.info('Configured mask output:', safeCustomRecord);
console.info('Configured URL output:', safeUrl);
