# Maskora

> **Protect Sensitive Data. Simplify Development.**

> **Project Status: Early Development (Phase 2 — Core Detection & Masking Engine)**
> Maskora (`v0.1.0`) currently implements the core immutable detection and masking engine. Future phases will expand configurable policies, custom rules, and ecosystem integrations.

## What is Maskora?

**Maskora** is an open-source, zero-dependency data masking and redaction library for Node.js and TypeScript applications. It helps developers sanitize application data before logging, debugging, or error reporting without mutating original objects.

## Installation (Placeholder)

Maskora is not yet published to npm. Once released, installation will be:

```bash
npm install maskora
```

## Basic API

```typescript
import { mask } from 'maskora';

const customer = {
  name: 'Arun',
  email: 'arun@gmail.com',
  password: 'Secret123',
  account: {
    accessToken: 'secret-token',
    phone: '9876543210',
  },
};

const safeData = mask(customer);
```

Output:

```json
{
  "name": "Arun",
  "email": "a***@gmail.com",
  "password": "********",
  "account": {
    "accessToken": "[REDACTED]",
    "phone": "******3210"
  }
}
```

`mask(data)` always returns a new sanitized copy and leaves `customer` unchanged.

## Supported Detection Categories

### Key-Based Detection

Field names are normalized across `camelCase`, `snake_case`, `kebab-case`, and `UPPERCASE` without naive substring matching, avoiding false positives on metadata fields such as `tokenCount`, `passwordEnabled`, and `emailNotificationsEnabled`. Key-based detection takes priority over value-based detection.

| Category           | Example Field Names                                     | Default Masking Output |
| ------------------ | ------------------------------------------------------- | ---------------------- |
| Password           | `password`, `passwd`, `pwd`                             | `********`             |
| Email              | `email`, `emailAddress`, `userEmail`                    | `a***@gmail.com`       |
| Phone              | `phone`, `mobile`, `telephone`, `phoneNumber`           | `******3210`           |
| Tokens             | `token`, `accessToken`, `refreshToken`, `authToken`     | `[REDACTED]`           |
| Secrets            | `secret`, `clientSecret`, `appSecret`                   | `[REDACTED]`           |
| API credentials    | `apiKey`, `apiSecret`, `authorization`                  | `[REDACTED]`           |
| Payment cards      | `cardNumber`, `creditCard`                              | `************1111`     |
| Payment codes      | `cvv`, `securityCode`                                   | `[REDACTED]`           |
| Identity & banking | `accountNumber`, `iban`, `passportNumber`, `nationalId` | `[REDACTED]`           |

### Value-Based Detection

When a key is not explicitly sensitive, Maskora checks string values using linear-time detectors:

- **Email:** Standard email format (`arun@gmail.com` -> `a***@gmail.com`).
- **Phone:** Formatted phone strings (e.g. `+1 (555) 123-4567`, `+91 98765 43210`). Bare unformatted numbers without phone key context are intentionally ignored to prevent masking timestamps, IDs, or counts.
- **JWT-like tokens:** Typical three-part base64url JWT structure (`[REDACTED]`). Structural detection only—does **not** verify signatures, expiration, or validity.
- **Credit cards:** 13–19 digit card strings passing the Luhn mod-10 checksum (`4111111111111111` -> `************1111`).

## Supported JavaScript Values

Maskora traverses structures iteratively (without unsafe recursion) and handles special JavaScript types safely:

| Type                                                   | Behavior                                                                                                                                                                  |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plain objects & custom prototype instances             | Cloned to a fresh plain object using **own enumerable data properties only**. Prototype methods and prototypes are never mutated or executed.                             |
| Getter properties                                      | **Never invoked** and skipped during inspection to prevent side effects or exceptions.                                                                                    |
| Arrays                                                 | Cloned to a new array with elements and nested items sanitized.                                                                                                           |
| `null` / `undefined` / `boolean` / `number` / `BigInt` | Preserved safely unless located under a matched sensitive key.                                                                                                            |
| `Date`                                                 | Cloned (`new Date(value.getTime())`) unless under a sensitive key.                                                                                                        |
| `Buffer` / `ArrayBuffer` / TypedArrays                 | Cloned into a new buffer/view unless under a sensitive key (redacted when under a sensitive key).                                                                         |
| `Map` / `Set`                                          | Cloned into a new `Map` / `Set` with keys and values sanitized.                                                                                                           |
| `RegExp`                                               | Cloned (`new RegExp(source, flags)`) unless under a sensitive key.                                                                                                        |
| `URL`                                                  | Cloned with embedded URL password masked (`********`) if present.                                                                                                         |
| `Error`                                                | Converted into a sanitized plain object (`name`, sanitized `message`, optional `cause`, and masked own enumerable data properties) without mutating the original `Error`. |
| `WeakMap` / `WeakSet` / `Promise`                      | Replaced with `"[WeakMap]"`, `"[WeakSet]"`, or `"[Promise]"`.                                                                                                             |
| Functions                                              | Replaced with `"[Function]"` and never executed.                                                                                                                          |

## Circular Reference Behavior

Active traversal ancestors are tracked with a `WeakSet`. When a circular reference is encountered, it is replaced with `"[Circular]"` rather than entering an infinite loop. Non-circular shared sibling references are cloned independently.

If nesting exceeds `maxDepth` (default: `64`), deeper subtrees are replaced with `"[REDACTED]"`. If inspecting a hostile object (such as a throwing `Proxy`) fails, Maskora throws a sanitized `MaskoraError` without leaking raw input values and never falls back to returning the unsafe original object.

## Security Limitations

- **No guarantee of complete detection:** Maskora uses explicit field-name rules and structural value heuristics; it cannot automatically detect every sensitive value or domain-specific secret format.
- **JWT detection is structural only:** Recognizing a three-part JWT-like format does not validate cryptographic signatures, claims, or token expiration.
- **Unstructured free text:** Arbitrary sentences in normal object fields are not scanned for embedded secrets (except inline email/JWT/card/phone tokens inside `Error.message`).
- **Context-free numbers:** Unformatted numeric values without a sensitive key name are not treated as phone numbers.
- **Getter omission:** Because getter properties are never executed for safety, values exposed only through getters are not included in masked output.

## Development Setup

```bash
npm install
npm run typecheck
npm run lint
npm run format:check
npm test
npm run build
```

## License

[MIT](./LICENSE)
