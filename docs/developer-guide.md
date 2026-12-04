---
title: Developer Guide
description: Repository scripts, dual ESM/CJS distribution layout, and internal architecture notes for Maskora maintainers.
---

# Developer Guide

## 1. Local Setup

```bash
npm install
npm run check
```

## 2. NPM Scripts Reference

| Script                   | Purpose                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------- |
| `npm run dev`            | Watch mode build using `tsup`                                                         |
| `npm run build`          | Compile ESM, CJS, and `.d.ts` / `.d.cts` bundles to `dist/`                           |
| `npm run clean`          | Cross-platform removal of `dist/`                                                     |
| `npm test`               | Run the full Vitest suite                                                             |
| `npm run test:watch`     | Interactive Vitest watch mode                                                         |
| `npm run typecheck`      | Strict `tsc --noEmit` across `src/`, `tests/`, `benchmarks/`, `examples/`             |
| `npm run lint`           | Strict type-checked ESLint across the repository                                      |
| `npm run format`         | Format all tracked source, test, example, and markdown files with Prettier            |
| `npm run format:check`   | Verify formatting without modifying files                                             |
| `npm run examples:check` | Bundle and execute every example in `examples/`                                       |
| `npm run benchmark`      | Run the Phase 8 benchmark suite (`node benchmarks/run.mjs`)                           |
| `npm run check`          | Sequential `typecheck`, `lint`, `format:check`, `test`, `examples:check`, and `build` |

## 3. Package Distribution & Exports

- All 7 entry points (`.`, `./pino`, `./winston`, `./console`, `./express`, `./fastify`, `./nestjs`) build to `dist/` via `tsup.config.ts` targeting Node `>= 18.0.0`.
- `package.json` ships only `dist/`, `README.md`, `LICENSE`, and `SECURITY.md` (`sideEffects: false`, zero runtime dependencies, optional framework/logger peer dependencies).
- Run `npm pack --dry-run` before publishing phases to inspect the tarball contents.

## 4. CLI Tool Evaluation (Phase 9 Decision)

We evaluated adding a CLI (`npx maskora --version`, `npx maskora init`) during Phase 9 and decided **not** to ship a CLI in `v0.1.0`:

1. Maskora is an in-process runtime masking library rather than a static code scanner or file-rewriting tool.
2. Typed `createMaskora(options)` TypeScript configuration provides richer IDE autocomplete and compile-time safety than generating a separate boilerplate file.
3. Deferring a CLI keeps the published tarball minimal with zero extra binary/CLI surface, zero risk of reading developer files or printing unmasked values, and zero CLI dependencies.
