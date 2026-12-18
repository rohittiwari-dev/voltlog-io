/**
 * Compiles test/fixtures/consumer/usage.ts against the BUILT package, the way
 * a user's project would: installed under node_modules/voltlog-io, with
 * `skipLibCheck: false` and `exactOptionalPropertyTypes: true`, under each
 * module resolution users run.
 */

import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const tsc = require.resolve("typescript/bin/tsc");
const fixture = join(root, "test/fixtures/consumer/usage.ts");

const resolutions = [
  { name: "node10", module: "commonjs", moduleResolution: "node10", file: "usage.ts" },
  { name: "node16", module: "node16", moduleResolution: "node16", file: "usage.ts" },
  { name: "nodenext ESM", module: "nodenext", moduleResolution: "nodenext", file: "esm/usage.mts" },
] as const;

let dir: string;

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "voltlog-consumer-"));
  mkdirSync(join(dir, "node_modules"));
  mkdirSync(join(dir, "esm"));
  symlinkSync(root, join(dir, "node_modules/voltlog-io"), "junction");
  copyFileSync(fixture, join(dir, "usage.ts"));
  copyFileSync(fixture, join(dir, "esm/usage.mts"));
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("the published types compile in a consumer project", () => {
  it.each(resolutions)("under moduleResolution $name", (r) => {
      const config = join(dir, `tsconfig.${r.moduleResolution}.json`);
      writeFileSync(
        config,
        JSON.stringify({
          compilerOptions: {
            target: "ES2022",
            module: r.module,
            moduleResolution: r.moduleResolution,
            strict: true,
            exactOptionalPropertyTypes: true,
            skipLibCheck: false,
            noEmit: true,
            types: ["node"],
            typeRoots: [join(root, "node_modules/@types")],
          },
          files: [r.file],
        }),
      );
      let output = "";
      try {
        execFileSync(process.execPath, [tsc, "-p", config], { encoding: "utf8" });
      } catch (error) {
        output = (error as { stdout?: string }).stdout ?? String(error);
      }
      expect(output).toBe("");
  });
});

describe("package.json", () => {
  it("can be read by a consumer, as tools read a package's version", () => {
    const consumer = createRequire(join(dir, "index.js"));
    const pkg = consumer("voltlog-io/package.json") as { name: string };
    expect(pkg.name).toBe("voltlog-io");
  });
});
