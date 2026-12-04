# Maskora Project Governance

**Maskora** (_Protect Sensitive Data. Simplify Development._) is an open source MIT-licensed library governed by transparent maintainer stewardship, automated quality gates, and coordinated security disclosure.

## 1. Roles and Responsibilities

### Users and Contributors

Anyone using `maskora`, reporting bugs, improving documentation, submitting examples, or opening pull requests in accordance with [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md).

### Core Maintainers

Maintainers steward long-term architecture, security posture, release integrity, and community health:

- **Lead Maintainer:** Bharani (`@bharanink`) — repository administration, security advisory triage, npm release approval (`npm-release` GitHub environment), and roadmap coordination.

Core maintainers have commit/merge authority, GitHub Advisory access, and responsibility for upholding security guarantees (zero mandatory runtime dependencies, non-mutation, fail-closed error handling, and linear-time regex safety).

## 2. Decision-Making Process

- **Routine changes & bug fixes:** Proposed via pull requests against `main` using [PULL_REQUEST_TEMPLATE.md](./.github/PULL_REQUEST_TEMPLATE.md). All automated CI gates (`format:check`, `lint`, `typecheck`, `build`, security/integration/type/compatibility suites, examples, and docs checks) must pass before merging.
- **Breaking API or security-policy changes:** Discussed publicly in a GitHub Issue or Pull Request with clear rationale, threat-model impact, migration guidance, and corresponding documentation updates before release.
- **Documentation & community updates:** Reviewed for accuracy against exported runtime behavior in `src/` and `package.json`.

## 3. Release & Supply-Chain Stewardship

- Releases follow [docs/release-process.md](./docs/release-process.md) and Semantic Versioning (`vX.Y.Z`).
- Production packages are published exclusively from protected GitHub Release workflows ([publish-npm.yml](./.github/workflows/publish-npm.yml)) using **npm OIDC Trusted Publishing** and **SLSA provenance attestations**, never from ad-hoc local laptops.
- Dependency updates are monitored continuously via Dependabot alerts and `.github/dependabot.yml`.

## 4. Security Response & Escalation

- Private vulnerability reports are handled according to [SECURITY.md](./SECURITY.md) via GitHub Private Vulnerability Reporting (`https://github.com/bharanink/Maskora/security/advisories/new`).
- Confirmed security issues are patched privately with regression tests prior to coordinated public advisory publication.

## 5. Becoming a Maintainer

Active, sustained contributors who demonstrate strong judgment around Node.js security, TypeScript correctness, and constructive community engagement may be invited by existing core maintainers to join the maintainer team via consensus.
