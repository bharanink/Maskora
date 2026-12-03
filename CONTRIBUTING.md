# Contributing to Maskora

Thank you for helping improve **Maskora** (`Protect Sensitive Data. Simplify Development.`).

## Development Environment

- **Node.js:** `>= 18.0.0` (tested on Node 18, 20, and 22 LTS)
- **Package Manager:** `npm` (install cleanly using `npm install` or `npm ci`)

## Standard Validation Workflow

Run the full check suite before submitting any pull request:

```bash
npm run check
```

Or execute individual checks step-by-step:

```bash
npm run format:check
npm run lint
npm run typecheck
npm run build
npm test
npm run test:coverage
npm run test:security
npm run test:integration
npm run test:types
npm run examples:check
```

## Adding Tests & Security Regressions

1. **Synthetic Data Only:** Never commit real passwords, personal emails, customer records, or production tokens. Reuse or extend helpers in `tests/fixtures/sensitive-fixtures.ts`.
2. **Security Regressions:** Add security tests under `tests/security/`. Isolate potentially expensive ReDoS patterns in a child process with a strict timeout.
3. **Compatibility & Examples:** When changing public APIs or exports, verify `npm run build`, `npm run test:types`, `npm run examples:check`, and `npm pack --dry-run`.
4. **Pull Requests:** Create focused feature branches from `main` (never push directly to `main`), explain behavior changes clearly, and report actual local check/test results.

## Security Disclosures

Please do **not** report security vulnerabilities in public issues or pull requests. Follow [SECURITY.md](./SECURITY.md) for coordinated private disclosure.
