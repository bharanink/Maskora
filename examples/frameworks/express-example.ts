/**
 * Express middleware integration using `maskoraExpress()`.
 *
 * Package installation (once published):
 *   npm install maskora express
 *   // import { createMaskora } from 'maskora';
 *   // import { maskoraExpress } from 'maskora/express';
 */

import { type AddressInfo } from 'node:net';
import express, { type Request, type Response } from 'express';
import { createMaskora } from '../../src/index';
import { maskoraExpress } from '../../src/integrations/express/index';

async function main(): Promise<void> {
  const app = express();
  const maskora = createMaskora({ sensitiveKeys: ['employeeId'] });

  app.use(express.json());
  app.use(maskoraExpress({ maskora }));

  app.post('/login', (req: Request, res: Response) => {
    res.json({
      sanitizedBody: req.maskora?.body,
      sanitizedHeaders: req.maskora?.headers,
    });
  });

  const server = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => {
      resolve(s);
    });
  });

  try {
    const addr = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${String(addr.port)}/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer sample-auth-token',
      },
      body: JSON.stringify({
        email: 'john@example.com',
        password: 'sample-password',
        employeeId: 'EMP-10234',
      }),
    });

    console.info('Express response:', await response.json());
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }
}

await main();
