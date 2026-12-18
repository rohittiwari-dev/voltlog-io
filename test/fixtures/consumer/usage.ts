import {
  createLogger,
  type HeapUsageOptions,
  type IpMiddlewareOptions,
  type Logger,
  type LogEntry,
  type LoggerOptions,
  ringBufferTransport,
} from "voltlog-io";
import {
  createLogger as createClientLogger,
  type LogEntry as ClientLogEntry,
} from "voltlog-io/client";

declare const env: Record<string, string | undefined>;

// Options read from the environment may be undefined.
const options: LoggerOptions = {
  level: env.LOG_LEVEL === "DEBUG" ? "DEBUG" : undefined,
  redact: env.REDACT ? env.REDACT.split(",") : undefined,
  exchangeLog: env.EXCHANGES_ONLY ? "only" : undefined,
  idGenerator: undefined,
};
export const logger: Logger = createLogger(options);
export const recent: LogEntry[] = ringBufferTransport({
  maxSize: env.RING ? Number(env.RING) : undefined,
}).getEntries({ limit: undefined });

export const browserLogger = createClientLogger({ level: undefined });
export const toServerEntry = (entry: ClientLogEntry): LogEntry => entry;

// Middleware options can be named, as every other middleware's are.
export const heap: HeapUsageOptions = {};
export const ip: IpMiddlewareOptions = {};
