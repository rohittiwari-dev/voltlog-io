# voltlog-io

## 1.0.11

### Patch Changes

- fix: export `HeapUsageOptions`, `IpMiddlewareOptions` and `package.json`

  - **`HeapUsageOptions` and `IpMiddlewareOptions` can be imported.** `heapUsageMiddleware` and `ipMiddleware` took them, but `voltlog-io` did not export them, so `import type { HeapUsageOptions } from "voltlog-io"` failed with TS2459 and TS2724. Every other middleware's options were already exported.
  - **`voltlog-io/package.json` can be read.** `require("voltlog-io/package.json")`, which tools use to read a package's version, threw `ERR_PACKAGE_PATH_NOT_EXPORTED`. It is now in `exports`.
  - **A release tag must match `package.json`.** The publish workflow copied the tag's version into `package.json`, so a tag on the wrong commit published that commit's code under the new version, as happened with 1.0.9. It now stops before installing, with an error naming both versions.

## 1.0.10

### Patch Changes

- fix: `createLogger` applies `redact`, `alerts` and `exchangeLog`; options accept `undefined`; `voltlog-io/client` types resolve under `node10`

  - **`redact`, `alerts` and `exchangeLog` now work.** Before, `createLogger` accepted them and ignored them, so `redact: ["password"]` sent passwords to every transport. They now run after your `middleware`, in this order:
    - `redact` masks the listed keys in `meta` and `context`, the same as `redactionMiddleware`.
    - `alerts` fires each rule, the same as `alertMiddleware`. Alert callbacks see the redacted entry.
    - `exchangeLog: "only"` passes only OCPP exchange entries (meta with `action` and `messageType`), and `false` drops them. Unset or `true` passes every entry, as before.
  - **Options accept `undefined`.** Every optional field of `LoggerOptions` and the middleware and transport options is typed `| undefined`. Under `exactOptionalPropertyTypes`, `level: env.X ? "DEBUG" : undefined` compiles. An option given as `undefined` keeps its default, as it already did at run time.
  - **`voltlog-io/client` types resolve under `node10`.** `typesVersions` maps `client` to `dist/browser/client.d.ts`. Before, `import type { LogEntry } from "voltlog-io/client"` failed with TS2307 under `moduleResolution: node10`, the default for `module: commonjs` before TypeScript 6, in user code and in the declarations of packages that use it.
  - **ES modules get the ES module declarations.** Each entry in `exports` gives `import` its `.d.mts` and `require` its `.d.ts`. Before, one `.d.ts` served both. Runtime files are unchanged.

## 1.0.9

### Patch Changes

- Published by mistake from the 1.0.8 code: its tag pointed at the 1.0.8 commit. It contains none of the changes listed under 1.0.10, and is deprecated. Use 1.0.10.

## 1.0.8

### Patch Changes

- fix: strict client/server bundle separation — `voltlog-io/client` now contains zero Node.js built-in references; `voltlog-io` no longer exports browser-only APIs.

  **Root cause fixes:**

  - `otelTraceMiddleware`: replaced `require("node:module")` + `__filename` with lazy `import()` — browser-safe, eliminates the ESM shim injection that caused the v1.0.6 size regression
  - `correlationIdMiddleware`: replaced `import { randomUUID } from "node:crypto"` with `globalThis.crypto.randomUUID()` — works natively in Node 18+, browsers, Bun, and Deno

  **Bundle changes:**

  - `nodeHttpMappers` removed from `voltlog-io/client` (Node.js `IncomingMessage`/`ServerResponse` concept); `createHttpLogger` stays in both (framework-agnostic)
  - `browserJsonStreamTransport` removed from `voltlog-io` server entry (browser WHATWG Streams API)
  - Client build now uses isolated `outDir: "dist/browser/"` allowing `splitting: true` to be safely restored — shared code is deduplicated again
  - Source maps excluded from published tarball (`!dist/**/*.map`) — generated locally for debugging, not shipped to consumers

  **Size:** published unpacked size drops from 724 KB (v1.0.6) → ~408 KB (−44%)

## 1.0.6

### Patch Changes

- fix: `voltlog-io/client` browser bundle no longer contains Node.js ESM shims (`fileURLToPath`, `__filename`) in v1.0.6. Root cause was `splitting: true` on the client tsup config — with both builds sharing the same `outDir`, the chunk splitter could reference the shim chunk emitted by the `index` (Node.js) build. Setting `splitting: false` on the client entry forces a self-contained bundle with no shared chunks, so the `esm_shims` injection never occurs.

## 1.0.5

### Patch Changes

- fix: `voltlog-io/client` browser entry no longer imports Node.js built-ins (`fileURLToPath` from `"url"`, `createRequire` from `"module"`). Split tsup config into two targets — `index` keeps `shims: true` / `target: "node18"`, while `client` uses `platform: "browser"` and `shims: false` to prevent tsup's ESM shim chunk from being emitted into the browser bundle.

## 1.0.4

### Patch Changes

- client side import added client entry point for browser-safe use

## 1.0.3

### Patch Changes

- ## ⚡ Performance Optimizations

  - **Replaced `cuid2` with native `crypto.randomUUID()`** — ID generation is now 10-100x faster. The package is now **zero runtime dependencies**.
  - **Added early level short-circuit** — Filtered-out log calls (e.g., `debug()` when level is `INFO`) now return in ~0.02μs instead of ~5μs, a **100-250x improvement** for dropped logs.
  - **Configurable `idGenerator`** — Set a custom ID function or `false` to disable entirely for maximum throughput.
  - **File transport date caching** — Date computation for rotation is cached with 1-second granularity, eliminating `new Date()` allocation on every write.

  ## 🚀 New Features

  ### Core Logger

  - **`setLevel(level)`** — Change the minimum log level at runtime without recreating the logger.
  - **`getLevel()`** — Get the current minimum log level.
  - **`isLevelEnabled(level)`** — Check if a level would produce output, useful to guard expensive metadata computation.
  - **`startTimer(level?)`** — Returns a timer object; call `timer.done('message', meta)` to auto-log elapsed `durationMs`.
  - **`removeMiddleware(middleware)`** — Remove a previously added middleware by reference (symmetric to `addMiddleware`).
  - **Error cause chain** — Errors with `Error.cause` (ES2022) are now recursively serialized up to 5 levels deep.

  ### OpenTelemetry Integration

  - **`otelTraceMiddleware()`** — Automatically picks up `traceId`, `spanId`, and `traceFlags` from the active OpenTelemetry span context. Works with SigNoz, Jaeger, Grafana Tempo. Uses `createRequire` pattern for optional `@opentelemetry/api` peer dependency.
  - **`otelTransport(options)`** — Sends logs to any OTLP HTTP/JSON endpoint (SigNoz, OTel Collector, etc.) with batching, severity mapping, and resource attributes. Zero SDK dependency — speaks OTLP protocol directly via `fetch()`.

  ### AsyncLocalStorage Context

  - **`asyncContextMiddleware()`** — Automatic context propagation across async boundaries using Node.js `AsyncLocalStorage`. Set context once with `runInContext({ requestId, userId }, handler)` and all downstream logs auto-include it. Eliminates manual `child()` logger threading.

  ### Ring Buffer Transport

  - **`ringBufferTransport(options)`** — In-memory circular buffer storing the last N entries. Query with `getEntries({ level, since, limit })` for debugging dashboards and diagnostic API endpoints.

  ### File Transport Enhancements

  - **Size-based rotation** — New `maxSize` option rotates log files when they exceed a byte threshold (e.g., 10MB), in addition to existing daily rotation.

  ### Loki Transport Enhancements

  - **Dynamic labels** — `dynamicLabels` option extracts Loki stream labels from each log entry for better query performance.
  - **Structured metadata** — `includeMetadata` option (default: `true`) includes `context`, `error`, and `correlationId` in the Loki payload.
  - **Retry with backoff** — `retry` + `maxRetries` options enable exponential backoff on transient Loki push failures.

  ## 🏗️ Architecture

  - **Zero runtime dependencies** — Removed `@paralleldrive/cuid2`. `@opentelemetry/api` is an optional peer dep.
  - **Tree-shaking enabled** — `splitting: true` in tsup config so unused transports/middleware are eliminated by bundlers.
  - **New exports** — `TimerResult`, `RingBufferTransport`, `RingBufferQueryOptions`, `OtelTransportOptions`, `OtelTraceMiddlewareOptions`, `AsyncContextResult`.

## 1.0.0

### Patch Changes

- updated name of transformer to transport and added coverage of total test cases to 95%^

### Minor Changes

- feat: added middleware (IP, user-agent, correlation-id, etc.) and transformers (Slack, Discord, Sentry, Datadog, etc.)

### Patch Changes

- 8af88a5: added middlewares, transformers, liniting for industry grade practice and contribution controll for commits
