// The plugin's unit tests: a fake `refract` command stands in for core's, so the manifest (peers, folder) and the versions are the fixture's.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { CORE_RANGE, findCore, refract, satisfiesCaret } from "../src/index.ts";

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** An app folder whose `@refractkit/core` is a stub: `refract build --json` writes `<out>/manifest.json` with `peers` and prints one envelope. */
const app = (o: { version?: string; peers?: Record<string, string>; ok?: boolean; manifestAt?: string }): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-vite-unit-"));
  made.push(dir);
  const core = join(dir, "node_modules", "@refractkit", "core");
  mkdirSync(core, { recursive: true });
  writeFileSync(join(core, "package.json"), JSON.stringify({ name: "@refractkit/core", version: o.version ?? "0.2.2", bin: { refract: "./bin.cjs" } }));
  const out = o.manifestAt ?? join(dir, "refract");
  writeFileSync(
    join(core, "bin.cjs"),
    `const fs = require("node:fs");
fs.mkdirSync(${JSON.stringify(out)}, { recursive: true });
fs.writeFileSync(${JSON.stringify(join(out, "manifest.json"))}, JSON.stringify({ peers: ${JSON.stringify(o.peers ?? {})} }));
const ok = ${o.ok ?? true};
process.stdout.write(JSON.stringify({ ok, messages: ok ? [] : [{ code: "shape.json-syntax", level: "error", problem: "not valid JSON", fix: "fix the syntax", file: "theme.json", line: 2, col: 1 }], result: { files: [{ path: ${JSON.stringify(join(out, "manifest.json"))} }], out: ${JSON.stringify(out)} } }) + "\\n");
process.exitCode = ok ? 0 : 1;
`,
  );
  return dir;
};
const config = async (dir: string, command: "build" | "serve" = "serve"): Promise<{ resolve?: { dedupe?: string[] }; server?: { fs?: { allow?: string[] } } }> => {
  const p = refract({ cwd: dir });
  const hook = p.config as (c: object, e: { command: string; mode: string }) => Promise<object>;
  const prev = process.env["VITEST"];
  delete process.env["VITEST"];
  try {
    return (await hook.call({}, {}, { command, mode: "development" })) as never;
  } finally {
    if (prev !== undefined) process.env["VITEST"] = prev;
  }
};

describe("@refractkit/vite unit", () => {
  it("resolve.dedupe holds every peer of the manifest (two peers)", async () => {
    const c = await config(app({ peers: { react: ">=18", "styled-components": "^6" } }));
    expect(c.resolve?.dedupe).toEqual(["react", "styled-components"]);
    expect(c.server).toBeUndefined();
  });
  it("a manifest without peers adds no dedupe", async () => {
    expect((await config(app({}))).resolve).toBeUndefined();
  });
  it("a manifest outside the app root is allowed to the dev server", async () => {
    const outside = mkdtempSync(join(tmpdir(), "refract-vite-out-"));
    made.push(outside);
    const c = await config(app({ manifestAt: join(outside, "refract") }));
    expect(c.server?.fs?.allow).toContain(join(outside, "refract"));
  });
  it("a core outside the range is an error naming both versions", async () => {
    await expect(config(app({ version: "0.3.1" }))).rejects.toThrow(`built against @refractkit/core ${CORE_RANGE}`);
    await expect(config(app({ version: "0.3.1" }))).rejects.toThrow("has @refractkit/core 0.3.1");
  });
  it("a core that declares no refract command is an error", () => {
    const dir = app({});
    writeFileSync(join(dir, "node_modules", "@refractkit", "core", "package.json"), JSON.stringify({ name: "@refractkit/core", version: "0.2.2" }));
    expect(() => findCore(dir)).toThrow("declares no refract command");
  });
  it("an invalid theme under Vitest fails the run with the messages", async () => {
    const p = refract({ cwd: app({ ok: false }) });
    const hook = p.config as (c: object, e: { command: string; mode: string }) => Promise<object>;
    expect(process.env["VITEST"]).toBeDefined();
    await expect(hook.call({}, {}, { command: "serve", mode: "test" })).rejects.toThrow("shape.json-syntax: not valid JSON");
  });
  it("the caret rule", () => {
    expect(satisfiesCaret("0.2.0", "^0.2.0")).toBe(true);
    expect(satisfiesCaret("0.2.9", "^0.2.0")).toBe(true);
    expect(satisfiesCaret("0.3.0", "^0.2.0")).toBe(false);
    expect(satisfiesCaret("1.0.0", "^0.2.0")).toBe(false);
    expect(satisfiesCaret("1.4.0", "^1.2.0")).toBe(true);
    expect(satisfiesCaret("2.0.0", "^1.2.0")).toBe(false);
  });
  it("the range is the release line of the core this repository holds, and the peer says the same", () => {
    const core = JSON.parse(readFileSync(fileURLToPath(new URL("../../refract/package.json", import.meta.url)), "utf8")) as { version: string };
    const [major, minor] = core.version.split(".");
    expect(CORE_RANGE).toBe(`^${major}.${minor}.0`);
    const own = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as { peerDependencies: Record<string, string> };
    expect(own.peerDependencies["@refractkit/core"]).toBe("workspace:^");
  });
});
