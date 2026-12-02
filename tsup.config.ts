import { defineConfig } from 'tsup';

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    pino: 'src/integrations/pino/index.ts',
    winston: 'src/integrations/winston/index.ts',
    console: 'src/integrations/console/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  sourcemap: true,
  clean: true,
  outDir: 'dist',
  target: 'node18',
  splitting: false,
  treeshake: true,
});
