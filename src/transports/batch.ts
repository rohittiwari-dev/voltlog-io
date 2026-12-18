/**
 * @module voltlog-io
 * @description Batch transformer — wraps another transformer and buffers logs.
 * @universal Works in all environments.
 *
 * @example
 * ```ts
 * import { createLogger, batchTransport, consoleTransport } from 'voltlog-io';
 *
 * // Batch console output: flush every 100 entries or every 2 seconds
 * const logger = createLogger({
 *   transports: [
 *     batchTransport(consoleTransport(), { batchSize: 100, flushIntervalMs: 2000 }),
 *   ],
 * });
 * ```
 */

import type { LogEntry, Transport } from "../core/types.js";

export interface BatchTransportOptions {
  /** Number of entries to buffer before flushing (default: 100) */
  batchSize?: number | undefined;
  /** Max time in ms to wait before flushing a partial batch (default: 5000) */
  flushIntervalMs?: number | undefined;
}

/**
 * Wrap any transport with batching. Entries are buffered and flushed
 * either when the batch is full or the timer fires.
 */
export function batchTransport(
  inner: Transport,
  options: BatchTransportOptions = {},
): Transport {
  const batchSize = options.batchSize ?? 100;
  const flushIntervalMs = options.flushIntervalMs ?? 5000;

  let buffer: LogEntry[] = [];
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  function scheduleFlush(): void {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
      flushTimer = null;
      doFlush();
    }, flushIntervalMs);
  }

  function doFlush(): void {
    if (buffer.length === 0) return;
    const batch = buffer;
    buffer = [];
    for (const entry of batch) {
      try {
        const result = inner.write(entry);
        if (result && typeof (result as Promise<void>).catch === "function") {
          (result as Promise<void>).catch(() => {});
        }
      } catch {
        /* Swallowed */
      }
    }
  }

  return {
    name: `batch(${inner.name})`,
    level: inner.level,
    write(entry: LogEntry): void {
      buffer.push(entry);
      if (buffer.length >= batchSize) {
        doFlush();
      } else {
        scheduleFlush();
      }
    },
    async flush(): Promise<void> {
      if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
      }
      doFlush();
      await inner.flush?.();
    },
    async close(): Promise<void> {
      await this.flush?.();
      await inner.close?.();
    },
  };
}
