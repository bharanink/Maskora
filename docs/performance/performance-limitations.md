---
title: Performance Limitations
description: Synchronous execution trade-offs, large free-text scanning cost, JSON parsing overhead, custom regex risks, and memory considerations.
---

# Maskora Performance Limitations

Understanding Maskora's performance boundaries helps avoid surprises in latency-critical or high-volume Node.js services:

1. **Synchronous Execution Model:**
   - `mask()`, `maskText()`, logger wrappers (`maskora/pino`, `maskora/winston`, `maskora/console`), and HTTP middleware/interceptors run synchronously on the Node.js main thread.
   - Very large graphs (thousands of nested objects or tens of KB of complex free text) execute within the current event-loop turn. Always keep `limits` (`maxDepth`, `maxNodes`, `maxStringLength`, `maxArrayLength`) aligned with your endpoint SLA.
2. **Large Free-Text Scanning Cost:**
   - Plain structured objects benefit heavily from O(1) cached key lookup and early exits, whereas large unstructured strings (~25 KB+) passed to `maskText()` still traverse active value detectors (URLs, connection strings, key-value pairs, API keys, JWTs, emails, cards, phones).
   - Disable unneeded text/format detectors (for example `detectors: { jsonString: false }` or `{ url: false }`) if you control the input format and want lower latency.
3. **Serialized JSON Parsing Overhead:**
   - When `detectors.jsonString` is enabled (default), strings shaped like `{...}` or `[...]` undergo `JSON.parse()` + recursive tree traversal + `JSON.stringify()`, which allocates an intermediate parsed tree.
4. **Custom Regular Expressions (`customPatterns`):**
   - Although Maskora caches compiled `RegExp` clones per `createMaskora()` instance and caps string size via `limits.maxStringLength`, JavaScript's `RegExp` engine offers no built-in per-match timeout. User-supplied backtracking patterns (such as nested quantifiers `(a+)+`) remain the user's responsibility to avoid.
5. **High-Volume Error Stack Traces:**
   - Capturing and reading native `Error.stack` strings in V8 triggers stack frame symbolization inside V8 and sanitizes every frame line via `maskTextWithOptions()`. Avoid constructing and logging `Error` instances on expected non-error hot paths.
6. **Memory Footprint on Deep/Wide Clones:**
   - Maskora guarantees non-mutation by constructing sanitized copies (`{}` / `[]` / `Map` / `Set`). Sanitizing massive arrays or multi-MB payloads temporarily allocates a sanitized copy proportional to the visited output until `maxNodes` / `maxArrayLength` truncation triggers.
7. **No Streaming Parser in `v0.1.0`:**
   - Multi-hundred-megabyte log streams cannot currently be piped without framing/splitting them into bounded chunks/lines first (see the Streaming Support Evaluation in [Optimization Guide](./optimization-guide.md)).
