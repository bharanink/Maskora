---
title: Node.js Console Masking Wrapper
description: Use opt-in createMaskoraConsole from maskora/console to mask sensitive arguments before writing to Node.js console.
---

# Node.js Console Integration (`maskora/console`)

`createMaskoraConsole` creates a dedicated, opt-in safe wrapper around Node.js `console` (or a custom console-like target) without mutating `globalThis.console`.

> **Important:** `createMaskoraConsole` never overwrites `console.log`. Calls made directly to `console.log()` bypass Maskora completely.

---

## 1. Installation Requirements

`maskora/console` uses only built-in Node.js runtime APIs and requires **no additional peer dependencies**:

```bash
npm install maskora
```

---

## 2. Import Statement

### ESM / TypeScript

```typescript
import { createMaskora } from 'maskora';
import { createMaskoraConsole } from 'maskora/console';
```

### CommonJS

```javascript
const { createMaskora } = require('maskora');
const { createMaskoraConsole } = require('maskora/console');
```

---

## 3. Basic Setup & Expected Output

```typescript
import { createMaskora } from 'maskora';
import { createMaskoraConsole } from 'maskora/console';

const maskora = createMaskora();
const safeConsole = createMaskoraConsole({ maskora });

safeConsole.log('User login:', {
  email: 'john@example.com',
  password: 'example-only-password',
});

safeConsole.error('Auth failed for token tok_sample_123');
```

Expected stdout/stderr output:

```text
User login: { email: 'j***@example.com', password: '********' }
Auth failed for [REDACTED]
```

---

## 4. Configuration (`MaskoraConsoleOptions`)

| Option    | Type              | Default              | Description                                                             |
| --------- | ----------------- | -------------------- | ----------------------------------------------------------------------- |
| `maskora` | `MaskoraInstance` | default instance     | Configured Maskora instance created with `createMaskora()`              |
| `target`  | `ConsoleLike`     | `globalThis.console` | Optional custom target defining `log`, `info`, `warn`, `error`, `debug` |

```typescript
const safeCustomConsole = createMaskoraConsole({
  maskora: createMaskora({ sensitiveKeys: ['employeeId'] }),
  target: myCustomConsoleTarget,
});
```

---

## 5. Nested Objects, Multiple Arguments & `Error` Handling

- Nested objects, arrays, `Map`, `Set`, URLs, and circular references (`"[Circular]"`) are deeply sanitized.
- Multiple arguments passed to `log`, `info`, `warn`, `error`, `debug`, and `trace` are each masked while preserving `null`, `undefined`, primitives, and argument positions.
- `dir(item, options?)` masks `item` before forwarding `options` to `target.dir` (falling back to `target.log` when `target.dir` is absent).
- If `target` is missing optional `trace` or `dir` methods, Maskora safely falls back to `target.log`.

---

## 6. Supported Methods

- `log(...data)`
- `info(...data)`
- `warn(...data)`
- `error(...data)`
- `debug(...data)`
- `trace(...data)`
- `dir(item, options?)`

---

## 7. Limitations & Troubleshooting

- **Why does `console.log(user)` still print raw passwords?** Because `maskora/console` is strictly opt-in and never patches global Node objects. Replace `console.log` calls with `safeConsole.log` (or ESLint rules restricting bare `console`).
- **Invalid `target` throws `MaskoraIntegrationError`:** Any custom `target` must define `log`, `info`, `warn`, `error`, and `debug` methods.
- **Throwing `customStrategies` under `failureMode: 'throw'`:** Throws a sanitized `MaskoraMaskingError` before calling `target`.

---

## 8. `createSafeConsole` Alias & Inline Configuration

`maskora/console` also exports `createSafeConsole` (alongside `SafeConsole` and `SafeConsoleOptions` types) as a direct alias of `createMaskoraConsole`, accepting either `{ maskora, target }` or inline `MaskoraOptions`:

```typescript
import { createSafeConsole, type SafeConsole } from 'maskora/console';

const safeConsole: SafeConsole = createSafeConsole({
  sensitiveKeys: ['employeeId'],
  replacement: '[MASKED]',
});

safeConsole.log('User login', {
  email: 'user@example.com',
  password: 'sample-password',
  employeeId: 'EMP-10234',
});
```

- **Global console protection:** `createSafeConsole` never modifies or replaces `globalThis.console`. Any code calling bare `console.log(...)` directly still emits unmasked data.
- **Unsupported / coerced formatting note:** Format specifiers such as `%d`, `%i`, or `%f` coerce non-numeric objects to `NaN` via Node's `util.format`; `%s` renders the already-masked string/value, while `%o`/`%O`/`%j` inspect the masked copy. Console methods not wrapped by `SafeConsole` (such as `console.table`, `console.dirxml`, or `console.group`) are intentionally omitted—call `mask()` directly before passing values to those APIs.
