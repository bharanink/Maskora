---
title: Contributing Guide
description: How to contribute code, detection rules, integrations, tests, and documentation to Maskora safely using synthetic fixtures and automated checks.
---

# Contributing to Maskora

Thank you for helping improve **Maskora** (_Protect Sensitive Data. Simplify Development._).

## 1. Development Environment

- **Node.js:** `>= 18.0.0` (CI validates Node.js LTS `18`, `20`, and `22`)
- **Package Manager:** `npm` (`npm install` or `npm ci`)

Clone and verify the repository locally:

```bash
git clone https://github.com/bharanink/Maskora.git
cd Maskora
npm install
npm run check
```

## 2. Branch & Commit Conventions

- **Branch naming:** Create focused branches off `main`:
  - `feature/<topic>` for new capabilities or documentation updates
  - `fix/<topic>` for bug fixes
  - `docs/<topic>` for standalone documentation changes
  - `test/<topic>` for regression tests
- **Never push directly to `main`.** Always open a pull request for review.
- **Commit format:** Scoped Conventional Commits (`feat(core): ...`, `fix(detectors): ...`, `test(security): ...`, `docs(api): ...`, `ci: ...`).

## 3. Validation Commands

Run the standard verification pipeline before opening or updating any pull request:

```bash
npm run check
```

Individual commands:

| Command                    | Purpose                                                                           |
| -------------------------- | --------------------------------------------------------------------------------- |
| `npm run format:check`     | Verify Prettier formatting across code and Markdown                               |
| `npm run lint`             | Run ESLint across the repository                                                  |
| `npm run typecheck`        | Run strict `tsc --noEmit`                                                         |
| `npm run build`            | Build dual ESM/CJS bundles and declarations into `dist/`                          |
| `npm test`                 | Run all Vitest test suites                                                        |
| `npm run test:coverage`    | Run tests with V8 coverage (`@vitest/coverage-v8`)                                |
| `npm run test:security`    | Run dedicated security regression tests                                           |
| `npm run test:integration` | Run logger and HTTP framework integration suites                                  |
| `npm run test:types`       | Run `tsc --noEmit`, type tests, DX export tests, and consumer compatibility tests |
| `npm run examples:check`   | Execute runnable JavaScript and TypeScript examples                               |
| `npm run docs:build`       | Build the VitePress static documentation site and sitemap                         |
| `npm run docs:check`       | Validate internal links, sitemap XML, `robots.txt`, JSON-LD, and SEO metadata     |
| `npm run benchmark`        | Run the Phase 8 benchmark suite                                                   |
| `npm pack --dry-run`       | Inspect files shipped in the npm tarball                                          |

## 4. Writing Tests & Detection Rules

- **Synthetic Data Only:** Never commit real credentials, personal emails, payment cards, or production tokens. Use synthetic test values (see [`tests/fixtures/sensitive-fixtures.ts`](https://github.com/bharanink/Maskora/blob/main/tests/fixtures/sensitive-fixtures.ts)).
- **Non-Mutation & Security Regressions:** Confirm original inputs are never mutated, getters are avoided cleanly, circular references emit `"[Circular]"`, and custom regex ReDoS tests run isolated in a child process.
- **Detectors & Integrations:** Keep built-in detectors linear-time with boolean/counter false-positive guards, avoid global monkey-patching, and keep third-party frameworks as optional peer dependencies.

## 5. Security Disclosures

Please do **not** report security vulnerabilities in public GitHub issues or pull requests. Submit coordinated private disclosures through [GitHub Security Advisories](https://github.com/bharanink/Maskora/security/advisories/new) following [SECURITY.md](https://github.com/bharanink/Maskora/blob/main/SECURITY.md).

## 6. Supporting Maskora

Maskora is free and MIT-licensed. If it helps keep credentials and PII out of your Node.js logs, consider supporting ongoing maintenance via [Buy Me a Coffee](https://buymeacoffee.com/bharanink).
