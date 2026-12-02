# Security Policy

## Supported Versions

Maskora is currently in pre-`1.0.0` early development (`0.1.x`). Security fixes are applied to the active development branch and latest minor pre-release.

| Version | Supported |
| ------- | --------- |
| `0.1.x` | Yes       |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub Issues, Pull Requests, or Discussions.**

If you discover a security vulnerability (such as sensitive data leakage, prototype pollution, ReDoS in built-in detectors, unsafe object traversal, or integration bypass defects):

1. Use **GitHub Private Vulnerability Reporting** on the repository's Security tab:
   `https://github.com/bharanink/Maskora/security/advisories/new`
2. If private advisories are not yet enabled on the repository, open a minimal issue asking maintainers for a private contact channel **without** posting exploitable details or reproduction payloads publicly.

## What to Include in a Report

- Maskora version and Node.js runtime version.
- Affected subsystem (`core`, `detectors`, `pino`, `winston`, `console`, `express`, `fastify`, `nestjs`).
- A concise, reproducible test case using **synthetic** placeholder values (never real secrets or customer data).
- Description of the security impact (secret disclosure, DoS, prototype pollution, etc.).

## Expected Response Process

1. Maintainers aim to acknowledge private reports promptly, verify the reproduction, and assess severity.
2. Fixes are developed privately on a security branch with regression tests before public disclosure.
3. Please do not publish exploitable details, proof-of-concept inputs, or advisories until a fix is released and coordinated disclosure is agreed upon.
