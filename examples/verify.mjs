import { spawnSync } from 'node:child_process';
import console from 'node:console';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import * as esbuild from 'esbuild';

const workspaceRoot = resolve(import.meta.dirname, '..');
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
    } else if (entry.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files.sort();
}

const examples = collectExampleFiles(examplesRoot);

try {
  for (let i = 0; i < examples.length; i += 1) {
    const entryPath = examples[i];
    const rel = relative(workspaceRoot, entryPath);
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

    const result = spawnSync(process.execPath, [outFile], {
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
