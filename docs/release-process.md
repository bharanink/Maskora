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
4. Create an annotated Git tag matching `package.json` (`git tag -a v0.1.2 -m "Release v0.1.2"`) and publish the GitHub Release, then approve the **`npm-release`** workflow job.

---

## 4. Prepared GitHub Release Draft (`v0.1.2`)

Use the following factual release notes when creating the GitHub Release for `v0.1.2`:

> **Title:** `Maskora v0.1.2`
> **Tag:** `v0.1.2`
>
> ### Summary
>
> Release `v0.1.2` of **Maskora** (`maskora`), upgrading core sensitive-data detection, native Pino and Winston logger integrations, cross-subpath error reliability, and release validation checks with zero runtime dependencies.
>
> ### What's New in `v0.1.2`
>
> - **Core Engine Upgrades:** Configurable `ip` / `ipv4` / `ipv6` detectors, `customFields` option alias alongside `sensitiveKeys`, unified rule precedence, typed `Buffer` safety, and cross-subpath `instanceof MaskoraError` support.
> - **Native Logger Integrations:**
>   - `maskora/pino`: `createMaskoraPinoOptions(options?, basePinoOptions?)` (`hooks.logMethod`, `formatters.bindings`, `onChild` child-binding sanitization) + inline `MaskoraOptions`.
>   - `maskora/winston`: `createMaskoraWinstonFormat(options?)` for `winston.format.combine(...)` preserving levels, symbols, timestamps, and error stacks fail-closed.
>   - `maskora/console`: `createSafeConsole` alias alongside `createMaskoraConsole` without modifying `globalThis.console`.
> - **Bug Fixes & Security:** Eliminated unused `node:module` import warnings across bundles, fixed `replaceRequest` resolution with inline options, added missing optional-peer install hints, and expanded test coverage and release CI checks.
>
> ### Compatibility & Upgrade Notes
>
> - Backward-compatible patch upgrade from `v0.1.0` / `v0.1.1` on **Node.js `>= 18.0.0`**.
> - `npm install maskora@0.1.2` (install optional peers `pino >=8.0.0` / `winston >=3.0.0` only if used).
>
> ### Security Limitations
>
> - Automated detection is best-effort and cannot guarantee recognition of every custom secret format without `sensitiveKeys` / `customFields` or `customPatterns`.
> - Logger and framework integrations remain strictly opt-in; bare `console.log()` calls or unwrapped logger instances bypass Maskora.

---

## 5. Post-Publish Verification Checklist

Immediately after npm confirms publication:

1. Verify registry metadata: `npm view maskora` and `npm view maskora@0.1.2`
2. Install `maskora@0.1.2` from npm into a fresh temporary directory outside the repository and run CommonJS, ESM, and strict TypeScript import tests.
3. Confirm the package page on `https://www.npmjs.com/package/maskora` renders `README.md`, license (`MIT`), repository URL, and provenance badge cleanly.
4. Confirm Git tag, GitHub Release version, and npm version all match `0.1.2`.
