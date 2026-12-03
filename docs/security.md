# Maskora Security Overview

For full threat analysis, hardening guidelines, and private vulnerability reporting, inspect:

- [Security Policy (SECURITY.md)](../SECURITY.md) — Supported versions and private reporting channel (`https://github.com/bharanink/Maskora/security/advisories/new`).
- [Threat Model](./security/threat-model.md) — Trust boundaries, Scenarios A–F, mitigations, and residual risks.
- [Security Guidelines](./security/security-guidelines.md) — Production tuning (`limits`, `failureMode`, `onError`), ReDoS awareness, and safe framework/logger usage.
- [Vulnerability Reporting Guide](./security/vulnerability-reporting.md) — How to prepare safe, synthetic reproductions.
- [Security Regression Suite](../tests/security/) — Automated verification runnable locally via `npm run test:security`.
