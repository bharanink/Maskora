import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const examplesRoot = resolve(workspaceRoot, 'examples');
const cacheParent = resolve(examplesRoot, '.cache');
mkdirSync(cacheParent, { recursive: true });
const tempDir = mkdtempSync(join(cacheParent, 'verify-'));

function collectExampleFiles(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    if (entry === '.cache') {
      continue;
    }
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...collectExampleFiles(full));
    } else if (entry.endsWith('.ts') || (entry.endsWith('.js') && !full.endsWith('verify.mjs'))) {
      files.push(full);
    }
  }
  return files.sort();
}

const examples = collectExampleFiles(examplesRoot);
const hasBuiltJsExamples = examples.some((file) => file.endsWith('.js'));

if (hasBuiltJsExamples && !existsSync(resolve(workspaceRoot, 'dist/index.js'))) {
  console.error('dist/index.js not found. Run `npm run build` before `npm run examples:check`.');
  process.exit(1);
}

try {
  for (let i = 0; i < examples.length; i += 1) {
    const entryPath = examples[i];
    const rel = relative(workspaceRoot, entryPath);

    let targetFile = entryPath;
    if (entryPath.endsWith('.ts')) {
      const outFile = join(tempDir, `example-${String(i)}.mjs`);
      await esbuild.build({
        entryPoints: [entryPath],
        bundle: true,
        platform: 'node',
        target: 'node18',
        format: 'esm',
        outfile: outFile,
        external: [
          'pino',
          'winston',
          'express',
          'fastify',
          '@nestjs/common',
          '@nestjs/core',
          'reflect-metadata',
          'rxjs',
        ],
      });
      targetFile = outFile;
    }

    const result = spawnSync(process.execPath, [targetFile], {
      cwd: workspaceRoot,
      encoding: 'utf8',
    });

    if (result.status !== 0) {
      console.error(`Example failed: ${rel}`);
      if (result.stdout) console.error(result.stdout);
      if (result.stderr) console.error(result.stderr);
      process.exitCode = result.status ?? 1;
      break;
    }

    console.info(`OK ${rel}`);
  }
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
