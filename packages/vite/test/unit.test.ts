// The plugin's unit tests: a stub `@refractkit/core` with a `./node` entry stands in for core's, so the reports (manifest folders, messages) and the versions are the fixture's, and every watch it opens or closes is counted.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activeWatches, CORE_RANGE, findCore, refract, satisfiesCaret } from "../src/index.ts";
import { published } from "../scripts/core-range.mjs";

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

type Stub = { builds: number; opened: number; closed: number; live: { cwd: string; emit(r: object): void; close(): Promise<void> }[] };
const stub = (): Stub => (globalThis as unknown as { __refractStub: Stub }).__refractStub;
beforeEach(() => {
  (globalThis as unknown as { __refractStub: Stub }).__refractStub = { builds: 0, opened: 0, closed: 0, live: [] };
});

interface Fixture {
  version?: string;
  peers?: Record<string, string>;
  ok?: boolean;
  /** The theme path the error is at. */
  path?: string;
  warnings?: string[];
  /** Where the manifest sits (default: the app's `refract` folder). */
  manifestAt?: string;
}
/** The report the stub's `build` and `watch` give: the manifest is on disk (it stays there, as an unchanged build leaves it), `files` is empty on purpose. */
const reportOf = (dir: string, f: Fixture): object => {
  const out = f.manifestAt ?? join(dir, "refract");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "manifest.json"), JSON.stringify({ peers: f.peers ?? {} }));
  const ok = f.ok ?? true;
  const messages = [
    ...(ok ? [] : [{ code: "shape.json-syntax", level: "error", path: f.path ?? "", problem: "not valid JSON", fix: "fix the syntax", file: "theme.json", line: 2, col: 1 }]),
    ...(f.warnings ?? []).map((w) => ({ code: "build.warn", level: "warning", path: "", problem: w })),
  ];
  return { ok, counts: { error: 0, warning: 0, note: 0 }, messages, findings: [], result: { files: [], types: [], out: "./refract" }, folders: [out] };
};

/** An app folder whose `@refractkit/core` is a stub with a `./node` entry (build and watch). */
const app = (f: Fixture = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-vite-unit-"));
  made.push(dir);
  const core = join(dir, "node_modules", "@refractkit", "core");
  mkdirSync(core, { recursive: true });
  writeFileSync(join(core, "package.json"), JSON.stringify({ name: "@refractkit/core", version: f.version ?? CORE_RANGE.replace(/^\^/, ""), exports: { "./node": { require: "./node.cjs" }, "./package.json": "./package.json" } }));
  writeFileSync(
    join(core, "node.cjs"),
    `const fs = require("node:fs");
const s = () => globalThis.__refractStub;
const report = (cwd) => JSON.parse(fs.readFileSync(cwd + "/report.json", "utf8"));
exports.build = async (o) => { s().builds++; return report(o.cwd); };
exports.watch = (o) => {
  s().opened++;
  const w = { cwd: o.cwd, emit: (r) => o.onResult(r), close: async () => { s().closed++; s().live.splice(s().live.indexOf(w), 1); } };
  s().live.push(w);
  queueMicrotask(() => o.onResult(report(o.cwd)));
  return { close: w.close };
};
`,
  );
  setReport(dir, f);
  return dir;
};
const setReport = (dir: string, f: Fixture): void => writeFileSync(join(dir, "report.json"), JSON.stringify(reportOf(dir, f)));

type Cfg = { resolve?: { dedupe?: string[] }; server?: { fs?: { allow?: string[] } } } | undefined;
type ConfigHook = (c: object, e: { command: string; mode: string; isPreview?: boolean }) => Promise<Cfg>;
/** The plugin's `config` hook as Vite runs it (VITEST is off for it: that behaviour has its own test). */
const config = async (p: Plugin, command: "build" | "serve" = "serve", user: object = {}, extra: { isPreview?: boolean } = {}): Promise<Cfg> => {
  const prev = process.env["VITEST"];
  delete process.env["VITEST"];
  try {
    return await (p.config as ConfigHook).call({}, user, { command, mode: "development", ...extra });
  } finally {
    if (prev !== undefined) process.env["VITEST"] = prev;
  }
};
const logger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
/** A dev server as far as the plugin uses it. */
const fakeServer = (log = logger()) => {
  const sent: { type: string; err?: { message: string } }[] = [];
  const s = { config: { logger: log }, ws: { send: (p: { type: string }) => void sent.push(p), on: vi.fn() }, httpServer: null, restart: vi.fn(async () => undefined) };
  return { s, sent, log };
};
/** Runs a hook with VITEST off, as Vite runs the plugin in a dev server or a build. */
const outsideVitest = <T>(fn: () => T): T => {
  const prev = process.env["VITEST"];
  delete process.env["VITEST"];
  try {
    return fn();
  } finally {
    if (prev !== undefined) process.env["VITEST"] = prev;
  }
};
const start = async (p: Plugin, _dir: string): Promise<ReturnType<typeof fakeServer>> => {
  await config(p, "serve");
  const fake = fakeServer();
  outsideVitest(() => (p.configResolved as (c: object) => void)({ logger: fake.log }));
  await outsideVitest(() => (p.configureServer as (s: unknown) => unknown)(fake.s));
  return fake;
};
let leaked: string[] = [];
afterEach(async () => {
  // every test closes what it started; a leak is named, then closed so it cannot fail the next test
  leaked = activeWatches();
  for (const w of [...stub().live]) await w.close();
  expect(leaked).toEqual([]);
});

describe("@refractkit/vite unit", () => {
  it("resolve.dedupe holds every peer of the manifest (two peers)", async () => {
    const dir = app({ peers: { react: ">=18", "styled-components": "^6" } });
    const p = refract({ cwd: dir });
    const c = await config(p);
    expect(c?.resolve?.dedupe).toEqual(["react", "styled-components"]);
    expect(c?.server).toBeUndefined();
    await (p.closeBundle as () => Promise<void>)();
  });
  it("a manifest without peers adds no dedupe", async () => {
    const p = refract({ cwd: app({}) });
    expect((await config(p))?.resolve).toBeUndefined();
    await (p.closeBundle as () => Promise<void>)();
  });
  it("a manifest outside the app root is allowed to the dev server", async () => {
    const outside = mkdtempSync(join(tmpdir(), "refract-vite-out-"));
    made.push(outside);
    const p = refract({ cwd: app({ manifestAt: join(outside, "refract") }) });
    const c = await config(p);
    expect(c?.server?.fs?.allow).toContain(join(outside, "refract"));
    await (p.closeBundle as () => Promise<void>)();
  });
  it("a second start on unchanged output still reads the peers (the report's files are empty, the manifest is on disk)", async () => {
    const dir = app({ peers: { react: ">=18" } });
    for (const n of [1, 2]) {
      const p = refract({ cwd: dir });
      expect((await config(p, "build"))?.resolve?.dedupe, `start ${n}`).toEqual(["react"]);
    }
    expect(stub().builds).toBe(2);
  });
  it("a core outside the range is an error naming both versions", async () => {
    await expect(config(refract({ cwd: app({ version: "0.3.1" }) }))).rejects.toThrow(`built against @refractkit/core ${CORE_RANGE}`);
    await expect(config(refract({ cwd: app({ version: "0.3.1" }) }))).rejects.toThrow("has @refractkit/core 0.3.1");
  });
  it("a core with no ./node entry is an error", () => {
    const dir = app({});
    writeFileSync(join(dir, "node_modules", "@refractkit", "core", "node.cjs"), "exports.loadProject = () => {};\n");
    expect(() => findCore(dir)).toThrow("has no ./node entry with build and watch");
  });
  it("a message names the theme path it is at", async () => {
    const p = refract({ cwd: app({ ok: false, path: "colorz" }) });
    await expect((p.config as ConfigHook).call({}, {}, { command: "serve", mode: "test" })).rejects.toThrow("error[shape.json-syntax] colorz: not valid JSON");
  });
  it("an invalid theme under Vitest fails the run with the messages, builds once and does not watch", async () => {
    const dir = app({ ok: false });
    const p = refract({ cwd: dir });
    expect(process.env["VITEST"]).toBeDefined();
    await expect((p.config as ConfigHook).call({}, {}, { command: "serve", mode: "test" })).rejects.toThrow("error[shape.json-syntax] (root): not valid JSON");
    expect(stub().builds).toBe(1);
    expect(stub().opened).toBe(0);
    setReport(dir, {});
    await (p.config as ConfigHook).call({}, {}, { command: "serve", mode: "test" });
    expect(stub().opened).toBe(0);
    expect(activeWatches()).toEqual([]);
  });
  it("the caret rule", () => {
    expect(satisfiesCaret("0.2.0", "^0.2.0")).toBe(true);
    expect(satisfiesCaret("0.2.9", "^0.2.0")).toBe(true);
    expect(satisfiesCaret("0.3.0", "^0.2.0")).toBe(false);
    expect(satisfiesCaret("1.0.0", "^0.2.0")).toBe(false);
    expect(satisfiesCaret("1.4.0", "^1.2.0")).toBe(true);
    expect(satisfiesCaret("2.0.0", "^1.2.0")).toBe(false);
  });
  it("the range is the package's own published peer range, in the source build and in the built bundle", () => {
    const here = (rel: string): string => fileURLToPath(new URL(rel, import.meta.url));
    const core = JSON.parse(readFileSync(here("../../refract/package.json"), "utf8")) as { version: string };
    const own = JSON.parse(readFileSync(here("../package.json"), "utf8")) as { peerDependencies: Record<string, string> };
    // what pnpm publishes for `workspace:^`: `^` and core's version
    const expected = own.peerDependencies["@refractkit/core"] === "workspace:^" ? `^${core.version}` : own.peerDependencies["@refractkit/core"]!;
    expect(CORE_RANGE).toBe(expected);
    expect(published("workspace:^", "0.2.2")).toBe("^0.2.2");
    expect(published("workspace:~", "0.2.2")).toBe("~0.2.2");
    expect(published("workspace:*", "0.2.2")).toBe("0.2.2");
    expect(published("^0.2.0", "0.2.2")).toBe("^0.2.0");
    // the built constant (run `pnpm -r build` first)
    const dist = here("../dist/index.esm.js");
    expect(existsSync(dist), "packages/vite/dist is built").toBe(true);
    expect(readFileSync(dist, "utf8")).toContain(JSON.stringify(expected));
    expect(readFileSync(dist, "utf8")).not.toContain("__CORE_RANGE__");
  });

  describe("one watch per project folder", () => {
    it("a restart: the new server takes the folder over, one watcher is open at a time, and the old one's close does not stop the new watch", async () => {
      const dir = app({});
      const a = refract({ cwd: dir });
      const b = refract({ cwd: dir });
      await start(a, dir);
      expect(activeWatches()).toEqual([dir]);
      // Vite creates the new server before it closes the old one
      await start(b, dir);
      expect(stub().opened).toBe(2);
      expect(stub().closed).toBe(1);
      expect(stub().live).toHaveLength(1);
      expect(activeWatches()).toEqual([dir]);
      await (a.closeBundle as () => Promise<void>)();
      expect(stub().closed).toBe(1);
      expect(stub().live).toHaveLength(1);
      await (b.closeBundle as () => Promise<void>)();
      expect(stub().closed).toBe(2);
      expect(stub().live).toHaveLength(0);
    });
    it("closing the server closes the watch (the bundle's closeBundle and the http server's close)", async () => {
      const dir = app({});
      const p = refract({ cwd: dir });
      const fake = await start(p, dir);
      expect(stub().live).toHaveLength(1);
      await (p.closeBundle as () => Promise<void>)();
      expect(stub().closed).toBe(1);
      expect(activeWatches()).toEqual([]);
      void fake;
    });
    it("no process listener is added per start (no leak on restarts)", async () => {
      const before = process.listenerCount("exit");
      const dir = app({});
      const ps = Array.from({ length: 12 }, () => refract({ cwd: dir }));
      for (const p of ps) await start(p, dir);
      expect(process.listenerCount("exit")).toBe(before);
      await (ps[11]!.closeBundle as () => Promise<void>)();
    });
  });

  describe("two instances", () => {
    it("the later refract() in the config does nothing: one build, one watch", async () => {
      const dir = app({ peers: { react: ">=18" } });
      const a = refract({ cwd: dir });
      const b = refract({ cwd: dir });
      const user = { plugins: [a, [b]] };
      expect((await config(a, "serve", user))?.resolve?.dedupe).toEqual(["react"]);
      expect(await config(b, "serve", user)).toBeUndefined();
      expect(stub().opened).toBe(1);
      expect(stub().builds).toBe(0);
      // the idle instance has no hooks to run
      const fake = fakeServer();
      await outsideVitest(() => (b.configureServer as (s: unknown) => unknown)(fake.s));
      expect(fake.log.info).not.toHaveBeenCalled();
      await (b.closeBundle as () => Promise<void>)();
      expect(stub().live).toHaveLength(1);
      await (a.closeBundle as () => Promise<void>)();
    });
    it("a Storybook that added the plugin to the app's vite.config builds once under vite build too", async () => {
      const dir = app({});
      const a = refract({ cwd: dir });
      const b = refract({ cwd: dir });
      const user = { plugins: [a, b] };
      await config(a, "build", user);
      await config(b, "build", user);
      expect(stub().builds).toBe(1);
    });
  });

  it("vite preview builds nothing and watches nothing", async () => {
    const dir = app({});
    const p = refract({ cwd: dir });
    expect(await config(p, "serve", {}, { isPreview: true })).toBeUndefined();
    expect(stub().builds).toBe(0);
    expect(stub().opened).toBe(0);
    const fake = fakeServer();
    await outsideVitest(() => (p.configureServer as (s: unknown) => unknown)(fake.s));
    expect(stub().opened).toBe(0);
  });

  describe("the terminal (Vite's logger)", () => {
    it("a failed save, the recovery and a warning each reach the logger; the overlay gets the error and the reload", async () => {
      const dir = app({});
      const p = refract({ cwd: dir });
      const { s, sent, log } = await start(p, dir);
      const w = stub().live[0]!;
      const bad = reportOf(dir, { ok: false });
      w.emit(bad);
      expect(log.error).toHaveBeenCalledTimes(1);
      expect(String(log.error.mock.calls[0]![0])).toContain("error[shape.json-syntax] (root): not valid JSON");
      expect(sent.map((x) => x.type)).toEqual(["error"]);
      expect(sent[0]!.err?.message).toContain("[refract]");
      w.emit(reportOf(dir, {}));
      expect(log.info).toHaveBeenCalledTimes(1);
      expect(String(log.info.mock.calls[0]![0])).toContain("valid again");
      expect(sent.map((x) => x.type)).toEqual(["error", "full-reload"]);
      // a warning is said once, not on every save
      w.emit(reportOf(dir, { warnings: ["tokens left out"] }));
      w.emit(reportOf(dir, { warnings: ["tokens left out"] }));
      expect(log.warn).toHaveBeenCalledTimes(1);
      expect(String(log.warn.mock.calls[0]![0])).toContain("tokens left out");
      expect(s.restart).not.toHaveBeenCalled();
      await (p.closeBundle as () => Promise<void>)();
    });
    it("a server that starts on an invalid theme logs it and shows the overlay at once, and a page that opens later sees it again", async () => {
      const dir = app({ ok: false });
      const p = refract({ cwd: dir });
      const { s, sent, log } = await start(p, dir);
      expect(log.error).toHaveBeenCalledTimes(1);
      expect(sent.map((x) => x.type)).toEqual(["error"]);
      const connection = (s.ws.on as ReturnType<typeof vi.fn>).mock.calls.find((c) => c[0] === "connection")![1] as () => void;
      connection();
      expect(sent.map((x) => x.type)).toEqual(["error", "error"]);
      await (p.closeBundle as () => Promise<void>)();
    });
    it("warnings at the first build are logged too", async () => {
      const dir = app({ warnings: ["unbuilt feature"] });
      const p = refract({ cwd: dir });
      const { log } = await start(p, dir);
      expect(String(log.warn.mock.calls[0]![0])).toContain("unbuilt feature");
      await (p.closeBundle as () => Promise<void>)();
    });
    it("vite build: warnings go through this.warn, an invalid theme through this.error", async () => {
      const ok = refract({ cwd: app({ warnings: ["unbuilt feature"] }) });
      await config(ok, "build");
      const warn = vi.fn();
      const error = vi.fn((e: { message: string }) => {
        throw new Error(e.message);
      });
      outsideVitest(() => (ok.buildStart as (this: object) => void).call({ warn, error }));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("unbuilt feature"));
      const bad = refract({ cwd: app({ ok: false }) });
      await config(bad, "build");
      expect(() => outsideVitest(() => (bad.buildStart as (this: object) => void).call({ warn, error }))).toThrow(/the theme is invalid[\s\S]*shape\.json-syntax/);
    });
  });

  describe("a save that changes the peers or the folders", () => {
    it("restarts the dev server once", async () => {
      const dir = app({});
      const p = refract({ cwd: dir });
      const { s, log } = await start(p, dir);
      stub().live[0]!.emit(reportOf(dir, { peers: { react: ">=18" } }));
      expect(s.restart).toHaveBeenCalledTimes(1);
      expect(String(log.info.mock.calls[0]![0])).toContain("restarting");
      await (p.closeBundle as () => Promise<void>)();
    });
    it("a first build that was invalid (no manifest yet) restarts when the recovery brings the peers", async () => {
      const dir = app({ ok: false });
      const p = refract({ cwd: dir });
      const { s } = await start(p, dir);
      stub().live[0]!.emit(reportOf(dir, { peers: { react: ">=18" } }));
      expect(s.restart).toHaveBeenCalledTimes(1);
      await (p.closeBundle as () => Promise<void>)();
    });
  });
});
