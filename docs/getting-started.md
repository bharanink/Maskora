---
title: Getting Started with Maskora | Node.js Data Masking Guide
description: Learn how to mask sensitive data in Node.js and TypeScript applications using Maskora without mutating original objects.
---

# Getting Started with Maskora

> **Protect Sensitive Data. Simplify Development.**

Maskora is a zero-dependency Node.js and TypeScript library designed to mask and redact sensitive data before it reaches logs, debugging output, API audit records, or error trackers.

---

## 1. What Data Masking Means (and Why Developers Need It)

**Data masking** replaces or partially obscures confidential fields (such as passwords, authentication tokens, API keys, emails, phone numbers, and payment card numbers) with safe placeholder values while preserving enough shape for debugging.

Without masking, routine diagnostic logs such as `logger.info(req.body)` or `console.error(err)` frequently persist raw credentials into stdout, log collectors, CI output, or SaaS monitoring dashboards. Maskora gives you a predictable, non-mutating layer to sanitize structured values and strings right before logging or reporting.

---

## 2. How Maskora Works

When you call `mask(data)` or `maskora.mask(data)`, Maskora executes a deterministic pipeline:

1. **Iterative Safe Traversal:** Walks objects, arrays, `Map`, `Set`, `URL`, `Headers`, typed buffers, and `Error` objects without mutating the original values, invoking property getters (except V8's verified native `Error.stack`), or risking stack overflow on deep objects. Circular references become `"[Circular]"`.
2. **Resource Budget Enforcement:** Enforces `limits` (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`), truncating excess structures fail-closed to `'[REDACTED]'`.
3. **Rule Resolution Priority:**
   1. Field-level `customStrategies` (matching normalized key name)
   2. Custom `sensitiveKeys`
   3. Built-in sensitive key/header rules (`password`, `email`, `phone`, `token`, `secret`, `apiCredential`, `creditCard`, `paymentSecret`, `identity`)
   4. Value and format detectors (`email`, `phone`, `jwt`, `creditCard`, `apiKey`, `connectionString`, `url`, `jsonString`, `text`, and `customPatterns`)
4. **Fail-Closed Strategy Execution:** Applies category-appropriate formatting (`********`, `a***@example.com`, `******3210`, `'[REDACTED]'`) and protects against `__proto__` prototype pollution.

---

## 3. Installation

Requires **Node.js >= 18.0.0**.

```bash
npm install maskora
```

> **Pre-Release Note:** Maskora (`v0.1.0`) is currently in active pre-release development and has not yet been published to npm. See [Installation & Compatibility](./installation.md) for local workspace usage.

---

## 4. Your First Masking Operation

### JavaScript Example

```javascript
import { mask, maskText } from 'maskora';
// CommonJS equivalent:
// const { mask, maskText } = require('maskora');

const loginPayload = {
  username: 'arun',
  email: 'arun@example.com',
  password: 'example-only-password',
  phone: '9876543210',
  accessToken: 'tok_sample_123',
};

const safePayload = mask(loginPayload);

console.log(safePayload);
// Expected output:
// {
//   username: 'arun',
//   email: 'a***@example.com',
//   password: '********',
//   phone: '******3210',
//   accessToken: '[REDACTED]'
// }

// Original object is never modified:
console.log(loginPayload.password); // 'example-only-password'

// Standalone string masking:
const safeText = maskText('Auth failed for john@example.com with password mySecret123');
console.log(safeText);
// "Auth failed for j***@example.com with password [REDACTED]"
```

### TypeScript Example

```typescript
import { createMaskora, mask, type MaskedError } from 'maskora';

interface UserEvent {
  userId: string;
  email: string;
  apiKey: string;
}

const safeEvent: UserEvent = mask({
  userId: 'usr_101',
  email: 'arun@example.com',
  apiKey: 'sk_example_1234567890',
});

console.log(safeEvent);
// { userId: 'usr_101', email: 'a***@example.com', apiKey: '[REDACTED]' }

const instance = createMaskora();
const safeError: MaskedError = instance.mask(new Error('DB failed: postgres://app:pw@db:5432/app'));
console.log(safeError.message);
// "DB failed: postgres://app:[REDACTED]@db:5432/app"
```

---

## 5. Nested Objects and Arrays

Maskora traverses nested objects and arrays deeply, preserving safe fields while sanitizing nested secrets and array elements:

```javascript
import { mask } from 'maskora';

const checkoutData = {
  orderId: 'ORD-9012',
  customer: {
    email: 'buyer@example.com',
    billingAddress: {
      city: 'Bengaluru',
      phoneNumber: '+91-98765-43210',
    },
  },
  // Parent sensitive key `tokens` / array elements with secrets:
  tokens: ['tok_sample_alpha', 'tok_sample_beta'],
  auditLogs: [
    { action: 'login', password: 'sample-password' },
    { action: 'pay', note: 'Card 4111-1111-1111-1111 approved' },
  ],
};

const safeCheckout = mask(checkoutData);
```

Expected behavior:

- `checkoutData.orderId` and `customer.billingAddress.city` stay intact.
- `customer.email` becomes `'b***@example.com'`.
- `customer.billingAddress.phoneNumber` becomes `'********3210'`.
- Nested secrets inside `auditLogs[0].password` (`'********'`) and `auditLogs[1].note` (`'Card ************1111 approved'`) are masked automatically.

---

## 6. Configuration & Custom Rules

Default rules do not know your internal domain field names (such as `employeeId` or `salary`). Create an immutable, configured instance once at startup with `createMaskora()`:

```typescript
import { createMaskora } from 'maskora';

export const appMaskora = createMaskora({
  sensitiveKeys: ['employeeId', 'salary', 'internalCode'],
  strategies: {
    password: { replacement: '[HIDDEN]' },
    email: { visibleLocalCharacters: 2 },
  },
  customPatterns: [
    {
      name: 'employeeCode',
      pattern: /\bEMP-\d{5}\b/g,
      replacement: '[EMP]',
    },
  ],
  customStrategies: {
    internalCode: (value) => (typeof value === 'string' ? `CODE(${value.length})` : '[REDACTED]'),
  },
});

const safe = appMaskora.mask({
  employeeId: 'EMP-10234',
  email: 'arun@example.com',
  summary: 'Assigned EMP-10234 to team alpha',
  internalCode: 'X99-SECRET',
});
```

Expected output:

```json
{
  "employeeId": "[REDACTED]",
  "email": "ar***@example.com",
  "summary": "Assigned [EMP] to team alpha",
  "internalCode": "CODE(10)"
}
```

See [Configuration Guide](./configuration.md) for all options and validation rules.

---

## 7. Error Handling (`MaskoraError` & `failureMode`)

- **Invalid configuration:** `createMaskora()` validates options eagerly and throws `MaskoraConfigurationError` (with zero raw secrets in the error message) if an unknown option, getter property, reserved key (`__proto__`), or invalid `RegExp` is passed.
- **Runtime masking errors:** Under default `failureMode: 'throw'`, a throwing `customStrategies` callback or hostile `Proxy` throws `MaskoraMaskingError` rather than letting unmasked data slip through silently. Set `failureMode: 'redact'` and an `onError` handler if logs must always degrade gracefully to `'[REDACTED]'`:

```typescript
import { createMaskora, MaskoraError } from 'maskora';

const safeMaskora = createMaskora({
  failureMode: 'redact',
  onError: (err) => {
    // `err` is always a sanitized MaskoraError without raw secrets
    console.warn(`[${err.name}] ${err.message}`);
  },
});

try {
  createMaskora({ limits: { maxDepth: -1 } });
} catch (err) {
  if (err instanceof MaskoraError) {
    console.error(err.message);
  }
}
```

---

## 8. Common Mistakes to Avoid

1. **Logging original inputs instead of returned copies:**
   - Wrong: `mask(user); logger.info(user);` (`mask()` never mutates `user`!)
   - Right: `logger.info(mask(user));`
2. **Expecting `console.log` or raw `req.body` to be masked automatically:**
   - Maskora is strictly opt-in. Log through `createMaskoraConsole()`, `createMaskoraPino()`, `createMaskoraWinston()`, or `req.maskora` (`express` / `fastify` / `nestjs`).
3. **Logging raw objects inside a `catch` block:**
   - If `mask(payload)` throws `MaskoraMaskingError` in `failureMode: 'throw'`, never write `logger.error(payload)` inside `catch`.
4. **Calling `createMaskora(...)` inside every HTTP request:**
   - Initialize `createMaskora()` once at startup and reuse the frozen instance across requests.
5. **Passing nested-quantifier regexes into `customPatterns`:**
   - Avoid catastrophic backtracking patterns like `(a+)+`; JavaScript `RegExp` has no per-match engine timeout.

---

## Next Steps

- [Installation & Subpath Exports](./installation.md)
- [Core API Reference](./api-reference.md)
- [Configuration Guide](./configuration.md)
- [Detection Guide](./detection.md)
- [Masking Strategies](./masking-strategies.md)
- [Runnable Examples (`examples/`)](./examples.md)
