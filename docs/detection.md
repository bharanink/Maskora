---
title: Sensitive Data Detection Guide
description: How Maskora detects passwords, emails, formatted phones, JWT-shaped tokens, Luhn-valid credit cards, API keys, URLs, and connection strings.
---

# Detection Guide

Maskora detects sensitive data using two complementary mechanisms: **key-based rules** (property names, HTTP headers, query parameters, key-value phrases) and **value/format detectors** (pattern and checksum inspection).

---

## 1. Sensitive Key Detection

Maskora normalizes keys across `camelCase`, `PascalCase`, `snake_case`, `kebab-case`, and uppercase (for example `accessToken`, `AccessToken`, `access_token`, `access-token`, and `ACCESS_TOKEN` all normalize to `access_token`) and maps them to built-in categories:

| Category        | Built-in Exact / Compound Keys Covered                                                                                 |
| --------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `password`      | `password`, `passwd`, `pwd`, `passphrase` (and compounds such as `userPassword`, `db_password`)                        |
| `email`         | `email`, `emailAddress`, `userEmail` (and compounds such as `billing_email`)                                           |
| `phone`         | `phone`, `mobile`, `telephone`, `phoneNumber`, `mobileNumber`, `telephoneNumber`                                       |
| `token`         | `token`, `accessToken`, `refreshToken`, `authToken`, `csrfToken`, `xsrfToken`, `sessionId`, `cookie`, `setCookie`      |
| `secret`        | `secret`, `clientSecret`, `appSecret`, `privateKey`, `secretKey`, `signingKey`, `encryptionKey`, `masterKey`, `sshKey` |
| `apiCredential` | `apiKey`, `apiSecret`, `accessKey`, `authorization`, `proxyAuthorization` (`X-API-Key`, `Authorization`, etc.)         |
| `creditCard`    | `cardNumber`, `creditCard`                                                                                             |
| `paymentSecret` | `cvv`, `securityCode`, `pinCode`, `pincode`                                                                            |
| `identity`      | `accountNumber`, `iban`, `passportNumber`, `nationalId`                                                                |

### False-Positive Key Guards

Instead of naive substring checks, Maskora tokenizes keys and excludes metadata prefixes (`has`, `is`, `can`, `should`, `allow`, `enable`, `validate`, `check`, `verify`, etc.) and suffixes (`count`, `enabled`, `flag`, `length`, `size`, `status`, `valid`, `verified`, `at`, `date`, `expiry`, `hint`, `policy`, `consent`, etc.).

Examples **not** treated as sensitive keys by built-in rules:

- `hasPassword: true`
- `passwordCount: 0`
- `isEmailVerified: true`
- `tokenExpiry: '2026-12-31'`
- `Cookie-Consent: 'accepted'`

---

## 2. Built-In Value & Format Detectors

Even when a property key is neutral (such as `note`, `payload`, `message`, or array elements), Maskora inspects string values when the corresponding `detectors.*` flag is enabled (all default to `true`):

### Email Detection (`detectors.email`)

- Checks email length bounds, single `@`, valid local-part characters without leading/trailing/consecutive dots, and multi-label domain structure with a 2–63 letter TLD.
- Example: `'Contact john@example.com'` -> `'Contact j***@example.com'`.

### Phone Number Detection (`detectors.phone`)

- **Standalone string values (`mask({ contact: '+1-555-123-4567' })`):** Matches formatted international or regional phone strings (`+`, parentheses, hyphens, spaces) containing 7–15 digits while excluding ISO dates (`2026-01-15`), IPv4 addresses (`127.0.0.1`), and negative integers (`-1234567890`).
- **Context-free bare numbers (`'9876543210'`):** Intentionally **ignored** when the key is neutral (such as `orderId: '9876543210'`) to prevent masking numeric identifiers and timestamps.
- **Contextual prose (`maskText`):** Phrases such as `'phone: 9876543210'` or `'call +91 98765 43210'` are detected and masked.

### JWT-Shaped Token Detection (`detectors.jwt`)

- Matches 3-part base64url structures (`header.payload.signature`, optionally preceded by `Bearer `) where both header and payload begin with base64url JSON object bytes (`ey...` decoding to `{...}`).
- **Important Security Limitation:** Maskora's JWT detector inspects **structural shape only**. It does **not** verify cryptographic signatures, expiration (`exp`), issuer (`iss`), or token authenticity.

### Credit Card Detection & Luhn Validation (`detectors.creditCard`)

- Checks formatting constraints (13–19 digits, digits with optional single space or hyphen separators, no leading/trailing separators) and validates the **Luhn checksum**.
- Example: `'4111-1111-1111-1111'` passes Luhn validation and masks to `'************1111'`; non-Luhn numbers such as `'1234-5678-9012-3456'` are preserved.

### Authorization Headers & Cookies

- Normalized header detection recognizes `Authorization`, `Proxy-Authorization`, `Cookie`, `Set-Cookie`, `X-API-Key`, `X-Auth-Token`, etc., inside objects and Web/Fetch `Headers` instances (while leaving harmless headers like `Content-Type` and `Cookie-Consent` intact).

### API Keys, Bearer Tokens & PEM Private Keys (`detectors.apiKey`)

- Detects recognizable secret prefixes (`sk_live_...`, `sk_test_...`, `sk_proj_...`, `sk_example_...`, `sk-...`, `rk_live_...`, `rk_test_...`, `whsec_...`, `ghp_`/`gho_`/`ghu_`/`ghs_`/`ghr_...`, `github_pat_...`, `npm_...`, `AKIA...`, `ASIA...`, `xox[baprs]-...`, `AIza...`), `Bearer <token>` values, and single-line or multi-line PEM private-key blocks (`-----BEGIN ... PRIVATE KEY----- ... -----END ... PRIVATE KEY-----`).
- Public keys (`-----BEGIN PUBLIC KEY-----`) and certificates (`-----BEGIN CERTIFICATE-----`) are intentionally preserved.

### Configurable IPv4 & IPv6 Addresses (`detectors.ip`, `detectors.ipv4`, `detectors.ipv6`)

- **Opt-in by default (`false`):** Server hostnames, loopback addresses (`127.0.0.1`, `::1`), and log endpoints remain readable unless enabled via `detectors: { ip: true }` or individually via `ipv4` / `ipv6`.
- **False-positive guards:** Validates strict `0-255` octets without leading zeros (`01`), ignores version tags (`v1.2.3.4`) and multi-dot decimals (`1.2.3.4.5`), and validates strict RFC-4291 IPv6 group counts so timestamps (`12:30:00`) and 6-group MAC addresses (`aa:bb:cc:dd:ee:ff`) stay untouched.

### Database Connection Strings (`detectors.connectionString`)

- Detects explicit DB/broker schemes (`mongodb`, `mongodb+srv`, `postgres`, `postgresql`, `mysql`, `mysql2`, `mariadb`, `redis`, `rediss`, `amqp`, `amqps`, `mssql`, `sqlserver`, `cockroachdb`, `clickhouse`, `neo4j`, `neo4j+s`) and masks the embedded password and sensitive query parameters while preserving scheme, username, host, port, and database name:
  - `'postgres://appUser:samplePass@db.local:5432/prod?token=abc'` -> `'postgres://appUser:[REDACTED]@db.local:5432/prod?token=[REDACTED]'`

### URLs & Query Parameters (`detectors.url`)

- Detects `http://`, `https://`, `ws://`, `wss://`, `ftp://`, `ftps://`, and relative paths with query strings (`/callback?access_token=...`), masking URL userinfo passwords, sensitive query keys (`token`, `auth`, `sid`, `session`, `session_id`, `password`, `email`, `phone`, `apiKey`, configured `sensitiveKeys`), URL fragment parameters, and value-detected query params (e.g. `?q=john@example.com`).
- Non-sensitive query params such as `?page=2&redirect=/home` are preserved cleanly. Malformed `%` escape sequences never throw.

### Serialized JSON & Free-Text Patterns (`detectors.jsonString`, `detectors.text`)

- `detectors.jsonString`: Parses `{...}` and `[...]` strings safely with `JSON.parse()` (never mutating `Object.prototype` via `__proto__`), traverses the parsed tree with Maskora's full rule set, and re-serializes to JSON. Invalid JSON strings are not discarded—they fall back to text scanning.
- `detectors.text`: Scans free text for explicit `key=secret` / `key: secret` pairs, natural-language phrases (`with password mySecret123` -> `with password [REDACTED]`), emails, cards, formatted/contextual phones, URLs, connection strings, API keys, and JWTs while ignoring common English words (for example `password reset required` stays readable).

### Custom Detection Rules (`customPatterns`, `sensitiveKeys`, `customStrategies`)

- Add company-specific field names via `sensitiveKeys` and substring formats via `customPatterns`:

```typescript
const maskora = createMaskora({
  sensitiveKeys: ['taxId', 'tenantSecret'],
  customPatterns: [
    { name: 'internalToken', pattern: /\bINT-[A-Z0-9]{8}\b/g, replacement: '[INT]' },
  ],
});
```

---

## 3. False Positives, False Negatives & Security Disclaimers

- **False negatives can occur:** Arbitrary high-entropy secrets without recognized prefixes or custom `sensitiveKeys` (for instance a random 32-char UUID or hex digest stored under a key named `data` or `meta`) cannot be recognized automatically. Register application-specific keys in `sensitiveKeys` or formats in `customPatterns`.
- **False positives can occur with custom patterns:** Test every `customPatterns` regex carefully against non-sensitive log sentences (timestamps, IDs, prose) and avoid backtracking-prone nested quantifiers.
- **JWT-shaped detection does not validate signatures:** Do not rely on `detectors.jwt` for authentication or token validation.
- **Pattern matching cannot identify every possible secret:** Treat Maskora as defense-in-depth—**not** a substitute for avoiding logging credentials, proper secret storage, encrypted transport, and access controls.
