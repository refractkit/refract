// The unit tests: `withRefract` against a stub core (a folder with the `./node` entry the plugin looks for, its build and watch are the test's), and one real-core test for the monorepo rule.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CORE_RANGE, activeWatches, closeAll, listenerCount, markerName, satisfiesCaret, withRefract } from "../src/index.ts";

type Report = { ok: boolean; messages: unknown[]; findings: unknown[]; folders: string[]; refract: string; command: string; counts: object };
interface Stub {
  builds: number;
  watches: number;
  closed: number;
  report: () => Report;
  /** The `onResult` of the watch the plugin opened. */
  push?: (r: Report) => void;
}
const PKGS = fileURLToPath(new URL("../..", import.meta.url));
const CORE_VERSION = (JSON.parse(readFileSync(join(PKGS, "refract", "package.json"), "utf8")) as { version: string }).version;
const DEV = "phase-development-server";
const BUILD = "phase-production-build";
const made: string[] = [];
let vitestEnv: string | undefined;
let argv: string[];
let stub: Stub;

const msg = (level: string, code: string, problem: string): unknown => ({ level, code, problem, file: "theme.json", line: 1, col: 2 });
const report = (folders: string[], ok = true, messages: unknown[] = []): Report => ({ refract: "x", command: "build", ok, counts: {}, messages, findings: [], folders });

/** An app folder whose `@refractkit/core` is a stub: its `./node` entry reads `globalThis.__refractStub`. */
function app(coreVersion = CORE_VERSION): string {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "refract-next-unit-")));
  made.push(dir);
  const core = join(dir, "node_modules", "@refractkit", "core");
  mkdirSync(core, { recursive: true });
  writeFileSync(join(core, "package.json"), JSON.stringify({ name: "@refractkit/core", version: coreVersion, exports: { "./node": "./node.cjs", "./package.json": "./package.json" } }));
  writeFileSync(
    join(core, "node.cjs"),
    `const s = () => globalThis.__refractStub;
exports.build = async () => { s().builds++; return s().report(); };
exports.watch = (o) => { const st = s(); st.watches++; st.push = o.onResult; queueMicrotask(() => o.onResult(st.report())); return { close: async () => { st.closed++; } }; };\n`,
  );
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "scratch", private: true }));
  return dir;
}
/** A folder of output with a manifest naming these peers, and the packages installed in the app. */
function output(dir: string, peers: Record<string, string>, installed = Object.keys(peers)): string {
  const out = join(dir, "refract");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "manifest.json"), JSON.stringify({ peers }));
  for (const p of installed) {
    mkdirSync(join(dir, "node_modules", p), { recursive: true });
    writeFileSync(join(dir, "node_modules", p, "package.json"), JSON.stringify({ name: p }));
  }
  return out;
}

beforeEach(() => {
  // the plugin acts as under Vitest while VITEST is set: it is off for these, which are the dev server and the build (the Vitest behaviour has its own test)
  vitestEnv = process.env["VITEST"];
  delete process.env["VITEST"];
  // the two commands the plugin acts for: the dev server `next dev` starts, and `next build`
  process.env["__NEXT_DEV_SERVER"] = "1";
  argv = process.argv;
  process.argv = [argv[0]!, "next", "build"];
  stub = { builds: 0, watches: 0, closed: 0, report: () => report([]) };
  (globalThis as { __refractStub?: Stub }).__refractStub = stub;
});
afterEach(async () => {
  await closeAll();
  delete process.env["TURBOPACK"];
  delete process.env["__NEXT_DEV_SERVER"];
  process.argv = argv;
  if (vitestEnv !== undefined) process.env["VITEST"] = vitestEnv;
  vi.restoreAllMocks();
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
});

type Webpack = (c: Record<string, unknown>, o: Record<string, unknown>) => { resolve: { alias: Record<string, string> }; plugins?: { apply(c: unknown): void }[] };
type Cfg = { webpack: Webpack; turbopack: { resolveAlias: Record<string, string> }; reactStrictMode?: boolean };

describe("aliases (ADR 0010 decision 10: one key for every package in the manifest's peers)", () => {
  it("every peer of a manifest but react and react-dom gets a webpack and a Turbopack key, merged with the user's, which are never overwritten", async () => {
    const dir = app();
    stub.report = () => report([output(dir, { react: ">=18", "react-dom": ">=18", "styled-components": "^6", "@emotion/styled": "^11" })]);
    const user = {
      reactStrictMode: true,
      turbopack: { resolveAlias: { "@emotion/styled": "./mine/styled", other: "./other" }, root: dir },
      webpack: (c: { resolve?: { alias?: Record<string, string> } }) => ({ ...c, resolve: { alias: { "@emotion/styled": "/mine/styled", other: "/other" } } }),
    };
    const cfg = (await withRefract(user, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    expect(cfg.reactStrictMode).toBe(true);
    // Turbopack: the user's key stays, the other peer is added (project-relative), the user's other keys and `root` stay
    expect(cfg.turbopack.resolveAlias).toEqual({ "@emotion/styled": "./mine/styled", other: "./other", "styled-components": "./node_modules/styled-components" });
    expect((cfg.turbopack as { root?: string }).root).toBe(dir);
    // webpack: the user's function ran first; the user's keys stay, the other peer is the app's copy
    const wp = cfg.webpack({}, { dev: true, isServer: true });
    expect(wp.resolve.alias).toEqual({ "@emotion/styled": "/mine/styled", other: "/other", "styled-components": join(dir, "node_modules", "styled-components") });
    // with no user webpack and no user alias both are added, and neither react nor react-dom
    const plain = (await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    expect(plain.webpack({}, { dev: true, isServer: true }).resolve.alias).toEqual({ "@emotion/styled": join(dir, "node_modules", "@emotion/styled"), "styled-components": join(dir, "node_modules", "styled-components") });
    expect(plain.turbopack.resolveAlias).toEqual({ "@emotion/styled": "./node_modules/@emotion/styled", "styled-components": "./node_modules/styled-components" });
  });

  it("a webpack alias in array form is extended without replacing a user's entry; a peer not installed is not aliased", async () => {
    const dir = app();
    stub.report = () => report([output(dir, { lib: ">=1", missing: "^1" }, ["lib"])]);
    const user = { webpack: (c: object) => ({ ...c, resolve: { alias: [{ name: "lib", alias: "/mine", onlyModule: false }] } }) };
    const cfg = (await withRefract(user, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    const alias = cfg.webpack({}, { dev: true, isServer: false }).resolve.alias as unknown as { name: string; alias: string }[];
    expect(alias).toEqual([{ name: "lib", alias: "/mine", onlyModule: false }]);
    expect(cfg.turbopack.resolveAlias).toEqual({ lib: "./node_modules/lib" });
    expect(Object.keys(cfg.turbopack.resolveAlias)).not.toContain("missing");
  });

  it("the aliased peers are compiled into the bundle, beside the user's own list; one the user keeps outside stays outside, as Next refuses it in both lists", async () => {
    const dir = app();
    stub.report = () => report([output(dir, { react: ">=18", "styled-components": "^6", lib: "^1" })]);
    const load = async (user: object): Promise<unknown> => ((await withRefract(user as never, { cwd: dir })(DEV, { defaultConfig: {} })) as { transpilePackages?: string[] }).transpilePackages;
    expect(await load({})).toEqual(["lib", "styled-components"]);
    expect(await load({ transpilePackages: ["mine", "lib"] })).toEqual(["mine", "lib", "styled-components"]);
    expect(await load({ serverExternalPackages: ["styled-components"] })).toEqual(["lib"]);
  });

  it("webpack's build worker stays on (setting `webpack` would turn it off), unless the config says", async () => {
    const dir = app();
    type W = { experimental: Record<string, unknown> };
    const on = (await withRefract({ experimental: { typedEnv: true } } as never, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as W;
    expect(on.experimental).toEqual({ typedEnv: true, webpackBuildWorker: true });
    const off = (await withRefract({ experimental: { webpackBuildWorker: false } } as never, { cwd: dir })(BUILD, { defaultConfig: {} })) as unknown as W;
    expect(off.experimental).toEqual({ webpackBuildWorker: false });
    // a `webpack` function of the app's own may not work in the worker: Next's rule (off, unless the config says) holds
    const own = (await withRefract({ webpack: (c: unknown) => c } as never, { cwd: dir })(BUILD, { defaultConfig: {} })) as unknown as W;
    expect(own.experimental).toBeUndefined();
  });

  it("a config with no webpack function still gets `turbopack` (Next 16 refuses a webpack key beside none)", async () => {
    const dir = app();
    const cfg = (await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    expect(cfg.turbopack).toEqual({ resolveAlias: {} });
    expect(typeof cfg.webpack).toBe("function");
  });
});

describe("one process builds and watches (ADR 0006 decision 3)", () => {
  it("repeated config loads, in the dev server and at once, open one watch and build nothing else", async () => {
    const dir = app();
    const wrap = withRefract({}, { cwd: dir });
    // Next loads the config more than once (Turbopack twice in the dev server); two loads at once share the first build
    await Promise.all([wrap(DEV, { defaultConfig: {} }), wrap(DEV, { defaultConfig: {} })]);
    await wrap(DEV, { defaultConfig: {} });
    await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} });
    expect(stub.watches).toBe(1);
    expect(stub.builds).toBe(0);
    expect(activeWatches()).toEqual([dir]);
    await closeAll();
    expect(stub.closed).toBe(1);
    expect(activeWatches()).toEqual([]);
  });

  it("every other phase does nothing and returns the user's config as it is", async () => {
    const dir = app();
    const user = { reactStrictMode: true };
    for (const phase of ["phase-production-server", "phase-export", "phase-info", "phase-test"]) {
      expect(await withRefract(user, { cwd: dir })(phase, { defaultConfig: {} })).toBe(user);
    }
    expect(stub.builds + stub.watches).toBe(0);
    expect(activeWatches()).toEqual([]);
    expect(process.env[markerName(dir)]).toBeUndefined();
  });

  it("the production build builds once however often the config is loaded, and the dev watch is never opened", async () => {
    const dir = app();
    const wrap = withRefract({}, { cwd: dir });
    await wrap(BUILD, { defaultConfig: {} });
    await wrap(BUILD, { defaultConfig: {} });
    expect(stub.builds).toBe(1);
    expect(stub.watches).toBe(0);
    expect(activeWatches()).toEqual([]);
  });

  it("a process Next forked after the first load (it inherits the marker of a live one) builds and watches nothing, and takes the aliases from the marker", async () => {
    const dir = app();
    output(dir, { lib: ">=1" });
    // what a first process left in the environment (another live pid); a build worker's argv holds no `build`
    process.env[markerName(dir)] = JSON.stringify({ pid: process.ppid, root: dir, mode: "dev", peers: ["lib"] });
    delete process.env["__NEXT_DEV_SERVER"];
    const cfg = (await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    expect(stub.builds + stub.watches).toBe(0);
    expect(cfg.turbopack.resolveAlias).toEqual({ lib: "./node_modules/lib" });
    process.env[markerName(dir)] = JSON.stringify({ pid: process.ppid, root: dir, mode: "build", peers: ["lib"] });
    process.argv = [argv[0]!, "jest-worker"];
    const worker = (await withRefract({}, { cwd: dir })(BUILD, { defaultConfig: {} })) as unknown as Cfg;
    expect(worker.turbopack.resolveAlias).toEqual({ lib: "./node_modules/lib" });
    expect(stub.builds + stub.watches).toBe(0);
    // the first load leaves a marker of its own
    process.env["__NEXT_DEV_SERVER"] = "1";
    delete process.env[markerName(dir)];
    stub.report = () => report([output(dir, { lib: ">=1" })]);
    await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} });
    expect(JSON.parse(process.env[markerName(dir)]!)).toEqual({ pid: process.pid, root: dir, mode: "dev", peers: ["lib"], folders: [join(dir, "refract")] });
    expect(stub.watches).toBe(1);
  });

  it("a marker of a dead process, of another folder or of another mode is taken over", async () => {
    const dead = spawnSync(process.execPath, ["-e", ""]).pid;
    const dir = app();
    for (const [n, marker] of [
      { pid: dead, root: dir, mode: "dev" },
      { pid: process.ppid, root: `${dir}-other`, mode: "dev" },
      { pid: process.ppid, root: dir, mode: "build" },
    ].entries()) {
      process.env[markerName(dir)] = JSON.stringify({ ...marker, peers: [] });
      await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} });
      expect(stub.watches, JSON.stringify(marker)).toBe(n + 1);
      expect(JSON.parse(process.env[markerName(dir)]!)).toMatchObject({ pid: process.pid, root: dir, mode: "dev" });
      await closeAll();
    }
  });

  it("the marker's name is a hash of the whole path: two folders with the same ending differ", () => {
    expect(markerName("/x/apps/website")).not.toBe(markerName("/y/apps/website"));
    expect(markerName("/x/apps/website")).toMatch(/^REFRACT_NEXT_OWNER_[0-9a-f]{24}$/);
  });

  it("commands other than `next dev` and `next build` load the same phases and get the config untouched", async () => {
    const dir = app();
    const user = { reactStrictMode: true };
    // `next typegen`, `next upgrade`, `next post-build`, `next test` load the build phase
    for (const command of ["typegen", "upgrade", "post-build", "test"]) {
      process.argv = [argv[0]!, "next", command];
      expect(await withRefract(user, { cwd: dir })(BUILD, { defaultConfig: {} }), command).toBe(user);
    }
    // `next request-insights` loads the dev phase, outside the dev server
    delete process.env["__NEXT_DEV_SERVER"];
    process.argv = [argv[0]!, "next", "request-insights"];
    expect(await withRefract(user, { cwd: dir })(DEV, { defaultConfig: {} })).toBe(user);
    expect(stub.builds + stub.watches).toBe(0);
    expect(process.env[markerName(dir)]).toBeUndefined();
  });

  it("a different folder is its own build and its own watch", async () => {
    const a = app();
    const b = app();
    await withRefract({}, { cwd: a })(DEV, { defaultConfig: {} });
    await withRefract({}, { cwd: b })(DEV, { defaultConfig: {} });
    expect(stub.watches).toBe(2);
    expect(activeWatches().sort()).toEqual([a, b].sort());
  });

  it("the object and the function forms are both accepted; the function gets the phase and the context", async () => {
    const dir = app();
    const seen: unknown[] = [];
    const fn = async (phase: string, ctx: unknown) => (seen.push(phase, ctx), { reactStrictMode: false });
    const cfg = (await withRefract(fn, { cwd: dir })(DEV, { defaultConfig: { a: 1 } as never })) as unknown as Cfg;
    expect(seen).toEqual([DEV, { defaultConfig: { a: 1 } }]);
    expect(cfg.reactStrictMode).toBe(false);
    expect(await withRefract(() => ({ reactStrictMode: true }), { cwd: dir })("phase-export", { defaultConfig: {} })).toEqual({ reactStrictMode: true });
  });
});

describe("failure and recovery", () => {
  it("a message names the theme path it is at", async () => {
    stub.report = () => report([], false, [{ ...(msg("error", "shape.unknown-key", "unknown key") as object), path: "colorz" }]);
    await expect(withRefract({}, { cwd: app() })(BUILD, { defaultConfig: {} })).rejects.toThrow("error[shape.unknown-key] colorz: unknown key");
  });
  it("the production build throws with the messages on an invalid theme; the dev server does not", async () => {
    const dir = app();
    stub.report = () => report([], false, [msg("error", "shape.json-syntax", "not valid JSON")]);
    await expect(withRefract({}, { cwd: dir })(BUILD, { defaultConfig: {} })).rejects.toThrow(/\[refract\] the theme is invalid[\s\S]*theme\.json:1:2: error\[shape\.json-syntax\] \(root\): not valid JSON/);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })).resolves.toBeTruthy();
  });

  it("Turbopack has no build hook: the terminal gets the failure, the recovery, and each warning once", async () => {
    const dir = app();
    process.env["TURBOPACK"] = "auto";
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    stub.report = () => report([], true, [msg("warning", "check.x", "careful")]);
    await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain("[refract] theme.json:1:2: warning[check.x] (root): careful");
    // the same warning again is not printed again; an invalid result is
    stub.push!(report([], true, [msg("warning", "check.x", "careful")]));
    expect(warn).toHaveBeenCalledTimes(1);
    stub.push!(report([], false, [msg("error", "shape.json-syntax", "bad")]));
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0]![0]).toBe("[refract] the theme is invalid; the last output is kept:\ntheme.json:1:2: error[shape.json-syntax] (root): bad");
    stub.push!(report([], true));
    expect(log).toHaveBeenCalledWith("[refract] the theme is valid again: rebuilt");
    // a valid result after a valid one says nothing
    stub.push!(report([], true));
    expect(log).toHaveBeenCalledTimes(1);
  });

  it("webpack: the last invalid result is an error of the client compilation, cleared by the next valid one; it asks for a new compilation only when the messages change", async () => {
    const dir = app();
      delete process.env["TURBOPACK"];
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const cfg = (await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    // the server compilations get no plugin (they would show the error twice), a production build none
    expect(cfg.webpack({}, { dev: true, isServer: true }).plugins ?? []).toHaveLength(0);
    expect(cfg.webpack({}, { dev: false, isServer: false }).plugins ?? []).toHaveLength(0);
    const plugin = cfg.webpack({}, { dev: true, isServer: false }).plugins![0]!;
    const taps: Record<string, (c?: { errors: unknown[] }) => void> = {};
    const compiler = { hooks: { afterCompile: { tap: (_n: string, f: (c: { errors: unknown[] }) => void) => (taps["afterCompile"] = f as never) } }, watching: { invalidate: vi.fn() }, webpack: { WebpackError: class extends Error {} } };
    plugin.apply(compiler);
    const compile = (): unknown[] => {
      const c = { errors: [] as unknown[] };
      taps["afterCompile"]!(c);
      return c.errors;
    };
    expect(compile()).toEqual([]);
    // the theme is saved invalid: nothing is written, so webpack is told to compile again, and the compilation holds the error
    stub.push!(report([], false, [msg("error", "shape.json-syntax", "bad")]));
    expect(compiler.watching.invalidate).toHaveBeenCalledTimes(1);
    const errors = compile();
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).message).toContain("[refract] the theme is invalid; the last output is kept:\ntheme.json:1:2: error[shape.json-syntax] (root): bad");
    expect((errors[0] as { file?: string }).file).toBe(join(dir, "theme.json"));
    // the same messages again: no new compilation; other messages: one
    stub.push!(report([], false, [msg("error", "shape.json-syntax", "bad")]));
    expect(compiler.watching.invalidate).toHaveBeenCalledTimes(1);
    stub.push!(report([], false, [msg("error", "shape.json-syntax", "worse")]));
    expect(compiler.watching.invalidate).toHaveBeenCalledTimes(2);
    compile();
    // the next valid result clears it
    stub.push!(report([], true));
    expect(compiler.watching.invalidate).toHaveBeenCalledTimes(3);
    expect(compile()).toEqual([]);
    // the plugin shows the messages in the overlay: the terminal does not repeat them
    expect(err).not.toHaveBeenCalled();
  });
});

describe("what changes after the first result, and the webpack plugin's warnings and listener", () => {
  type Compilation = { errors: unknown[]; warnings: Error[]; compiler?: { isChild(): boolean } };
  function compiler() {
    const taps: Record<string, (c?: Compilation) => void> = {};
    const hook = (n: string) => ({ tap: (_: string, f: (c?: Compilation) => void) => (taps[n] = f) });
    const it = { hooks: { afterCompile: hook("afterCompile"), shutdown: hook("shutdown"), watchClose: hook("watchClose") }, watching: { invalidate: vi.fn() } };
    const compile = (child = false): Compilation => {
      const c: Compilation = { errors: [], warnings: [], compiler: { isChild: () => child } };
      taps["afterCompile"]!(c);
      return c;
    };
    return { it, taps, compile };
  }
  const plugin = async (dir: string) => {
    const cfg = (await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })) as unknown as Cfg;
    return cfg.webpack({}, { dev: true, isServer: false }).plugins![0]!;
  };

  it("webpack: warnings are warnings of the compilation, once per distinct set, and ask for a compilation when they change", async () => {
    const dir = app();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const careful = msg("warning", "check.x", "careful");
    stub.report = () => report([], true, [careful]);
    const c = compiler();
    (await plugin(dir)).apply(c.it);
    warn.mockClear();
    expect(c.compile(true).warnings).toEqual([]);
    const first = c.compile().warnings;
    expect(first.map((w) => w.message)).toEqual(["[refract] theme.json:1:2: warning[check.x] (root): careful"]);
    expect(c.compile().warnings).toEqual([]);
    stub.push!(report([], true, [careful]));
    expect(c.it.watching.invalidate).not.toHaveBeenCalled();
    stub.push!(report([], true, [careful, msg("warning", "check.y", "more")]));
    expect(c.it.watching.invalidate).toHaveBeenCalledTimes(1);
    expect(c.compile().warnings.map((w) => w.message)).toEqual(["[refract] theme.json:1:2: warning[check.x] (root): careful\ntheme.json:1:2: warning[check.y] (root): more"]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("webpack: the watch listener is registered once per compiler and removed when the compiler closes", async () => {
    const dir = app();
    const p = await plugin(dir);
    for (const hook of ["shutdown", "watchClose"]) {
      const c = compiler();
      p.apply(c.it);
      p.apply(c.it);
      expect(listenerCount(dir)).toBe(1);
      c.taps[hook]!();
      expect(listenerCount(dir)).toBe(0);
      stub.push!(report([], false, [msg("error", "shape.json-syntax", "bad")]));
      expect(c.it.watching.invalidate).not.toHaveBeenCalled();
    }
  });

  it("peers that change after the first result print one line asking for a restart", async () => {
    const dir = app();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    stub.report = () => report([output(dir, { lib: "^1" })]);
    await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} });
    stub.push!(report([join(dir, "refract")]));
    expect(warn).not.toHaveBeenCalled();
    // an invalid result says nothing about the peers
    stub.push!(report([], false, [msg("error", "shape.json-syntax", "bad")]));
    expect(warn).not.toHaveBeenCalled();
    // react is never aliased, so it needs no restart
    output(dir, { lib: "^1", react: ">=18" });
    stub.push!(report([join(dir, "refract")]));
    expect(warn).not.toHaveBeenCalled();
    output(dir, { "styled-components": "^6" });
    stub.push!(report([join(dir, "refract")]));
    stub.push!(report([join(dir, "refract")]));
    expect(warn.mock.calls).toEqual([["[refract] restart next dev to pick up the changed packages of the theme's output: +styled-components, -lib"]]);
  });
});

describe("Vitest and the core range", () => {
  it("under Vitest it builds once and never watches; an invalid theme throws with the messages, in any phase", async () => {
    const dir = app();
    process.env["VITEST"] = "true";
    await withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} });
    await withRefract({}, { cwd: dir })("phase-export", { defaultConfig: {} });
    expect(stub.builds).toBe(1);
    expect(stub.watches).toBe(0);
    expect(activeWatches()).toEqual([]);
    await closeAll();
    stub.report = () => report([], false, [msg("error", "shape.json-syntax", "bad")]);
    await expect(withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })).rejects.toThrow(/\[refract\] the theme is invalid[\s\S]*shape\.json-syntax/);
  });

  it("a core outside the range this plugin was built against is an error naming both versions", async () => {
    const dir = app("0.3.0");
    await expect(withRefract({}, { cwd: dir })(DEV, { defaultConfig: {} })).rejects.toThrow(`@refractkit/next was built against @refractkit/core ${CORE_RANGE} and ${dir} has @refractkit/core 0.3.0`);
    expect(CORE_RANGE).toBe(`^${CORE_VERSION}`);
    expect(satisfiesCaret("0.2.9", "^0.2.0")).toBe(true);
    expect(satisfiesCaret("0.3.0", "^0.2.0")).toBe(false);
    expect(satisfiesCaret("1.4.0", "^1.2.0")).toBe(true);
  });
});

describe("a monorepo: an app's build writes only its own folder (core scopes by the folder)", () => {
  it("two apps side by side: building one writes nothing in the other or at the root, and the aliases come from that app's copy", async () => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), "refract-next-mono-")));
    made.push(root);
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "mono", private: true, workspaces: ["apps/*"] }));
    const theme = JSON.stringify({ format: 2, colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" }, typography: { fontFamily: "system-ui", fontSize: 16 }, layout: { spacing: 4 } });
    const apps = ["a", "b"].map((n) => {
      const dir = join(root, "apps", n);
      mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
      symlinkSync(join(PKGS, "refract"), join(dir, "node_modules", "@refractkit", "core"), "dir");
      symlinkSync(join(PKGS, "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
      writeFileSync(join(dir, "package.json"), JSON.stringify({ name: `app-${n}`, private: true, type: "module" }));
      writeFileSync(join(dir, "theme.json"), theme);
      return dir;
    });
    const before = readdirSync(root).sort();
    await withRefract({}, { cwd: apps[0]! })(BUILD, { defaultConfig: {} });
    expect(existsSync(join(apps[0]!, "refract", "theme.css"))).toBe(true);
    expect(existsSync(join(apps[1]!, "refract"))).toBe(false);
    expect(readdirSync(root).sort()).toEqual(before);
    expect(readdirSync(apps[1]!).sort()).toEqual(["node_modules", "package.json", "theme.json"]);
    // the second app builds into its own folder, apart from the first
    await withRefract({}, { cwd: apps[1]! })(BUILD, { defaultConfig: {} });
    expect(existsSync(join(apps[1]!, "refract", "theme.css"))).toBe(true);
  });
});
