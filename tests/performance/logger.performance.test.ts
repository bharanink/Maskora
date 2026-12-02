import { Writable } from 'node:stream';
import { performance } from 'node:perf_hooks';
import pino from 'pino';
import { describe, expect, it } from 'vitest';
import { createMaskoraPino } from '../../src/integrations/pino/index';

describe('Performance regression: Logger integrations', () => {
  it('masks high-volume Pino log entries reliably without leaking secrets', () => {
    const chunks: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer | string, _enc, cb) {
        chunks.push(chunk.toString());
        cb();
      },
    });

    const rawPino = pino({ level: 'info' }, sink);
    const safePino = createMaskoraPino(rawPino);

    const start = performance.now();
    for (let i = 0; i < 250; i += 1) {
      safePino.info(
        {
          reqId: `req_${String(i)}`,
          password: `SECRET_PW_${String(i)}`,
          email: `user${String(i)}@example.com`,
        },
        'Request processed',
      );
    }
    const elapsedMs = performance.now() - start;

    const output = chunks.join('');
    expect(chunks.length).toBe(250);
    expect(output).not.toContain('SECRET_PW_');
    expect(output).toContain('u***@example.com');
    expect(elapsedMs).toBeLessThan(2_000);
  });
});
