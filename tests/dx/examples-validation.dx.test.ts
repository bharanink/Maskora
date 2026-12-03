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
      'examples/javascript/basic.js',
      'examples/javascript/nested-object.js',
      'examples/javascript/custom-config.js',
      'examples/typescript/basic.ts',
      'examples/typescript/custom-strategy.ts',
      'examples/configuration/custom-strategies.ts',
      'examples/configuration/custom-patterns.ts',
      'examples/logging/pino-example.ts',
      'examples/logging/pino-example.js',
      'examples/logging/winston-example.ts',
      'examples/logging/winston-example.js',
      'examples/logging/console-example.ts',
      'examples/logging/console-example.js',
      'examples/express/example.js',
      'examples/fastify/example.js',
      'examples/nestjs/README.md',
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

  it('provides Phase 9-11 documentation guides matching package docs', () => {
    const expectedDocs = [
      'README.md',
      'CONTRIBUTING.md',
      'SECURITY.md',
      'CHANGELOG.md',
      'docs/getting-started.md',
      'docs/installation.md',
      'docs/configuration.md',
      'docs/api-reference.md',
      'docs/detection.md',
      'docs/masking-strategies.md',
      'docs/security.md',
      'docs/performance.md',
      'docs/faq.md',
      'docs/testing.md',
      'docs/typescript.md',
      'docs/troubleshooting.md',
      'docs/examples.md',
      'docs/developer-guide.md',
      'docs/integrations/pino.md',
      'docs/integrations/winston.md',
      'docs/integrations/console.md',
      'docs/integrations/express.md',
      'docs/integrations/fastify.md',
      'docs/integrations/nestjs.md',
    ];

    for (const relPath of expectedDocs) {
      expect(existsSync(resolve(rootDir, relPath))).toBe(true);
    }
  });
});
