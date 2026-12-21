// Step 195 (Q1090): the `./node` entry, `loadProject`: the project the way `refract check` loads it (config, a TS theme, its partials) in model-only mode, per selected theme `{ name, model?, messages }`, the project's
// `prefix`, nothing written. Step 196: `manifest: true` adds each theme's in-memory manifest. Temp projects under the OS temp dir, removed afterwards. The dist test needs `pnpm -r build` first and fails loudly without it.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { loadProject } from "../src/node";
import { checks, checksReport, parts, resolve, valueAt } from "../src/query";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-node-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const mod = (o: unknown): string => `export default ${JSON.stringify(o)};\n`;
/** Every file under the folder with its size and modified time. */
const snapshot = (dir: string, rel = ""): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const p = rel === "" ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) Object.assign(out, e.name === "node_modules" ? {} : snapshot(dir, p));
    else out[p] = `${statSync(join(dir, p)).size}:${statSync(join(dir, p)).mtimeMs}`;
  }
  return out;
};

const THEME = { format: 2, colors: { ink: "#111111", paper: "#ffffff" } };
const BUTTON = { components: { button: { parts: { root: { css: { color: { ref: "colors.ink" }, background: { ref: "colors.paper" } } } } } } };
const CONFIG = JSON.stringify({ adapters: [{ use: "css" }] });
const PKGJSON = '{"name":"app"}';
const two = (extra: Record<string, string> = {}): Record<string, string> => ({
  "refract.config.json": JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }], adapters: ["css"] }),
  "a.json": JSON.stringify(THEME),
  "b.json": JSON.stringify(THEME),
  "package.json": PKGJSON,
  ...extra,
});

describe("loadProject (./node)", () => {
  it("a config, a TS theme and a partial: one theme whose model ./query reads; nothing is written", async () => {
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": mod(THEME), "src/Button.theme.ts": mod(BUTTON), "package.json": PKGJSON });
    const before = snapshot(dir);
    const r = await loadProject({ cwd: dir });
    expect(r.themes).toHaveLength(1);
    const t = r.themes[0]!;
    expect(t.name).toBeTypeOf("string");
    expect(r.prefix).toBeTypeOf("string");
    expect(t.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(parts(t.model!)).toContain("button.root");
    expect(checksReport(t.model!).rows.find((c) => c.part === "button.root")).toMatchObject({ text: { color: "#111111", token: { path: "colors.ink", when: {} } }, background: { color: "#ffffff", token: { path: "colors.paper" } } });
    expect(checksReport(t.model!).skipped).toEqual([]);
    expect(snapshot(dir)).toEqual(before);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });

  it("checksReport lists the pairings it could not measure with the reason (Q1093), and its rows are checks' rows", async () => {
    const theme = { format: 2, colors: { white: "#ffffff" }, components: { card: { parts: { root: { css: { color: { ref: "colors.white" }, background: "rgba(0, 0, 0, 0.5)" } } } } } };
    const r = await loadProject({ cwd: project({ "theme.ts": mod(theme), "package.json": PKGJSON }) });
    const rep = checksReport(r.themes[0]!.model!);
    expect(rep.rows.map((x) => [x.part, x.context, x.text.color, x.background.color, x.wcag2])).toEqual(checks(r.themes[0]!.model!).map((x) => [x.part, x.context, x.text.color, x.background.color, x.wcag2]));
    expect(rep.skipped).toMatchObject([{ part: "card.root", reason: "translucent" }]);
  });

  it("model-only: an adapter that is not installed is no message, and a theme with no adapter in the config still has its model", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ adapters: [{ use: "scss" }] }), "theme.ts": mod(THEME), "package.json": PKGJSON });
    const r = await loadProject({ cwd: dir });
    expect(r.themes[0]!.model).toBeDefined();
    expect([...r.messages, ...r.themes[0]!.messages].filter((m) => m.code.startsWith("adapter."))).toEqual([]);
  });

  it("the built dist: the model of ./node is read by ./query in the same module format (CJS and ESM), and refused in the other", async () => {
    const dist = join(PKG, "dist");
    expect(existsSync(join(dist, "node.cjs.js")), "run pnpm -r build first").toBe(true);
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": mod(THEME), "src/Button.theme.ts": mod(BUTTON), "package.json": PKGJSON });
    const req = createRequire(__filename);
    const cjs = await req(join(dist, "node.cjs.js")).loadProject({ cwd: dir });
    expect(req(join(dist, "query.cjs.js")).parts(cjs.themes[0].model)).toContain("button.root");
    const esm = await ((await import(pathToFileURL(join(dist, "node.esm.js")).href)) as typeof import("../src/node")).loadProject({ cwd: dir });
    const q = (await import(pathToFileURL(join(dist, "query.esm.js")).href)) as typeof import("../src/query");
    expect(q.parts(esm.themes[0]!.model!)).toContain("button.root");
    expect(() => req(join(dist, "query.cjs.js")).parts(esm.themes[0]!.model)).toThrow(/this copy/);
  });

  it("a theme with an error is listed with its messages and no model", async () => {
    const bad = { format: 2, colors: { ink: "#111111" }, components: { card: { parts: { root: { css: { color: { ref: "colors.nope" } } } } } } };
    const dir = project({ "refract.config.json": CONFIG, "theme.ts": mod(bad), "package.json": PKGJSON });
    const r = await loadProject({ cwd: dir });
    expect(r.themes).toHaveLength(1);
    expect(r.themes[0]!.model).toBeUndefined();
    expect(r.themes[0]!.messages.some((m) => m.level === "error")).toBe(true);
  });

  it("F1: a theme file that fails to load is a theme with its messages (named by theme) and no model; the other theme keeps its model", async () => {
    const dir = project(two({ "b.json": "{ not json" }));
    const r = await loadProject({ cwd: dir });
    expect(r.themes.map((t) => t.name)).toEqual(["a", "b"]);
    expect(r.themes[0]!.model).toBeDefined();
    expect(r.themes[1]!.model).toBeUndefined();
    expect(r.themes[1]!.messages.some((m) => m.level === "error")).toBe(true);
    const missing = await loadProject({ cwd: project(two({ "refract.config.json": JSON.stringify({ themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./gone.json" }], adapters: ["css"] }) })) });
    expect(missing.themes[1]).toMatchObject({ name: "b" });
    expect(missing.themes[1]!.model).toBeUndefined();
    expect(missing.themes[1]!.messages.map((m) => m.code)).toContain("config.load-failed");
    expect(missing.themes[1]!.messages[0]!.theme).toBe("b");
  });

  it("a project with no theme is messages and no theme", async () => {
    const none = await loadProject({ cwd: project({ "package.json": PKGJSON }) });
    expect(none.themes).toEqual([]);
    expect(none.messages.length).toBeGreaterThan(0);
  });

  it("F2: `theme` is a theme name: it limits the run; an adapter name or an unknown name is a message listing the theme names", async () => {
    const dir = project(two());
    expect((await loadProject({ cwd: dir, theme: "b" })).themes.map((t) => t.name)).toEqual(["b"]);
    for (const bad of ["css", "nope"]) {
      const r = await loadProject({ cwd: dir, theme: bad });
      expect(r.themes).toEqual([]);
      const m = r.messages.find((x) => x.code === "cli.usage")!;
      expect(m.problem).toContain(`no theme is called ${bad}`);
      expect(m.problem).toContain("the themes are a, b");
    }
  });

  it("a config object stands in for the config file; the prefix is the project's", async () => {
    const dir = project({ "theme.ts": mod(THEME), "package.json": PKGJSON });
    const r = await loadProject({ cwd: dir, config: { prefix: "zz" } as never });
    expect(r.prefix).toBe("zz");
    expect(r.themes[0]!.model).toBeDefined();
  });
});

describe("loadProject({ manifest: true }) (step 196)", () => {
  it("the default call returns no manifest and loads no adapter; manifest: true returns the manifest the build makes in memory, nothing written", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ prefix: "px", adapters: [{ use: "scss" }] }), "theme.ts": mod(THEME), "src/Button.theme.ts": mod(BUTTON), "package.json": PKGJSON });
    const before = snapshot(dir);
    const plain = await loadProject({ cwd: dir });
    expect(plain.themes[0]!.manifest).toBeUndefined();
    // the scss adapter is not installed: a model-only run does not look for it (no adapter message), with or without the manifest
    const r = await loadProject({ cwd: dir, manifest: true });
    expect([...r.messages, ...r.themes[0]!.messages].filter((m) => m.code.startsWith("adapter."))).toEqual([]);
    const m = r.themes[0]!.manifest as { tokens: Record<string, { variable: string }>; components: Record<string, { parts: Record<string, { className: string }> }> };
    expect(m.tokens["colors.ink"]!.variable).toBe("--px-color-ink");
    expect(m.components["button"]!.parts["root"]!.className).toBe("px-button");
    expect(parts(r.themes[0]!.model!)).toContain("button.root");
    expect(snapshot(dir)).toEqual(before);
  });

  it("the token variable names of the manifest are the ones a real build prints in theme.css", async () => {
    const dir = project({ "refract.config.json": JSON.stringify({ prefix: "px", adapters: [{ use: "css" }] }), "theme.ts": mod(THEME), "src/Button.theme.ts": mod(BUTTON), "package.json": PKGJSON });
    const bin = join(PKG, "dist", "cli", "bin.js");
    expect(existsSync(bin), "run pnpm -r build first").toBe(true);
    const built = spawnSync(process.execPath, [bin, "build"], { cwd: dir, encoding: "utf8" });
    expect(built.status, built.stdout + built.stderr).toBe(0);
    const css = readFileSync(join(dir, "refract", "theme.css"), "utf8");
    const m = (await loadProject({ cwd: dir, manifest: true })).themes[0]!.manifest as { tokens: Record<string, { variable: string }> };
    const names = Object.values(m.tokens).map((t) => t.variable);
    expect(names).toContain("--px-color-ink");
    for (const name of names) expect(css, name).toContain(`${name}:`);
  });
});

describe("loadProject: islands (Q1094)", () => {
  const island = (): Record<string, string> => ({
    "refract.config.json": JSON.stringify({ prefix: "px", themes: [{ name: "main", theme: "./main.ts" }, { name: "blue", theme: "./blue.ts", route: "island" }], adapters: [{ use: "css" }] }),
    "main.ts": mod({ format: 2, colors: { ink: "#111111", paper: "#ffffff" }, components: BUTTON.components }),
    "blue.ts": `import main from "./main.ts";\nexport default { extends: main, colors: { ink: "#0000ff" } };\n`,
    "package.json": PKGJSON,
  });
  it("an island comes after its parent with its own model, marked with the parent and the attribute; its model has its own value", async () => {
    const r = await loadProject({ cwd: project(island()) });
    expect(r.themes.map((t) => t.name)).toEqual(["main", "blue"]);
    expect(r.themes[0]!.island).toBeUndefined();
    expect(r.themes[1]!.island).toEqual({ parent: "main", attribute: 'data-px-brand="blue"' });
    const ink = (i: number) => valueAt(r.themes[i]!.model!, "colors.ink");
    expect(JSON.stringify(ink(0))).not.toBe(JSON.stringify(ink(1)));
    expect(parts(r.themes[1]!.model!)).toContain("button.root");
  });
  it("`theme` names an island too (only that island), a name that is none lists every theme and island", async () => {
    const dir = project(island());
    expect((await loadProject({ cwd: dir, theme: "blue" })).themes.map((t) => t.name)).toEqual(["blue"]);
    expect((await loadProject({ cwd: dir, theme: "main" })).themes.map((t) => t.name)).toEqual(["main", "blue"]);
    const bad = await loadProject({ cwd: dir, theme: "nope" });
    expect(bad.themes).toEqual([]);
    expect(bad.messages.find((m) => m.code === "cli.usage")!.problem).toBe("no theme is called nope; the themes are main; the islands are blue (island of main)");
  });
});

describe("resolve() returns the winner's token (Q1095)", () => {
  it("a declaration that reads a token carries { path, when }; a literal carries none", async () => {
    const theme = { format: 2, colors: { ink: ["#111111", "#eeeeee"] }, components: { card: { parts: { root: { css: { color: { ref: "colors.ink" }, margin: "1px" } } } } } };
    const r = await loadProject({ cwd: project({ "theme.ts": mod(theme), "package.json": PKGJSON }) });
    const rs = resolve(r.themes[0]!.model!, "card.root", { modes: { theme: "dark" } });
    expect(rs.find((x) => x.property === "color")!.token).toEqual({ path: "colors.ink", when: { theme: "dark" } });
    expect(rs.find((x) => x.property === "marginTop")!.token).toBeUndefined();
  });
});
