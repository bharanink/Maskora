/**
 * Custom sensitive field detection using `createMaskora()`, `sensitiveKeys`,
 * and `isSensitiveKey()`.
 *
 * Package installation (once published):
 *   npm install maskora
 *   // import { createMaskora } from 'maskora';
 *
 * Expected output:
 *   isSensitiveKey('employeeId') -> true
 *   Masked record: {
 *     employeeId: '[REDACTED]',
 *     customerReference: '[REDACTED]',
 *     transactionPin: '[REDACTED]',
 *     department: 'Platform Engineering'
 *   }
 */

import { createMaskora } from '../../src/index';

const maskora = createMaskora({
  sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin'],
});

console.info("isSensitiveKey('employeeId'):", maskora.isSensitiveKey('employeeId'));
console.info("isSensitiveKey('department'):", maskora.isSensitiveKey('department'));

const masked = maskora.mask({
  employeeId: 'EMP10234',
  customerReference: 'CUST-8891',
  transactionPin: '4921',
  department: 'Platform Engineering',
});

console.info('Masked record:', masked);
