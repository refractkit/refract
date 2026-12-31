// Step 223b (M1.T7.S10 part c, second half): the scan of app code (`--scan`), the rename items of 0.1's files, the R-IN-8 coverage table, and the sweep that says why each fixture keeps the `unmigrated` items it has.
// The scan fixtures are `test/fixtures/app/`; the bar is "convert or list" (user, 2026-12-23): everything the input used is converted or listed, and only a silent gap blocks.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { CALL_SITE_ROWS, SCAN_ROWS, coverage, expandBraces, expandGlobs, fileMoves, migrate, oldFileNames, runMigrate, scanText, wroteName } from "../src/index.ts";
import type { ReportItem } from "../src/index.ts";

const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const PACKAGES = join(PKG, "..");
const FIX = join(HERE, "fixtures/0.1");
const APP = "test/fixtures/app";
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const tmp = (): string => {
  const d = mkdtempSync(join(tmpdir(), "refract-migrate-223b-"));
  made.push(d);
  return d;
};
const itemsOf = (stdout: string): ReportItem[] => (JSON.parse(stdout) as { result: { items: ReportItem[] } }).result.items;
const read = (...p: string[]): string => readFileSync(join(...p), "utf8");

/** `runMigrate` from the package folder (the current folder of a scan), writing into a temporary one. */
async function run(input: string, out: string, ...args: string[]): Promise<{ code: number; stdout: string; stderr: string }> {
  let stdout = "";
  let stderr = "";
  const code = await runMigrate([input, "--out", join(out, "theme.json"), "--json", ...args], { cwd: PKG, stdout: { write: (t) => (stdout += t) }, stderr: { write: (t) => (stderr += t) } });
  return { code, stdout, stderr };
}
/** The 1-based line of the first line of a fixture that has the text (or the nth, `from` lines skipped). */
const lineOf = (file: string, needle: string, nth = 1): number => {
  let n = 0;
  const lines = read(PKG, APP, file).split("\n");
  for (let i = 0; i < lines.length; i++) if (lines[i]!.includes(needle) && ++n === nth) return i + 1;
  throw new Error(`${needle} is not in ${file}`);
};
const hash = (): string => JSON.stringify(readdirSync(join(PKG, APP), { recursive: true }).sort().map((f) => (/\.\w+$/.test(String(f)) ? read(PKG, APP, String(f)) : "")));

describe("1. the scan reads app code with the call-site table (Q1236)", () => {
  const SCAN = `${APP}/**/*.{tsx,ts,scss}`;
  it("the table keeps 222's two rows as CALL_SITE_ROWS and the scan adds the rest, each with the 0.2 helper it becomes", () => {
    expect(CALL_SITE_ROWS.map((r) => r.id)).toEqual(["override-scope", "override"]);
    const ids = SCAN_ROWS.map((r) => r.id);
    expect(ids.slice(0, 2)).toEqual(["override-scope", "override"]);
    for (const id of ["get-class", "classes", "css-recipe", "global-style", "theme-media", "theme-scheme", "theme-modes", "theme-provider", "create-theme", "extend-theme", "to-dtcg", "theme-output", "resolve-token", "theme-tokens", "theme-model", "render-recipe", "import-css", "import-scss", "import-styled", "import-json"]) expect(ids, id).toContain(id);
    for (const r of SCAN_ROWS) expect(r.now.length, r.id).toBeGreaterThan(40);
  });

  it("one call-site item per getClass, theme.classes, css recipe, GlobalStyle, @use of a 0.1 partial, override, theme.media and theme.scheme, with file:line and the 0.2 helper", async () => {
    const before = hash();
    const out = tmp();
    const r = await run(`${FIX}/children/utilities.json`, out, "--scan", SCAN);
    expect(r.code, r.stderr).toBeLessThanOrEqual(1);
    const sites = itemsOf(r.stdout).filter((i) => i.kind === "call-site" && i.path.startsWith("calls."));
    const got = sites.map((i) => `${i.path.slice(6)} ${i.source.file!.slice(APP.length + 1)}:${i.source.line}`).sort();
    const B = "src/Button.tsx";
    const T = "src/brand.ts";
    const S = "src/styles/app.scss";
    const want = [
      `get-class ${B}:${lineOf("src/Button.tsx", 'getClass("components"')}`,
      `get-class ${B}:${lineOf("src/Button.tsx", "getClass(props.group")}`,
      `get-class ${B}:${lineOf("src/Button.tsx", 'getClass("colors"')}`,
      `classes ${B}:${lineOf("src/Button.tsx", "theme.classes")}`,
      `css-recipe ${B}:${lineOf("src/Button.tsx", "${componentsButtonRoot}")}`,
      `css-recipe ${B}:${lineOf("src/Button.tsx", "theme.recipes")}`,
      `global-style ${B}:${lineOf("src/Button.tsx", "<GlobalStyle />")}`,
      `global-style ${B}:${lineOf("src/Button.tsx", 'import { theme, GlobalStyle')}`,
      `theme-media ${B}:${lineOf("src/Button.tsx", "theme.media")}`,
      `theme-scheme ${B}:${lineOf("src/Button.tsx", "theme.scheme")}`,
      `override ${T}:${lineOf("src/brand.ts", "acmeTheme.override({ colors: { ink: \"#222222\" } })")}`,
      `override-scope ${T}:${lineOf("src/brand.ts", "tenant = acmeTheme.override(")}`,
      `import-css ${T}:${lineOf("src/brand.ts", "styles/theme.css")}`,
      `import-scss ${S}:${lineOf("src/styles/app.scss", "../out/variables")}`,
      `import-scss ${S}:${lineOf("src/styles/app.scss", "../out/theme")}`,
      `import-scss ${S}:${lineOf("src/styles/app.scss", '@import "rules"')}`,
    ].sort();
    expect(got).toEqual(want);
    // not call sites: another object's override, sass:math, a local partial, 0.2's own path, a stylesheet of the app's own, a file the glob does not name
    const files = sites.map((i) => i.source.file);
    expect(files.some((f) => f!.endsWith("readme.md") || f!.endsWith("own.css"))).toBe(false);
    // the words: each row's item names the 0.2 helper
    const said = (id: string, n = 0): ReportItem => sites.filter((i) => i.path === `calls.${id}`)[n]!;
    const known = sites.find((i) => i.path === "calls.get-class" && i.snippet!.includes('"components", "button", "root"'))!;
    expect(known.what).toContain('import button from "@refract-theme/components/button"');
    expect(known.what).toContain("button.root(");
    expect(sites.find((i) => i.snippet!.includes('getClass("colors"'))!.what).toContain("no markup helper");
    expect(sites.find((i) => i.snippet!.includes("getClass(props.group"))!.what).toContain("the component's helper from the manifest");
    expect(said("classes").what).toContain("button.root.className");
    expect(said("css-recipe").what).toContain("<component>Styles.root()");
    expect(said("global-style").what).toContain('import { GlobalStyle } from "@refract-theme/styled"');
    expect(said("theme-media").what).toContain("media.up(name)");
    expect(said("theme-scheme").what).toContain("modes.theme.dark");
    expect(sites.find((i) => i.path === "calls.import-scss" && i.snippet!.includes("../out/variables"))!.what).toContain('@use "refract/scss/api" as refractkit;');
    expect(sites.find((i) => i.path === "calls.import-scss" && i.snippet!.includes("../out/theme"))!.what).toContain('@use "refract/scss/theme";');
    expect(said("override").what).toContain("retheme.apply(document, seeds)");
    expect(said("override-scope").what).toContain("retheme(seeds");
    expect(said("import-css").what).toContain('import "@refract-theme/theme.css"');
    // the report lists them in "Call sites to update by hand", each with its file:line, and the summary says what was read
    const report = read(out, "migrate-report.md");
    expect(report).toContain("call sites scanned: 3 files, 16 matches");
    expect(report).toContain(`- [ ] ${APP}/src/Button.tsx:${lineOf("src/Button.tsx", 'getClass("components"')} — \`const known = theme.getClass(`);
    // no file is edited
    expect(hash()).toBe(before);
  });

  it("the utility classes in markup: one item per distinct class with its 0.2 name or why it has none, and migrate-classes.json maps every class found", async () => {
    const out = tmp();
    const r = await run(`${FIX}/children/utilities.json`, out, "--scan", SCAN);
    expect(r.code, r.stderr).toBeLessThanOrEqual(1);
    expect((JSON.parse(read(out, "migrate-classes.json")) as { classes: unknown }).classes).toEqual({
      "dt-utilities-background-ink": "refractkit-bg-ink",
      "dt-utilities-md-hover-padding-md": "refractkit-md:hover:p-md",
      "dt-utilities-padding-md": "refractkit-p-md",
      "dt-utilities-peer-focus-padding-md": null,
    });
    const classes = itemsOf(r.stdout).filter((i) => i.path.startsWith("classes."));
    expect(classes).toHaveLength(4);
    const one = classes.find((i) => i.path === "classes.dt-utilities-padding-md")!;
    expect(one.what).toContain("is refractkit-p-md in 0.2 (1 place)");
    expect(one.source.file).toBe(`${APP}/src/Button.tsx`);
    expect(one.entries).toHaveLength(1);
    const peer = classes.find((i) => i.path.includes("peer-focus"))!;
    expect(peer.what).toContain("peer variants are not in 0.2");
    // the file is written beside the report, and the same input gives the same bytes
    expect(read(out, "migrate-classes.json").endsWith("}\n")).toBe(true);
    const again = tmp();
    await run(`${FIX}/children/utilities.json`, again, "--scan", SCAN);
    expect(read(again, "migrate-classes.json")).toBe(read(out, "migrate-classes.json"));
    expect(read(again, "migrate-report.md")).toBe(read(out, "migrate-report.md"));
  });

  it("the class map, the per-class lines and the report's own utility item print the same prefixed class (Q1284, ADR 0007 decision 4)", async () => {
    const out = tmp();
    const r = await run(`${FIX}/children/utilities.json`, out, "--scan", SCAN);
    expect(r.code, r.stderr).toBeLessThanOrEqual(1);
    const items = itemsOf(r.stdout);
    const rename = items.find((i) => i.kind === "utility" && i.what.includes("(refractkit-p-md for dt-utilities-padding-md)"))!;
    expect(rename, "the report's own utility item names the printed class").toBeDefined();
    const map = (JSON.parse(read(out, "migrate-classes.json")) as { classes: Record<string, string | null> }).classes;
    expect(map["dt-utilities-padding-md"]).toBe("refractkit-p-md");
    const line = items.find((i) => i.path === "classes.dt-utilities-padding-md")!;
    expect(line.what).toContain("refractkit-p-md");
    expect(line.what).not.toMatch(/ p-md /);
    expect(line.fix).toContain("refractkit-p-md");
    // every non-null value is the report's prefix, then the name the item's rule gives
    for (const v of Object.values(map)) if (v !== null) expect(v.startsWith("refractkit-")).toBe(true);
  });

  it("without --scan and without content globs nothing is scanned and the summary says to pass --scan; a second --scan adds its files", async () => {
    const out = tmp();
    const r = await run(`${FIX}/children/utilities.json`, out);
    expect(r.code, r.stderr).toBeLessThanOrEqual(1);
    expect(read(out, "migrate-report.md")).toContain("\ncall sites not scanned: pass --scan\n");
    expect(existsSync(join(out, "migrate-classes.json"))).toBe(false);
    const two = tmp();
    await run(`${FIX}/children/utilities.json`, two, "--scan", `${APP}/**/*.tsx`, "--scan", `${APP}/**/*.scss`);
    expect(read(two, "migrate-report.md")).toContain("call sites scanned: 2 files");
  });

  it("an existing migrate-classes.json is not overwritten without --force, and --scan needs a glob", async () => {
    const out = tmp();
    writeFileSync(join(out, "migrate-classes.json"), "{}\n");
    const r = await run(`${FIX}/children/utilities.json`, out, "--scan", SCAN);
    expect(r.code).toBe(2);
    expect(r.stdout + r.stderr).toContain("migrate-classes.json exists");
    expect((await run(`${FIX}/children/utilities.json`, tmp(), "--scan")).code).toBe(2);
  });

  it("an existing migrate-report.md (step 284): without --force a clear error names the file, and the fix is not a name in the same folder; --force replaces it", async () => {
    const out = tmp();
    expect((await run(`${FIX}/children/utilities.json`, out)).code).toBe(0);
    const again = await run(`${FIX}/children/utilities.json`, out);
    expect(again.code).toBe(2);
    expect(again.stdout + again.stderr).toContain("theme.json exists: it is not overwritten");
    // another output name in the same folder meets the report: the message says so and names the way out
    let text = "";
    const other = await runMigrate([`${FIX}/children/utilities.json`, "--out", join(out, "other.json"), "--json"], { cwd: PKG, stdout: { write: (t) => (text += t) }, stderr: { write: () => undefined } });
    expect(other).toBe(2);
    expect(text).toContain("migrate-report.md exists: it is not overwritten");
    expect(text).toContain("--out <path> in another folder");
    expect(existsSync(join(out, "other.json"))).toBe(false);
    expect((await run(`${FIX}/children/utilities.json`, out, "--force")).code).toBe(0);
    expect((await runMigrate([`${FIX}/children/utilities.json`, "--out", join(out, "other.json"), "--force", "--json"], { cwd: PKG, stdout: { write: () => undefined }, stderr: { write: () => undefined } }))).toBe(0);
  });

  it("the usage line names every flag the command takes (step 284)", async () => {
    let text = "";
    await runMigrate(["--help"], { cwd: PKG, stdout: { write: (t) => (text += t) }, stderr: { write: (t) => (text += t) } });
    const usage = text.split("\n")[0]!;
    for (const flag of ["--axes", "--parent", "--draft-axes", "--out", "--format", "--force", "--delta-e", "--keep-tones", "--shades-follow-modes", "--scan", "--json"]) expect(usage).toContain(flag);
  });

  it("getClass reads its literal arguments, and a plain call to a function of another name is no call site; a multi-line call is found", () => {
    const hits = (t: string) => scanText(t).map((h) => h.row.id);
    expect(hits('const c = theme.getClass(\n  "components",\n  "dropdownButton",\n  "headerCell",\n);')).toEqual(["get-class"]);
    expect(scanText('theme.getClass("components", "dropdownButton", "headerCell")')[0]!.now).toContain('import dropdownButton from "@refract-theme/components/dropdown-button" and write dropdownButton.headerCell(...)');
    expect(hits("getClasses(x); mygetClass(x); const getClassName = 1; theme.classnames")).toEqual([]);
    expect(hits("const x = other.override(1); app.media.query; this.scheme")).toEqual([]);
  });

  it("globs: braces, **, and the folders a scan does not enter (node_modules, 0.2's output folder; the files 0.1 wrote are skipped by name, not by folder: section 5)", () => {
    expect(expandBraces("a/{b,c{d,e}}/f")).toEqual(["a/b/f", "a/cd/f", "a/ce/f"]);
    const d = tmp();
    for (const f of ["src/a.ts", "src/deep/b.tsx", "src/deep/c.css", "node_modules/x/d.ts", "refract/e.ts", "top.ts"]) {
      mkdirSync(join(d, f, ".."), { recursive: true });
      writeFileSync(join(d, f), "x");
    }
    const rel = (list: string[]): string[] => list.map((f) => f.slice(d.length + 1));
    expect(rel(expandGlobs(["src/**/*.{ts,tsx}"], d, []))).toEqual(["src/a.ts", "src/deep/b.tsx"]);
    expect(rel(expandGlobs(["**/*.ts"], d, [join(d, "refract")]))).toEqual(["src/a.ts", "top.ts"]);
    expect(rel(expandGlobs(["top.ts", "src/a.ts"], d, []))).toEqual(["src/a.ts", "top.ts"]);
    expect(expandGlobs(["nothing/**"], d, [])).toEqual([]);
  });
});

/** A project folder holding a 0.1 config fixture, core and the adapters linked so the built bin loads it. */
function project(config: string, extra: Record<string, string> = {}): string {
  const dir = tmp();
  writeFileSync(join(dir, basename(config)), read(FIX, "config", config));
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web" }));
  for (const [name, text] of Object.entries(extra)) {
    mkdirSync(join(dir, name, ".."), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  for (const n of ["refract", "refract-css", "refract-json", "refract-scss", "refract-styled-components"]) symlinkSync(join(PACKAGES, n), join(dir, "node_modules", "@theme-registry", n), "dir");
  return dir;
}
const bin = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "--json", ...args], { cwd, encoding: "utf8" });

describe("2. the rename items of 0.1's files (ADR 0006 decision 3)", () => {
  it("a css target with a split emit: its two files become theme.css in the folder 0.2 writes, with the folder the config's out names", () => {
    const dir = project("css-json.config.ts", { "node_modules/@acme/base/package.json": JSON.stringify({ name: "@acme/base", main: "theme.json" }), "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }) });
    const r = bin(dir, "css-json.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    const css = itemsOf(r.stdout).find((i) => i.kind === "rename" && i.path === "config.adapters[0].files")!;
    expect(css.entries).toEqual(["dist/css/styles.css → ./dist/css/theme.css (0.2 prints one stylesheet with the variables, the rules, the utilities and the globals in the refract.* layers, so the order of loading no longer matters)", "dist/css/variables.css → ./dist/css/theme.css"]);
    const json = itemsOf(r.stdout).find((i) => i.kind === "rename" && i.path === "config.adapters[1].files")!;
    expect(json.entries).toEqual(["dist/json/theme.json → ./dist/json/theme.json"]);
    expect(read(dir, "migrate-report.md")).toContain("## Renames");
  });

  it("every adapter's files: components emit, scss, styled-components, and the files with no 0.2 file are said so", () => {
    const dir = project("every-key.config.ts");
    const r = bin(dir, "every-key.config.ts");
    const renames = itemsOf(r.stdout).filter((i) => i.kind === "rename" && i.path.endsWith(".files"));
    expect(renames).toHaveLength(4);
    const all = renames.flatMap((i) => i.entries);
    expect(all.some((e) => e.startsWith("dist/css/<group>-<variant>.css") && e.includes("components/<component>.css"))).toBe(true);
    // language: "js" wrote .js files and no styled.d.ts; the rows say so
    expect(all.some((e) => e.includes("styled.d.ts"))).toBe(false);
    // 0.1's components emit wrote no variables file (checked against a real build: test/fixtures/0.1-written.json)
    expect(all.some((e) => e.startsWith("dist/css/variables.css"))).toBe(false);
    expect(all.some((e) => e.startsWith("dist/scss/theme.scss → ./dist/scss/_theme.scss"))).toBe(true);
    expect(all.some((e) => e.startsWith("dist/sc/theme.js") && e.includes("styled/index.js"))).toBe(true);
    expect(all).toContain("dist/sc/media.js → ./dist/sc/styled/index.js (media.up, media.only, media.down and media.between are exports of the styled module)");
    expect(all.some((e) => e.startsWith("dist/sc/scheme.js → no file"))).toBe(true);
    // the helpers option wrote no color-math file in 0.1
    expect(all.some((e) => e.includes("color-math"))).toBe(false);
  });

  it("fileMoves is the table: css single/subsystem, scss split and components", () => {
    expect(fileMoves("css", undefined, {}, false)).toEqual([{ was: "theme.css", now: "theme.css" }]);
    expect(fileMoves("css", { type: "single", file: "app.css" }, {}, false)).toEqual([{ was: "app.css", now: "theme.css" }]);
    expect(fileMoves("css", "subsystem", {}, false)[0]!.was).toContain("<subsystem>.css");
    expect(fileMoves("scss", "split", {}, false).map((m) => `${m.was} → ${m.now}`)).toEqual(["styles.scss → scss/_theme.scss", "_variables.scss → scss/_api.scss"]);
    expect(fileMoves("scss", "components", {}, false).map((m) => m.now)).toEqual(["scss/components/_<component>.scss"]);
    expect(fileMoves("json", undefined, {}, false)).toEqual([{ was: "theme.json", now: "theme.json" }]);
    expect(fileMoves("other", undefined, {}, false)).toEqual([]);
  });

  it("with no --scan, the targets' content globs are the default scan (read from the config's folder), and a custom naming lists one summary line instead of the classes", () => {
    const dir = project("every-key.config.ts", { "src/App.tsx": 'const a = theme.getClass("components", "button", "root");\n', "src/skip.ts": "theme.getClass()\n" });
    const r = bin(dir, "every-key.config.ts");
    const sites = itemsOf(r.stdout).filter((i) => i.path.startsWith("calls."));
    expect(sites.map((i) => `${i.source.file}:${i.source.line}`)).toEqual(["src/App.tsx:1"]);
    expect(read(dir, "migrate-report.md")).toContain("call sites scanned: 1 file, 1 match");
    expect(itemsOf(r.stdout).filter((i) => i.path === "classes")).toHaveLength(1);
    expect(JSON.parse(read(dir, "migrate-classes.json"))).toEqual({ classes: {}, variables: {} });
    // --scan replaces the default
    const only = bin(dir, "every-key.config.ts", "--force", "--scan", "src/skip.ts");
    // src/skip.ts has `getClass()` with no arguments: still a call site, the row's own words
    expect(itemsOf(only.stdout).filter((i) => i.path.startsWith("calls.")).map((i) => i.source.file)).toEqual(["src/skip.ts"]);
  });
});

describe("3. What was converted: the closing table (Q1237, Q1285)", () => {
  it("counts what was written, names each row's unit, and is byte-identical for the same input", async () => {
    const a = tmp();
    const b = tmp();
    const ra = await run(`${FIX}/reactSc.json`, a);
    await run(`${FIX}/reactSc.json`, b);
    expect(ra.code, ra.stderr).toBeLessThanOrEqual(1);
    const report = read(a, "migrate-report.md");
    expect(report).not.toContain("R-IN-8 coverage");
    const table = report.split("## What was converted")[1]!;
    expect(table).toContain("| what | unit | result |");
    const row = (name: string): string[] => table.split("\n").find((l) => l.startsWith(`| ${name} |`))!.split("|").map((c) => c.trim()).slice(1, 4);
    // real counts: the written theme's own state blocks, not the input's
    const theme = JSON.parse(read(a, "theme.json")) as Record<string, unknown>;
    const states = JSON.stringify(theme).match(/"states"/g)?.length ?? 0;
    expect(row("states")).toEqual(["states", "state blocks written in components and globals", `converted (${states})`]);
    expect(row("breakpoints")[2]).toMatch(/^converted \(1\)$/);
    expect(row("globals")[2]).toBe("not built yet (1): globals");
    expect(table).toMatch(/\| other 0\.1 keys \| 0\.1 keys \| not built yet \(1\): effects\.shadow\.variants \|/);
    expect(read(a, "migrate-report.md")).toBe(read(b, "migrate-report.md"));
  });

  it("states and pseudo-elements are counted in the written theme, units are named, utilities say what the markup needs, call sites and files get rows", () => {
    const rows = coverage({
      raw: { components: { button: { parts: { root: { states: { hover: {}, disabled: {} }, pseudo: { before: {} } } } } }, utilities: { spacing: {} } },
      rewrites: { extends: 1, utilities: 3, swap: 2, breakpoints: 4, "structure-ref": 5 },
      items: [
        { kind: "dropped", path: "utilities.colors", source: {}, what: "x", fix: "y", entries: [] },
        { kind: "dropped", path: "layout.container.gutter", source: {}, what: "x", fix: "y", entries: [] },
        { kind: "unmigrated", path: "globals", source: {}, what: "x", fix: "y", entries: [] },
        { kind: "done", path: "config", source: {}, what: "x", fix: "", entries: ["a", "b"] },
      ],
      config: { instances: 1, instancesNotYet: ["config.adapters[1] (react-native)"], scopeEntries: 1, scopeNotYet: [], adapterEntries: 2 },
      child: true,
      scan: { files: 3, listed: 17 },
      renamed: 8,
    });
    const by = Object.fromEntries(rows.map((r) => [r.ability, r]));
    expect(by["states"]).toMatchObject({ converted: 2, unit: expect.stringContaining("state blocks written") });
    expect(by["pseudo-elements"]!.converted).toBe(1);
    expect(by["responsive variant swap"]!.converted).toBe(2);
    expect(by["structures"]).toMatchObject({ converted: 5, cut: ["layout.container.gutter"] });
    expect(by["child themes"]!.converted).toBe(2);
    expect(by["utilities"]).toMatchObject({ converted: 3, cut: ["utilities.colors"] });
    expect(by["utilities"]!.note).toContain("an app build prints only the classes its files write");
    expect(by["globals"]).toMatchObject({ converted: 0, unbuilt: ["globals"] });
    // an adapter instance written commented out is not built yet, and not counted as converted
    expect(by["adapter instances"]).toMatchObject({ converted: 1, unbuilt: ["config.adapters[1] (react-native)"] });
    expect(by["adapter options"]).toMatchObject({ converted: 2 });
    expect(by["call sites"]).toMatchObject({ verb: "listed", converted: 17 });
    expect(by["files"]).toMatchObject({ verb: "renamed", converted: 8 });
    expect(rows.map((r) => r.ability).slice(-2)).toEqual(["call sites", "files"]);
    // components and mixins have a row, counted from the written theme
    expect(by["components and mixins"]!.converted).toBe(1);
  });
});

describe("5. a 0.1 project: imports resolved against the output folders, receivers, run-time classes, variables, the prefixed map (Q1283, Q1284, Q1286, round 2)", () => {
  const APP01 = join(HERE, "fixtures/app-0.1");
  function app(): string {
    const dir = tmp();
    cpSync(APP01, dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    for (const n of ["refract", "refract-css", "refract-json", "refract-scss", "refract-styled-components"]) symlinkSync(join(PACKAGES, n), join(dir, "node_modules", "@theme-registry", n), "dir");
    return dir;
  }
  const migrateApp = (dir: string, config: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", config, "--json", ...args], { cwd: dir, encoding: "utf8" });
  const SCANS = ["--scan", "src/**/*", "--scan", "*.json", "--scan", "generated/css/*.css"];
  const classesOf = (dir: string): { classes: Record<string, string | null>; variables: Record<string, string | null> } => JSON.parse(read(dir, "migrate-classes.json"));

  it("every construct gives its item at file:line (imports, aliases, receivers, destructuring, strings, package imports); an app file inside an outDir is read; the files that are not 0.1's give none", () => {
    const dir = app();
    const r = migrateApp(dir, "theme.config.ts", ...SCANS, "--scan", "nope/**/*.ts");
    expect(r.status, r.stderr + r.stdout).toBeLessThanOrEqual(1);
    const items = itemsOf(r.stdout);
    const got = items.filter((i) => i.path.startsWith("calls.") && i.source.file !== "theme.config.ts").map((i) => `${i.path.slice(6)} ${i.source.file}:${i.source.line}`).sort();
    expect(got).toEqual([
      "classes src/Alias.tsx:10",
      "classes src/Alias.tsx:16",
      "classes src/Alias.tsx:8",
      "classes src/Alias.tsx:9",
      "classes src/Card.tsx:11",
      "classes src/Card.tsx:12",
      "classes src/Card.tsx:13",
      "create-adapter src/Alias.tsx:12",
      "create-adapter src/runtime.ts:16",
      "create-adapter src/runtime.ts:5",
      "create-theme src/Alias.tsx:12",
      "create-theme src/runtime.ts:16",
      "create-theme src/runtime.ts:5",
      "css-recipe src/Styled.tsx:10",
      "css-recipe src/Styled.tsx:12",
      "css-recipe src/Styled.tsx:8",
      "css-recipe src/Styled.tsx:9",
      "destructure src/Alias.tsx:11",
      "destructure src/Alias.tsx:12",
      "destructure src/Card.tsx:6",
      "destructure src/Card.tsx:7",
      "diff-theme src/Alias.tsx:17",
      "emit-theme src/Alias.tsx:17",
      "extend-theme src/runtime.ts:16",
      "get-class src/Alias.tsx:13",
      "get-class src/Alias.tsx:14",
      "get-class src/Card.tsx:10",
      "get-class src/Card.tsx:6",
      "get-class src/Card.tsx:9",
      "get-class src/app.vue:1",
      "global-style src/Styled.tsx:19",
      "import-css src/Alias.tsx:1",
      "import-css src/Card.tsx:2",
      "import-css src/Card.tsx:3",
      "import-css src/Card.tsx:4",
      "import-css src/index.html:1",
      "import-css src/index.html:2",
      "import-css src/styles/own.css:1",
      "import-css src/styles/own.css:2",
      "import-css src/styles/own.css:3",
      "import-json src/Card.tsx:5",
      "import-other angular.json:1",
      "import-other src/app2.vue:1",
      "import-other src/styles/vars.scss:4",
      "import-other src/widget.component.tsx:1",
      "import-other src/widget.component.tsx:3",
      "import-other tsconfig.json:1",
      "import-scss src/app.vue:2",
      "import-scss src/styles/app.scss:2",
      "import-scss src/styles/app.scss:3",
      "import-scss src/styles/app.scss:4",
      "import-scss src/styles/app.scss:5",
      "import-scss src/styles/vars.scss:2",
      "import-styled src/Alias.tsx:2",
      // an extensionless path into the styled folder (step 206b)
      "import-styled src/Alias.tsx:3",
      "import-styled src/Styled.tsx:2",
      "import-styled src/Styled.tsx:3",
      "import-styled src/Styled.tsx:4",
      "import-styled src/Styled.tsx:5",
      "import-styled src/Styled.tsx:6",
      "import-styled src/Styled.tsx:7",
      "media-query src/styles/vars.scss:5",
      // names taken apart from the theme, read further down: no line, and said
      "not-converted src/Alias.tsx:17",
      "override src/runtime.ts:13",
      "override-other src/Alias.tsx:15",
      "override-scope src/runtime.ts:14",
      "package-import src/Alias.tsx:4",
      "package-import src/Alias.tsx:5",
      "package-import src/Alias.tsx:6",
      "package-import src/runtime.ts:1",
      "package-import src/runtime.ts:2",
      "package-import src/runtime.ts:3",
      "render-recipe src/runtime.ts:12",
      "resolve-token src/runtime.ts:9",
      "theme-media src/Alias.tsx:17",
      "theme-media src/Card.tsx:14",
      "theme-media src/Card.tsx:15",
      "theme-media src/Styled.tsx:14",
      "theme-media src/Styled.tsx:16",
      "theme-model src/runtime.ts:11",
      "theme-modes src/Styled.tsx:17",
      "theme-output src/runtime.ts:6",
      "theme-output src/runtime.ts:7",
      "theme-output src/runtime.ts:8",
      "theme-provider src/Styled.tsx:19",
      "theme-scheme src/Styled.tsx:15",
      "theme-token src/Styled.tsx:13",
      "theme-tokens src/runtime.ts:10",
      "to-dtcg src/runtime.ts:15",
    ]);
    // a file that is not 0.1's (an import of the app's own, createGlobalStyle, another object's override, getClassName, a CSS module, sass:math, a path that names no 0.1 folder) gives no item at all
    for (const f of ["unrelated.ts", "unrelated.scss", "unrelated2.tsx", "other.css"]) expect(items.filter((i) => (i.source.file ?? "").endsWith(f) && !i.path.startsWith("variables.") && !i.path.startsWith("classes.")), f).toEqual([]);
    for (const i of items.filter((x) => x.path.startsWith("variables.") || x.path.startsWith("classes."))) expect(i.entries.some((e) => /unrelated|other\.css/.test(e)), i.path).toBe(false);
    // the app file inside the output folder (generated/css/own-extra.css) is read, and the files 0.1 wrote there are not
    expect(items.some((i) => i.path === "variables.--dt-colors-brand" && i.entries.some((e) => e.startsWith("generated/css/own-extra.css:")))).toBe(true);
    expect(items.some((i) => (i.source.file ?? "").endsWith("generated/css/styles.css"))).toBe(false);
    // a glob that matches nothing is a warning and a check item; a glob whose files are all 0.1's is not "no match"
    expect(items.filter((i) => i.path === "scan").map((i) => i.what)).toEqual(['the glob "nope/**/*.ts" matches no file']);
    expect(read(dir, "migrate-report.md")).toContain('no file matched "nope/**/*.ts"');
    // each import says the 0.2 replacement of its file kind, through an alias too
    const said = (id: string, file: string, needle: string): string => items.find((i) => i.path === `calls.${id}` && i.source.file === file && i.snippet!.includes(needle))!.what;
    expect(said("import-css", "src/Card.tsx", "styles.css")).toContain('import "@refract-theme/css/theme.css"');
    expect(said("import-css", "src/Alias.tsx", "@/generated/css/styles.css")).toContain('import "@refract-theme/css/theme.css"');
    expect(said("import-styled", "src/Alias.tsx", "~/generated/sc/theme")).toContain('"@refract-theme/sc/styled"');
    expect(said("import-scss", "src/styles/app.scss", "generated/scss/styles")).toContain('@use "generated/scss/theme";');
    expect(said("import-scss", "src/styles/app.scss", "as v")).toContain('@use "generated/scss/api" as dt;');
    expect(said("import-scss", "src/styles/app.scss", "as v")).toContain("through dt.");
    expect(said("import-json", "src/Card.tsx", "theme.json")).toContain("@refract-theme/theme.json");
    // the first of the file's imports of 0.1's holds every name the new lines use; the others go
    expect(said("import-styled", "src/Styled.tsx", "/theme")).toMatch(/import \{ [^}]*\bmedia\b[^}]*\bmode\b[^}]*\} from "@refract-theme[^"]*styled"/);
    expect(said("import-styled", "src/Styled.tsx", "/media")).toContain("delete this import");
    expect(said("import-styled", "src/Styled.tsx", "/scheme")).toContain("delete this import");
    // paths in strings: angular.json, styleUrls, a Vue src, tsconfig paths, new URL, meta.load-css
    for (const f of ["angular.json", "src/widget.component.tsx", "src/app2.vue", "tsconfig.json", "src/styles/vars.scss"]) expect(got.some((g) => g.startsWith("import-other ") && g.includes(f)), f).toBe(true);
    // the stylesheet is listed once: a .css @import is not also an @use
    expect(items.filter((i) => i.source.file === "src/styles/own.css" && i.source.line === 1)).toHaveLength(1);
    // the report groups a row's matches under its words, printed once, in file then line order
    const report = read(dir, "migrate-report.md");
    const group = report.split("### theme.media")[1]!.split("###")[0]!;
    expect(group.match(/In 0\.2:/g)).toHaveLength(1);
    const at = [...group.matchAll(/- \[ \] (\S+?):(\d+) /g)].map((m) => [m[1]!, Number(m[2])] as const);
    expect(at).toEqual([...at].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1])));
    // one heading per row: a row never repeats its heading
    const headings = [...report.matchAll(/^### (.*)$/gm)].map((m) => m[1]!);
    expect(new Set(headings).size).toBe(headings.length);
    // the summary says how its count relates to the matches
    expect(report).toMatch(/\(the \d+ call sites counted above are those \d+ matches and \d+ more/);
  });

  it("variables: every 0.1 variable use is listed with its 0.2 name or null; the map has a classes key and a variables key; one rename item states the naming change", () => {
    const dir = app();
    const r = migrateApp(dir, "theme.config.ts", ...SCANS);
    const items = itemsOf(r.stdout);
    const { variables } = classesOf(dir);
    expect(variables["--dt-colors-brand"]).toBe("--dt-color-brand");
    expect(variables["--dt-layout-spacing-md"]).toBe("--dt-spacing-md");
    expect(variables["--dt-layout-spacing-sm"]).toBe("--dt-spacing-sm");
    expect(variables["--dt-typography-fontsize-sm"]).toBe("--dt-text-sm");
    expect(variables["$dt-colors-brand"]).toBe("dt.$color-brand");
    expect(variables["$dt-layout-spacing-md"]).toBe("dt.$spacing-md");
    // a tone 0.1 derived for every token is not a token the theme writes: null, with the reason
    expect(variables["--dt-colors-brand-dark"]).toBeNull();
    expect(items.find((i) => i.path === "variables.--dt-colors-brand-dark")!.what).toContain("no 0.2 variable");
    // a breakpoint variable has no 0.2 variable: it is listed with the query to write, never dropped
    expect(variables["$dt-breakpoints-md"]).toBeNull();
    expect(items.find((i) => i.path === "variables.$dt-breakpoints-md")!.fix).toContain('at: "md"');
    // a variable built at run time is one item
    expect(variables["--dt-colors-*"]).toBeNull();
    // another project's variables are not listed
    expect(Object.keys(variables).some((k) => k.includes("my-colors"))).toBe(false);
    // the places: CSS in the output folder, JSX in a style object, Sass with a namespace
    const at = (k: string): string[] => items.find((i) => i.path === `variables.${k}`)!.entries;
    expect(at("--dt-colors-brand").some((e) => e.startsWith("generated/css/own-extra.css:"))).toBe(true);
    expect(at("--dt-layout-spacing-sm").some((e) => e.startsWith("src/Vars.tsx:"))).toBe(true);
    expect(at("$dt-layout-spacing-md").some((e) => e.startsWith("src/styles/vars.scss:"))).toBe(true);
    // the rename item
    const rename = items.find((i) => i.kind === "rename" && i.path === "variables")!;
    expect(rename.what).toContain("spelled another way");
    expect(rename.entries).toContain("--dt-colors-brand → --dt-color-brand");
    expect(rename.entries).toContain("--dt-typography-fontsize → --dt-text");
  });

  it("run-time classes (any prefix form), recipe, layout and container classes; the component's name comes from the theme; the map has prefixed names", () => {
    const dir = app();
    const r = migrateApp(dir, "theme-ok.config.ts", ...SCANS);
    expect(r.status, r.stderr).toBeLessThanOrEqual(1);
    const items = itemsOf(r.stdout);
    const map = classesOf(dir).classes;
    expect(map["dt-utilities-*"]).toBeNull();
    expect(map["dt-utilities-margin-*"]).toBeNull();
    // a prefix held in a variable or a concatenation: built at run time, whatever the prefix
    expect(map["*-utilities-*"]).toBeNull();
    expect(map["*-components-*"]).toBeNull();
    const built = items.filter((i) => i.what.includes("built at run time"));
    expect(built.map((i) => i.path).sort()).toEqual(["classes.*-components-*", "classes.*-utilities-*", "classes.dt-utilities-*", "classes.dt-utilities-margin-*", "variables.--dt-colors-*"]);
    expect(Object.keys(map).filter((k) => !k.includes("*") && /-\$\{|-$/.test(k))).toEqual([]);
    // the recipe class is the part's class in 0.2, read from the written theme; the layout container is the structure's class
    expect(map["dt-components-buttons-primary"]).toBe("dt-buttons-primary");
    expect(map["dt-components-buttons-secondary"]).toBe("dt-buttons-secondary");
    // the instance has its own folder: every line that names the styled module names that one
    const media = items.find((i) => i.path === "theme.media")!;
    expect(media.fix).toContain('from "@refract-theme/sc/styled"');
    expect(items.filter((i) => JSON.stringify(i).includes("@refract-theme/styled"))).toEqual([]);
    expect(map["dt-layout-container"]).toBe("dt-container");
    // a subsystem recipe's class is the mixin's class (utilities.mixins)
    expect(map["dt-colors-solid-brand"]).toBe("dt-colors-solid-brand");
    // the utility classes: the written config's prefix, then the name, like the report's own utility item
    expect(map["dt-utilities-padding-md"]).toBe("dt-p-md");
    expect(map["dt-utilities-md-padding-sm"]).toBe("dt-md:p-sm");
    expect(map["dt-utilities-hover-margin-sm"]).toBe("dt-hover:m-sm");
    expect(read(dir, "migrate-report.md")).toContain("(dt-p-md for dt-utilities-padding-md)");
    // the literal getClass call names the component as the theme does (dropdown-menu)
    const call = items.find((i) => i.path === "calls.get-class" && i.snippet!.includes('"dropdownMenu"'))!;
    expect(call.what).toContain("@refract-theme/components/dropdown-menu");
    // the variables come from the theme's own manifest
    expect(classesOf(dir).variables["--dt-colors-brand"]).toBe("--dt-color-brand");
  });

  it("a run without --scan: a stale migrate-classes.json is listed, and --force removes it; the wrote line names the file; .refract-build.json has a rename item", () => {
    const dir = app();
    const first = migrateApp(dir, "theme.config.ts", ...SCANS);
    expect(first.status, first.stderr).toBeLessThanOrEqual(1);
    expect(first.stderr + first.stdout).toContain("migrate-classes.json");
    const stamp = itemsOf(first.stdout).find((i) => i.kind === "rename" && i.path === "config.out.stamp")!;
    expect(stamp.what).toContain(".refract-build.json");
    expect(stamp.what).toContain("refract build --check");
    // no --scan: the content globs of the config are empty here, so nothing is scanned; the old map is not this run's
    const second = migrateApp(dir, "theme.config.ts", "--force");
    expect(second.status, second.stderr).toBeLessThanOrEqual(1);
    expect(existsSync(join(dir, "migrate-classes.json"))).toBe(false);
  });

  it("the rename rows print targets relative to the project, not to --out", () => {
    const dir = app();
    const out = tmp();
    const r = spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "theme.config.ts", "--json", "--out", join(out, "theme.json")], { cwd: dir, encoding: "utf8" });
    const files = itemsOf(r.stdout).filter((i) => i.path.endsWith(".files")).flatMap((i) => i.entries);
    expect(files.length).toBeGreaterThan(0);
    for (const e of files) expect(e, e).not.toMatch(/\.\.\//);
    expect(files.some((e) => e.startsWith("generated/css/styles.css → "))).toBe(true);
  });
});

describe("6. the rename rows are checked against what a real 0.1 build wrote (round 2)", () => {
  const golden = JSON.parse(read(HERE, "fixtures/0.1-written.json")) as { cases: Record<string, { use: string; emit?: unknown; options?: Record<string, unknown>; flags?: { preview?: boolean; guide?: boolean }; files: string[] }> };
  const OLD = { components: { recipes: { buttons: { primary: {}, secondary: {} }, dropdownMenu: { item: {} } } } };
  const pieces = (was: string): string[] => was.split(/,\s*|\s+and\s+|\s*\(/).map((x) => x.trim()).filter((x) => /^[\w.-]+\.\w+$/.test(x));
  for (const [name, c] of Object.entries(golden.cases)) {
    it(`${name}: every named file was written, and every file written is a file 0.1's scan knows`, () => {
      const moves = fileMoves(c.use, c.emit, c.options ?? {}, false, c.flags ?? {});
      const named = moves.flatMap((m) => pieces(m.was));
      for (const f of named) expect(c.files, `${f} is named but 0.1 did not write it`).toContain(f);
      const is = wroteName(c.use, c.emit, c.options ?? {}, c.flags ?? {}, oldFileNames([{ use: c.use, emit: c.emit }], OLD));
      for (const f of c.files) expect(is(f), `${f} was written by 0.1 and is not known as such`).toBe(true);
      // an app file next to them is not
      expect(is("own-extra.css")).toBe(false);
      expect(is("App.tsx")).toBe(false);
    });
  }
});

describe("4. every fixture: the unmigrated items it keeps, and why", () => {
  /**
   * What each 0.1 fixture keeps as `unmigrated`, by the 0.2 path. Every other fixture keeps none.
   *  - effects.*, globals: the passes for the effects and globals subsystems are a later release's (`carry` copies the key and lists it: "no rewrite yet"), so a theme that uses them keeps those lines;
   *  - classes, theme, shortNames: the `-0.1.json` snapshots of 0.1's own output (the class map, the theme object and the naming hook) are expected-output data, not themes: they are no 0.1 raw theme, and migrate says so key by key;
   *  - components.buttons: axes-rules.json is the rule table of the axis map, whose recipes name subsystem recipes the file does not define;
   *  - extends: a parent that is a raw object, or a 0.1 build config, which `extends` cannot name (config fixtures).
   */
  const KEPT: Record<string, string[]> = {
    "axes-rules.json": ["components.buttons"],
    "reactSc.json": ["effects.shadow.variants", "globals"],
    "references.json": ["effects.gradient.variants", "effects.shadow.variants"],
    "utilities-0.1.json": ["classes", "theme"],
    "utilities-rules-0.1.json": ["classes", "shortNames", "theme"],
    "config/other-adapter.config.ts": ["extends"],
    "config/scope-config-parent.config.ts": ["extends"],
    "config/scope-object-parent.config.ts": ["extends"],
  };
  /** Snapshots and case lists of the tests (0.1's own printed output, rule tables): data a test reads, not inputs of migrate. */
  const DATA = ["children-0.1.json", "children-cases.json", "components.axes.json", "golden-0.1.json", "layout-0.1.json", "layout-keys.json", "utilities-golden-rules-0.1.json", "utilities-cases-0.1.json", "media-0.1.json", "winners-0.1.json", "winners-cases.json"];
  const THEMES = readdirSync(FIX).filter((f) => /\.(json|cjs)$/.test(f) && !DATA.includes(f));
  const CONFIGS = readdirSync(join(FIX, "config")).filter((f) => f.endsWith(".config.ts") && f !== "media-unit.config.ts");

  const kept = (stdout: string): string[] => itemsOf(stdout).filter((i) => i.kind === "unmigrated").map((i) => i.path);
  for (const f of THEMES) {
    it(`${f}: ${KEPT[f] === undefined ? "no unmigrated item" : `keeps ${KEPT[f]!.join(", ")}`}`, async () => {
      const r = await run(join(FIX, f), tmp());
      expect(r.code, r.stderr + r.stdout).toBeLessThanOrEqual(1);
      expect([...new Set(kept(r.stdout))].sort()).toEqual((KEPT[f] ?? []).slice().sort());
    });
  }
  for (const f of CONFIGS) {
    it(`config/${f}: ${KEPT[`config/${f}`] === undefined ? "no unmigrated item" : `keeps ${KEPT[`config/${f}`]!.join(", ")}`}`, () => {
      const dir = project(f, f.startsWith("scope-") || f === "parent-file.config.ts" || f === "css-json.config.ts" ? { "node_modules/@acme/base/package.json": JSON.stringify({ name: "@acme/base", main: "theme.json" }), "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }), "scope-a.config.ts": read(FIX, "config/scope-a.config.ts"), "base.json": "{}" } : {});
      const r = bin(dir, f);
      expect(r.status, r.stderr + r.stdout).toBeLessThanOrEqual(1);
      expect([...new Set(kept(r.stdout))].sort()).toEqual((KEPT[`config/${f}`] ?? []).slice().sort());
    });
  }
  // the inputs that need files of their own (a base theme they extend, media.json): copied into a project with them
  const BASE = `export default { format: 2, colors: { brand: { ladder: "#6d28d9" }, ink: "#111111" } };\n`;
  const CHILDREN = readdirSync(join(FIX, "children")).filter((f) => /^child-.*\.ts$/.test(f));
  /** The file a child imports as its parent, where it is not base.ts: the migrated parent, or a 0.1 theme. */
  const COMPANION: Record<string, Record<string, string>> = {
    "child-null.ts": { "parent.ts": `export default ${JSON.stringify(migrate(JSON.parse(read(FIX, "children/parent.0.1.json")) as never, { axes: JSON.parse(read(FIX, "children/parent.axes.json")) as never }).raw)};\n` },
    "child-v1.ts": { "old.ts": `export default { colors: { ink: "#111111" } };\n` },
  };
  const CHILD_KEPT: Record<string, string[]> = {};
  for (const f of CHILDREN) {
    it(`children/${f}: ${CHILD_KEPT[f] === undefined ? "no unmigrated item" : `keeps ${CHILD_KEPT[f]!.join(", ")}`}`, () => {
      const dir = tmp();
      writeFileSync(join(dir, f), read(FIX, "children", f));
      writeFileSync(join(dir, "base.ts"), BASE);
      for (const [name, text] of Object.entries(COMPANION[f] ?? {})) writeFileSync(join(dir, name), text);
      writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
      mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
      symlinkSync(join(PACKAGES, "refract"), join(dir, "node_modules", "@theme-registry", "refract"), "dir");
      const r = bin(dir, f);
      expect(r.status, r.stderr + r.stdout).toBeLessThanOrEqual(1);
      expect([...new Set(kept(r.stdout))].sort()).toEqual((CHILD_KEPT[f] ?? []).slice().sort());
    });
  }
  it("media-unit.config.ts (with its media.json): no unmigrated item", () => {
    const dir = project("media-unit.config.ts", { "media.json": read(FIX, "media.json") });
    const r = bin(dir, "media-unit.config.ts");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(kept(r.stdout)).toEqual([]);
  });
  it("the data files are the only fixtures left out of the sweep, and each exists", () => {
    expect(DATA.every((f) => existsSync(join(FIX, f)))).toBe(true);
    expect(THEMES.length + DATA.length).toBe(readdirSync(FIX).filter((f) => /\.(json|cjs)$/.test(f)).length);
  });
});
