import { Writable } from 'node:stream';
import express, { type NextFunction, type Request, type Response } from 'express';
import Fastify from 'fastify';
import pino from 'pino';
import winston from 'winston';
import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import { createMaskoraConsole } from '../../src/integrations/console/index';
import { maskoraExpress } from '../../src/integrations/express/index';
import { maskoraFastify } from '../../src/integrations/fastify/index';
import { createMaskoraPino } from '../../src/integrations/pino/index';
import { createMaskoraWinston } from '../../src/integrations/winston/index';

const MESSAGE_SYMBOL = Symbol.for('message');

describe('Security: Logger and framework integration verification', () => {
  it('ensures Pino, Winston, and Console wrappers never emit raw secrets in logs', () => {
    const rawPassword = 'LOG_RAW_PASSWORD_777';
    const rawToken = 'LOG_RAW_TOKEN_777';
    const rawAuth = 'Bearer LOG_AUTH_SECRET_777';

    // Pino
    const pinoChunks: string[] = [];
    const pinoStream = new Writable({
      write(chunk: Buffer | string, _enc, cb) {
        pinoChunks.push(chunk.toString());
        cb();
      },
    });
    const safePino = createMaskoraPino(pino({ level: 'info' }, pinoStream));
    const pinoChild = safePino.child({ apiKey: rawToken });
    pinoChild.info(
      { password: rawPassword, headers: { Authorization: rawAuth } },
      `Failed with password ${rawPassword}`,
    );

    const pinoOutput = pinoChunks.join('');
    expect(pinoOutput).not.toContain(rawPassword);
    expect(pinoOutput).not.toContain(rawToken);
    expect(pinoOutput).not.toContain('LOG_AUTH_SECRET_777');

    // Winston
    const winstonChunks: string[] = [];
    const winstonStream = new Writable({
      objectMode: true,
      write(chunk: Record<string | symbol, unknown>, _enc, cb) {
        const msg = chunk[MESSAGE_SYMBOL];
        if (typeof msg === 'string') {
          winstonChunks.push(msg);
        }
        cb();
      },
    });
    const rawWinston = winston.createLogger({
      level: 'info',
      format: winston.format.json(),
    });
    rawWinston.pipe(winstonStream);
    const safeWinston = createMaskoraWinston(rawWinston);
    safeWinston.info('Login event', {
      password: rawPassword,
      accessToken: rawToken,
      headers: { Authorization: rawAuth },
    });

    const winstonOutput = winstonChunks.join('');
    expect(winstonOutput).not.toContain(rawPassword);
    expect(winstonOutput).not.toContain(rawToken);
    expect(winstonOutput).not.toContain('LOG_AUTH_SECRET_777');

    // Console
    const consoleSpy = {
      log: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    };
    const safeConsole = createMaskoraConsole({ target: consoleSpy });
    safeConsole.error('Auth error:', {
      password: rawPassword,
      accessToken: rawToken,
      headers: { Authorization: rawAuth },
    });

    const consoleSerialized = JSON.stringify(consoleSpy.error.mock.calls);
    expect(consoleSerialized).not.toContain(rawPassword);
    expect(consoleSerialized).not.toContain(rawToken);
    expect(consoleSerialized).not.toContain('LOG_AUTH_SECRET_777');
  });

  it('ensures Express and Fastify integrations prevent raw secret leakage in masked requests and errors', async () => {
    const rawPassword = 'HTTP_RAW_PASSWORD_888';
    const rawToken = 'HTTP_RAW_TOKEN_888';
    const rawAuth = 'Bearer HTTP_AUTH_SECRET_888';

    // Fastify check via inject
    const fastifyApp = Fastify();
    await fastifyApp.register(maskoraFastify);
    fastifyApp.post('/submit', (request) => request.maskora);

    const fastifyRes = await fastifyApp.inject({
      method: 'POST',
      url: `/submit?access_token=${rawToken}`,
      headers: {
        authorization: rawAuth,
        'content-type': 'application/json',
      },
      payload: {
        password: rawPassword,
        nested: [{ accessToken: rawToken }],
      },
    });

    expect(fastifyRes.statusCode).toBe(200);
    expect(fastifyRes.body).not.toContain(rawPassword);
    expect(fastifyRes.body).not.toContain(rawToken);
    expect(fastifyRes.body).not.toContain('HTTP_AUTH_SECRET_888');
    await fastifyApp.close();

    // Express check including malicious error propagation
    const expressApp = express();
    const throwingMaskora = createMaskora({
      customStrategies: {
        password: () => {
          throw new Error(`Leaked ${rawPassword}`);
        },
      },
    });
    expressApp.use(express.json());
    expressApp.use(maskoraExpress({ maskora: throwingMaskora }));
    expressApp.post('/submit', (_req: Request, res: Response) => {
      res.json({ ok: true });
    });
    expressApp.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
      res.status(500).json({
        error: err instanceof MaskoraError ? err.message : 'unexpected',
      });
    });

    const srv = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
      const s = expressApp.listen(0, '127.0.0.1', () => {
        resolve(s);
      });
    });

    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${String(port)}/submit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: rawPassword }),
      });
      const text = await res.text();
      expect(res.status).toBe(500);
      expect(text).not.toContain(rawPassword);
    } finally {
      await new Promise<void>((resolve) => {
        srv.close(() => {
          resolve();
        });
      });
    }
  });

  it('keeps createMaskoraPinoOptions and createMaskoraWinstonFormat fail-closed and free of getter execution', async () => {
    const { createMaskoraPinoOptions } = await import('../../src/integrations/pino/index');
    const { createMaskoraWinstonFormat } = await import('../../src/integrations/winston/index');
    const rawSecret = 'Security_Secret_9911!';
    let getterInvoked = false;

    const throwingFormat = createMaskoraWinstonFormat({
      failureMode: 'throw',
      customStrategies: {
        password: () => {
          throw new Error(`leak ${rawSecret}`);
        },
      },
    });

    const infoWithGetter = {
      level: 'info',
      message: 'Login',
      password: rawSecret,
      get trap(): string {
        getterInvoked = true;
        return rawSecret;
      },
    };

    expect(() => throwingFormat.transform(infoWithGetter)).toThrow(MaskoraError);
    expect(getterInvoked).toBe(false);

    const redactFormat = createMaskoraWinstonFormat({
      failureMode: 'redact',
      replacement: '[SAFE_FAIL_CLOSED]',
      customStrategies: {
        password: () => {
          throw new Error(`leak ${rawSecret}`);
        },
      },
    });
    const safeFailOut = redactFormat.transform({
      level: 'error',
      message: 'Login',
      password: rawSecret,
      [Symbol.for('level')]: 'error',
    });
    expect(safeFailOut.password).toBe('[SAFE_FAIL_CLOSED]');
    expect(safeFailOut.message).toBe('Login');
    expect(safeFailOut[Symbol.for('level')]).toBe('error');
    expect(JSON.stringify(safeFailOut)).not.toContain(rawSecret);

    const malformedOut = redactFormat.transform(null as never);
    expect(malformedOut.message).toBe('[SAFE_FAIL_CLOSED]');
    expect(malformedOut.level).toBe('info');

    expect(() =>
      createMaskoraPinoOptions(undefined, {
        get level(): string {
          getterInvoked = true;
          return 'info';
        },
      }),
    ).toThrow(MaskoraError);
    expect(getterInvoked).toBe(false);
  });
});
