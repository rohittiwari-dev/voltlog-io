import { describe, expect, it } from "vitest";
import {
  createLogger,
  LogLevel,
  type LogEntry,
  type LogMiddleware,
  type Transport,
} from "../src/index.js";

function capture(): { entries: LogEntry[]; transport: Transport } {
  const entries: LogEntry[] = [];
  return {
    entries,
    transport: { name: "capture", write: (entry) => void entries.push(entry) },
  };
}

const ALERT_AFTER_ERRORS = 2;

const exchange = {
  action: "BootNotification",
  messageType: "CALL",
  direction: "IN",
};

describe("createLogger({ redact })", () => {
  it("masks the listed keys in meta and context before any transport sees them", () => {
    const { entries, transport } = capture();
    const logger = createLogger({
      redact: ["password", "idToken"],
      context: { idToken: "ABC123" },
      transports: [transport],
    });

    logger.info("login", { user: "u1", password: "hunter2" });

    expect(entries[0]?.meta).toEqual({ user: "u1", password: "[REDACTED]" });
    expect(entries[0]?.context).toEqual({ idToken: "[REDACTED]" });
  });

  it("masks child logger context and fields added by middleware added later", () => {
    const { entries, transport } = capture();
    const logger = createLogger({ redact: ["password"], transports: [transport] });
    const addSecret: LogMiddleware = (entry, next) =>
      next({ ...entry, meta: { ...entry.meta, password: "late" } });
    logger.addMiddleware(addSecret);

    logger.child({ password: "bound" }).info("hello");

    expect(entries[0]?.meta).toEqual({ password: "[REDACTED]" });
    expect(entries[0]?.context).toEqual({ password: "[REDACTED]" });
  });
});

describe("createLogger({ alerts })", () => {
  it("fires a rule once its threshold is met, with the secrets already masked", () => {
    const { transport } = capture();
    const fired: LogEntry[][] = [];
    const logger = createLogger({
      redact: ["password"],
      transports: [transport],
      alerts: [
        {
          name: "errors",
          when: (entry) => entry.level >= LogLevel.ERROR,
          threshold: ALERT_AFTER_ERRORS,
          onAlert: (batch) => void fired.push(batch),
        },
      ],
    });

    logger.error("first", { password: "hunter2" });
    expect(fired).toHaveLength(0);
    logger.error("second");

    expect(fired).toHaveLength(1);
    expect(fired[0]?.map((e) => e.message)).toEqual(["first", "second"]);
    expect(fired[0]?.[0]?.meta).toEqual({ password: "[REDACTED]" });
  });
});

describe("createLogger({ exchangeLog })", () => {
  function run(exchangeLog?: boolean | "only"): string[] {
    const { entries, transport } = capture();
    const logger = createLogger({ exchangeLog, transports: [transport] });
    logger.info("started");
    logger.info("exchange", exchange);
    return entries.map((e) => e.message);
  }

  it("passes every entry when unset or true", () => {
    expect(run()).toEqual(["started", "exchange"]);
    expect(run(true)).toEqual(["started", "exchange"]);
  });

  it("passes only exchange entries with 'only'", () => {
    expect(run("only")).toEqual(["exchange"]);
  });

  it("drops exchange entries with false", () => {
    expect(run(false)).toEqual(["started"]);
  });
});

describe("options given as undefined keep their defaults", () => {
  it("logs at INFO, with ids and timestamps, when every option is undefined", () => {
    const { entries, transport } = capture();
    const logger = createLogger({
      level: undefined,
      middleware: undefined,
      alerts: undefined,
      context: undefined,
      redact: undefined,
      includeStack: undefined,
      exchangeLog: undefined,
      timestamp: undefined,
      idGenerator: undefined,
      transports: [transport],
    });

    logger.debug("hidden");
    logger.info("shown");

    expect(entries.map((e) => e.message)).toEqual(["shown"]);
    expect(entries[0]?.id).not.toBe("");
    expect(typeof entries[0]?.timestamp).toBe("number");
  });
});
