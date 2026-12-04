# Contributing to Maskora

Thank you for helping improve **Maskora** (_Protect Sensitive Data. Simplify Development._).

## 1. Development Environment

- **Node.js:** `>= 18.0.0` (CI validates Node.js LTS `18`, `20`, and `22`)
- **Package Manager:** `npm` (install cleanly with `npm install` or `npm ci`)

Clone and verify the local setup:

```bash
git clone https://github.com/bharanink/Maskora.git
cd Maskora
npm install
npm run check
```

## 2. Branch & Commit Conventions

- **Branch naming:** Create focused branches off `main` (or the active integration branch):
  - `feature/<topic>` for new capabilities or documentation phases
  - `fix/<topic>` for bug fixes
  - `docs/<topic>` for standalone documentation improvements
  - `test/<topic>` for regression or test coverage additions
- **Never push directly to `main`.** Open a pull request for review.
- **Commit style:** Use clear, scoped Conventional Commit messages:
  - `feat(core): ...`, `fix(detectors): ...`, `test(security): ...`, `docs(api): ...`, `ci: ...`

## 3. Standard Validation Scripts

Run the full check suite before opening or updating any pull request:

```bash
npm run check
```

Individual commands:

| Command                    | Purpose                                                                          |
| -------------------------- | -------------------------------------------------------------------------------- |
| `npm run format`           | Format code, tests, examples, and Markdown with Prettier                         |
| `npm run format:check`     | Verify Prettier formatting without modifying files                               |
| `npm run lint`             | Run ESLint across the repository                                                 |
| `npm run typecheck`        | Run strict `tsc --noEmit`                                                        |
| `npm run build`            | Build dual ESM/CJS bundles and `.d.ts`/`.d.cts` declarations into `dist/`        |
| `npm test`                 | Run all Vitest test suites under `tests/**/*.test.ts`                            |
| `npm run test:coverage`    | Run all suites with V8 coverage (`@vitest/coverage-v8`)                          |
| `npm run test:security`    | Run dedicated security regression tests (`tests/security`)                       |
| `npm run test:integration` | Run logger and framework integration suites (`tests/integrations`)               |
| `npm run test:types`       | Run `tsc --noEmit` plus TypeScript, DX, and consumer-project compatibility tests |
| `npm run examples:check`   | Execute runnable examples under `examples/`                                      |
| `npm run benchmark`        | Run the Phase 8 benchmark suite (`node benchmarks/run.mjs`)                      |
| `npm pack --dry-run`       | Inspect the files included in the distributable npm tarball                      |

> **Important:** Always run `npm run build` before `npm test`, `npm run test:types`, or `npm run examples:check` if you modified files under `src/`, because export and consumer-compatibility checks import from `dist/`.

## 4. Writing Tests & Security Regressions

1. **Use Synthetic Data Only:** Never commit real passwords, personal emails, customer records, payment cards, or production tokens. Reuse or extend helpers in [`tests/fixtures/sensitive-fixtures.ts`](./tests/fixtures/sensitive-fixtures.ts).
2. **Test Edge Cases & Non-Mutation:** Verify original inputs remain unmutated, getters are not invoked unintentionally, and circular references emit `"[Circular]"`.
3. **Security Regressions:** Add security tests under `tests/security/`. Isolate potentially expensive ReDoS patterns inside a child process with a strict timeout.
4. **Public Compatibility:** When changing exports or types, run `npm run build` followed by `npm run test:types` and `npm pack --dry-run`.

## 5. Adding Detection Rules or Integrations

- **Detection rules (`src/core/rules.ts`, `src/core/detector.ts`, `src/detectors/`):**
  - Keep built-in detectors linear-time and free of nested-quantifier ReDoS risks.
  - Guard against common false positives (for example boolean flags like `hasPassword`, counters like `passwordCount`, or context-free numeric IDs).
  - Add corresponding unit tests, false-positive tests, and security/performance tests.
- **Logger & framework integrations (`src/integrations/`):**
  - Never install global monkey-patches (`globalThis.console`, global logger prototypes, or unscoped request mutation).
  - Reuse shared sanitization helpers (`src/integrations/shared/`) so error handling, `Error` cloning, and `replaceRequest` semantics stay consistent.
  - Keep third-party frameworks and loggers as **optional** `peerDependencies` rather than mandatory runtime dependencies.

## 6. Documentation & Pull Request Requirements

- Update `README.md` and affected files under `docs/` whenever public APIs, options, or limitations change.
- Document only APIs, options, and behaviors that exist in `src/` and are exported cleanly from `package.json`.
- Update or add examples in `examples/` and confirm `npm run examples:check` succeeds.
- Fill out the [Pull Request Template](./.github/PULL_REQUEST_TEMPLATE.md) with accurate, observed command results.

## 7. Security Disclosures

Please do **not** report security vulnerabilities in public issues, discussions, or pull requests. Follow [SECURITY.md](./SECURITY.md) for coordinated private disclosure via GitHub Security Advisories.

## 8. Governance & Code of Conduct

All contributors and maintainers agree to follow [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) and project stewardship guidelines in [GOVERNANCE.md](./GOVERNANCE.md).

## 9. Supporting Maskora

If you find Maskora useful in production or open-source work, you can support ongoing development on [Buy Me a Coffee](https://buymeacoffee.com/bharanink).
