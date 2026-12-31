// Step 218 (M1.T7.S10 part a, S15's config rows): `refract migrate` of a 0.1 build config writes `refract.config.ts` beside the theme. The 0.1 config files are loaded by the built bin (Node's own
// loader, as the module hook needs), the written config is read by core's own loader through `refract build`, and what core's tables say (`LEGACY_OPTIONS`, `NOT_YET_ADAPTERS`) is read from core.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { LEGACY_OPTIONS, NOT_YET_ADAPTERS, NOT_YET_BAKED, legacyOption, whenOf } from "@refractkit/core/config";
import { themeOf } from "../src/index.ts";
import type { ReportItem } from "../src/index.ts";

const HERE = `${__dirname}/`;
const PKG = join(HERE, "..");
const PACKAGES = join(PKG, "..");
const CONFIGS = join(HERE, "fixtures/0.1/config");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** A project folder holding the named 0.1 config fixture (a path under fixtures/0.1/config), a package.json and the extra files; core and the adapters are linked in so core's own `build` runs in it. `inside` makes the project a folder of its own under a parent the test can see. */
function project(config: string, extra: Record<string, string> = {}, pkg: unknown = { name: "acme-web" }, inside = ""): string {
  const base = mkdtempSync(join(tmpdir(), "refract-migrate-config-"));
  made.push(base);
  const dir = join(base, inside);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, basename(config)), readFileSync(join(CONFIGS, config), "utf8"));
  writeFileSync(join(dir, "package.json"), JSON.stringify(pkg));
  for (const [name, text] of Object.entries(extra)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  for (const name of ["refract", "refract-css", "refract-json"]) symlinkSync(join(PACKAGES, name), join(dir, "node_modules", "@theme-registry", name), "dir");
  // the 0.2 packages, which core loads the written config's adapters from
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  for (const [name, folder] of [["core", "refract"], ["css", "refract-css"], ["json", "refract-json"], ["scss", "refract-scss"], ["styled-components", "refract-styled-components"]] as const) symlinkSync(join(PACKAGES, folder), join(dir, "node_modules", "@refractkit", name), "dir");
  return dir;
}
const BASE = { "node_modules/@acme/base/package.json": JSON.stringify({ name: "@acme/base", main: "theme.json" }), "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }) };
const migrate = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.cjs"), "migrate", "--json", ...args], { cwd, encoding: "utf8" });
const buildIn = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PACKAGES, "refract/dist/cli/bin.cjs"), "build", ...args], { cwd, encoding: "utf8" });
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const itemsOf = (stdout: string): ReportItem[] => (JSON.parse(stdout) as { result: { items: ReportItem[] } }).result.items;
const ok = (r: { status: number | null; stderr: string; stdout: string }, code = 0): void => expect(r.status, r.stderr + r.stdout).toBe(code);

describe("1. a css target, a json target and a parent", () => {
  it("writes refract.config.ts with the prefix, a top-level out and two instances under it, extends in the theme, lists the emit row, and core builds it where the files are said to land", () => {
    const dir = project("css-json.config.ts", BASE);
    const r = migrate(dir, "css-json.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('prefix: "acme",');
    expect(config).toContain('out: "./dist",');
    expect(config).toContain('themes: ["./theme.json"],');
    expect(config).toContain('{ use: "css", out: "./css", banner: "/*! Acme theme */", minify: true },');
    expect(config).toContain('{ use: "json", out: "./json", modes: true },');
    expect(config).toContain('import type { RefractConfig } from "@refractkit/core/config";');
    const theme = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
    expect(Object.keys(theme).slice(0, 2)).toEqual(["format", "extends"]);
    expect(theme["extends"]).toBe("@acme/base");
    const items = itemsOf(r.stdout);
    expect(items.find((i) => i.what.includes("emit"))).toMatchObject({ kind: "adapter", path: "config.adapters[0]", fix: legacyOption("target", "emit")!.now });
    expect(items.map((i) => i.path)).not.toContain("(config)");
    expect((JSON.parse(r.stdout) as { result: { config: string } }).result.config).toBe("refract.config.ts");
    // core's own loader reads the written config, and the files land where 0.1 wrote them
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/css/theme.css"))).toBe(true);
    expect(existsSync(join(dir, "dist/json/theme.json"))).toBe(true);
    expect(existsSync(join(dir, "refract"))).toBe(false);
    const report = read(dir, "migrate-report.md");
    expect(report).toContain("## Next steps");
    expect(report).toContain("delete css-json.config.ts");
    expect(report).toContain("@theme-registry/refract-css, @theme-registry/refract-json");
    expect(report).toContain("css prints into ./dist/css");
  });

  it("the documented shape (theme.config.ts importing ./theme.raw without an extension) loads; one instance with only `use` is a string, and the file lands in the outDir", () => {
    const dir = project("documented/theme.config.ts", { "theme.raw.ts": readFileSync(join(CONFIGS, "documented/theme.raw.ts"), "utf8") });
    const r = migrate(dir, "theme.config.ts");
    ok(r);
    expect(JSON.parse(read(dir, "theme.json"))).toEqual({ format: 2, colors: { brand: "#4c6ef5" } });
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('out: "./dist",');
    expect(config).toContain('adapters: [\n    "css",\n  ],');
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/theme.css"))).toBe(true);
  });

  it("an existing refract.config.ts needs --force, like the output; a plain raw theme writes no config", () => {
    const dir = project("css-json.config.ts", BASE);
    ok(migrate(dir, "css-json.config.ts"));
    ok(migrate(dir, "css-json.config.ts"), 2);
    const plain = project("css-json.config.ts", { "plain.json": JSON.stringify({ colors: { brand: "#4c6ef5" } }) });
    const r = migrate(plain, "plain.json");
    ok(r);
    expect(() => read(plain, "refract.config.ts")).toThrow();
    expect((JSON.parse(r.stdout) as { result: Record<string, unknown> }).result["config"]).toBeUndefined();
    // --force replaces it; a JS or JSON config beside it is refused (two configs in a folder are an error in core)
    writeFileSync(join(dir, "refract.config.ts"), "// mine\n");
    ok(migrate(dir, "css-json.config.ts", "--force"));
    expect(read(dir, "refract.config.ts")).toContain("Written by refract migrate");
    writeFileSync(join(dir, "refract.config.json"), "{}");
    ok(migrate(dir, "css-json.config.ts", "--force"), 2);
  });
});

describe("2. adapters 0.2 does not build yet, and scss and styled-components, which it does", () => {
  const textOf = (use: string, baked = false): string => {
    const row = baked ? NOT_YET_BAKED : NOT_YET_ADAPTERS[use]!;
    return `${row.feature} is not supported yet (arrives in ${whenOf(row)})`;
  };

  it("writes each one commented out with the text of core's table, one adapter item each, the scss and styled-components instances live (core's row is for a package that is not installed), and core builds the config with exit 0", () => {
    const dir = project("not-yet.config.ts");
    const r = migrate(dir, "not-yet.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('    "scss",\n');
    expect(config).not.toContain("the scss adapter is not supported");
    expect(config).toContain('    { use: "styled-components", name: "sc", out: "./sc", js: false },');
    expect(config).toContain(`// ${textOf("css", true)}: it is written commented out until then\n    // { use: "css", name: "email", out: "./email", values: "baked" },`);
    expect(config.match(/^ {4}[{"]/gm)).toHaveLength(2);
    const adapters = itemsOf(r.stdout).filter((i) => i.kind === "adapter" && i.what.includes("written commented out"));
    expect(adapters.map((i) => i.path)).toEqual(["config.adapters[2]"]);
    expect(adapters.map((i) => i.what)).toEqual([expect.stringContaining(textOf("css", true))]);
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/scss/_theme.scss"))).toBe(true);
    expect(existsSync(join(dir, "dist/sc/styled/index.ts"))).toBe(true);
  });

  it("two styled-components targets are live beside an inline css target written commented out, and js: false is written unless 0.1 said language: js", () => {
    const dir = project("three.config.ts");
    const r = migrate(dir, "three.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config.match(/is not supported yet/g)).toHaveLength(1);
    expect(config).toContain('    { use: "styled-components", out: "./sc-a", js: false },');
    expect(config).toContain('    { use: "styled-components", name: "sc-b", out: "./sc-b" },');
    expect(config).toContain('// { use: "css", out: "./email", values: "baked" },');
    expect(itemsOf(r.stdout).filter((i) => i.what.includes("written commented out"))).toHaveLength(1);
    expect(itemsOf(r.stdout).some((i) => i.fix.includes("js: false"))).toBe(false);
  });

  it("an adapter migrate does not know is written commented out with an adapter item, and an object parent is unmigrated", () => {
    const dir = project("other-adapter.config.ts");
    const r = migrate(dir, "other-adapter.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('"css",');
    expect(config).toContain('// { use: "acme-printer", name: "own" },');
    const items = itemsOf(r.stdout);
    expect(items.some((i) => i.kind === "adapter" && i.what.includes("acme-printer"))).toBe(true);
    expect(items).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "extends", fix: expect.stringContaining("export the parent theme from a file") }));
  });
});

describe("3. every 0.1 option is rewritten or listed with core's table", () => {
  // The keys are copied by hand from 0.1's types (library/packages/ is the 0.1 source): `ThemeConfig` and `EmitTarget` in refract/src/build/config.ts, `CssAdapterOptions` in refract-css/src/index.ts,
  // `ScssAdapterOptions` in refract-scss/src/types.ts, `StyledComponentsAdapterOptions` in refract-styled-components/src/index.ts, `JsonAdapterOptions` in refract-json/src/types.ts.
  const THEME_CONFIG = ["raw", "parent", "scope", "targets", "media", "units", "baseFontSize", "shadesFollowModes", "types"];
  const EMIT_TARGET = ["adapter", "outDir", "helpers", "name", "emit", "guide", "preview", "banner", "content", "keep", "trimComponents"];
  const CSS = ["prefix", "classPrefix", "inline", "colorFormat", "naming", "layer", "reducedMotion", "forcedColors", "shareVariantBase", "minify", "colorScheme", "modePrefix"];
  const SCSS = ["prefix", "inline", "indent", "layer", "forcedColors", "shareVariantBase", "colorScheme", "modePrefix", "naming"];
  const SC = ["language", "scheme", "helpers", "prefix", "classPrefix", "naming", "modePrefix", "forcedColors"];
  const JSON_ = ["refs", "indent"];

  it("core's table has a row for each key", () => {
    for (const k of THEME_CONFIG) expect(legacyOption("config", k), `config ${k}`).toBeDefined();
    for (const k of EMIT_TARGET) expect(legacyOption("target", k), `target ${k}`).toBeDefined();
    for (const k of new Set([...CSS, ...SCSS, ...SC, ...JSON_])) expect(legacyOption("adapter", k) ?? legacyOption("target", k), `adapter ${k}`).toBeDefined();
    expect(LEGACY_OPTIONS.length).toBeGreaterThan(30);
  });

  it("each key is rewritten, or the item for that key and that target carries the row's own text", () => {
    const dir = project("every-key.config.ts", { "base.json": JSON.stringify({ format: 2, colors: { ink: "#111111", brand: "#4c6ef5" } }) }, { name: "acme-web", version: "1.0.0", license: "MIT" });
    const r = migrate(dir, "every-key.config.ts");
    ok(r);
    const items = itemsOf(r.stdout);
    const theme = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
    const config = read(dir, "refract.config.ts");
    const rowOf = (place: "config" | "target" | "adapter", key: string) => (place === "adapter" ? (legacyOption("adapter", key) ?? legacyOption("target", key)) : legacyOption(place, key))!;
    const at = (k: number): string => `config.adapters[${k}]`;
    /** the row's text is the entry of that target's `done` item for that key */
    const done = (k: number, place: "target" | "adapter", key: string): boolean => items.some((i) => i.kind === "done" && i.path === at(k) && i.entries.includes(`${key}: ${rowOf(place, key).now}`));
    /** the row's text is the fix of an item of that target that names that key */
    const decision = (k: number, place: "target" | "adapter", key: string): boolean => items.some((i) => i.path === at(k) && i.kind === "adapter" && i.fix === rowOf(place, key).now && i.what.includes(` ${key} `));
    const configDone = (key: string): boolean => items.some((i) => i.kind === "done" && i.path === "config" && i.entries.includes(`${key}: ${rowOf("config", key).now}`));
    // ThemeConfig
    expect(theme["extends"]).toBe("./base.json"); // parent
    expect(read(dir, "migrate-report.md")).toContain("shades follow modes: yes (config)"); // shadesFollowModes
    expect(items.some((i) => i.path === "scope")).toBe(false); // scope is placed in the themes list (step 219)
    expect(config).toContain('{ name: "brand-x", theme: "./theme.json", route: "mode", selector: ".brand-x" },');
    // units is one line per role since 220b (default and typography.fontSize reach no token of this theme), not one decision for the option
    expect(items.some((i) => i.kind === "config" && i.path === "units")).toBe(false);
    expect(items.find((i) => i.kind === "done" && i.path === "config")!.entries).toEqual(expect.arrayContaining(["units.default: rem reaches no token of this theme, so nothing is written", "units.typography.fontSize: rem reaches no token of this theme, so nothing is written"]));
    expect(items.some((i) => i.kind === "config" && i.path === "queryUnit" && i.fix === rowOf("config", "media").now)).toBe(true); // media.baseFontSize 20
    expect(configDone("types")).toBe(true);
    // target 0, css
    expect(config).toContain('{ use: "css", out: "./css", files: "components", banner: "/*! acme-web 1.0.0 | MIT */", forcedColors: true, minify: true },'); // outDir, emit, banner, forcedColors, minify
    for (const k of ["helpers", "guide", "preview", "trimComponents"]) expect(done(0, "target", k), `target ${k}`).toBe(true);
    expect(decision(0, "target", "content")).toBe(true);
    for (const k of ["classPrefix", "layer", "shareVariantBase", "modePrefix"]) expect(done(0, "adapter", k), `css ${k}`).toBe(true);
    // naming is not done: the class names the report tells are 0.1's defaults, one decision item names every target that set it (222b)
    const naming = items.find((i) => i.kind === "adapter" && i.path === "config.adapters" && i.what.includes("names its classes with naming") || (i.kind === "adapter" && i.path === "config.adapters" && i.what.includes("name its classes with naming")))!;
    expect(naming).toBeDefined();
    expect(naming.entries.length).toBeGreaterThanOrEqual(2);
    expect(items.some((i) => i.kind === "done" && i.entries.some((e) => e.startsWith("naming:")))).toBe(false);
    // colorScheme and scheme are the theme mode's binding since step 221 (the mixed targets here are one `adapter` item on modes.theme; the theme has no theme mode, so nothing is bound)
    expect(items.find((i) => i.kind === "adapter" && i.path === "modes.theme")!.entries).toEqual([expect.stringContaining('target 2 (sc, styled-components): scheme "attribute"'), expect.stringContaining('target 0 (css): colorScheme "light-dark"')]);
    expect(items.some((i) => i.path === at(0) && i.entries.some((e) => e.startsWith("colorFormat: 0.1 printed colours as hex")))).toBe(true);
    expect(theme["globals"]).toEqual({ reducedMotion: true }); // reducedMotion
    // keep: a glob is no class name 0.2 reads, so it is listed (a dropped item) and not written (222b)
    expect(theme["utilities"]).toBeUndefined();
    expect(items.some((i) => i.kind === "dropped" && i.path === "utilities.keep" && i.entries.some((e) => e.includes("acme-*")))).toBe(true);
    // target 1, scss
    for (const k of ["indent", "layer", "shareVariantBase", "modePrefix"]) expect(done(1, "adapter", k), `scss ${k}`).toBe(true);
    expect(items.some((i) => i.kind === "done" && i.path === at(1) && i.entries.some((e) => e.startsWith('colorScheme: "blocks"')))).toBe(true);
    // target 2, styled-components
    for (const k of ["helpers", "classPrefix", "modePrefix"]) expect(done(2, k === "helpers" ? "target" : "adapter", k), `sc ${k}`).toBe(true);
    expect(config).toContain('    { use: "styled-components", name: "sc", out: "./sc", forcedColors: true },'); // language: "js" writes no js: false
    // target 3, json
    for (const k of ["refs", "indent"]) expect(done(3, "adapter", k), `json ${k}`).toBe(true);
    expect(config).toContain('{ use: "json", out: "./json", modes: true },');
    expect(config).toContain('prefix: "acme",'); // the prefix of every target
    // a scoped child may not write queryUnit or rootSize in 0.2 (ADR 0003 decision 7): they are not written into it, and the report lists the decision; the project builds
    expect(theme["queryUnit"]).toBeUndefined();
    expect(theme["rootSize"]).toBeUndefined();
    expect(items.find((i) => i.kind === "config" && i.path === "queryUnit" && i.entries.includes('queryUnit: "em"'))?.what).toContain("are not written".slice(0, 0) + "not written into the child");
    expect(items.find((i) => i.kind === "config" && i.path === "rootSize")?.entries).toEqual(["rootSize: 18"]);
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/css/theme.css"))).toBe(true);
  });

  it("round 2 F1: a scope whose raw theme writes breakpoints migrates without them, lists them as a decision, and the project builds", () => {
    const dir = project("scope-attr.config.ts", { "node_modules/@acme/base/package.json": JSON.stringify({ name: "@acme/base", main: "theme.json" }), "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, breakpoints: { md: 768 }, colors: { ink: "#111111" } }) });
    writeFileSync(join(dir, "scope-attr.config.ts"), `import { defineConfig } from "@theme-registry/refract/build";\nimport { createCssAdapter } from "@theme-registry/refract-css";\nexport default defineConfig({ parent: "@acme/base", scope: ".promo", baseFontSize: 18, media: { unit: "em" }, raw: { breakpoints: { md: 800 }, colors: { ink: "#2255aa" } }, targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }] });\n`);
    const r = migrate(dir, "scope-attr.config.ts");
    ok(r);
    const items = itemsOf(r.stdout);
    expect(JSON.parse(read(dir, "theme.json"))["breakpoints"]).toBeUndefined();
    for (const k of ["breakpoints", "queryUnit", "rootSize"]) expect(items.some((i) => i.kind === "config" && i.path === k), k).toBe(true);
    expect(items.find((i) => i.path === "breakpoints")?.entries).toEqual(['breakpoints: {"md":800}']);
    ok(buildIn(dir));
  });

  it("targets that disagree on a prefix: each css instance carries its own, listed; a banner: true is the text of the package.json nearest the outDir", () => {
    const dir = project("prefixes.config.ts", { "dist/package.json": JSON.stringify({ name: "inner", version: "9.9.9" }) }, { name: "acme-web", version: "2.0.1", license: "MIT" });
    const r = migrate(dir, "prefixes.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).not.toMatch(/^ {2}prefix:/m);
    expect(config).toContain('{ use: "css", name: "a", out: "./a", banner: "/*! inner 9.9.9 */", prefix: "one" },');
    expect(config).toContain('{ use: "css", name: "b", out: "./b", prefix: "two" },');
    const items = itemsOf(r.stdout);
    expect(items.find((i) => i.path === "config.prefix")?.entries).toEqual([expect.stringContaining('target 0 (css): "one"'), expect.stringContaining('target 1 (css): "two"')]);
    expect(items.some((i) => i.kind === "done" && i.entries.some((e) => e.includes("frozen at this version") && e.includes("write banner by hand")))).toBe(true);
  });
});

describe("4. where the files land", () => {
  it("two css targets with no name: the second is named from its outDir, and the config builds", () => {
    const dir = project("two-css.config.ts");
    const r = migrate(dir, "two-css.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('{ use: "css", out: "./web" },');
    expect(config).toContain('{ use: "css", name: "min", out: "./min", minify: true },');
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/web/theme.css"))).toBe(true);
    expect(existsSync(join(dir, "dist/min/theme.css"))).toBe(true);
  });

  it("an outDir outside the config's folder is written as the top-level out, and the build writes there", () => {
    const dir = project("outside.config.ts", {}, { name: "acme-web" }, "proj");
    const r = migrate(dir, "outside.config.ts");
    ok(r);
    expect(read(dir, "refract.config.ts")).toContain('out: "../app/public/theme",');
    const b = buildIn(dir);
    ok(b);
    expect(existsSync(join(dir, "..", "app/public/theme/theme.css"))).toBe(true);
  });

  it("outDir . is the config's own folder: said as it is, and the files go under ./refract", () => {
    const dir = project("dot.config.ts");
    const r = migrate(dir, "dot.config.ts");
    ok(r);
    const item = itemsOf(r.stdout).find((i) => i.path === "config.out");
    expect(item?.what).toContain("0.1 wrote into the config's own folder");
    expect(item?.fix).toContain("./refract");
    ok(buildIn(dir));
    expect(existsSync(join(dir, "refract/theme.css"))).toBe(true);
  });
});

describe("5. the parent, and the rewrites of smaller keys", () => {
  it("a parent that is a 0.1 theme file stays as extends and is listed to migrate first; emit { type: components } is files: components", () => {
    const dir = project("parent-file.config.ts", { "parent.raw.ts": "export const raw = { colors: { ink: \"#111111\" } };\n", "pkg/package.json": JSON.stringify({ name: "inner", version: "3.1.0" }) });
    const r = migrate(dir, "parent-file.config.ts");
    expect(r.status, r.stderr + r.stdout).toBeLessThanOrEqual(1);
    expect((JSON.parse(read(dir, "theme.json")) as { extends: string }).extends).toBe("./parent.raw.ts");
    expect(itemsOf(r.stdout)).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "extends", fix: "migrate the parent first (refract migrate ./parent.raw.ts), and point extends at its output" }));
    expect(read(dir, "refract.config.ts")).toContain('files: "components", banner: "/*! inner 3.1.0 */"');
  });

  it("reducedMotion is the boolean in the theme, never a string", () => {
    const dir = project("every-key.config.ts", { "base.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }) }, { name: "acme-web", version: "1.0.0" });
    ok(migrate(dir, "every-key.config.ts"));
    expect((JSON.parse(read(dir, "theme.json")) as { globals: { reducedMotion: unknown } }).globals.reducedMotion).toBe(true);
  });
});

describe("6. the changed defaults, the prefix and the report", () => {
  it("a css target with no layer or colorFormat gets one item for what 0.2 does now; a target with no prefix printed 0.1's dt", () => {
    const dir = project("no-prefix.config.ts");
    const r = migrate(dir, "no-prefix.config.ts");
    ok(r);
    expect(read(dir, "refract.config.ts")).toContain('  prefix: "dt",');
    const items = itemsOf(r.stdout);
    expect(items.some((i) => i.path === "config.prefix")).toBe(false);
    const changed = items.find((i) => i.path === "config.adapters[0]" && i.kind === "adapter");
    expect(changed?.entries.some((e) => e.startsWith("layer: 0.1 printed this target's CSS with no @layer"))).toBe(true);
    expect(changed?.entries.some((e) => e.startsWith("colorFormat: 0.1 printed colours as rgb"))).toBe(true);
  });

  it("the report has a Done section of plain lines, counted in the summary, and Next steps; config keys are `config` items", () => {
    const dir = project("every-key.config.ts", { "base.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }) }, { name: "acme-web", version: "1.0.0" });
    ok(migrate(dir, "every-key.config.ts"));
    const report = read(dir, "migrate-report.md");
    expect(report).toMatch(/\d+ decisions to make · .* · \d+ done ·/);
    // the Done section runs to the next heading (the styled-components target's `theme.media` call-site item, step 221, is a section after it)
    const from = report.indexOf("## Done, nothing to do");
    const done = report.slice(from, report.indexOf("\n## ", from + 3));
    expect(done).toContain("- target 0 (css)");
    expect(done).not.toContain("- [ ]");
    expect(report.indexOf("## Done, nothing to do")).toBeGreaterThan(report.indexOf("## Decisions to make"));
    expect(report).toContain("  - units.default: rem reaches no token of this theme, so nothing is written");
    expect(report).not.toContain("- [ ] config: units");
    // the last section is the What was converted table (step 223b): the last line of Next steps is the one before it
    expect(report.split("## What was converted")[0]!.trimEnd().split("\n").slice(-1)[0]).toContain("prints into");
  });
});

describe("7. the CLI's own flags", () => {
  it("lists a refract build script that uses --target, --out, --content or --config theme.config.*, naming what replaces it, and never edits package.json", () => {
    const pkg = {
      name: "acme-web",
      scripts: {
        "build:theme": "refract build --target css",
        out: "pnpm refract build --out=dist --content src/**",
        plain: "refract build",
        other: "vite build --target es2020",
        both: "refract build && vite build --target es2020",
        npx: "npx @theme-registry/refract build --target css",
        cfg: "pnpm exec refract build --config theme.config.ts",
        check: "refract check --out x",
      },
    };
    const dir = project("css-json.config.ts", BASE, pkg);
    const before = read(dir, "package.json");
    const r = migrate(dir, "css-json.config.ts");
    ok(r);
    const calls = itemsOf(r.stdout).filter((i) => i.kind === "call-site");
    expect(calls.map((i) => i.path).sort()).toEqual(["scripts.build:theme", "scripts.cfg", "scripts.npx", "scripts.out", "scripts.out"]);
    expect(calls.find((i) => i.path === "scripts.build:theme")!.fix).toBe(legacyOption("cli", "--target")!.now);
    expect(calls.find((i) => i.path === "scripts.build:theme")!.fix).toContain("--only");
    expect(calls.find((i) => i.path === "scripts.cfg")!.fix).toBe(legacyOption("file", "theme.config.ts")!.now);
    expect(read(dir, "package.json")).toBe(before);
  });
});

describe("the loader keeps the whole config", () => {
  it("themeOf returns every key of the config but raw, as data", () => {
    expect(themeOf({ default: { raw: { colors: {} }, targets: [], media: { unit: "em" }, parent: "@a/b" } })).toEqual({ data: { colors: {} }, config: { targets: [], media: { unit: "em" }, parent: "@a/b" } });
  });
});

describe("6. scopes and child configs (steps 219, review Q1244-Q1248)", () => {
  const themesOf = (config: string): string => /themes: \[([\s\S]*?)\n {2}\],/.exec(config)?.[1] ?? "";
  const BASE_BRANDS = { "node_modules/@acme/base/package.json": JSON.stringify({ name: "@acme/base", main: "theme.json" }), "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" }, brands: { ocean: { colors: { ink: "#0000aa" } } } }) };
  const BASE_RULES = { ...BASE, "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" }, components: { button: { css: { display: "block" } } } }) };
  /** a project from config text (a fixture is a file; these vary one scope) */
  const inline = (scope: string, extra: Record<string, string> = BASE): { dir: string; r: ReturnType<typeof migrate> } => {
    const text = `import { defineConfig } from "@theme-registry/refract/build";\nimport { createCssAdapter } from "@theme-registry/refract-css";\nexport default defineConfig({ parent: "@acme/base", scope: ${scope}, raw: { colors: { ink: "#2255aa" } }, targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }] });\n`;
    const dir = project("scope-attr.config.ts", extra);
    writeFileSync(join(dir, "scope-attr.config.ts"), text);
    return { dir, r: migrate(dir, "scope-attr.config.ts") };
  };
  const decisions = (report: string): string => /(\d+) decisions to make/.exec(report)?.[1] ?? "?";

  it("1. an attribute-selector scope on a package parent: the entry names the package, the child is a brand-mode child, the build runs, and a token-only child ends with no decision", () => {
    const dir = project("scope-attr.config.ts", BASE);
    const r = migrate(dir, "scope-attr.config.ts");
    ok(r);
    const theme = JSON.parse(read(dir, "theme.json")) as Record<string, unknown>;
    expect(theme["extends"]).toBe("@acme/base");
    expect(theme["colors"]).toEqual({ ink: "#2255aa" });
    expect(themesOf(read(dir, "refract.config.ts"))).toBe(`\n    { name: "base", theme: "@acme/base" },\n    { name: "blue", theme: "./theme.json", route: "mode" },`); // the 0.1 selector is the default brand attribute: no selector is written
    const items = itemsOf(r.stdout);
    expect(items.some((i) => i.path === "scope")).toBe(false);
    expect(items.find((i) => i.kind === "done" && i.path === "config.themes[1]")?.entries[0]).toContain('brands: { blue: { … } }');
    const report = read(dir, "migrate-report.md");
    expect(decisions(report)).toBe("0");
    expect(report).toContain("now holds the whole build (the parent with the brand folded in)");
    expect(report).toContain("## Next steps");
    const built = buildIn(dir, "--json");
    ok(built);
    expect((JSON.parse(built.stdout) as { messages: { code: string }[] }).messages.map((m) => m.code)).not.toContain("css.brand-selector");
    const css = read(dir, "dist/theme.css");
    expect(css.match(/data-df-brand="blue"/g)).toHaveLength(1); // the brand block once, holding the child's value
    expect(css).toMatch(/data-df-brand="blue"\][^}]*--df-color-ink: oklch/);
  });

  it("2. the selectors 0.1 took: one class or attribute is a mode child; a compound one is an island with a rename item and a name that never comes from :not(); one 0.1 would not build is listed", () => {
    const modes: [string, string][] = [["'[data-theme=dark]'", "dark"], ["'.brand'", "brand"]];
    for (const [sel, name] of modes) {
      const { dir, r } = inline(sel);
      ok(r);
      expect(themesOf(read(dir, "refract.config.ts")), sel).toContain(`name: "${name}", theme: "./theme.json", route: "mode", selector: ${sel.replace(/^'(.*)'$/, "$1").includes('"') ? sel : JSON.stringify(sel.slice(1, -1))}`);
      // the renames of 0.1's files (step 223b) are not an island's class rename
      expect(itemsOf(r.stdout).some((i) => i.kind === "rename" && !/\.(files|stamp)$|^variables$/.test(i.path))).toBe(false);
    }
    const islands: [string, string][] = [[".a.b", "a"], ["div.brand", "brand"], ["#app", "app"], ["html.acme", "acme"], [".x:not(.y)", "x"]];
    for (const [sel, name] of islands) {
      const { dir, r } = inline(JSON.stringify(sel));
      ok(r);
      expect(themesOf(read(dir, "refract.config.ts")), sel).toContain(`{ name: "${name}", theme: "./theme.json", route: "island" },`);
      const renames = itemsOf(r.stdout).filter((i) => i.kind === "rename" && !/\.(files|stamp)$|^variables$/.test(i.path));
      expect(renames, sel).toHaveLength(1);
      expect(renames[0]!.entries).toEqual([`${sel} -> data-df-brand="${name}"`]);
      expect(renames[0]!.fix).toContain("change the markup");
    }
    const { dir, r } = inline('".a.b"');
    ok(r);
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/scopes/a.css"))).toBe(true);
    expect(read(dir, "migrate-report.md")).toContain("dist/scopes/a.css: load it after the theme's CSS");
    const bad = inline('".app .brand-x"');
    ok(bad.r);
    expect(itemsOf(bad.r.stdout)).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "scope", what: expect.stringContaining("0.1 would not have built the scope") }));
    expect(read(bad.dir, "refract.config.ts")).toContain('themes: ["./theme.json"],');
  });

  it("3. isolate: a white-label child that extends the parent and builds alone: no parent entry, no ./refract folder, a decision about the prefix", () => {
    const dir = project("scope-isolate.config.ts", BASE);
    const r = migrate(dir, "scope-isolate.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(themesOf(config)).toBe('\n    { name: "mfe-a", theme: "./theme.json" },');
    expect(config).not.toContain('theme: "mfe-a"');
    const decision = itemsOf(r.stdout).find((i) => i.kind === "config" && i.path === "config.themes[0]");
    expect(decision?.what).toContain("overwrites the host's variables");
    expect(decision?.fix).toContain("its own prefix");
    expect(decision?.fix).toContain('a route: "island" entry that extends it');
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/theme.css"))).toBe(true);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });

  it("4. a scoped child that changes rules: the item says no route prints them, is in Not built yet, names the rules, and the migrated child still builds", () => {
    const dir = project("scope-rules.config.ts", BASE_RULES);
    const r = migrate(dir, "scope-rules.config.ts");
    ok(r);
    const rules = itemsOf(r.stdout).filter((i) => i.kind === "scoped-rules");
    expect(rules).toHaveLength(1);
    expect(rules[0]!.what).toContain("prints a scoped child's rule changes on neither route");
    expect(rules[0]!.fix).toBe("keep the change in the parent (a rule cannot be scoped to a brand yet: a condition cannot name the generated brand mode), or wait for a later 0.2 release");
    expect(rules[0]!.entries).toEqual(["components.recipes.button"]);
    const report = read(dir, "migrate-report.md");
    expect(report.indexOf("## Not built yet")).toBeGreaterThan(-1);
    expect(report.indexOf("promo changes rules")).toBeGreaterThan(report.indexOf("## Not built yet"));
    const built = buildIn(dir, "--json");
    ok(built);
    // core warns (build.not-yet) that the brand's rule changes have no carrier yet, and the gap is pinned: the rule is not in the CSS
    expect((JSON.parse(built.stdout) as { messages: { code: string; level: string; problem: string }[] }).messages).toContainEqual(expect.objectContaining({ code: "build.not-yet", level: "warning", problem: expect.stringContaining("brand-mode child promo changes 1 rule") }));
    const css = read(dir, "dist/theme.css");
    expect(css).toContain("display: block");
    expect(css).not.toContain("inline-flex");
  });

  it("5. a token the child adds that the parent lacks is one decision item each; with a parent that does not load, a standing line in Next steps", () => {
    const dir = project("scope-extra.config.ts", BASE);
    const r = migrate(dir, "scope-extra.config.ts");
    ok(r);
    const added = itemsOf(r.stdout).filter((i) => i.what.includes("adds the token"));
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ kind: "config", path: expect.stringContaining("colors.extra"), fix: "add it to the parent, or make the child unscoped (white-label)" });
    expect(read(dir, "migrate-report.md")).not.toContain("a scoped child may change tokens only; check it adds none");
    const dir2 = project("scope-attr.config.ts");
    const r2 = migrate(dir2, "scope-attr.config.ts");
    ok(r2, 1);
    expect(read(dir2, "migrate-report.md")).toContain("a scoped child may change tokens only; check it adds none");
  });

  it("6. a 0.1 parent (a package whose main is a JS module exporting raw; one with exports import-only) keeps its specifier, with one item at themes[0] and one at extends; a 0.1 build config as a parent is a commented-out entry", () => {
    const old = {
      "node_modules/@acme/old/package.json": JSON.stringify({ name: "@acme/old", main: "dist/index.js" }),
      "node_modules/@acme/old/dist/index.js": 'exports.raw = { colors: { ink: "#111111" } };\n',
      "node_modules/acme-old-esm/package.json": JSON.stringify({ name: "acme-old-esm", type: "module", exports: { ".": { import: "./raw.js" } } }),
      "node_modules/acme-old-esm/raw.js": 'export const raw = { colors: { ink: "#111111" } };\n',
    };
    const want = "upgrade";
    for (const [fixture, spec] of [["scope-old-main.config.ts", "@acme/old"], ["scope-old-exports.config.ts", "acme-old-esm"]] as const) {
      const dir = project(fixture, { ...old, ...BASE });
      const r = migrate(dir, fixture);
      ok(r, 1); // core's check of the written theme: extends is not a 0.2 theme yet
      expect((JSON.parse(read(dir, "theme.json")) as { extends: string }).extends).toBe(spec);
      expect(themesOf(read(dir, "refract.config.ts")), fixture).toContain(`theme: ${JSON.stringify(spec)} }`);
      const items = itemsOf(r.stdout).filter((i) => i.kind === "unmigrated" && i.fix.startsWith(want));
      expect(items.map((i) => i.path).sort(), fixture).toEqual(["config.themes[0]", "extends"]);
      expect(items[0]!.fix).toBe(`upgrade ${spec} to its 0.2 release, or migrate it in its own repo, and point both at its output`);
    }
    const dir = project("scope-config-parent.config.ts", { "scope-a.config.ts": readFileSync(join(CONFIGS, "scope-a.config.ts"), "utf8"), ...BASE });
    const r = migrate(dir, "scope-config-parent.config.ts");
    ok(r, 1);
    expect((JSON.parse(read(dir, "theme.json")) as { extends: string }).extends).toBe("./scope-a.config.ts");
    expect(themesOf(read(dir, "refract.config.ts"))).toContain('    // { name: "scope-a", theme: "./scope-a.config.ts" },');
    const items = itemsOf(r.stdout);
    expect(items).toContainEqual(expect.objectContaining({ kind: "config", path: "config.themes[0]", fix: "the parent is a 0.1 build config: migrate it first and point this entry and extends at its theme" }));
    expect(items).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "extends" }));
  });

  it("7. a name a brand of the parent has gets -scope, listed; an object parent is a decision and a config core rejects (exit 1 here and from build)", () => {
    const dir = project("scope-brand-clash.config.ts", BASE_BRANDS);
    const r = migrate(dir, "scope-brand-clash.config.ts");
    ok(r);
    expect(themesOf(read(dir, "refract.config.ts"))).toContain('name: "ocean-scope", theme: "./theme.json", route: "mode", selector: ".ocean"');
    expect(itemsOf(r.stdout).some((i) => i.what.includes("which a brand of the parent has"))).toBe(true);
    ok(buildIn(dir));
    const dir2 = project("scope-object-parent.config.ts");
    const r2 = migrate(dir2, "scope-object-parent.config.ts");
    ok(r2, 1);
    expect(themesOf(read(dir2, "refract.config.ts"))).toContain('    // { name: "parent", theme: "./parent.json" },');
    const items = itemsOf(r2.stdout);
    expect(items).toContainEqual(expect.objectContaining({ kind: "config", path: "config.themes[0]", fix: expect.stringContaining("migrate the parent and point here") }));
    expect(items).toContainEqual(expect.objectContaining({ kind: "check", what: expect.stringContaining("no theme builds it") }));
    expect(buildIn(dir2).status).not.toBe(0);
  });

  it("8. a scope 0.1 would not build is listed with no entry; a scope on the root element is an unscoped entry with no parent entry", () => {
    for (const sel of ['":where(.a)"', '".a .b"', '".a, .b"', '".a > .b"']) {
      const { dir, r } = inline(sel);
      ok(r);
      expect(itemsOf(r.stdout), sel).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "scope", what: expect.stringContaining("0.1 would not have built the scope") }));
      expect(read(dir, "refract.config.ts"), sel).toContain('themes: ["./theme.json"],');
    }
    const noParent = project("scope-attr.config.ts");
    writeFileSync(join(noParent, "scope-attr.config.ts"), 'import { defineConfig } from "@theme-registry/refract/build";\nexport default defineConfig({ scope: ".x", raw: { colors: { ink: "#111111" } }, targets: [] });\n');
    const rn = migrate(noParent, "scope-attr.config.ts");
    ok(rn);
    expect(itemsOf(rn.stdout)).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "scope", what: expect.stringContaining("needs the parent") }));
    expect(read(noParent, "refract.config.ts")).toContain('themes: ["./theme.json"],');
    for (const sel of ['":root"', '"html"', '"body"']) {
      const { dir, r } = inline(sel);
      ok(r);
      expect(themesOf(read(dir, "refract.config.ts")), sel).toMatch(/^\n {4}\{ name: "[a-z-]+", theme: "\.\/theme\.json" \},$/);
      expect(itemsOf(r.stdout), sel).toContainEqual(expect.objectContaining({ kind: "done", path: "config.themes[0]", what: expect.stringContaining("which 0.1 applied to the whole page") }));
      ok(buildIn(dir));
    }
  });

  it("9. a scoped child's json and styled-components targets: one Next steps line each, from what the adapters print", () => {
    const text = (sel: string) => `import { defineConfig } from "@theme-registry/refract/build";\nimport { createCssAdapter } from "@theme-registry/refract-css";\nimport { createJsonAdapter } from "@theme-registry/refract-json";\nimport { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";\nexport default defineConfig({ parent: "@acme/base", scope: ${sel}, raw: { colors: { ink: "#2255aa" } }, targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist/css" }, { adapter: createJsonAdapter(), outDir: "dist/json" }, { adapter: createStyledComponentsAdapter({ prefix: "df" }), outDir: "dist/sc" }] });\n`;
    for (const [sel, line, sc] of [['".brand"', "dist/json/theme.json holds every token with the brand brand as a value of the brand mode", 'styled-components: the brand brand is in the same styled module: put <Scope value="brand">'], ['".a.b"', "dist/json/scopes/a.json holds only the tokens the island changes", 'render <AGlobalStyle /> from "@refract-theme/sc/styled/scopes/a" once on a page that uses it, and put <Scope value="a">']] as const) {
      const dir = project("scope-attr.config.ts", BASE);
      writeFileSync(join(dir, "scope-attr.config.ts"), text(sel));
      const r = migrate(dir, "scope-attr.config.ts");
      ok(r);
      const report = read(dir, "migrate-report.md");
      expect(report, sel).toContain(line);
      expect(report, sel).toContain(sc);
      // what the line names is what the build prints
      ok(buildIn(dir));
      if (sel === '".a.b"') expect(read(dir, "dist/sc/styled/scopes/a.ts")).toContain("AGlobalStyle");
      expect(read(dir, "dist/sc/styled/scope.ts")).toContain("Scope");
    }
  });

  it("a config with no scope keeps the plain themes list", () => {
    const dir = project("other-adapter.config.ts");
    ok(migrate(dir, "other-adapter.config.ts"));
    expect(read(dir, "refract.config.ts")).toContain('themes: ["./theme.json"],');
  });

  it("the units option is the unit of the slots it names (step 220b): written on the slot where 0.1's unit is not 0.2's default, the rest listed", () => {
    const dir = project("units.config.ts");
    const r = migrate(dir, "units.config.ts");
    ok(r);
    const theme = JSON.parse(read(dir, "theme.json")) as { layout: Record<string, Record<string, unknown>>; borders: Record<string, Record<string, unknown>>; typography: Record<string, Record<string, unknown>> };
    // default: rem reaches spacing and the border width; gutters says px; fontSize is rem in both
    expect(theme.layout["spacing"]).toMatchObject({ unit: "rem" });
    expect(theme.layout["gutters"]!["unit"]).toBeUndefined();
    expect(theme.borders["width"]).toMatchObject({ unit: "rem" });
    expect(theme.typography["fontSize"]!["unit"]).toBeUndefined();
    const items = itemsOf(r.stdout);
    // one line or item per role: the shadow role (no slot unit) and the sizes role (em) are listed with what 0.1 printed; the default and gutters roles are done lines
    expect(items.filter((i) => i.kind === "dropped" && i.path.startsWith("units.")).map((i) => i.path)).toEqual(["units.layout.sizes"]);
    expect(items.some((i) => i.path === "units" && i.kind === "config")).toBe(false);
    const done = items.find((i) => i.kind === "done" && i.path === "config")!.entries;
    expect(done).toContain("units.default: rem: written as unit \"rem\" on layout.spacing, borders.width; typography.fontSize already print it in 0.2");
    expect(done.filter((l) => l.startsWith("units.layout.gutters"))).toHaveLength(1);
  });
});
