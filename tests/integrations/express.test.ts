import { type AddressInfo } from 'node:net';
import express, { type NextFunction, type Request, type Response } from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import { maskoraExpress } from '../../src/integrations/express/index';

describe('Express integration (maskoraExpress)', () => {
  const servers: { close: (cb?: () => void) => void }[] = [];

  afterEach(async () => {
    while (servers.length > 0) {
      const srv = servers.pop();
      await new Promise<void>((resolve) => {
        if (!srv) {
          resolve();
          return;
        }
        srv.close(() => {
          resolve();
        });
      });
    }
  });

  async function startApp(app: express.Express): Promise<string> {
    return new Promise((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => {
        servers.push(server);
        const addr = server.address() as AddressInfo;
        resolve(`http://127.0.0.1:${String(addr.port)}`);
      });
    });
  }

  it('masks body, headers, query, and nested structures without mutating original req', async () => {
    const app = express();
    const maskora = createMaskora({
      sensitiveKeys: ['employeeId', 'customerReference'],
    });

    app.use(express.json());
    app.use(maskoraExpress({ maskora }));

    let originalPassword: unknown;
    app.post('/login', (req: Request, res: Response) => {
      originalPassword = (req.body as Record<string, unknown>).password;
      res.json({
        masked: req.maskora,
        rawPasswordPreserved: originalPassword === 'secret123',
      });
    });

    const baseUrl = await startApp(app);
    const response = await fetch(`${baseUrl}/login?email=john@gmail.com&access_token=qtok&page=2`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
        cookie: 'sessionId=abc123',
        'x-api-key': 'sk_example_123456',
      },
      body: JSON.stringify({
        email: 'john@gmail.com',
        password: 'secret123',
        employeeId: 'EMP10234',
        customer: {
          phone: '9876543210',
          cards: ['4111111111111111'],
        },
      }),
    });

    const payload = (await response.json()) as {
      masked: {
        body: Record<string, unknown>;
        headers: Record<string, unknown>;
        query: Record<string, unknown>;
        params: Record<string, unknown>;
      };
      rawPasswordPreserved: boolean;
    };

    expect(response.status).toBe(200);
    expect(payload.rawPasswordPreserved).toBe(true);
    expect(payload.masked.body).toEqual({
      email: 'j***@gmail.com',
      password: '********',
      employeeId: '[REDACTED]',
      customer: {
        phone: '******3210',
        cards: ['************1111'],
      },
    });
    expect(payload.masked.headers.authorization).toBe('[REDACTED]');
    expect(payload.masked.headers.cookie).toBe('[REDACTED]');
    expect(payload.masked.headers['x-api-key']).toBe('[REDACTED]');
    expect(payload.masked.headers['content-type']).toBe('application/json');
    expect(payload.masked.query).toEqual({
      email: 'j***@gmail.com',
      access_token: '[REDACTED]',
      page: '2',
    });
  });

  it('masks route params cleanly when registered at app level or route level', async () => {
    const app = express();
    app.use(maskoraExpress());

    app.get('/users/:token/:id', (req: Request, res: Response) => {
      res.json({
        maskedParams: req.maskora?.params,
        rawToken: req.params.token,
      });
    });

    const baseUrl = await startApp(app);
    const response = await fetch(`${baseUrl}/users/secret-route-token/usr_42`);
    const payload = (await response.json()) as {
      maskedParams: Record<string, unknown>;
      rawToken: string;
    };

    expect(payload.maskedParams).toEqual({
      token: '[REDACTED]',
      id: 'usr_42',
    });
    expect(payload.rawToken).toBe('secret-route-token');
  });

  it('supports opt-in replaceRequest safely including Express 5 req.query getter', async () => {
    const app = express();
    app.use(express.json());
    app.use(maskoraExpress({ replaceRequest: true }));

    app.post('/echo', (req: Request, res: Response) => {
      res.json({
        body: req.body as unknown,
        query: req.query,
        authorization: req.headers.authorization,
      });
    });

    const baseUrl = await startApp(app);
    const response = await fetch(`${baseUrl}/echo?access_token=abc123&view=full`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer sample-secret',
      },
      body: JSON.stringify({ password: 'secret123', user: 'Arun' }),
    });

    expect(await response.json()).toEqual({
      body: { password: '********', user: 'Arun' },
      query: { access_token: '[REDACTED]', view: 'full' },
      authorization: '[REDACTED]',
    });
  });

  it('validates invalid options and forwards sanitized MaskoraError without leaking secrets', async () => {
    expect(() => maskoraExpress({ replaceRequest: 'yes' as unknown as boolean })).toThrow(
      MaskoraError,
    );

    const app = express();
    const rawSecret = 'RAW_EXPRESS_SECRET';
    const throwingMaskora = createMaskora({
      customStrategies: {
        secret: () => {
          throw new Error(`Boom ${rawSecret}`);
        },
      },
    });

    app.use(express.json());
    app.use(maskoraExpress({ maskora: throwingMaskora }));
    app.post('/fail', (_req: Request, res: Response) => {
      res.json({ ok: true });
    });
    app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      const message = err instanceof Error ? err.message : 'unknown';
      res.status(500).json({ isMaskoraError: err instanceof MaskoraError, message });
    });

    const baseUrl = await startApp(app);
    const response = await fetch(`${baseUrl}/fail`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret: rawSecret }),
    });

    const body = (await response.json()) as { isMaskoraError: boolean; message: string };
    expect(response.status).toBe(500);
    expect(body.isMaskoraError).toBe(true);
    expect(body.message).not.toContain(rawSecret);
  });
});
