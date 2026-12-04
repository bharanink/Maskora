---
title: Masking Strategies & Custom Redaction
description: Format redacted passwords, emails, phone numbers, credit cards, and tokens using Maskora built-in strategies and safe custom callbacks.
---

# Masking Strategies

Maskora applies category-specific formatting rules so sanitized output hides raw secrets while remaining useful for debugging and support teams.

---

## 1. Built-In Strategies & Examples

All examples below use default settings (`maskingCharacter: '*'`, `replacement: '[REDACTED]'`) unless overridden in `strategies`:

| Category / Context     | Original Example (Fake Data)        | Default Masked Output | Configuration Option                                |
| ---------------------- | ----------------------------------- | --------------------- | --------------------------------------------------- |
| `password`             | `'example-only-password'`           | `'********'`          | `strategies.password.replacement` (default 8x `*`)  |
| `email`                | `'arun@example.com'`                | `'a***@example.com'`  | `strategies.email.visibleLocalCharacters` (def `1`) |
| `email` (1-char)       | `'a@example.com'`                   | `'*@example.com'`     | Always hides at least one local-part character      |
| `phone`                | `'9876543210'`                      | `'******3210'`        | `strategies.phone.visibleLastDigits` (default `4`)  |
| `phone` (short `<=4`)  | `'1234'`                            | `'[REDACTED]'`        | Falls back to `generic.replacement`                 |
| `creditCard`           | `'4111-1111-1111-1111'`             | `'************1111'`  | `strategies.creditCard.visibleLastDigits` (def `4`) |
| `token` (JWT/token)    | `'tok_sample_123456'`               | `'[REDACTED]'`        | `strategies.token.replacement`                      |
| `secret` / `apiKey`    | `'sk_example_1234567890'`           | `'[REDACTED]'`        | `strategies.generic.replacement` (or `replacement`) |
| `paymentSecret`        | `'123'` (`cvv`)                     | `'[REDACTED]'`        | `strategies.generic.replacement`                    |
| `identity`             | `'DE89370400440532013000'` (`iban`) | `'[REDACTED]'`        | `strategies.generic.replacement`                    |
| Custom `sensitiveKeys` | `'EMP-10234'` (`employeeId`)        | `'[REDACTED]'`        | `strategies.generic.replacement` (or `replacement`) |

### Category Details

- **Password (`password`):** Always emits a fixed-length mask (`'********'` by default) regardless of input password length so password length cannot be inferred from logs.
- **Email (`email`):** Preserves domain (`@example.com`) and up to `visibleLocalCharacters` leading local characters followed by `***`. Always hides at least 1 local-part character so single-character addresses never leak.
- **Phone (`phone`):** Extracts numeric digits and masks all leading digits with `maskingCharacter`, preserving only the last `visibleLastDigits` (default `4`). If total digit count is `<= visibleLastDigits` (or input is not string/number/bigint), redacts completely to `generic.replacement`.
- **Token (`token`):** Fully replaces access tokens, refresh tokens, auth/CSRF/XSRF tokens, cookies, session IDs, and JWT-shaped strings with `strategies.token.replacement` (`'[REDACTED]'`).
- **Credit Card (`creditCard`):** Masks all leading card digits using `maskingCharacter` and keeps only the last `visibleLastDigits` (default `4`) digits. Never exposes middle digits or card BIN segments.
- **Generic (`generic`):** Used for `secret`, `apiCredential`, `paymentSecret`, `identity`, custom `sensitiveKeys`, PEM private-key blocks, database URI passwords, oversized inputs exceeding `limits`, and fail-closed fallbacks.

---

## 2. Customizing Built-In Strategies

Override any category's formatter when creating a Maskora instance:

```typescript
import { createMaskora } from 'maskora';

const maskora = createMaskora({
  maskingCharacter: '#',
  strategies: {
    password: { replacement: '[PASSWORD HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
    email: { visibleLocalCharacters: 2 },
    phone: { visibleLastDigits: 2 },
    creditCard: { visibleLastDigits: 4 },
    generic: { replacement: '[CONFIDENTIAL]' },
  },
});

const safe = maskora.mask({
  email: 'arun@example.com',
  password: 'example-only-password',
  phone: '9876543210',
  creditCard: '4111-1111-1111-1111',
  accessToken: 'tok_sample_123',
  apiKey: 'sk_example_1234567890',
});
// {
//   email: 'ar###@example.com',
//   password: '[PASSWORD HIDDEN]',
//   phone: '########10',
//   creditCard: '############1111',
//   accessToken: '[TOKEN REDACTED]',
//   apiKey: '[CONFIDENTIAL]',
// }
```

---

## 3. Custom Field-Level Strategies (`customStrategies`)

When built-in redaction or digit preservation does not fit a specific domain field, register a custom callback in `customStrategies`:

```typescript
import { createMaskora } from 'maskora';

const maskora = createMaskora({
  failureMode: 'throw', // or 'redact' to substitute generic.replacement on callback errors
  customStrategies: {
    employeeId: (value) => {
      if (typeof value !== 'string') {
        return '[INVALID_EMP]';
      }
      const trimmed = value.trim();
      return trimmed.length > 4 ? `EMP-****${trimmed.slice(-2)}` : '[EMP]';
    },
    salary: (value) => (typeof value === 'number' ? '*** (restricted)' : '[REDACTED]'),
  },
});

const safe = maskora.mask({
  employeeId: 'EMP-10234',
  salary: 120000,
});
// { employeeId: 'EMP-****34', salary: '*** (restricted)' }
```

### When to Use `customStrategies`

- You need domain-specific formatting (for example preserving an ID prefix `EMP-` and last 2 characters).
- A field holds structured numbers/objects (like `salary` or `address`) that require custom summary strings.
- You want exact control over a field name while preserving default strategies for everything else.

### Safety Requirements for `customStrategies`

- Must return a **non-empty string**.
- Must **not** return the original unmasked string value.
- Object values passed into your strategy function are shallow-cloned and frozen so bugs in a callback cannot mutate application objects.
- Under `failureMode: 'throw'` (default), returning `""`, returning `undefined`, returning the original string, or throwing inside the callback throws a sanitized `MaskoraMaskingError`. Under `failureMode: 'redact'`, Maskora falls back to `generic.replacement` and invokes `onError` if provided.
