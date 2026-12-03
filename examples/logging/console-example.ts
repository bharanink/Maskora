/**
 * Opt-in Node.js console wrapper using `createMaskoraConsole()`.
 * Does not modify `globalThis.console`.
 *
 * Package installation (once published):
 *   npm install maskora
 *   // import { createMaskoraConsole } from 'maskora/console';
 */

import { createMaskora } from '../../src/index';
import { createMaskoraConsole } from '../../src/integrations/console/index';

const maskora = createMaskora();
const safeConsole = createMaskoraConsole({ maskora });

safeConsole.log('User login:', {
  email: 'john@example.com',
  password: 'sample-password',
});

safeConsole.error('Auth failed:', {
  accessToken: 'sample-access-token',
});
