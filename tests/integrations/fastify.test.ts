import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { MaskoraError, createMaskora } from '../../src/index';
import { maskoraFastify } from '../../src/integrations/fastify/index';

describe('Fastify integration (maskoraFastify)', () => {
  it('masks body, headers, query, and params via request.maskora without mutating original request', async () => {
    const app = Fastify();
    const maskora = createMaskora({
      sensitiveKeys: ['employeeId', 'transactionPin'],
      customPatterns: [{ name: 'emp', pattern: /EMP\d{5}/g, replacement: '[EMP]' }],
    });

    await app.register(maskoraFastify, { maskora });

    app.post('/users/:token', (request) => {
      const rawBody = request.body as Record<string, unknown>;
      return {
        masked: request.maskora,
        rawPasswordPreserved: rawBody.password === 'secret123',
        rawTokenPreserved: (request.params as Record<string, unknown>).token === 'route-tok',
      };
    });

    const res = await app.inject({
      method: 'POST',
      url: '/users/route-tok?email=john@gmail.com&refresh_token=ref1&page=1',
      headers: {
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.example.signature',
        'x-api-key': 'sk_example_123456',
        'content-type': 'application/json',
      },
      payload: {
        email: 'john@gmail.com',
        password: 'secret123',
        transactionPin: 9999,
        note: 'Assigned EMP10234',
        items: [{ cardNumber: '4111111111111111' }],
      },
    });

    expect(res.statusCode).toBe(200);
    const json = res.json<{
      masked: {
        body: Record<string, unknown>;
        headers: Record<string, unknown>;
        query: Record<string, unknown>;
        params: Record<string, unknown>;
      };
      rawPasswordPreserved: boolean;
      rawTokenPreserved: boolean;
    }>();

    expect(json.rawPasswordPreserved).toBe(true);
    expect(json.rawTokenPreserved).toBe(true);
    expect(json.masked.body).toEqual({
      email: 'j***@gmail.com',
      password: '********',
      transactionPin: '[REDACTED]',
      note: 'Assigned [EMP]',
      items: [{ cardNumber: '************1111' }],
    });
    expect(json.masked.headers.authorization).toBe('[REDACTED]');
    expect(json.masked.headers['x-api-key']).toBe('[REDACTED]');
    expect(json.masked.headers['content-type']).toBe('application/json');
    expect(json.masked.query).toEqual({
      email: 'j***@gmail.com',
      refresh_token: '[REDACTED]',
      page: '1',
    });
    expect(json.masked.params).toEqual({ token: '[REDACTED]' });

    await app.close();
  }, 15_000);

  it('respects Fastify plugin encapsulation scopes', async () => {
    const app = Fastify();

    await app.register(
      async (scopedApp) => {
        await scopedApp.register(maskoraFastify);
        scopedApp.post('/protected', (request) => ({
          hasMaskora: request.maskora !== undefined,
          body: request.maskora?.body,
        }));
      },
      { prefix: '/scoped' },
    );

    app.post('/public', (request) => ({
      hasMaskora: Boolean(request.maskora),
    }));

    const scopedRes = await app.inject({
      method: 'POST',
      url: '/scoped/protected',
      payload: { password: 'secret' },
    });
    const publicRes = await app.inject({
      method: 'POST',
      url: '/public',
      payload: { password: 'secret' },
    });

    expect(scopedRes.json()).toEqual({
      hasMaskora: true,
      body: { password: '********' },
    });
    expect(publicRes.json()).toEqual({ hasMaskora: false });

    await app.close();
  });

  it('supports opt-in replaceRequest and handles masking errors safely', async () => {
    const app = Fastify();
    await app.register(maskoraFastify, { replaceRequest: true });

    app.post('/echo', (request) => ({
      body: request.body,
      query: request.query,
    }));

    const res = await app.inject({
      method: 'POST',
      url: '/echo?access_token=abc123&ok=1',
      payload: { password: 'secret', name: 'Arun' },
    });
    expect(res.json()).toEqual({
      body: { password: '********', name: 'Arun' },
      query: { access_token: '[REDACTED]', ok: '1' },
    });
    await app.close();

    const badApp = Fastify();
    await expect(
      badApp.register(maskoraFastify, { replaceRequest: 'bad' as unknown as boolean }),
    ).rejects.toThrow(MaskoraError);
    await badApp.close();

    const failingApp = Fastify();
    const rawSecret = 'FASTIFY_RAW_SECRET';
    await failingApp.register(maskoraFastify, {
      maskora: createMaskora({
        customStrategies: {
          secret: () => {
            throw new Error(`Leaked ${rawSecret}`);
          },
        },
      }),
    });
    failingApp.post('/err', () => ({ ok: true }));

    const errRes = await failingApp.inject({
      method: 'POST',
      url: '/err',
      payload: { secret: rawSecret },
    });
    expect(errRes.statusCode).toBe(500);
    expect(errRes.body).not.toContain(rawSecret);
    await failingApp.close();
  });
});
