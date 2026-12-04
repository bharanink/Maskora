---
title: Release Process & npm Publishing Guide
description: Semantic versioning policy, GitHub Actions OIDC Trusted Publishing setup, manual release verification checklist, and v0.1.0 release notes for Maskora.
---

# Release Process & npm Publishing Guide

This document defines Maskora's controlled production release procedure so packages are only published to npm after automated checks, clean tarball testing, tag verification, and explicit maintainer approval.

---

## 1. Semantic Versioning & Initial Version (`0.1.0`)

Maskora follows [Semantic Versioning](https://semver.org/):

- **Pre-`1.0.0` (`0.1.x`):** Used for initial public production readiness while real-world consumer feedback is gathered before committing to `1.0.0` long-term breaking-change guarantees.
- **PATCH (`0.1.1`):** Backward-compatible bug fixes and security patches.
- **MINOR (`0.2.0`):** Backward-compatible new detectors, integrations, or options.
- **MAJOR (`1.0.0` / `2.0.0`):** First long-term stable milestone or breaking public API changes.

Every release must match across all five locations:

1. `package.json` (`"version"`)
2. `src/utils/index.ts` (`PACKAGE_METADATA.version`)
3. `CHANGELOG.md` (`## [<version>]`)
4. Git tag (`v<version>`) and GitHub Release
5. Published npm version

---

## 2. Publishing Security: npm Trusted Publishing (OIDC)

Maskora uses [`.github/workflows/publish-npm.yml`](https://github.com/bharanink/Maskora/blob/main/.github/workflows/publish-npm.yml), which:

- Triggers **only** on `release: [published]` or explicit `workflow_dispatch` with a SemVer tag input (`vX.Y.Z`)—never automatically on pushes to `main` or pull requests.
- Requires manual reviewer approval via a protected GitHub Environment named **`npm-release`**.
- Requests minimal permissions (`contents: read`, `id-token: write`) and generates SLSA npm provenance (`npm publish --provenance --access public`).
- Validates tag/version parity, `CHANGELOG.md` entry existence, clean consumer tarball installation, `npm audit --omit=dev`, and full CI checks before publishing.

### Required One-Time Maintainer Setup (npm & GitHub)

Before the first automated GitHub Actions publish:

1. **Ensure the package exists / Trusted Publisher is linked on npmjs.com:**
   - **Important npm bootstrapping detail:** On npm, per-package Trusted Publishing rules live under an existing package's **Settings -> Trusted Publisher** page on `https://www.npmjs.com`. For the very first `0.1.0` registration of an unclaimed unscoped package name (`maskora`), either:
     - **Option A (Recommended initial bootstrap):** Run the first approved `npm publish --access public` once locally with your 2FA-enabled npm maintainer account (or using a short-lived Automation/Granular token stored temporarily as `NPM_TOKEN` in the protected **`npm-release`** GitHub Environment), then immediately configure **Trusted Publishing (GitHub Actions)** in `https://www.npmjs.com/package/maskora/access` and delete the `NPM_TOKEN` secret so all future releases use pure passwordless OIDC!
     - **Trusted Publisher settings on npmjs.com:**
       - **Organization / Owner:** `bharanink`
       - **Repository:** `Maskora`
       - **Workflow filename:** `publish-npm.yml`
       - **Environment name:** `npm-release`
2. **Create Protected GitHub Environment:**
   - Open GitHub Repository **Settings -> Environments -> New environment -> `npm-release`**.
   - Enable **Required reviewers** and select repository maintainers.
   - Restrict deployment branches/tags to **`main`** and release tags (`v*`).
3. **Never paste or commit npm passwords, OTP codes, or granular access tokens into source files, `.npmrc`, or logs.**

---

## 3. Release Verification Checklist

Before creating a tag or approving `npm-release`:

1. Ensure all release branches are reviewed and merged cleanly into `main`.
2. Run locally cleanly from `main`:

```bash
npm ci
npm run format:check
npm run lint
npm run typecheck
npm run build
npm test
npm run examples:check
npm run test:types
npm audit --omit=dev
npm pack --dry-run
```

3. Verify the generated `.tgz` tarball works cleanly in an external temp directory without optional peer dependencies.
4. Create an annotated Git tag matching `package.json` (`git tag -a v0.1.0 -m "Release v0.1.0"`) and publish the GitHub Release, then approve the **`npm-release`** workflow job.

---

## 4. Prepared GitHub Release Draft (`v0.1.0`)

Use the following factual release notes when creating the GitHub Release for `v0.1.0`:

> **Title:** `Maskora v0.1.0`
> **Tag:** `v0.1.0`
>
> ### Summary
>
> Initial public release of **Maskora** (`maskora`), a zero-dependency Node.js and TypeScript sensitive-data masking and redaction library.
>
> ### Included Features
>
> - **Core Engine:** Immutable `mask()`, `maskText()`, and `createMaskora()` supporting objects, nested arrays, `Map`, `Set`, `URL`, `Headers`, typed buffers, and `Error` instances.
> - **Key & Format Detection:** Normalized field/header/query matching across casing styles plus structural JWT-like tokens (format check only), Luhn-validated credit cards, emails, formatted/contextual phones, recognizable API keys, PEM private keys, database connection strings, URLs, and serialized JSON strings.
> - **Configuration & Strategies:** Built-in strategy formatters (`password`, `email`, `phone`, `token`, `creditCard`, `generic`), `sensitiveKeys`, validated `customStrategies`, `customPatterns`, `limits`, `failureMode` (`'throw' | 'redact'`), `isSensitiveKey()`, `getConfiguration()`, and `diagnostics()`.
> - **Optional Integrations:** `maskora/pino`, `maskora/winston`, `maskora/console`, `maskora/express`, `maskora/fastify`, and `maskora/nestjs` (`0` mandatory runtime dependencies).
> - **Security Hardening:** Iterative stack traversal, circular reference emission (`"[Circular]"`), getter skipping (except verified native `Error.stack`), `__proto__` prototype-pollution protection, resource limits, and fail-closed `MaskoraError` classes.
>
> ### Installation
>
> ```bash
> npm install maskora
> ```
>
> ### Security Limitations
>
> - Automated detection is best-effort and does not detect every arbitrary custom secret without `sensitiveKeys` or `customPatterns`.
> - Integrations are opt-in: wrapped loggers and `req.maskora` do not protect unwrapped `console.log` calls or raw `req.body` accesses (unless `replaceRequest: true` is configured).

---

## 5. Post-Publish Verification Checklist

Immediately after npm confirms publication:

1. Verify registry metadata: `npm view maskora` and `npm view maskora@0.1.0`
2. Install `maskora@0.1.0` from npm into a fresh temporary directory outside the repository and run CommonJS, ESM, and strict TypeScript import tests.
3. Confirm the package page on `https://www.npmjs.com/package/maskora` renders `README.md`, license (`MIT`), repository URL, and provenance badge cleanly.
4. Confirm Git tag, GitHub Release version, and npm version all match `0.1.0`.
