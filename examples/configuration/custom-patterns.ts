/**
 * Custom regular-expression detection rules (`customPatterns`) with safe cloning
 * and resource limit configuration (`limits`, `failureMode`).
 *
 * Expected output:
 *   Masked ticket text: 'Assigned [EMP] to internal order [ORD] (reporter: a***@example.com)'
 */

import { createMaskora } from '../../src/index';

const maskora = createMaskora({
  failureMode: 'redact',
  limits: {
    maxDepth: 32,
    maxNodes: 5_000,
    maxStringLength: 32_768,
    maxArrayLength: 1_000,
  },
  customPatterns: [
    { name: 'employeeCode', pattern: /\bEMP-\d{5}\b/g, replacement: '[EMP]' },
    { name: 'internalOrder', pattern: /\bORD-[A-Z0-9]{6}\b/g, replacement: '[ORD]' },
  ],
});

const rawTicket = 'Assigned EMP-10234 to internal order ORD-99AB12 (reporter: arun@example.com)';
const maskedTicket = maskora.maskText(rawTicket);

console.info('Masked ticket text:', maskedTicket);
