# Node.js Console Integration (`maskora/console`)

`createMaskoraConsole` provides an opt-in safe wrapper around Node.js `console` (or a custom console-like target) without modifying `globalThis.console`.

## Usage

```typescript
import { createMaskora } from 'maskora';
import { createMaskoraConsole } from 'maskora/console';

const maskora = createMaskora();
const safeConsole = createMaskoraConsole({ maskora });

safeConsole.log('User data:', {
  email: 'john@gmail.com',
  password: 'secret123',
});

safeConsole.error('Authentication failed:', {
  accessToken: 'secret-token',
});
```

You can also supply a custom console-like `target`:

```typescript
const safeCustomConsole = createMaskoraConsole({
  maskora,
  target: myConsoleLikeTarget,
});
```

## Supported Methods

- `log(...data)`
- `info(...data)`
- `warn(...data)`
- `error(...data)`
- `debug(...data)`
- `trace(...data)`
- `dir(item, options?)`

## Limitations & Security Notes

- Opt-in only: `createMaskoraConsole` never overwrites or patches `globalThis.console`. Calls made directly to `console.log()` are **not** protected.
- All arguments are masked before forwarding, preserving `null`, `undefined`, primitives, and argument ordering.
- `Error` instances and circular objects are masked safely without mutating originals.
