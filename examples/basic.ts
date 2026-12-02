import { mask } from '../src/index';

/**
 * Basic Phase 2 example using clearly synthetic placeholder values.
 */
const customerRecord = {
  name: 'Arun',
  email: 'arun@gmail.com',
  password: 'example-only-password',
  tokenCount: 2,
  account: {
    accessToken: 'example-only-token',
    phone: '9876543210',
  },
};

const safeRecord = mask(customerRecord);

console.info('Sanitized output:', safeRecord);
