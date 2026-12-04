import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const entryPoint = resolve(workspaceRoot, 'benchmarks', 'index.ts');
const cacheParent = resolve(workspaceRoot, 'benchmarks', '.cache');
mkdirSync(cacheParent, { recursive: true });
const tempDir = mkdtempSync(join(cacheParent, 'run-'));
const outFile = join(tempDir, 'bench-bundle.mjs');

try {
  await esbuild.build({
    entryPoints: [entryPoint],
    bundle: true,
    platform: 'node',
    target: 'node18',
    format: 'esm',
    outfile: outFile,
    external: ['pino', 'winston', 'express', 'fastify', '@nestjs/common', '@nestjs/core', 'rxjs'],
  });

  const args = process.argv.slice(2);
  const res = spawnSync(process.execPath, ['--expose-gc', outFile, ...args], {
    stdio: 'inherit',
    cwd: workspaceRoot,
  });

  process.exitCode = res.status ?? 1;
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
