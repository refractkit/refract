// Step 215a (M1.T7.S7 part a): `refract migrate`: the frame (package, CLI, loader, pass pipeline, report) and the one pass that copies what no later pass handles yet.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { TOKEN_DOMAINS, carry, migrate, migrateWith, orderItems, renderReport, runMigrate, themeOf } from "../src/index.ts";
import type { Pass, ReportItem } from "../src/index.ts";

const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const PACKAGES = join(PKG, "..");
const fixture = (name: string): string => readFileSync(join(HERE, "fixtures/0.1", `${name}.json`), "utf8");
const made: string[] = [];
const temp = (files: Record<string, string> = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...args: string[]): Promise<{ code: number; out: string; err: string }> => {
  let out = "";
  let err = "";
  const code = await runMigrate(args, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const readFileSyncList = (dir: string): string[] => readdirSync(dir);
const errors = (ms: { level: string }[]): number => ms.filter((m) => m.level === "error").length;

/** 0.1's default widths, written with the fixed container that steps through them. */
const WIDTHS = { sm: 576, md: 768, lg: 992, xl: 1280 };

describe("1. a theme of plain literal tokens", () => {
  it("writes its token domains, a report with only the summary line, and exits 0; a second run refuses, --force writes the same bytes", async () => {
    const dir = temp({ "tokens-only.json": fixture("tokens-only") });
    const first = await run(dir, "tokens-only.json");
    expect(first.code).toBe(0);
    const theme = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
    // plain tokens are written as they are; a layout also gets the container 0.1 printed (Q1264)
    expect(theme).toEqual({ format: 2, ...JSON.parse(fixture("tokens-only")), breakpoints: WIDTHS, layout: { ...JSON.parse(fixture("tokens-only")).layout, container: { base: "fixed" } } });
    expect(Object.keys(theme)[0]).toBe("format");
    const report = read(dir, "migrate-report.md");
    // plain tokens need no rewrite; the report says which assumption it made about the shades and that 0.2 does not generate the named tones 0.1 did (4 for each of the 2 colours, Q1181, Q1206)
    // (2 done: the container a layout always had, Q1264, and the widths it steps through)
    // no --scan and no content globs: one line says the call sites were not read (step 223b)
    expect(report).toContain("0 call sites · 2 done · mechanical: 1 rewrites\n\ncall sites not scanned: pass --scan\n\nshades follow modes: no (0.1's default)\n");
    expect(report).toContain("## Dropped");
    expect(report).toContain("- colors.brand: light: --<prefix>-colors-brand-light, lighter: --<prefix>-colors-brand-lighter, dark: --<prefix>-colors-brand-dark, darker: --<prefix>-colors-brand-darker\n");
    expect(report).toContain("- colors.ink: light: --<prefix>-colors-ink-light");
    expect(report).toContain("## Mechanical rewrites\n\n| rewrite | count |\n| --- | --- |\n| breakpoints | 1 |\n\n");
    expect(report).not.toContain("## Decisions");
    // it builds
    expect(errors((await build(theme, { prefix: "df", adapters: [] } as never, { json: true } as never)).messages)).toBe(0);

    const second = await run(dir, "tokens-only.json");
    expect(second.code).toBe(2);
    expect(second.err).toContain("exists");
    const before = [read(dir, "theme.json"), report];
    const forced = await run(dir, "tokens-only.json", "--force");
    expect(forced.code).toBe(0);
    expect([read(dir, "theme.json"), read(dir, "migrate-report.md")]).toEqual(before);
  });

  it("keeps the order of the 0.1 file after format", () => {
    const r = migrate({ layout: { spacing: { sm: 8 } }, colors: { brand: "#6d28d9" } });
    expect(Object.keys(r.raw)).toEqual(["format", "layout", "colors", "breakpoints"]);
  });
});

// responsiveComponents builds clean since 217 (its components were its only check errors)
// the layout fixture builds since 220b (its structures are rewritten, and its aspect ratios are ratios)
const EXIT: Record<string, number> = { layout: 0, responsiveComponents: 0, statesTheme: 0 };
describe("2. a theme with components, breakpoints and globals (reactSc)", () => {
  it("copies what no pass handles, lists each once as unmigrated, lists the check's errors as check items, exits 1, and is deterministic", async () => {
    const dir = temp({ "reactSc.json": fixture("reactSc") });
    const a = await run(dir, "reactSc.json", "--json");
    expect(a.code).toBe(1);
    const env = JSON.parse(a.out) as { ok: boolean; result: { items: ReportItem[] } };
    expect(env.ok).toBe(false);
    const items = env.result.items;
    const unmigrated = items.filter((i) => i.kind === "unmigrated").map((i) => i.path);
    // the top-level keys no pass took, and each 0.1-only key inside a copied domain (variants, recipes, ...)
    expect(unmigrated.filter((p) => !p.includes("."))).toEqual(["globals"]);
    expect(unmigrated).toContain("effects.shadow.variants");
    // the components pass (217) takes the components and the domains' recipes
    expect(unmigrated.filter((p) => p.startsWith("components") || p.includes("recipes"))).toEqual([]);
    // the values pass took the colours' variants
    expect(unmigrated).not.toContain("colors.primary.variants");
    expect(new Set(unmigrated).size).toBe(unmigrated.length);
    const checks = items.filter((i) => i.kind === "check");
    expect(checks.length).toBeGreaterThan(0);
    const report = read(dir, "migrate-report.md");
    expect(report).toContain("## Decisions to make");
    expect(report).toContain("## Not built yet");
    expect(report.match(/- \[ \] unmigrated: globals /g)).toHaveLength(1);
    // a check error under a 0.1-only key is "not built yet"; one elsewhere is a decision
    const [decisions, unbuilt] = [report.slice(report.indexOf("## Decisions to make"), report.indexOf("## Not built yet")), report.slice(report.indexOf("## Not built yet"))];
    expect(unbuilt).toContain("- [ ] check: effects.shadow.variants (reactSc.json:185) —");
    expect(unbuilt).toContain("- [ ] unmigrated: effects.shadow.variants (reactSc.json:185) —");
    expect(decisions).not.toContain("effects.shadow.variants");
    // the shadow's colour path is written as a reference, so 0.2 no longer reads it as a literal colour
    expect(report).not.toContain("check: effects.shadow.color");
    expect(decisions).toContain("- [ ] check: components (reactSc.json:296) —");
    expect(report.split("\n").filter((l) => l.startsWith("- [ ] check:"))).toHaveLength(checks.length);
    // the carried subtrees are in the written theme
    const theme = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
    const old = JSON.parse(fixture("reactSc")) as Record<string, unknown>;
    expect(Object.keys(theme["components"] as object)).toEqual(Object.keys((old["components"] as { recipes: object }).recipes));
    // `globals.preset` is `globals.reset` (step 232a, ADR 0009 decision 5); the rest is copied as it was
    const { preset, ...restOfGlobals } = old["globals"] as Record<string, unknown>;
    expect(theme["globals"]).toEqual({ ...restOfGlobals, reset: preset });
    expect(theme["breakpoints"]).toEqual(old["breakpoints"]);
    // the same bytes on two runs
    const bytes = [read(dir, "theme.json"), report];
    expect((await run(dir, "reactSc.json", "--force")).code).toBe(1);
    expect([read(dir, "theme.json"), read(dir, "migrate-report.md")]).toEqual(bytes);
  });

  it("the other 0.1 fixtures run through, each key not claimed is unmigrated", async () => {
    for (const name of ["layout", "responsiveComponents", "statesTheme"]) {
      const dir = temp({ [`${name}.json`]: fixture(name) });
      const r = await run(dir, `${name}.json`, "--json");
      const { result } = JSON.parse(r.out) as { result: { items: ReportItem[] } };
      const old = JSON.parse(fixture(name)) as Record<string, unknown>;
      // the token domains, and the components (217), are passes'
      const expected = Object.keys(old).filter((k) => !["colors", "typography", "layout", "borders", "effects", "animation", "components", "breakpoints", "containers"].includes(k));
      expect(result.items.filter((i) => i.kind === "unmigrated" && !i.path.includes(".")).map((i) => i.path)).toEqual(expected.sort());
      // what each fixture does: the exit code, and every domain it has copied as it is
      expect(r.code, name).toBe(EXIT[name]);
      const theme = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
      for (const k of Object.keys(old)) {
        // a token domain's tokens are rewritten by the values pass (216a): the same tokens, in the same order; the rest is copied as it is
        // (a domain's `recipes` are its `mixins` since 217, in the same place)
        const tokens = (o: object): string[] => Object.keys(o).map((t) => (t === "recipes" ? "mixins" : t));
        // (layout also gets its container, written after the tokens, Q1264, unless the theme wrote one)
        const extra = k === "layout" && Object.keys(old[k] as object).length > 0 && !("container" in (old[k] as object)) ? ["container"] : [];
        if (TOKEN_DOMAINS.includes(k)) expect(Object.keys(theme[k] as object).sort(), `${name}.${k}`).toEqual([...tokens(old[k] as object), ...extra].sort());
        else if (k === "components") expect(Object.keys(theme[k] as object), `${name}.${k}`).toEqual(Object.keys((old[k] as { recipes: object }).recipes));
        // breakpoints keep their names and widths, minus a zero-width first one nothing names (221): 0.2's base holds at every width
        else if (k === "breakpoints") expect(theme[k], `${name}.${k}`).toEqual(Object.fromEntries(Object.entries(old[k] as Record<string, number>).filter(([, w]) => w !== 0)));
        else expect(theme[k], `${name}.${k}`).toEqual(old[k]);
      }
    }
  });
});

describe("3. the options and the input", () => {
  it("--json prints one envelope whose items equal the report's", async () => {
    const dir = temp({ "reactSc.json": fixture("reactSc") });
    const r = await run(dir, "reactSc.json", "--json", "--out", "sub/out.json");
    expect(r.out.trim().split("\n")).toHaveLength(1);
    const env = JSON.parse(r.out) as { command: string; ok: boolean; counts: { error: number }; messages: unknown[]; findings: unknown[]; result: { out: string; report: string; items: ReportItem[] } };
    expect(env.command).toBe("migrate");
    expect(env.result.out).toBe("sub/out.json");
    expect(env.result.report).toBe("sub/migrate-report.md");
    expect(env.counts.error).toBe(env.messages.length);
    const lines = read(dir, "sub/migrate-report.md").split("\n").filter((l) => l.startsWith("- [ ] "));
    // a done item is a plain line of its own section, not a task to tick
    expect(lines.length).toBe(env.result.items.filter((i) => i.kind !== "done").length);
    for (const i of env.result.items.filter((x) => x.kind !== "done")) {
      expect(Object.keys(i).sort()).toEqual(["entries", "fix", "kind", "path", "source", "what"]);
      expect(lines.some((l) => l.startsWith(`- [ ] ${i.kind}: ${i.path} `))).toBe(true);
    }
    expect(env.result.items.find((i) => i.kind === "check")!.source).toEqual({ file: "reactSc.json", line: expect.any(Number) });
  });

  it("--format ts with --out t.json is a usage error; the format follows --out's extension", async () => {
    const dir = temp({ "a.json": fixture("tokens-only") });
    const bad = await run(dir, "a.json", "--format", "ts", "--out", "t.json");
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("does not agree");
    expect(existsSync(join(dir, "t.json"))).toBe(false);
    const ts = await run(dir, "a.json", "--out", "t.ts");
    expect(ts.code).toBe(0);
    expect(read(dir, "t.ts")).toMatch(/^import type \{ RawThemeInput \} from "@refractkit\/core";\n\nexport default \{\n {2}format: 2,/);
    const dflt = await run(dir, "a.json", "--format", "ts", "--force"); // the report of the run before is there
    expect(dflt.code).toBe(0);
    expect(existsSync(join(dir, "theme.ts"))).toBe(true);
  });

  it("a .ts input with a default export loads; a bare exported object does when it is the only one; two exported objects are a usage error", async () => {
    const dir = temp({
      "def.ts": `const t: Record<string, unknown> = { colors: { brand: "#6d28d9" } };\nexport default t;\n`,
      "one.mjs": `export const theme = { colors: { brand: "#6d28d9" } };\nexport const n = 1;\n`,
      "two.mjs": `export const a = { x: {} };\nexport const b = { y: {} };\n`,
    });
    const d = await run(dir, "def.ts");
    expect(d.code).toBe(0);
    expect(JSON.parse(read(dir, "theme.json"))).toEqual({ format: 2, colors: { brand: "#6d28d9" } });
    expect(read(dir, "migrate-report.md")).toContain("# migrate report: def.ts (0.1 → 0.2)");
    expect((await run(dir, "one.mjs", "--force")).code).toBe(0);
    const t = await run(dir, "two.mjs", "--force");
    expect(t.code).toBe(2);
    expect(t.err).toContain("`a`, `b`");
  });

  it("themeOf: the default, else the one object, else the names", () => {
    expect(themeOf({ default: { colors: 1 }, x: {} })).toEqual({ data: { colors: 1 } });
    expect(themeOf({ x: { layout: 1 }, y: 2 })).toEqual({ data: { layout: 1 } });
    expect(themeOf({ x: {}, y: {} })).toEqual({ exports: ["x", "y"] });
    expect(themeOf({ x: { y: 1 }, raw: { colors: {} } })).toEqual({ data: { colors: {} } });
    expect(themeOf({ default: { raw: { colors: {} }, targets: [] } })).toEqual({ data: { colors: {} }, config: { targets: [] } });
    expect(themeOf({ default: { raw: "theme.raw.ts", targets: [] } })).toMatchObject({ exports: ["default"], why: expect.stringContaining("theme.raw.ts") });
    expect(themeOf({})).toEqual({ exports: [] });
    expect(themeOf({ x: { colors: 1 }, theme: { layout: 1 } })).toEqual({ data: { layout: 1 } });
  });

  it("usage errors: no file, unknown option, bad --delta-e, missing file, the output being the input, a theme with a format", async () => {
    const dir = temp({ "a.json": fixture("tokens-only"), "two.json": JSON.stringify({ format: 2, colors: {} }), "bad.json": "{ nope" });
    for (const args of [[], ["a.json", "--nope"], ["a.json", "--delta-e", "x"], ["a.json", "--delta-e", "-1"], ["a.json", "--delta-e"], ["missing.json"], ["a.json", "--out", "a.json"], ["two.json"], ["bad.json"], ["a.json", "b.json"], ["a.json", "--out", "x.yaml"], ["a.json", "--axes"]]) {
      const r = await run(dir, ...args);
      expect(r.code, args.join(" ")).toBe(2);
    }
    expect((await run(dir, "a.json", "--delta-e", "3.5")).code).toBe(0);
    const j = await run(dir, "a.json", "--nope", "--json");
    expect(JSON.parse(j.out)).toMatchObject({ ok: false, messages: [{ code: "cli.usage" }] });
    expect(JSON.parse(j.out)).not.toHaveProperty("result");
  });

  it("--axes and --draft-axes together are a usage error (each alone is built: see axes.test.ts)", async () => {
    const dir = temp({ "a.json": fixture("tokens-only"), "axes.json": "{}" });
    const r = await run(dir, "a.json", "--draft-axes", "--axes", "axes.json");
    expect(r.code).toBe(2);
    expect(r.err).toContain("together");
    expect(existsSync(join(dir, "theme.json"))).toBe(false);
  });

  it("--help prints the usage, exit 0", async () => {
    const r = await run(temp(), "--help");
    expect(r.code).toBe(0);
    expect(r.out).toContain("usage: refract migrate");
  });
});

describe("4. core's bin dispatches to the package", () => {
  it("refract migrate runs from a project that has the package installed", () => {
    const dir = temp({ "package.json": JSON.stringify({ name: "@acme/app", devDependencies: { "@refractkit/migrate": "*" } }), "old.json": fixture("tokens-only") });
    mkdirSync(join(dir, "node_modules/@refractkit"), { recursive: true });
    symlinkSync(PKG, join(dir, "node_modules/@refractkit/migrate"), "dir");
    symlinkSync(join(PACKAGES, "refract"), join(dir, "node_modules/@refractkit/core"), "dir");
    const bin = join(PACKAGES, "refract/dist/cli/bin.cjs");
    const r = spawnSync(process.execPath, [bin, "migrate", "old.json", "--json"], { cwd: dir, encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    const env = JSON.parse(r.stdout) as { command: string; ok: boolean; result: { out: string } };
    expect(env).toMatchObject({ command: "migrate", ok: true, result: { out: "theme.json" } });
    expect(JSON.parse(read(dir, "theme.json"))).toEqual({ format: 2, ...JSON.parse(fixture("tokens-only")), breakpoints: WIDTHS, layout: { ...JSON.parse(fixture("tokens-only")).layout, container: { base: "fixed" } } });
    // the package's own bin runs the same
    execFileSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "old.json", "--force"], { cwd: dir });
    // without the package: core says which one to install
    const bare = temp({ "package.json": JSON.stringify({ name: "x" }) });
    const none = spawnSync(process.execPath, [bin, "migrate", "old.json"], { cwd: bare, encoding: "utf8" });
    expect(none.status).toBe(2);
    expect(none.stderr).toContain("@refractkit/migrate");
  });
});

describe("5. the pipeline and the report", () => {
  it("passes run in order; a claimed subtree is not carried; a partly claimed key is carried at its own depth", () => {
    const seen: string[] = [];
    const take: Pass = {
      name: "take",
      run(ctx) {
        seen.push("take");
        ctx.set(["components", "button"], { parts: { root: {} } }, ["components", "button"]);
        ctx.claim(["components", "button"]);
        ctx.rewrite("alpha", 2);
        ctx.rewrite("alpha");
        ctx.item({ kind: "rename", path: ["components", "button"], what: "base is now plain", fix: "use plain" });
      },
    };
    const last: Pass = { name: "last", run: () => void seen.push("last") };
    const r = migrateWith([take, carry, last], { components: { button: { a: 1 }, card: { b: 2 } }, breakpoints: { sm: 1 } });
    expect(seen).toEqual(["take", "last"]);
    expect(r.raw["components"]).toEqual({ button: { parts: { root: {} } }, card: { b: 2 } });
    expect(r.items.map((i) => `${i.kind}:${i.path}`)).toEqual(["rename:components.button", "unmigrated:breakpoints", "unmigrated:components.card"]);
    expect(r.rewrites).toEqual({ alpha: 3 });
    expect(r.report).toContain("1 renames");
    expect(r.report).toContain("mechanical: 3 rewrites");
    expect(r.report).toContain("| alpha | 3 |");
  });

  it("renders every section in order, sorted by path, the colour table by ΔE, entries indented", () => {
    const item = (kind: ReportItem["kind"], path: string, extra: Partial<ReportItem> = {}): ReportItem => ({ kind, path, source: { file: "t.json", line: 3 }, what: `${kind} here`, fix: "do it", entries: [], ...extra });
    const text = renderReport({
      file: "t.json",
      deltaE: 2,
      items: [item("unmigrated", "z"), item("call-site", "u.x"), item("rename", "r"), item("axis-guess", "g"), item("overlap", "b", { entries: ["one", "two"] }), item("overlap", "a", { source: { file: "t.json" } })],
      colours: [
        { token: "colors.b", cell: "default", from: "#111111", to: "#121212", deltaE: 2.5 },
        { token: "colors.a", cell: "theme=dark", from: "#fff", to: "#eee", deltaE: 7.125 },
      ],
      rewrites: { zeta: 1, alpha: 2, none: 0 },
    });
    const heads = text.split("\n").filter((l) => l.startsWith("## "));
    expect(heads).toEqual(["## Decisions to make", "## Guesses to review (drafted axis map)", "## Colour changes (ΔE > 2.0)", "## Renames", "## Call sites to update by hand", "## Not built yet", "## Mechanical rewrites"]);
    expect(text).toContain("2 decisions to make · 1 guesses to review · 2 colour changes · 1 renames · 1 call sites · 1 not built yet · mechanical: 3 rewrites");
    expect(text.indexOf("overlap: a (t.json) —")).toBeLessThan(text.indexOf("overlap: b (t.json:3)"));
    expect(text).toContain("- [ ] overlap: b (t.json:3) — overlap here. Fix: do it.\n  - one\n  - two\n");
    expect(text.indexOf("| colors.a |")).toBeLessThan(text.indexOf("| colors.b |"));
    expect(text).toContain("| colors.a | theme=dark | #fff | #eee | 7.13 |");
    expect(text.indexOf("| alpha | 2 |")).toBeLessThan(text.indexOf("| zeta | 1 |"));
    expect(text).not.toContain("none");
    expect(text.endsWith("| zeta | 1 |\n")).toBe(true);
    expect(renderReport({ deltaE: 2.5, items: [], colours: [{ token: "t", cell: "default", from: "a", to: "b", deltaE: 3 }] })).toContain("## Colour changes (ΔE > 2.5)");
  });

  it("ctx.colour keeps rows above the threshold only; input that is not a 0.1 theme throws", () => {
    const rows: Pass = { name: "rows", run: (ctx) => (ctx.colour({ token: "a", cell: "default", from: "x", to: "y", deltaE: 1.5 }), ctx.colour({ token: "b", cell: "default", from: "x", to: "y", deltaE: 2.5 })) };
    expect(migrateWith([rows], {}).colours.map((c) => c.token)).toEqual(["b"]);
    expect(migrateWith([rows], {}, { deltaE: 1 }).colours.map((c) => c.token)).toEqual(["a", "b"]);
    expect(() => migrate([])).toThrow(/object/);
    expect(() => migrate({ format: 2 })).toThrow(/not a 0.1 theme/);
  });

  it("a 0.1 ref() reaches migrate as the object it returns, and is carried as data", () => {
    const r = migrate({ globals: { elements: { a: { color: { ref: "colors.primary" } } } } });
    expect((r.raw["globals"] as { elements: { a: { color: unknown } } }).elements.a.color).toEqual({ ref: "colors.primary" });
  });
});

const strip = (s: string): string => s.replace(/[.\s]+$/, "");
const end = (s: string): string => (/[?!]$/.test(s) ? s : `${s}.`);

describe("6. the review's fixes", () => {
  it("--json items equal the report's items exactly: kind, path, file, line, what, fix, entries, order", async () => {
    const dir = temp({ "reactSc.json": fixture("reactSc") });
    const r = await run(dir, "reactSc.json", "--json");
    const items = (JSON.parse(r.out) as { result: { items: ReportItem[] } }).result.items;
    expect(items).toEqual(orderItems(items));
    const expected = items.filter((i) => i.kind !== "done").flatMap((i) => [`- [ ] ${i.kind}: ${i.path} (${i.source.file}${i.source.line === undefined ? "" : `:${i.source.line}`}) — ${end(strip(i.what))} Fix: ${end(strip(i.fix))}`, ...i.entries.map((e) => `  - ${e}`)]);
    const lines = read(dir, "migrate-report.md")
      .split("\n")
      .filter((l) => l.startsWith("- [ ] ") || l.startsWith("  - "));
    // the report groups by section in the same order as the list
    expect(lines).toEqual(expected);
  });

  it("the terminal gets counts and the report's name, not every error", async () => {
    const dir = temp({ "reactSc.json": fixture("reactSc") });
    const r = await run(dir, "reactSc.json");
    expect(r.code).toBe(1);
    expect(r.err).toBe("");
    expect(r.out).toContain("decisions to make");
    expect(r.out).toContain("see migrate-report.md");
    expect(r.out.split("\n").length).toBeLessThan(8);
  });

  it("a pass cannot write over another: the same path, below a value, above a written path, or carry over a pass", () => {
    const writes = (...fns: ((ctx: Parameters<Pass["run"]>[0]) => void)[]): (() => unknown) => () => migrateWith(fns.map((run, i) => ({ name: `p${i}`, run })), { colors: { a: 1 } });
    expect(writes((c) => c.set(["x"], 1), (c) => c.set(["x"], 2))).toThrow(/two passes wrote the 0.2 path x/);
    expect(writes((c) => c.set(["x", "y"], 1), (c) => c.set(["x"], {}))).toThrow(/two passes wrote/);
    expect(writes((c) => c.set(["x"], { y: 1 }), (c) => c.set(["x", "z"], 2))).toThrow(/two passes wrote/);
    expect(writes((c) => c.set(["x"], 1), (c) => c.set(["x", "y"], 2))).toThrow(/two passes wrote|not an object/);
    expect(writes((c) => c.set([], 1))).toThrow(/no segments/);
    expect(writes((c) => c.claim([]))).toThrow(/no segments/);
    // carry copies what was claimed by no one: a pass that wrote `colors` and did not claim it collides with it
    expect(() => migrateWith([{ name: "forgetful", run: (c) => c.set(["colors"], { b: 2 }) }, carry], { colors: { a: 1 } })).toThrow(/two passes wrote the 0.2 path colors/);
    // a siblings write and a distinct path are fine, and the order of the keys stays
    expect(migrateWith([{ name: "ok", run: (c) => (c.set(["x", "y"], 1), c.set(["x", "z"], 2)) }], {}).raw).toEqual({ format: 2, x: { y: 1, z: 2 } });
  });

  it("a claim under an array claims the array; segments are strings", () => {
    const r = migrateWith(
      [
        {
          name: "p",
          run: (c) => {
            c.claim(["layout", "spacing", "responsive", 0, "base"]);
            expect(c.claimed(["layout", "spacing", "responsive"])).toBe(true);
            expect(c.claimed(["layout", "spacing", "responsive", "1"])).toBe(true);
            expect(c.claimed(["layout", "spacing", "responsive", 1])).toBe(true);
          },
        },
        carry,
      ],
      { layout: { spacing: { base: 8, responsive: [{ base: 1 }, { base: 2 }] } } },
    );
    expect(r.raw["layout"]).toEqual({ spacing: { base: 8 } });
    expect(r.items.map((i) => i.path)).toEqual(["layout.spacing.base"]);
  });

  it("an item's line comes from the 0.1 path its 0.2 path was written from", () => {
    const text = '{\n  "old": {\n    "a": 1\n  }\n}\n';
    const locate = (path: string): { line: number } | undefined => ({ "old.a": { line: 3 }, old: { line: 2 } })[path];
    const r = migrateWith(
      [
        {
          name: "move",
          run: (c) => {
            c.set(["new", "a"], 1, ["old", "a"]);
            c.claim(["old"]);
            c.item({ kind: "rename", path: ["new", "a"], what: "moved", fix: "none" });
          },
        },
      ],
      { old: { a: 1 } },
      { file: "t.json", locate: locate as never },
    );
    expect(text).toContain("old");
    expect(r.items[0]!.source).toEqual({ file: "t.json", line: 3 });
    expect(r.sourceOf('new.a.b["c d"]')).toBe('old.a.b["c d"]');
  });

  it("an unknown item kind throws in renderReport; every kind has a section", () => {
    expect(() => renderReport({ deltaE: 2, items: [{ kind: "nope" as never, path: "a", source: {}, what: "x", fix: "y", entries: [] }] })).toThrow(/unknown report item kind/);
  });

  it("a 0.1 config as the default export gives its raw theme, writes the 0.2 config beside it and lists no `(config)` item", async () => {
    const dir = temp({ "theme.config.mts": `export default { raw: { colors: { brand: "#6d28d9" } }, targets: [], media: {} };\n` });
    const r = await run(dir, "theme.config.mts", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(read(dir, "theme.json"))).toEqual({ format: 2, colors: { brand: "#6d28d9" } });
    const items = (JSON.parse(r.out) as { result: { items: ReportItem[] } }).result.items;
    expect(items).toEqual([]);
    expect(read(dir, "refract.config.ts")).toContain('themes: ["./theme.json"],');
    expect(read(dir, "migrate-report.md")).not.toContain("## Not built yet");
    const path = temp({ "c.mts": `export default { raw: "theme.raw.ts", targets: [] };\n` });
    const bad = await run(path, "c.mts");
    expect(bad.code).toBe(2);
    expect(bad.err).toContain("theme.raw.ts");
  });

  it("a TS theme that imports defineTheme and ref from @theme-registry/refract loads as data", async () => {
    const src = `import { defineTheme, ref } from "@theme-registry/refract";\nexport const raw = defineTheme({ colors: { brand: "#6d28d9" }, globals: { elements: { a: { color: ref("colors.brand") } } } });\n`;
    const dir = temp({ "theme.raw.ts": src });
    // the module hook needs Node's own loader, which the test runner replaces: the bin runs in a process of its own
    const bin = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", ...args], { cwd, encoding: "utf8" });
    const r = bin(dir, "theme.raw.ts", "--json");
    expect(r.status, r.stderr).toBe(1); // the check: `globals` is still 0.1's, copied as it is
    expect((JSON.parse(read(dir, "theme.json")) as { globals: { elements: { a: { color: unknown } } } }).globals.elements.a.color).toEqual({ ref: "colors.brand" });
    expect(JSON.parse(read(dir, "theme.json")).colors).toEqual({ brand: "#6d28d9" });
    // a 0.1 helper that does more than data says so (extendTheme used to be one: since step 222 it returns the merged patches, tagged with the parent, see children.test.ts)
    const calls = temp({ "t.ts": `import { createTheme } from "@theme-registry/refract";\nexport default createTheme({}, {});\n` });
    const bad = bin(calls, "t.ts");
    expect(bad.status).toBe(2);
    expect(bad.stderr).toContain("createTheme");
    // a config that imports 0.1's defineConfig from /build loads too
    const cfg = temp({ "c.ts": `import { defineConfig } from "@theme-registry/refract/build";\nexport default defineConfig({ raw: { colors: { brand: "#fff" } }, targets: [] });\n` });
    const c = bin(cfg, "c.ts");
    expect(c.status, c.stderr).toBe(0);
    expect(JSON.parse(read(cfg, "theme.json"))).toEqual({ format: 2, colors: { brand: "#fff" } });
  });

  it("the input in another case is the same file: the output never replaces it; --out the report's own name is a usage error; .cjs loads", async (ctx) => {
    const dir = temp({ "a.json": fixture("tokens-only") });
    if (existsSync(join(dir, "A.JSON"))) {
      const r = await run(dir, "a.json", "--out", "A.JSON", "--force");
      expect(r.code).toBe(2);
      expect(r.err).toContain("is the file being migrated");
      expect(read(dir, "a.json")).toBe(fixture("tokens-only"));
    } else void ctx; // a case-sensitive file system: A.JSON is another path, nothing to check
    const rep = await run(dir, "a.json", "--out", "migrate-report.md", "--format", "json", "--force");
    expect(rep.code).toBe(2);
    expect(rep.err).toContain("report's own file");
    writeFileSync(join(dir, "t.cjs"), `module.exports = { colors: { brand: "#6d28d9" } };\n`);
    expect((await run(dir, "t.cjs")).code).toBe(0);
  });

  it("--delta-e takes a plain decimal only", async () => {
    const dir = temp({ "a.json": fixture("tokens-only") });
    for (const v of ["0x10", "1e2", " 3", "+3", ".5", "3.", "Infinity", ""]) expect((await run(dir, "a.json", "--delta-e", v)).code, v).toBe(2);
    for (const v of ["0", "3", "2.5"]) expect((await run(dir, "a.json", "--delta-e", v, "--force")).code, v).toBe(0);
  });

  it("the report names the input relative to the output folder, or its file name when it is outside; an output outside the project is a note", async () => {
    const dir = temp({ "reactSc.json": fixture("reactSc"), "package.json": "{}" });
    mkdirSync(join(dir, "sub"));
    await run(dir, "reactSc.json", "--out", "sub/theme.json");
    expect(read(dir, "sub/migrate-report.md").split("\n")[0]).toBe("# migrate report: reactSc.json (0.1 → 0.2)");
    const nested = temp({});
    mkdirSync(join(nested, "in"));
    writeFileSync(join(nested, "in/t.json"), fixture("tokens-only"));
    await run(nested, "in/t.json");
    expect(read(nested, "migrate-report.md").split("\n")[0]).toBe("# migrate report: in/t.json (0.1 → 0.2)");
    const outside = temp({});
    const r = await run(dir, "reactSc.json", "--out", join(outside, "theme.json"), "--json");
    const env = JSON.parse(r.out) as { messages: { code: string }[] };
    expect(env.messages.map((m) => m.code)).toContain("migrate.outside-project");
    expect(read(outside, "migrate-report.md").split("\n")[0]).toBe("# migrate report: reactSc.json (0.1 → 0.2)");
  });

  it("a report that cannot be written names it, says what was written, and shows no temporary path", async () => {
    const dir = temp({ "a.json": fixture("tokens-only") });
    mkdirSync(join(dir, "migrate-report.md")); // a folder where the report goes
    const r = await run(dir, "a.json", "--force");
    expect(r.code).toBe(1);
    expect(r.err).toContain("migrate-report.md could not be written");
    expect(r.err).toContain("theme.json was written");
    expect(r.err).not.toContain(".tmp");
    expect(existsSync(join(dir, "theme.json"))).toBe(true);
    expect(readFileSyncList(dir).some((f) => f.endsWith(".tmp"))).toBe(false);
  });

  it("domains lists each 0.1-only key it copies, and a check error under one is not built yet, not a decision", () => {
    // a variant the values pass cannot read keeps its token as it is, and a responsive entry it cannot read stays in a token it rewrites (the recipes are mixins since 217)
    const r = migrate({ colors: { primary: { base: "#fff", variants: { dark: { mix: 1 } } }, recipes: { solid: {} } }, layout: { spacing: { base: 8, responsive: [{ breakpoint: "sm", orientation: "landscape", base: 4 }] } } });
    // (a token-only layout also gets the default container 0.1 printed, with its done line, Q1264)
    expect(r.items.filter((i) => i.kind === "unmigrated").map((i) => `${i.kind}:${i.path}`)).toEqual(["unmigrated:colors.primary.variants", "unmigrated:layout.spacing.responsive"]);
    const check: ReportItem = { kind: "check", path: "colors.primary.variants", source: {}, what: "w", fix: "f", entries: [] };
    const text = renderReport({ deltaE: 2, items: [...r.items, check, { ...check, path: "colors.primary" }] });
    expect(text.slice(text.indexOf("## Decisions to make"), text.indexOf("## Not built yet"))).toContain("check: colors.primary ");
    expect(text.slice(text.indexOf("## Not built yet"))).toContain("check: colors.primary.variants");
  });
});
