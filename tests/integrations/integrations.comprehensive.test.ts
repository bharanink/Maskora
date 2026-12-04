import express, { type Request, type Response } from 'express';
import Fastify from 'fastify';
import pino from 'pino';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { MaskoraError, MaskoraIntegrationError, createMaskora } from '../../src/index';
import { createMaskoraConsole } from '../../src/integrations/console/index';
import { maskoraExpress } from '../../src/integrations/express/index';
import { maskoraFastify } from '../../src/integrations/fastify/index';
import { MaskoraInterceptor, MaskoraService } from '../../src/integrations/nestjs/index';
import { createMaskoraPino } from '../../src/integrations/pino/index';
import { toSafeError } from '../../src/integrations/shared/safe-error';
import { createMaskoraWinston } from '../../src/integrations/winston/index';
import { FAKE_CREDENTIALS } from '../fixtures/sensitive-fixtures';

describe('Comprehensive Logger & Framework Integration Coverage', () => {
  it('covers Console fallbacks (missing trace/dir) and 0/1/2/3+ argument forwarding', () => {
    const minimalConsole = {
      log: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    };

    const safeConsole = createMaskoraConsole({ target: minimalConsole });
    safeConsole.log();
    safeConsole.info('hello');
    safeConsole.warn('user', { password: FAKE_CREDENTIALS.password });
    safeConsole.debug('a', 'b', { email: FAKE_CREDENTIALS.email });
    safeConsole.trace('fallback trace', { accessToken: 'tok1' });
    safeConsole.dir({ password: FAKE_CREDENTIALS.password });

    expect(minimalConsole.log).toHaveBeenCalledTimes(3); // log() + trace fallback + dir fallback
    expect(minimalConsole.info).toHaveBeenCalledWith('hello');
    expect(minimalConsole.warn).toHaveBeenCalledWith('user', { password: '********' });
    expect(minimalConsole.debug).toHaveBeenCalledWith('a', 'b', { email: 'q***@example.test' });
  });

  it('covers Pino/Winston child() validation errors and toSafeError cause/custom props', () => {
    const noChildPino = {
      trace: vi.fn(),
      debug: vi.fn(),
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      fatal: vi.fn(),
    };
    const wrappedPino = createMaskoraPino(noChildPino);
    expect(() => wrappedPino.child({ a: 1 })).toThrow(MaskoraIntegrationError);

    const noChildWinston = {
      error: vi.fn(),
      warn: vi.fn(),
      info: vi.fn(),
      debug: vi.fn(),
      log: vi.fn(),
    };
    const wrappedWinston = createMaskoraWinston(noChildWinston);
    expect(() => wrappedWinston.child({ a: 1 })).toThrow(MaskoraIntegrationError);

    const err = new Error(`Failed for ${FAKE_CREDENTIALS.email}`, {
      cause: { password: FAKE_CREDENTIALS.password },
    });
    Object.assign(err, { customCode: 'E_AUTH', apiKey: FAKE_CREDENTIALS.stripeKey });

    const safe = toSafeError(err, createMaskora()) as Error & {
      cause?: unknown;
      customCode?: string;
      apiKey?: string;
    };
    expect(safe.message).toBe('Failed for q***@example.test');
    expect(safe.cause).toEqual({ password: '********' });
    expect(safe.customCode).toBe('E_AUTH');
    expect(safe.apiKey).toBe('[REDACTED]');

    // toSafeError fails safely on hostile Error proxies
    const hostileMaskora = {
      mask: () => {
        throw new Error(`boom ${FAKE_CREDENTIALS.password}`);
      },
      maskText: (s: string) => s,
      isSensitiveKey: () => false,
      getConfiguration: () => createMaskora().getConfiguration(),
      diagnostics: () => createMaskora().diagnostics(),
    };
    expect(() => toSafeError(err, hostileMaskora)).toThrow(MaskoraIntegrationError);
  });

  it('proves logging raw Express/Fastify/NestJS request objects is NOT protected unless req.maskora or replaceRequest is used', async () => {
    // Express: raw req.body still has original password when replaceRequest is false (default)
    const expApp = express();
    expApp.use(express.json());
    expApp.use(maskoraExpress());
    expApp.post('/check', (req: Request, res: Response) => {
      res.json({
        rawBody: req.body as unknown,
        maskedBody: req.maskora?.body,
      });
    });

    const srv = await new Promise<ReturnType<express.Express['listen']>>((resolve) => {
      const s = expApp.listen(0, '127.0.0.1', () => {
        resolve(s);
      });
    });
    try {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${String(port)}/check`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password: FAKE_CREDENTIALS.password }),
      });
      const data = (await res.json()) as {
        rawBody: { password: string };
        maskedBody: { password: string };
      };
      expect(data.rawBody.password).toBe(FAKE_CREDENTIALS.password);
      expect(data.maskedBody.password).toBe('********');
    } finally {
      await new Promise<void>((resolve) => {
        srv.close(() => {
          resolve();
        });
      });
    }

    // Fastify: pre-decorated request.maskora idempotency
    const fastify = Fastify();
    fastify.decorateRequest('maskora', undefined);
    await fastify.register(maskoraFastify);
    fastify.post('/fcheck', (req) => ({
      rawBody: req.body,
      maskedBody: req.maskora?.body,
    }));
    const fRes = await fastify.inject({
      method: 'POST',
      url: '/fcheck',
      payload: { password: FAKE_CREDENTIALS.password },
    });
    const fJson = fRes.json<{ rawBody: { password: string }; maskedBody: { password: string } }>();
    expect(fJson.rawBody.password).toBe(FAKE_CREDENTIALS.password);
    expect(fJson.maskedBody.password).toBe('********');
    await fastify.close();

    // NestJS: non-HTTP context passthrough + MaskoraService convenience methods
    const interceptor = new MaskoraInterceptor();
    let handled = false;
    interceptor.intercept(
      { getType: () => 'rpc' } as unknown as Parameters<MaskoraInterceptor['intercept']>[0],
      {
        handle: () => {
          handled = true;
          return of('rpc-ok');
        },
      },
    );
    expect(handled).toBe(true);

    const svc = new MaskoraService({ options: { sensitiveKeys: ['employeeId'] } });
    expect(svc.isSensitiveKey('employeeId')).toBe(true);
    expect(svc.diagnostics().customSensitiveKeyCount).toBe(1);
    expect(svc.getConfiguration().customSensitiveKeyCount).toBe(1);
    expect(svc.maskRequest({ body: { password: 'p' } }).body).toEqual({ password: '********' });
    expect(() => pino({ level: 'silent' })).not.toThrow();
    expect(new MaskoraIntegrationError('x')).toBeInstanceOf(MaskoraError);
  });
});
