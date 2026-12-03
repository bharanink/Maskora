import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = resolve(__dirname, '..', '..');

describe('DX: Categorized runnable examples & documentation presence', () => {
  it('provides runnable TypeScript examples across basic, config, logging, framework, and advanced categories', () => {
    const expectedExamples = [
      'examples/verify.mjs',
      'examples/basic.ts',
      'examples/basic/simple-masking.ts',
      'examples/basic/custom-keys.ts',
      'examples/configuration/custom-strategies.ts',
      'examples/configuration/custom-patterns.ts',
      'examples/logging/pino-example.ts',
      'examples/logging/winston-example.ts',
      'examples/logging/console-example.ts',
      'examples/frameworks/express-example.ts',
      'examples/frameworks/fastify-example.ts',
      'examples/frameworks/nestjs-example.ts',
      'examples/advanced/error-masking.ts',
      'examples/advanced/circular-objects.ts',
    ];

    for (const relPath of expectedExamples) {
      expect(existsSync(resolve(rootDir, relPath))).toBe(true);
    }
  });

  it('provides Phase 9 documentation guides matching package docs', () => {
    const expectedDocs = [
      'docs/getting-started.md',
      'docs/installation.md',
      'docs/configuration.md',
      'docs/api-reference.md',
      'docs/typescript.md',
      'docs/troubleshooting.md',
      'docs/examples.md',
      'docs/developer-guide.md',
    ];

    for (const relPath of expectedDocs) {
      expect(existsSync(resolve(rootDir, relPath))).toBe(true);
    }
  });
});
