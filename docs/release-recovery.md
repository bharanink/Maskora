---
title: Release Recovery & Incident Response
description: Procedures for deprecating flawed npm releases, shipping patch fixes, avoiding unsafe unpublishes, rotating credentials, and responding to compromised workflows.
---

# Release Recovery & Incident Response

This guide covers how maintainers handle defective releases, security regressions, or publishing-pipeline incidents after `maskora` is published to npm.

---

## 1. Do Not Casually Unpublish Public Versions

Public npm registries enforce strict unpublish policies (including a 72-hour window for recent releases and permanent blocks when other packages depend on a version). Unpublishing breaks downstream lockfiles and CI builds unexpectedly.

**Preferred order of actions for bugs or regressions:**

1. Keep existing versions visible or mark affected versions deprecated with `npm deprecate`.
2. Ship a corrected SemVer **PATCH** release (for example `0.1.1`).
3. Publish a clear GitHub Release notice explaining the fix and upgrade path.

Only contact npm Support for complete removal in severe legal/security takedowns after coordinating incident containment.

---

## 2. Handling a Critical Bug in a Published Version

1. Create a focused `fix/<issue>` branch off `main`.
2. Reproduce the defect with a unit/security regression test in `tests/`.
3. Fix the defect, run `npm run check && npm run test:types`, and bump `package.json`, `PACKAGE_METADATA.version` (`src/utils/index.ts`), and `CHANGELOG.md` to the next patch version (e.g., `0.1.1`).
4. Merge the PR into `main`, tag `v0.1.1`, publish the patch release via `publish-npm.yml`, and verify the new release from npm.
5. Deprecate the buggy version so downstream installs see an immediate upgrade notice:

```bash
npm deprecate maskora@0.1.0 "Critical issue fixed in 0.1.1. Please upgrade: npm install maskora@0.1.1"
```

6. Create a GitHub Release note summarizing affected versions, impact, and upgrade steps.

---

## 3. Handling Leaked Credentials or Tokens

If an npm token, GitHub secret, or developer credential is suspected exposed:

1. **Revoke immediately** on npmjs.com (**Access Tokens**) and/or GitHub Settings before investigating further.
2. Audit recent publishes (`npm view maskora versions --json` and `npm view maskora@<ver> dist`) and GitHub Actions workflow runs for unauthorized packages or commits.
3. Scrub exposed values if needed following GitHub secret removal procedures (remember Git commit rewriting does not undo public exposure—revocation is mandatory).
4. Prefer passwordless **OIDC Trusted Publishing** over stored long-lived `NPM_TOKEN` secrets going forward.

---

## 4. Responding to a Malicious Package or Compromised Workflow

If a compromised workflow run, unexpected tarball modification, or malicious version is discovered on npm:

1. **Freeze publishing immediately:** Revoke active npm tokens, temporarily disable `publish-npm.yml` in GitHub Actions, and remove Trusted Publisher bindings on npmjs.com until the workflow integrity check finishes.
2. **Warn users right away:** Deprecate the affected version (`npm deprecate maskora@<bad> "COMPROMISED RELEASE — do not install. See GitHub Security Advisory."`) and publish a **GitHub Security Advisory** (`https://github.com/bharanink/Maskora/security/advisories`).
3. **Audit provenance & artifacts:** Inspect npm provenance attestations, `shasum`/`integrity` hashes against the clean Git tag commit, GitHub branch protection logs, and recent dependency updates in `package-lock.json`.
4. **Contact npm Security:** Request takedown/quarantine from npm Support if malicious code was published under the package name.
5. **Restore clean state:** Rotate maintainer 2FA/GitHub credentials, audit `main` commits, re-verify clean builds, publish a clean patched version from verified automation, and publish a transparent post-incident summary.
