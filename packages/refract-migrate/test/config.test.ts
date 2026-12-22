// Step 218 (M1.T7.S10 part a, S15's config rows): `refract migrate` of a 0.1 build config writes `refract.config.ts` beside the theme. The 0.1 config files are loaded by the built bin (Node's own
// loader, as the module hook needs), the written config is read by core's own loader through `refract build`, and what core's tables say (`LEGACY_OPTIONS`, `NOT_YET_ADAPTERS`) is read from core.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { LEGACY_OPTIONS, NOT_YET_ADAPTERS, NOT_YET_BAKED, legacyOption, whenOf } from "@theme-registry/refract/config";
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
  return dir;
}
const BASE = { "node_modules/@acme/base/package.json": JSON.stringify({ name: "@acme/base", main: "theme.json" }), "node_modules/@acme/base/theme.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }) };
const migrate = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [join(PKG, "dist/bin.js"), "migrate", "--json", ...args], { cwd, encoding: "utf8" });
const buildIn = (cwd: string) => spawnSync(process.execPath, [join(PACKAGES, "refract/dist/cli/bin.js"), "build"], { cwd, encoding: "utf8" });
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
    expect(config).toContain('{ use: "json", out: "./json" },');
    expect(config).toContain('import type { RefractConfig } from "@theme-registry/refract/config";');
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

describe("2. adapters 0.2 does not build yet", () => {
  const textOf = (use: string, baked = false): string => {
    const row = baked ? NOT_YET_BAKED : NOT_YET_ADAPTERS[use]!;
    return `${row.feature} is not supported yet (arrives in ${whenOf(row)})`;
  };

  it("writes each one commented out with the text of core's table, one adapter item each, and core builds the config with exit 0", () => {
    const dir = project("not-yet.config.ts");
    const r = migrate(dir, "not-yet.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).toContain(`// ${textOf("scss")}: it is written commented out until then\n    // { use: "scss", name: "scss"`.replace(', name: "scss"', ""));
    expect(config).toContain(`// ${textOf("styled-components")}: it is written commented out until then\n    // { use: "styled-components", name: "sc", out: "./sc", js: false },`);
    expect(config).toContain(`// ${textOf("css", true)}: it is written commented out until then\n    // { use: "css", name: "email", out: "./email", values: "baked" },`);
    expect(config).not.toMatch(/^ {4}[{"]/m);
    const adapters = itemsOf(r.stdout).filter((i) => i.kind === "adapter" && i.what.includes("written commented out"));
    expect(adapters.map((i) => i.path)).toEqual(["config.adapters[0]", "config.adapters[1]", "config.adapters[2]"]);
    expect(adapters.map((i) => i.what)).toEqual([textOf("scss"), textOf("styled-components"), textOf("css", true)].map((t) => expect.stringContaining(t)));
    ok(buildIn(dir));
  });

  it("two styled-components targets and an inline css target are all commented out, and js: false is written unless 0.1 said language: js", () => {
    const dir = project("three.config.ts");
    const r = migrate(dir, "three.config.ts");
    ok(r);
    const config = read(dir, "refract.config.ts");
    expect(config).not.toMatch(/^ {4}[{"]/m);
    expect(config.match(/is not supported yet/g)).toHaveLength(3);
    expect(config).toContain('// { use: "styled-components", out: "./sc-a", js: false },');
    expect(config).toContain('// { use: "styled-components", name: "sc-b", out: "./sc-b" },');
    expect(config).toContain('// { use: "css", out: "./email", values: "baked" },');
    expect(itemsOf(r.stdout).filter((i) => i.what.includes("written commented out"))).toHaveLength(3);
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
    const dir = project("every-key.config.ts", { "base.json": JSON.stringify({ format: 2, colors: { ink: "#111111" } }) }, { name: "acme-web", version: "1.0.0", license: "MIT" });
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
    expect(theme["queryUnit"]).toBe("em"); // media.unit
    expect(theme["rootSize"]).toBe(18); // baseFontSize
    expect(read(dir, "migrate-report.md")).toContain("shades follow modes: yes (config)"); // shadesFollowModes
    expect(items.some((i) => i.kind === "unmigrated" && i.path === "scope" && i.fix === rowOf("config", "scope").now)).toBe(true);
    expect(items.some((i) => i.kind === "config" && i.path === "units" && i.fix === rowOf("config", "units").now)).toBe(true);
    expect(items.some((i) => i.kind === "config" && i.path === "queryUnit" && i.fix === rowOf("config", "media").now)).toBe(true); // media.baseFontSize 20
    expect(configDone("types")).toBe(true);
    // target 0, css
    expect(config).toContain('{ use: "css", out: "./css", files: "components", banner: "/*! acme-web 1.0.0 | MIT */", forcedColors: true, minify: true },'); // outDir, emit, banner, forcedColors, minify
    for (const k of ["helpers", "guide", "preview", "trimComponents"]) expect(done(0, "target", k), `target ${k}`).toBe(true);
    expect(decision(0, "target", "content")).toBe(true);
    for (const k of ["classPrefix", "naming", "layer", "shareVariantBase", "modePrefix"]) expect(done(0, "adapter", k), `css ${k}`).toBe(true);
    expect(decision(0, "adapter", "colorScheme")).toBe(true);
    expect(items.some((i) => i.path === at(0) && i.entries.some((e) => e.startsWith("colorFormat: 0.1 printed colours as hex")))).toBe(true);
    expect(theme["globals"]).toEqual({ reducedMotion: true }); // reducedMotion
    expect(theme["utilities"]).toEqual({ keep: ["acme-*"] }); // keep
    // target 1, scss
    for (const k of ["indent", "layer", "shareVariantBase", "modePrefix", "naming"]) expect(done(1, "adapter", k), `scss ${k}`).toBe(true);
    expect(decision(1, "adapter", "colorScheme")).toBe(true);
    // target 2, styled-components
    for (const k of ["helpers", "classPrefix", "naming", "modePrefix"]) expect(done(2, k === "helpers" ? "target" : "adapter", k), `sc ${k}`).toBe(true);
    expect(decision(2, "adapter", "scheme")).toBe(true);
    expect(config).toContain('// { use: "styled-components", name: "sc", out: "./sc", forcedColors: true },'); // language: "js" writes no js: false
    // target 3, json
    for (const k of ["refs", "indent"]) expect(done(3, "adapter", k), `json ${k}`).toBe(true);
    expect(config).toContain('{ use: "json", out: "./json" },');
    expect(config).toContain('prefix: "acme",'); // the prefix of every target
    ok(buildIn(dir));
    expect(existsSync(join(dir, "dist/css/theme.css"))).toBe(true);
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
    expect(itemsOf(r.stdout)).toContainEqual(expect.objectContaining({ kind: "unmigrated", path: "extends", fix: "migrate it first (refract migrate ./parent.raw.ts) and point extends at its output" }));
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
    const done = report.slice(report.indexOf("## Done, nothing to do"), report.indexOf("## Not built yet"));
    expect(done).toContain("- target 0 (css)");
    expect(done).not.toContain("- [ ]");
    expect(report.indexOf("## Done, nothing to do")).toBeGreaterThan(report.indexOf("## Decisions to make"));
    expect(report).toContain("- [ ] config: units");
    expect(report.trimEnd().split("\n").slice(-1)[0]).toContain("prints into");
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
