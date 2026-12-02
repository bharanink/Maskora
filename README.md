# Maskora

> **Protect Sensitive Data. Simplify Development.**

> **Project Status: Early Development (Phase 3 — Configuration Engine & Custom Rules)**
> Maskora (`v0.1.0`) provides the core immutable detection and masking engine along with the `createMaskora()` configuration API. It is not yet published to npm.

## What is Maskora?

**Maskora** is an open-source, zero-dependency data masking and redaction library for Node.js and TypeScript applications. It helps developers sanitize application data before logging, debugging, or error reporting without mutating original objects.

## Installation (Placeholder)

Maskora is not yet published to npm. Once released, installation will be:

```bash
npm install maskora
```

## Basic API

### Zero-Configuration `mask()`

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

### Configurable `createMaskora()` Factory

```typescript
import { createMaskora } from 'maskora';

const secure = createMaskora({
  sensitiveKeys: ['employeeId', 'salary'],
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
  },
});

const safeEmployee = secure.mask({
  name: 'Arun',
  employeeId: 'EMP10234',
  salary: 75000,
  email: 'arun@gmail.com',
  password: 'Secret123',
});
```

Configuration is validated and deeply frozen when `createMaskora()` is called. Active instance configuration is **immutable after creation**; create a new instance with `createMaskora(newOptions)` if you need different settings.

## Default Configuration

| Option                                    | Default                                                     | Description                                                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `maskingCharacter`                        | `'*'`                                                       | Single visible character used in mask runs (`password`, `email`, `phone`, `creditCard`, and generic redaction when customized) |
| `replacement`                             | `'[REDACTED]'`                                              | Default replacement string for tokens and generic/custom keys                                                                  |
| `maxDepth`                                | `64`                                                        | Maximum traversal depth before nested subtrees are replaced with the generic replacement                                       |
| `sensitiveKeys`                           | `[]`                                                        | Additional custom field names to treat as sensitive                                                                            |
| `detectors`                               | `{ email: true, phone: true, jwt: true, creditCard: true }` | Enables/disables value-based detectors                                                                                         |
| `strategies.password.replacement`         | `'********'`                                                | Replacement string for password fields                                                                                         |
| `strategies.token.replacement`            | `'[REDACTED]'`                                              | Replacement string for tokens and JWTs                                                                                         |
| `strategies.email.visibleLocalCharacters` | `1`                                                         | Leading local-part characters shown for email addresses                                                                        |
| `strategies.phone.visibleLastDigits`      | `4`                                                         | Trailing digits shown for phone numbers                                                                                        |
| `strategies.creditCard.visibleLastDigits` | `4`                                                         | Trailing digits shown for payment cards                                                                                        |
| `customPatterns`                          | `[]`                                                        | Custom RegExp value replacement rules                                                                                          |
| `customStrategies`                        | `{}`                                                        | Field-specific custom masking functions                                                                                        |

## Custom Configuration

### Custom Sensitive Keys

```typescript
const secure = createMaskora({
  sensitiveKeys: ['employeeId', 'salary', 'aadhaarNumber', 'transactionPin', 'customerReference'],
});
```

- Keys are normalized across `camelCase`, `snake_case`, `kebab-case`, and `UPPERCASE`.
- Uses exact normalized token matching rather than naive substring matching, avoiding false positives on unrelated keys.
- Explicit custom keys are masked regardless of their non-null/non-undefined value type (strings, numbers, booleans, bigints, `Date`, `Buffer`, etc.).

### Custom Masking Character

```typescript
const secure = createMaskora({
  maskingCharacter: '#',
});
```

- Generic secrets, custom sensitive keys, and passwords output `'########'` (8 characters) unless overridden by an explicit `replacement`.
- Email, phone, and credit card masking use `'#'` instead of `'*'` (e.g. `a###@gmail.com`, `######3210`, `############1111`).
- Must be exactly **one visible Unicode code point** (empty strings, whitespace, control characters, and multi-character strings such as `'##'` are rejected with `MaskoraError`).

### Custom Masking Strategies

```typescript
const secure = createMaskora({
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 4 },
  },
});
```

- `visibleLocalCharacters` and `visibleLastDigits` must be non-negative integers (`>= 0`).
- If an email local part or phone/card digit length is too short for the requested visibility, Maskora hides additional characters or redacts completely so the original value is never exposed.

### Detector Configuration

```typescript
const secure = createMaskora({
  detectors: {
    email: true,
    phone: true,
    jwt: true,
    creditCard: false,
  },
});
```

Disabling a detector only turns off **value-based** detection on arbitrary fields. Explicit sensitive-key masking (both built-in keys such as `password`, `email`, `phone`, `cardNumber`, and custom `sensitiveKeys`) always remains active.

### Custom Detection Patterns

```typescript
const secure = createMaskora({
  customPatterns: [
    {
      name: 'employee-id',
      pattern: /EMP\d{5}/g,
      replacement: '[EMPLOYEE ID]',
    },
  ],
});
```

- Developer-supplied `RegExp` objects are never mutated (`lastIndex` stays untouched).
- Global (`/g`) and sticky (`/y`) flags are handled deterministically across repeated `mask()` calls.
- Zero-length matches are skipped rather than causing infinite loops or inserting replacements between characters.
- Custom patterns cannot override or bypass explicit sensitive-key masking.
- **Performance note:** User-supplied `RegExp` patterns run against string values; avoid patterns with nested quantifiers that can exhibit catastrophic backtracking (ReDoS).

### Custom Masking Functions

```typescript
const secure = createMaskora({
  customStrategies: {
    employeeId: (value) => '[EMPLOYEE]',
  },
});
```

- Keys in `customStrategies` are normalized (`employeeId`, `employee_id`, `employee-id` map to the same rule).
- Return values must be non-empty strings and must not equal the original non-empty string value.
- If a custom strategy throws or returns an invalid/original value, Maskora throws a sanitized `MaskoraError` without exposing raw secrets.

## Rule Priority

Maskora evaluates fields in this deterministic order:

1. **Field-specific `customStrategies`** on explicit custom or built-in keys (or any matching normalized key).
2. **Explicit custom `sensitiveKeys`** (masked with the configured generic replacement).
3. **Built-in sensitive keys** (`password`, `email`, `phone`, `token`, `secret`, `apiKey`, `cardNumber`, `cvv`, `iban`, etc.).
4. **Built-in category masking strategies** (respecting `strategies` and `maskingCharacter`).
5. **Custom detection patterns** (`customPatterns`) followed by **enabled value-based detectors** (`detectors`).
6. **Preserve unrelated values** untouched.

## Configuration Validation

`createMaskora()` validates all options upfront using a strict schema validator:

- **Unknown properties policy:** Unknown options at the top level or inside `detectors`, `strategies`, `strategies.*`, or `customPatterns[]` are strictly rejected with a `MaskoraError` (no silent typos).
- Validates replacement strings (non-empty), `maskingCharacter` (single visible code point), `maxDepth` (positive integer), `sensitiveKeys` (array of valid field names), `detectors` (booleans), `strategies` (non-negative integer visibility counts, non-empty replacements), `customPatterns` (`RegExp` instances and non-empty names), and `customStrategies` (functions without duplicate normalized keys).
- Error messages never echo secret values.

## Supported Detection Categories

### Key-Based Detection

Field names are normalized across `camelCase`, `snake_case`, `kebab-case`, and `UPPERCASE` without naive substring matching, avoiding false positives on metadata fields such as `tokenCount`, `passwordEnabled`, and `emailNotificationsEnabled`.

| Category           | Example Field Names                                     | Default Output     |
| ------------------ | ------------------------------------------------------- | ------------------ |
| Password           | `password`, `passwd`, `pwd`                             | `********`         |
| Email              | `email`, `emailAddress`, `userEmail`                    | `a***@gmail.com`   |
| Phone              | `phone`, `mobile`, `telephone`, `phoneNumber`           | `******3210`       |
| Tokens             | `token`, `accessToken`, `refreshToken`, `authToken`     | `[REDACTED]`       |
| Secrets            | `secret`, `clientSecret`, `appSecret`                   | `[REDACTED]`       |
| API credentials    | `apiKey`, `apiSecret`, `authorization`                  | `[REDACTED]`       |
| Payment cards      | `cardNumber`, `creditCard`                              | `************1111` |
| Payment codes      | `cvv`, `securityCode`                                   | `[REDACTED]`       |
| Identity & banking | `accountNumber`, `iban`, `passportNumber`, `nationalId` | `[REDACTED]`       |

### Value-Based Detection

- **Email:** Standard email format (`arun@gmail.com` -> `a***@gmail.com`).
- **Phone:** Formatted phone strings (e.g. `+1 (555) 123-4567`, `+91 98765 43210`). Bare unformatted numbers without phone key context are intentionally ignored.
- **JWT-like tokens:** Typical three-part base64url JWT structure (`[REDACTED]`). Structural check only—does not verify signatures or expiration.
- **Credit cards:** 13–19 digit card strings passing the Luhn mod-10 checksum (`4111111111111111` -> `************1111`).

## Supported JavaScript Values & Circular References

- **Plain objects & custom prototypes:** Cloned using own enumerable data properties only; getters are never invoked and prototypes are never mutated.
- **Arrays, `Map`, `Set`, `Date`, `RegExp`, `URL`, `Buffer`, TypedArrays:** Deeply cloned and sanitized without mutating original instances.
- **`Error`:** Converted into a sanitized plain object (`name`, sanitized `message`, optional `cause`, and masked own enumerable data properties).
- **Circular references:** Tracked via `WeakSet` and replaced with `"[Circular]"`. Shared non-circular references are cloned independently.
- **Opaque types (`WeakMap`, `WeakSet`, `Promise`) & functions:** Replaced with `"[WeakMap]"`, `"[WeakSet]"`, `"[Promise]"`, and `"[Function]"`.

## Security Limitations

- **No guarantee of complete detection:** Maskora uses explicit field-name rules, custom rules, and structural value heuristics; it cannot detect every secret format.
- **JWT detection is structural only:** Three-part JWT detection does not validate cryptographic signatures, claims, or expiration.
- **User-supplied RegExp patterns:** Complex custom patterns with nested quantifiers can still cause slow matching if authored unsafely.
- **Getter omission:** Getter properties are never executed for safety and are excluded from masked output.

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
