# Getting Started with Maskora

> **Protect Sensitive Data. Simplify Development.**

Maskora is a zero-dependency Node.js and TypeScript library that masks sensitive information (passwords, emails, phone numbers, tokens, API keys, credit cards, database URIs, HTTP headers, and custom fields) before data reaches logs, debugging output, or error trackers.

## 1. Quick Start

```typescript
import { mask, maskText, createMaskora } from 'maskora';

// Zero-configuration object masking
const safePayload = mask({
  name: 'Arun',
  email: 'arun@example.com',
  password: 'example-only-password',
  accessToken: 'tok_sample_123',
});
// {
//   name: 'Arun',
//   email: 'a***@example.com',
//   password: '********',
//   accessToken: '[REDACTED]',
// }

// Standalone text masking
const safeLog = maskText('Login failed for john@example.com with password sample_secret');
// "Login failed for j***@example.com with password [REDACTED]"
```

## 2. Reusable Configured Instance

Create a single configured instance at startup and reuse it across HTTP middlewares, loggers, and services:

```typescript
import { createMaskora } from 'maskora';

export const appMaskora = createMaskora({
  sensitiveKeys: ['employeeId', 'customerReference', 'transactionPin'],
  strategies: {
    password: { replacement: '[HIDDEN]' },
    token: { replacement: '[TOKEN REDACTED]' },
  },
});

const safe = appMaskora.mask({
  employeeId: 'EMP-10234',
  password: 'sample-password',
  role: 'engineer',
});
```

## 3. Next Steps

- [Installation & Subpath Exports](./installation.md)
- [Configuration Guide](./configuration.md)
- [API Reference](./api-reference.md)
- [TypeScript Guide](./typescript.md)
- [Examples Directory Guide](./examples.md)
- [Security Threat Model](./security/threat-model.md)
- [Performance & Benchmarks](./performance/benchmarks.md)
