// The config schema and loader (ADR 0006 decision 2, ADR 0010 decisions 10-12, ADR 0001 §9; plan M1.T2.S7, step 94): the grammar's shapes and rules, the generated TS type and JSON Schema (golden),
// the loader on real files, and the build-config examples run for real (clean, and mutated to the errors their comments promise).
import { readableDefault } from "../src/cli/project.js";
import { Ajv2020 } from "ajv/dist/2020.js";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfig } from "../src/cli/config";
import { CONFIG_DEFAULTS, checkConfig, noConfigNote, RefractConfigSchema } from "../src/config";
import { ADAPTER_OPTIONS, themeNames } from "../src/core/config/index";
import { describeConfigSchema } from "../src/core/config/docs";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";
import { emitJsonSchema, emitTs } from "../src/core/schema/index";
import type { RefractConfig } from "../src/config";

const TYPES = fileURLToPath(new URL("../src/core/config/config.generated.ts", import.meta.url));
const SCHEMA = fileURLToPath(new URL("../schema/refract-config.schema.json", import.meta.url));
const TYPES_HEADER = `// Generated from the config schema by test/config.test.ts; do not edit.
// Regenerate with \`UPDATE_CONFIG=1 pnpm --filter @refractkit/core test config\`.
`;
const generatedTypes = (): string => TYPES_HEADER + emitTs([RefractConfigSchema]);
// `$id` is a placeholder URL until the site exists.
const SCHEMA_ID = "https://refractkit.com/schema/config.json";
const generatedSchema = (): string => JSON.stringify(describeConfigSchema(emitJsonSchema(RefractConfigSchema, { id: SCHEMA_ID })), null, 2) + "\n";
if (process.env["UPDATE_CONFIG"]) {
  writeFileSync(TYPES, generatedTypes());
  writeFileSync(SCHEMA, generatedSchema());
}

const codes = (ms: Message[]): string[] => ms.map((m) => m.code);
const errors = (ms: Message[]): Message[] => ms.filter((m) => m.level === "error");

describe("1. the grammar: shapes", () => {
  it("an empty config and the defaults are clean", () => {
    expect(checkConfig({})).toEqual([]);
    expect(checkConfig(CONFIG_DEFAULTS)).toEqual([]);
  });
  it("every key takes its shape", () => {
    const ok: Record<string, unknown> = {
      $schema: "https://example.com/config.json",
      prefix: "", // unprefixed
      strategy: "atomic",
      root: ":host",
      out: "./styles/theme",
      alias: "@theme",
      link: "@acme/theme",
      fontsBase: "https://cdn.example.com/fonts",
      content: ["./src/**/*.tsx"],
      additions: "error",
      brands: "island",
      themes: ["./theme.ts", { theme: "./admin.ts", name: "admin", package: "@acme/admin" }],
      adapters: ["css", { use: "scss", files: "components" }],
      budget: { css: "120kB", classAtoms: 30, strict: true },
      messages: { "shape.near-key": "off" },
      strictTokens: false,
    };
    for (const [k, v] of Object.entries(ok)) expect(checkConfig({ [k]: v }), k).toEqual([]);
    expect(checkConfig({ link: true })).toEqual([]);
    expect(checkConfig({ package: "@acme/theme" })).toEqual([]);
  });
  it("a wrong shape is one message at the key", () => {
    const bad: [string, unknown][] = [
      ["prefix", 3],
      ["strategy", "mixed"],
      ["root", ""],
      ["out", 4],
      ["alias", ""],
      ["link", false],
      ["link", ""],
      ["package", ["a"]],
      ["fontsBase", 1],
      ["content", "./src/**"],
      ["content", [""]],
      ["additions", "strict"],
      ["brands", "modes"],
      ["themes", []],
      ["themes", "./theme.ts"],
      ["adapters", "css"],
      ["budget", "120kB"],
      ["strictTokens", "yes"],
      ["messages", ["shape.near-key"]],
    ];
    for (const [k, v] of bad) {
      const ms = checkConfig({ [k]: v });
      expect(errors(ms).length, `${k}: ${JSON.stringify(v)}`).toBeGreaterThan(0);
      expect(ms.every((m) => m.path === k || m.path.startsWith(`${k}[`) || m.path.startsWith(`${k}.`)), `${k} paths`).toBe(true);
    }
  });
  it("adapters: [] is allowed: an explicit empty list is the model and the messages only (Q1099); no key is the default", () => {
    expect(errors(checkConfig({ adapters: [] }))).toEqual([]);
    expect(CONFIG_DEFAULTS.adapters).toEqual([{ use: "css" }]);
  });
  it("content: [] is allowed: it turns the scan off (Q1086)", () => {
    expect(errors(checkConfig({ content: [] }))).toEqual([]);
  });
  it("the config is an object", () => {
    for (const v of [null, [], "css", 3]) expect(codes(checkConfig(v)), String(v)).toEqual(["shape.wrong-form"]);
  });
  it("a function is not config data", () => {
    expect(codes(checkConfig({ prefix: () => "a" }))).toEqual(["shape.function-value"]);
  });
  it("budget: shape and closed keys", () => {
    expect(codes(checkConfig({ budget: { css: "120" } }))).toEqual(["shape.pattern"]);
    expect(codes(checkConfig({ budget: { classAtoms: 0 } }))).toEqual(["shape.out-of-range"]);
    expect(codes(checkConfig({ budget: { classAtoms: 1.5 } }))).toEqual(["shape.out-of-range"]);
    const m = checkConfig({ budget: { terms: 3 } });
    expect(m).toMatchObject([{ code: "shape.unknown-key", path: "budget.terms" }]);
  });
});

describe("2. closed keys", () => {
  it("an unknown key is an error and names the nearest key", () => {
    const m = checkConfig({ prefx: "ds" });
    expect(m).toMatchObject([{ code: "shape.unknown-key", level: "error", path: "prefx", fix: 'did you mean "prefix"?' }]);
    expect(checkConfig({ bananas: 1 })[0]).toMatchObject({ code: "shape.unknown-key", path: "bananas" });
    expect(checkConfig({ bananas: 1 })[0]!.fix).toContain("allowed:");
  });
  it("forcedColors, readable and strict are not keys of the config and say where they live", () => {
    const f = checkConfig({ forcedColors: true });
    expect(f).toMatchObject([{ code: "shape.unknown-key", path: "forcedColors" }]);
    expect(f[0]!.problem).toContain("not a key of the config");
    expect(f[0]!.fix).toContain("adapter instance");
    expect(checkConfig({ readable: true })[0]!.fix).toContain("adapter instance");
    expect(checkConfig({ strict: true })[0]!.fix).toContain('additions: "error"');
  });
  it("a themes entry is closed too (`scope` is `route`, `link` is a top-level key)", () => {
    expect(checkConfig({ themes: [{ theme: "./a.ts", scope: "island" }] })).toMatchObject([{ code: "shape.unknown-key", path: "themes[0].scope" }]);
    expect(checkConfig({ themes: [{ theme: "./a.ts", link: true }] })).toMatchObject([{ code: "shape.unknown-key", path: "themes[0].link" }]);
  });
});

describe("3. adapter instances (ADR 0010 decisions 10 and 11)", () => {
  it("a bare string is { use }; an object is { use, ...options }", () => {
    expect(checkConfig({ adapters: ["css", "styled-components", "json"] })).toEqual([]);
    expect(checkConfig({ adapters: [{ use: "css" }, { use: "styled-components" }, { use: "json" }] })).toEqual([]);
    expect(errors(checkConfig({ adapters: [{}] })).length).toBe(1);
    expect(errors(checkConfig({ adapters: [{ use: 3 }] })).length).toBe(1);
    expect(errors(checkConfig({ adapters: [3] })).length).toBe(1);
  });
  it("each option has its shape", () => {
    const bad: Record<string, unknown>[] = [
      { files: "all" },
      { values: "inline" },
      { values: { baked: { theme: 3 } } },
      { values: { baked: { theme: "dark" }, x: 1 } },
      { skip: "has" },
      { sourceMap: "yes" },
      { minify: 1 },
      { banner: 3 },
      { forcedColors: "true" },
      { readable: 0 },
      { shadow: "open" },
      { js: "no" },
      { partial: "yes" },
      { out: "/abs" },
      { out: "../up" },
      { out: "a/../../b" },
      { theme: "" },
      { name: "Has Space" },
    ];
    for (const o of bad) expect(errors(checkConfig({ adapters: [{ use: "css", ...o }] })).length, JSON.stringify(o)).toBeGreaterThan(0);
    const ok: Record<string, unknown>[] = [
      { files: "components" },
      { values: "baked" },
      { values: { baked: { theme: "dark" } } },
      { skip: ["has"] },
      { out: "./public" },
      { out: "public/css" },
      { name: "css-dark", theme: "theme" },
    ];
    for (const o of ok) expect(checkConfig({ adapters: [{ use: "css", ...o, ...(o["name"] ? {} : { name: "second" }) }, ...(o["name"] ? [{ use: "css" }] : [])] }), JSON.stringify(o)).toEqual([]);
  });
  it("names are unique: the first instance of an adapter takes its short name, a second needs a `name`", () => {
    const m = checkConfig({ adapters: [{ use: "css" }, { use: "css" }] });
    expect(m).toMatchObject([{ code: "name.clash", path: "adapters[1]", sources: [{ path: "adapters[0]" }] }]);
    expect(m[0]!.fix).toContain("`name`");
    expect(checkConfig({ adapters: [{ use: "css" }, { use: "css", name: "css-dark" }, { use: "css", name: "css-light" }] })).toEqual([]);
    expect(codes(checkConfig({ adapters: ["css", { use: "css" }] }))).toEqual(["name.clash"]);
    expect(codes(checkConfig({ adapters: [{ use: "css", name: "a" }, { use: "json", name: "a" }] }))).toEqual(["name.clash"]);
    // a second instance named like the first one's short name is a repeated name
    expect(codes(checkConfig({ adapters: ["styled-components", { use: "styled-components", name: "styled" }] }))).toEqual(["name.clash"]);
  });
  it("a name is not a reserved subpath, nor a first instance's name", () => {
    for (const n of ["components", "scss", "styled", "scopes", "dtcg", "raw", "native", "swift", "kotlin", "structures", "utilities", "derivations", "css", "json"]) {
      expect(codes(checkConfig({ adapters: [{ use: "acme-less", name: n }] })), n).toContain("name.reserved");
    }
    expect(checkConfig({ adapters: [{ use: "css", name: "components" }] })[0]).toMatchObject({ code: "name.reserved", path: "adapters[0].name", level: "error" });
  });
  it("`readable` is the dev default of the adapters that print CSS, unless the instance says or minifies", () => {
    const list = ["css", { use: "scss" }, "styled-components", { use: "styled-components", readable: false }, { use: "css", minify: true }, "json"];
    expect(readableDefault(list, true)).toEqual([{ use: "css", readable: true }, { use: "scss", readable: true }, { use: "styled-components", readable: true }, ...list.slice(3)]);
    expect(readableDefault(list, false)).toEqual(list);
  });

  it("an option the built-in adapter does not take is an error naming the adapter's options", () => {
    const m = checkConfig({ adapters: [{ use: "json", forcedColors: true }] });
    expect(m).toMatchObject([{ code: "config.adapter-option", level: "error", path: "adapters[0].forcedColors" }]);
    expect(m[0]!.problem).toContain("json takes no option");
    expect(m[0]!.fix).toContain("out");
    expect(codes(checkConfig({ adapters: [{ use: "styled-components", files: "components" }] }))).toEqual(["config.adapter-option"]);
    expect(codes(checkConfig({ adapters: [{ use: "styled-components", readable: true, forcedColors: true, js: false }] }))).toEqual([]);
    expect(codes(checkConfig({ adapters: [{ use: "scss", shadow: "inherit" }] }))).toEqual(["config.adapter-option"]);
    expect(codes(checkConfig({ adapters: [{ use: "css", js: false }] }))).toEqual(["config.adapter-option"]);
    expect(codes(checkConfig({ adapters: [{ use: "dtcg", minify: true, sourceMap: true }] }))).toEqual(["config.adapter-option"]);
    expect(codes(checkConfig({ adapters: [{ use: "css", bananas: 1 }] }))).toEqual(["config.adapter-option"]);
    // `partial` is the dtcg adapter's (step 206b, Q1125): a boolean there, an error on any other adapter
    expect(checkConfig({ adapters: [{ use: "dtcg", partial: true }] })).toEqual([]);
    expect(codes(checkConfig({ adapters: [{ use: "css", partial: true }] }))).toEqual(["config.adapter-option"]);
    expect(ADAPTER_OPTIONS["dtcg"]).toContain("partial");
    // `profile` is the dtcg adapter's (step 251): a boolean there, an error on any other adapter or with another type
    expect(checkConfig({ adapters: [{ use: "dtcg", profile: true }] })).toEqual([]);
    expect(codes(checkConfig({ adapters: [{ use: "css", profile: true }] }))).toEqual(["config.adapter-option"]);
    for (const bad of [{ profile: "yes" }, { profile: 1 }]) expect(checkConfig({ adapters: [{ use: "dtcg", ...bad }] }).length, JSON.stringify(bad)).toBeGreaterThan(0);
    // `meta` and `modes` are the json adapter's (step 250): booleans there, an error on any other adapter or with another type
    expect(checkConfig({ adapters: [{ use: "json", meta: true, modes: true }] })).toEqual([]);
    for (const bad of [{ modes: "true" }, { meta: 1 }, { modes: ["theme"] }]) expect(checkConfig({ adapters: [{ use: "json", ...bad }] }).length, JSON.stringify(bad)).toBeGreaterThan(0);
    expect(codes(checkConfig({ adapters: [{ use: "css", modes: true }] }))).toEqual(["config.adapter-option"]);
  });
  it("strategy is never an instance option", () => {
    const m = checkConfig({ adapters: [{ use: "css", strategy: "atomic" }] });
    expect(m).toMatchObject([{ code: "config.adapter-option", path: "adapters[0].strategy" }]);
    expect(m[0]!.problem).toContain("theme-level");
  });
  it("forcedColors and readable are options of the instances that print CSS", () => {
    expect(checkConfig({ adapters: [{ use: "css", forcedColors: true, readable: true }, { use: "scss", forcedColors: true, readable: true }, { use: "styled-components", forcedColors: true }] })).toEqual([]);
  });
  it("another adapter's options are accepted, with a note", () => {
    const m = checkConfig({ adapters: [{ use: "acme-less", variables: true }] });
    expect(m).toMatchObject([{ code: "config.adapter-unchecked", level: "note", path: "adapters[0]" }]);
    expect(errors(m)).toEqual([]);
  });
  it("the option table names every built-in adapter once, and `use` first", () => {
    for (const [a, opts] of Object.entries(ADAPTER_OPTIONS)) expect(opts[0], a).toBe("use");
  });
  it("files: components under strategy atomic is an error at the instance", () => {
    const m = checkConfig({ strategy: "atomic", adapters: [{ use: "css", files: "components" }] });
    expect(m).toMatchObject([{ code: "config.atomic-files", path: "adapters[0].files" }]);
    expect(checkConfig({ strategy: "atomic", adapters: [{ use: "css" }] })).toEqual([]);
    expect(checkConfig({ strategy: "composed", adapters: [{ use: "css", files: "components" }] })).toEqual([]);
  });
  it("an instance names a themes entry it builds from", () => {
    expect(checkConfig({ themes: [{ name: "web", theme: "./theme.ts" }, { name: "native", theme: "./native.ts" }], adapters: [{ use: "json", name: "json-native", theme: "native" }] })).toEqual([]);
    const m = checkConfig({ themes: ["./theme.ts"], adapters: [{ use: "json", name: "j", theme: "nativ" }] });
    expect(m).toMatchObject([{ code: "config.unknown-theme", path: "adapters[0].theme" }]);
    expect(m[0]!.fix).toContain("theme");
    // with no `themes`, the one default entry is named `theme`
    expect(checkConfig({ adapters: [{ use: "json", theme: "theme" }] })).toEqual([]);
    expect(codes(checkConfig({ adapters: [{ use: "json", theme: "x" }] }))).toEqual(["config.unknown-theme"]);
  });
});

describe("4. themes (ADR 0001 §9, ADR 0003 decision 7, ADR 0010 decisions 8 and 12)", () => {
  it("a list of paths and entries; a name defaults from the file name and a repeat is an error", () => {
    expect(checkConfig({ themes: ["./theme.ts", "./admin.ts"] })).toEqual([]);
    const m = checkConfig({ themes: ["./a/theme.ts", "./b/theme.ts"] });
    expect(m).toMatchObject([{ code: "name.clash", path: "themes[1]", sources: [{ path: "themes[0]" }] }]);
    expect(m[0]!.fix).toContain("`name`");
    expect(checkConfig({ themes: ["./a/theme.ts", { name: "b", theme: "./b/theme.ts" }] })).toEqual([]);
    expect(codes(checkConfig({ themes: [{ name: "x", theme: "./a.ts" }, { name: "x", theme: "./b.ts" }] }))).toEqual(["name.clash"]);
    expect(codes(checkConfig({ themes: ["./theme.ts", { name: "theme", theme: "./b.ts" }] }))).toEqual(["name.clash"]);
  });
  it("route is island or mode", () => {
    expect(checkConfig({ themes: [{ theme: "./a.ts", route: "island" }, { theme: "./b.ts", route: "mode" }] })).toEqual([]);
    expect(errors(checkConfig({ themes: [{ theme: "./a.ts", route: "scope" }] })).length).toBe(1);
  });
  it("selector only with route: mode, and one class or one attribute selector", () => {
    expect(checkConfig({ themes: [{ theme: "./a.ts", route: "mode", selector: ".acme" }, { theme: "./b.ts", route: "mode", selector: "[data-brand=b]" }, { theme: "./c.ts", route: "mode", selector: '[data-brand="c"]' }] })).toEqual([]);
    const island = checkConfig({ themes: [{ theme: "./a.ts", route: "island", selector: ".acme" }] });
    expect(island).toMatchObject([{ code: "config.selector", path: "themes[0].selector" }]);
    expect(island[0]!.problem).toContain("island");
    const none = checkConfig({ themes: [{ theme: "./a.ts", selector: ".acme" }] });
    expect(none).toMatchObject([{ code: "config.selector", path: "themes[0].selector" }]);
    expect(none[0]!.fix).toContain('route: "mode"');
    for (const s of [".a .b", ".a.b", "div", "#id", "[a][b]", ""]) expect(errors(checkConfig({ themes: [{ theme: "./a.ts", route: "mode", selector: s }] })).length, s).toBe(1);
  });
  it("an entry's keys: include, out, alias, package, additions, brands, messages", () => {
    expect(
      checkConfig({
        themes: [{ name: "docs", theme: "./docs.ts", include: ["./cards.ts"], out: "./site-theme", alias: "@site/theme", package: "@acme/docs", additions: "error", brands: "island", messages: { "shape.near-key": "warning" } }],
      }),
    ).toEqual([]);
    for (const e of [{ include: "./a.ts" }, { include: [1] }, { out: 1 }, { alias: "" }, { package: 1 }, { additions: "x" }, { brands: "x" }, { messages: { "shape.near-key": "loud" } }, { name: "" }, { theme: "" }]) {
      expect(errors(checkConfig({ themes: [{ theme: "./a.ts", ...e }] })).length, JSON.stringify(e)).toBeGreaterThan(0);
    }
    expect(errors(checkConfig({ themes: [{ name: "a" }] }))).toMatchObject([{ code: "shape.missing-key", path: "themes[0].theme" }]);
  });
  it("a further unscoped theme needs no package: out and alias default from its name (ADR 0006 decision 3, ADR 0010 decision 12)", () => {
    expect(checkConfig({ themes: ["./theme.ts", "./admin.ts", { name: "kit", theme: "./kit.ts", package: "@acme/kit" }] })).toEqual([]);
  });
  it("link and package at the top level are an error naming both; a theme's own package is fine beside link", () => {
    const m = checkConfig({ link: true, package: "@acme/theme" });
    expect(m).toMatchObject([{ code: "config.link-package", path: "link" }]);
    expect(m[0]!.problem).toMatch(/link.*package/);
    expect(checkConfig({ link: true, themes: [{ theme: "./a.ts", package: "@acme/a" }] })).toEqual([]);
  });
});

describe("5. messages (Q499)", () => {
  it("a code is <area>.<name> with a known area", () => {
    expect(checkConfig({ messages: { "merge.addition": "error", "shape.near-key": "warning" } })).toEqual([]);
    expect(codes(checkConfig({ messages: { "near-key": "off" } }))).toEqual(["shape.pattern"]);
    expect(codes(checkConfig({ messages: { "nope.thing": "off" } }))).toEqual(["config.message-code"]);
    // an unknown code in a known area warns, with the nearest registered code
    const m = checkConfig({ messages: { "shape.near-kye": "off" } });
    expect(m).toMatchObject([{ code: "config.message-unknown", level: "warning", fix: 'did you mean "shape.near-key"?' }]);
  });
  it("R50: a code an installed package prints is a note that it cannot be set yet, not a spelling warning", () => {
    for (const k of ["css.something", "dtcg.something", "migrate.something", "import.summary"]) expect(checkConfig({ messages: { [k]: "off" } }), k).toMatchObject([{ code: "config.message-package", level: "note" }]);
    expect(codes(checkConfig({ messages: { "import.failed": "error" } }))).toEqual([]); // registered in core
  });
  it("a code registered as an error can't be lowered", () => {
    const m = checkConfig({ messages: { "ref.unknown-token": "warning" } });
    expect(m).toMatchObject([{ code: "config.message-level", path: "messages[\"ref.unknown-token\"]".replace(/\[.*\]/, '["ref.unknown-token"]') }]);
    expect(codes(checkConfig({ messages: { "ref.unknown-token": "error", "shape.near-key": "off", "merge.addition": "error" } }))).toEqual([]);
    expect(codes(checkConfig({ themes: [{ theme: "./a.ts", messages: { "ref.unknown-token": "off" } }] }))).toEqual(["config.message-level"]);
  });
});

describe("6. the generated type and JSON Schema", () => {
  it("config.generated.ts is the emitted type", () => {
    expect(readFileSync(TYPES, "utf8")).toBe(generatedTypes());
  });
  it("the generated type compiles under tsc strict and names RefractConfig", () => {
    expect(readFileSync(TYPES, "utf8")).toContain("export type RefractConfig = ");
    const program = ts.createProgram([TYPES], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
    expect(ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual([]);
  });
  it("the type types a config (satisfies RefractConfig)", () => {
    const c = {
      prefix: "ds",
      strategy: "atomic",
      link: true,
      themes: ["./theme.ts", { name: "blue", theme: "./blue.ts", route: "island" }],
      adapters: ["css", { use: "scss", files: "components", forcedColors: true }, { use: "acme-less", anything: 1 }],
      budget: { css: "120kB" },
      messages: { "shape.near-key": "off" },
    } satisfies RefractConfig;
    expect(codes(checkConfig(c)).sort()).toEqual(["config.adapter-unchecked", "config.atomic-files"]);
    // @ts-expect-error a key outside the table
    const bad: RefractConfig = { prefx: "x" };
    void bad;
    // @ts-expect-error a value outside its set
    const bad2: RefractConfig = { strategy: "mixed" };
    void bad2;
  });
  it("refract-config.schema.json is the emitted schema (golden)", () => {
    expect(readFileSync(SCHEMA, "utf8")).toBe(generatedSchema());
  });
  const schema = JSON.parse(readFileSync(SCHEMA, "utf8")) as object;
  const validate = new Ajv2020({ strict: true, allErrors: true }).compile(schema);
  it("the schema accepts what the grammar accepts, for editor completion", () => {
    for (const c of [{}, CONFIG_DEFAULTS, { $schema: "x", prefix: "ds", themes: ["./a.ts", { theme: "./b.ts", route: "mode", selector: ".b" }], adapters: ["css", { use: "css", name: "dark", values: { baked: { theme: "dark" } } }], link: "@a/b", budget: { css: "1kB" } }]) {
      expect(validate(c), JSON.stringify(validate.errors)).toBe(true);
    }
  });
  it("the schema rejects every shape fault the grammar reports", () => {
    for (const c of [{ prefx: "a" }, { strategy: "x" }, { forcedColors: true }, { adapters: [{ use: "css", out: "../x" }] }, { themes: [{ theme: "./a.ts", route: "scope" }] }, { budget: { css: "1" } }, { link: false }, { messages: { x: "off" } }]) {
      expect(validate(c), JSON.stringify(c)).toBe(false);
    }
  });
  it("the schema accepts an explicit empty adapters list", () => {
    expect(validate({ adapters: [] })).toBe(true);
  });
  it("the schema and the check agree on a shape (every case the check calls clean, the schema accepts; the shape faults it rejects)", () => {
    const cases: unknown[] = [{ adapters: [{ use: "acme-less", x: 1 }] }, { adapters: [{ use: "json", forcedColors: true }] }, { themes: [{ theme: { format: 2 }, name: "a" }] }];
    for (const c of cases) expect(validate(c), JSON.stringify(c)).toBe(true); // options the schema can't tie to an adapter, and a raw theme object, are looser here
    expect(errors(checkConfig(cases[1])).length).toBe(1);
  });
  it("every code the config emits is registered, with its level", () => {
    const sample = [
      checkConfig({ prefx: 1, adapters: [{ use: "acme-less" }, { use: "css", name: "components", strategy: "x", bad: 1 }], themes: [{ theme: "./a.ts", selector: ".a" }], link: true, package: "p", messages: { "zz.q": "off" } }),
      checkConfig({ strategy: "atomic", adapters: [{ use: "css", files: "components", theme: "zz" }], messages: { "ref.unknown-token": "off" } }),
      [noConfigNote()],
    ].flat();
    expect(sample.length).toBeGreaterThan(8);
    for (const m of sample) {
      expect(Object.keys(CODES), m.code).toContain(m.code);
      expect(m.level).toBe(CODES[m.code as keyof typeof CODES].level);
    }
  });
});

describe("6b. review fixes: tables, adapters, prefix, wording", () => {
  it("F1: a user string never answers for an Object.prototype key", () => {
    for (const k of ["constructor", "__proto__", "toString", "hasOwnProperty"]) {
      expect(() => checkConfig({ adapters: [{ use: k, x: 1 }] }), k).not.toThrow();
      expect(() => checkConfig({ adapters: [k] }), k).not.toThrow();
      expect(errors(checkConfig({ adapters: [{ use: k }] })).length, k).toBe(1);
      expect(() => checkConfig({ messages: { [`shape.${k}`]: "off" } }), k).not.toThrow();
      expect(() => checkConfig({ messages: { [`${k}.x`]: "off" } }), k).not.toThrow();
      expect(() => checkConfig({ adapters: [{ use: "acme-x", name: k }] }), k).not.toThrow();
    }
    expect(() => checkConfig(JSON.parse('{ "adapters": [{ "use": "__proto__", "x": 1 }] }'))).not.toThrow();
  });
  it("F2: css takes prefix, valid with or without shadow: isolated; other adapters do not", () => {
    expect(checkConfig({ adapters: [{ use: "css", name: "shadow", shadow: "isolated", prefix: "sh" }, { use: "css", name: "plain", prefix: "x" }] })).toEqual([]);
    expect(codes(checkConfig({ adapters: [{ use: "scss", prefix: "x" }] }))).toEqual(["config.adapter-option"]);
    expect(errors(checkConfig({ adapters: [{ use: "css", prefix: "my prefix" }] })).length).toBe(1);
  });
  it("F4: a bare use that is neither a built-in nor package-shaped is an error with the nearest built-in", () => {
    const hint = (use: string) => checkConfig({ adapters: [use] })[0]!;
    expect(hint("csss")).toMatchObject({ code: "shape.pattern", path: "adapters[0]", fix: 'did you mean "css"?' });
    expect(hint("sass").fix).toBe('did you mean "scss"?');
    expect(hint("styled").fix).toBe('did you mean "styled-components"?');
    expect(hint("native").fix).toBe('did you mean "react-native"?');
    expect(hint("zzzzzz").fix).toContain("the built-in adapters are css, scss");
    expect(checkConfig({ adapters: [{ use: "csss" }] })).toMatchObject([{ code: "shape.pattern", path: "adapters[0].use", fix: 'did you mean "css"?' }]);
    for (const ok of ["@acme/adapter", "acme-less", "./local-adapter.ts", "../x/adapter.js"]) expect(checkConfig({ adapters: [ok] }), ok).toEqual([]);
    for (const bad of ["components", "less", "acme", "@acme", " css"]) expect(errors(checkConfig({ adapters: [bad] })).length, bad).toBe(1);
  });
  it("F4: the first instance may take its adapter's own short name; no other adapter's; a second is a repeat", () => {
    expect(checkConfig({ adapters: [{ use: "css", name: "css" }, { use: "scss", name: "scss" }, { use: "styled-components", name: "styled" }] })).toEqual([]);
    expect(codes(checkConfig({ adapters: [{ use: "css", name: "json" }] }))).toEqual(["name.reserved"]);
    expect(codes(checkConfig({ adapters: [{ use: "acme-less", name: "css" }] }))).toEqual(["name.reserved"]);
    expect(codes(checkConfig({ adapters: ["css", { use: "css", name: "css" }] }))).toEqual(["name.clash"]);
  });
  it("F4: use is typed as the built-ins and any string (completion)", () => {
    expect(readFileSync(TYPES, "utf8")).toContain('use: "css" | "scss" | "styled-components" | "json" | "dtcg" | "react-native" | "swift" | "kotlin" | (string & {});');
  });
  it("F5: out rejects an absolute path on any platform", () => {
    for (const o of ["/abs", "C:\\abs", "c:/abs", "\\\\server\\share", "..", "a/.."]) expect(errors(checkConfig({ adapters: [{ use: "css", out: o }] })).length, o).toBe(1);
    expect(checkConfig({ adapters: [{ use: "css", out: "./public/css" }] })).toEqual([]);
  });
  it("F9: prefix is empty or a CSS identifier; a derived theme name is a theme name", () => {
    for (const p of ["", "ds", "_x", "a-b"]) expect(checkConfig({ prefix: p }), p).toEqual([]);
    for (const p of ["my prefix!", "9a", "-a", "a.b"]) expect(codes(checkConfig({ prefix: p })), p).toEqual(["shape.pattern"]);
    const m = checkConfig({ themes: ["./theme.ts", "./theme.native.ts"] });
    expect(m).toMatchObject([{ code: "name.invalid", path: "themes[1]" }]);
    expect(m[0]!.problem).toContain("theme.native");
    expect(m[0]!.fix).toContain("name");
    expect(codes(checkConfig({ themes: ["./2024.ts"] }))).toEqual(["name.invalid"]);
    expect(checkConfig({ themes: [{ name: "native", theme: "./theme.native.ts" }] })).toEqual([]);
  });
  it("F11: wording: no ADR in user text, a class instance, null, link: false", () => {
    class C {
      prefix = "x";
    }
    expect(checkConfig(new C())).toMatchObject([{ code: "shape.wrong-form", problem: "a config is plain data, not a class instance" }]);
    expect(checkConfig(null)).toMatchObject([{ code: "shape.wrong-form", fix: "export an object: export default { … }" }]);
    expect(checkConfig({ link: false })[0]!.fix).toBe("remove link");
    const all = [
      ...checkConfig({ prefx: 1, adapters: [{ use: "css", name: "components", strategy: "x" }, { use: "csss" }, { use: "acme-x", y: 1 }], themes: [{ theme: "./a.ts", selector: ".a" }, "./a.native.ts"], link: true, package: "p", messages: { "zz.q": "off", "ref.unknown-token": "off", "shape.near-kye": "off" }, forcedColors: true, readable: 1, strict: 1 }),
      ...checkConfig({ strategy: "atomic", adapters: [{ use: "css", files: "components", theme: "zz" }] }),
      noConfigNote(),
    ];
    expect(all.length).toBeGreaterThan(12);
    for (const m of all) expect(`${m.problem} ${m.fix ?? ""}`, m.code).not.toMatch(/ADR|\bQ\d{3}\b/);
  });
  it("the schema has an $id and a description per key", () => {
    const schema = JSON.parse(readFileSync(SCHEMA, "utf8")) as { $id: string; $defs: Record<string, { properties: Record<string, { description?: string }> }> };
    expect(schema.$id).toBe(SCHEMA_ID);
    for (const d of ["RefractConfig", "ThemeEntry", "AdapterInstance", "Budget"]) for (const [k, p] of Object.entries(schema.$defs[d]!.properties)) if (!/never|not/.test(JSON.stringify(p).slice(0, 12))) expect(p.description, `${d}.${k}`).toBeTruthy();
  });
});

describe("7. the loader", () => {
  const root = mkdtempSync(join(tmpdir(), "refract-config-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  let n = 0;
  const dir = (files: Record<string, string>): string => {
    const d = join(root, `d${n++}`);
    mkdirSync(d, { recursive: true });
    for (const [f, text] of Object.entries(files)) writeFileSync(join(d, f), text);
    return d;
  };

  it("loads refract.config.ts, refract.config.js and refract.config.json", async () => {
    const ts = dir({ "refract.config.ts": `import type { RefractConfig } from "@refractkit/core/config";\nconst c = { prefix: "ds", adapters: ["css"] } satisfies RefractConfig;\nexport default c;\n` });
    const r = await loadConfig(ts);
    expect(r.messages).toEqual([]);
    expect(r.config).toEqual({ prefix: "ds", adapters: ["css"] });
    expect(r.file).toBe(join(ts, "refract.config.ts"));
    const js = await loadConfig(dir({ "refract.config.js": `export default { prefix: "js", strategy: "atomic" };\n`, "package.json": '{ "type": "module" }' }));
    expect(js.config).toEqual({ prefix: "js", strategy: "atomic" });
    const json = await loadConfig(dir({ "refract.config.json": JSON.stringify({ $schema: "./node_modules/@refractkit/core/schema/refract-config.schema.json", prefix: "j", themes: ["./theme.json"] }) }));
    expect(json.messages).toEqual([]);
    expect(json.config).toMatchObject({ prefix: "j" });
  });
  it("a JSON config with a byte order mark loads", async () => {
    const r = await loadConfig(dir({ "refract.config.json": "\uFEFF" + JSON.stringify({ prefix: "bom" }) }));
    expect(r.messages).toEqual([]);
    expect(r.config).toEqual({ prefix: "bom" });
  });
  it("two config files are an error naming both, and no config comes back", async () => {
    const r = await loadConfig(dir({ "refract.config.ts": "export default {};\n", "refract.config.json": "{}" }));
    expect(r.config).toBeUndefined();
    expect(r.messages).toMatchObject([{ code: "config.two-files", level: "error" }]);
    expect(r.messages[0]!.problem).toBe("two config files: refract.config.ts and refract.config.json");
  });
  it("F5: a config named .mjs, .cjs, .mts or .cts is an error, not silence", async () => {
    for (const f of ["refract.config.mjs", "refract.config.cjs", "refract.config.mts", "refract.config.cts"]) {
      const r = await loadConfig(dir({ [f]: "export default {};\n" }));
      expect(r.config, f).toBeUndefined();
      expect(r.messages, f).toMatchObject([{ code: "config.load-failed", level: "error" }]);
      expect(r.messages[0]!.fix).toMatch(/rename it to refract\.config\.(ts|js)$/);
    }
  });
  it("F6: no config: `{}` as written, and the note", async () => {
    const r = await loadConfig(dir({}));
    expect(r.config).toEqual({});
    expect(r.file).toBeUndefined();
    expect(r.messages).toMatchObject([{ code: "config.no-config", level: "note", path: "" }]);
    expect((await loadConfig(dir({ "refract.config.json": "{}" }))).config).toEqual({});
    expect(CONFIG_DEFAULTS.adapters).toEqual([{ use: "css" }]);
  });
  it("a folder named refract.config.ts is no config", async () => {
    const d = dir({});
    mkdirSync(join(d, "refract.config.ts"));
    expect((await loadConfig(d)).messages[0]!.code).toBe("config.no-config");
  });
  it("invalid JSON is a message", async () => {
    const r = await loadConfig(dir({ "refract.config.json": "{ prefix: 'x' }" }));
    expect(r.config).toBeUndefined();
    expect(r.messages).toMatchObject([{ code: "shape.json-syntax", file: "refract.config.json", line: 1, col: 3 }]); // 97b: the syntax error keeps its code and says where
    expect(r.messages[0]!.problem).toContain("not valid JSON");
  });
  it("what the file holds is checked: every fault at once, each with its file", async () => {
    const d = dir({ "refract.config.json": JSON.stringify({ prefx: "a", strategy: "mixed", adapters: [{ use: "json", forcedColors: true }] }) });
    const r = await loadConfig(d);
    expect(r.config).toBeUndefined();
    expect(codes(r.messages).sort()).toEqual(["config.adapter-option", "shape.unknown-key", "shape.wrong-form"]);
    // C1: the file is named relative to the project folder, with a line and column in a JSON config (97b)
    expect(r.messages.every((m) => m.file === "refract.config.json" && m.line !== undefined)).toBe(true);
  });
  it("a note keeps the config", async () => {
    const r = await loadConfig(dir({ "refract.config.json": JSON.stringify({ adapters: [{ use: "acme-less", x: 1 }] }) }));
    expect(r.messages).toMatchObject([{ code: "config.adapter-unchecked", level: "note" }]);
    expect(r.config).toEqual({ adapters: [{ use: "acme-less", x: 1 }] });
  });
  it("a config exporting null is told to export an object", async () => {
    const r = await loadConfig(dir({ "refract.config.json": "null" }));
    expect(r.messages).toMatchObject([{ code: "shape.wrong-form", fix: "export an object: export default { … }" }]);
  });
});

// The `.ts` loading is Node's own type stripping, so it is tested in a real `node` child process, not through Vite's transform.
describe("7b. a .ts config in a real node process", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "refract-config-node-")));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const LOADER = pathToFileURL(fileURLToPath(new URL("../src/cli/load-module.ts", import.meta.url))).href;
  let n = 0;
  type Out = { data?: unknown; failure?: { problem: string; fix: string; file?: string; line?: number; col?: number } };
  const run = (files: Record<string, string>, entry = "refract.config.ts"): Out & { dir: string } => {
    const d = join(root, `n${n++}`);
    mkdirSync(d, { recursive: true });
    for (const [f, text] of Object.entries(files)) writeFileSync(join(d, f), text);
    const script = `import { importConfigModule } from ${JSON.stringify(LOADER)}; console.log(JSON.stringify(await importConfigModule(${JSON.stringify(join(d, entry))}, 1)));`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    return { ...(JSON.parse(r.stdout) as Out), dir: d };
  };

  it("erasable syntax loads: types, interface, satisfies, import type, as const, a type-only generic", () => {
    const r = run({
      "refract.config.ts": `import type { RefractConfig } from "@refractkit/core/config";
interface Extra { n: number }
type Name = "ds" | "acme";
const name: Name = "ds";
const extra: Extra = { n: 1 };
export default { prefix: name, content: ["./src/**/*.ts"] as const, budget: { classAtoms: extra.n } } satisfies RefractConfig;
`,
    });
    expect(r.failure).toBeUndefined();
    expect(r.data).toEqual({ prefix: "ds", content: ["./src/**/*.ts"], budget: { classAtoms: 1 } });
  });
  it("a relative import with its extension loads, and a .js config too", () => {
    const r = run({ "shared.ts": 'export const prefix: string = "shared";\n', "refract.config.ts": 'import { prefix } from "./shared.ts";\nexport default { prefix };\n' });
    expect(r.data).toEqual({ prefix: "shared" });
    const js = run({ "package.json": '{ "type": "module" }', "refract.config.js": 'export default { prefix: "js" };\n' }, "refract.config.js");
    expect(js.data).toEqual({ prefix: "js" });
  });
  it("a .ts config and the .ts file it imports load as ES modules in a \"type\": \"commonjs\" package (npm 11's npm init -y) and in a typeless one, with no warning", () => {
    const files = { "shared.ts": 'export const prefix: string = "cjs";\n', "refract.config.ts": 'import { prefix } from "./shared.ts";\nexport default { prefix };\n' };
    expect(run({ ...files, "package.json": '{ "name": "p", "type": "commonjs" }' }).data).toEqual({ prefix: "cjs" });
    const d = join(root, `n${n++}`);
    mkdirSync(d, { recursive: true });
    for (const [f, text] of Object.entries({ ...files, "package.json": '{ "name": "p" }' })) writeFileSync(join(d, f), text);
    const script = `import { importConfigModule } from ${JSON.stringify(LOADER)}; console.log(JSON.stringify(await importConfigModule(${JSON.stringify(join(d, "refract.config.ts"))}, 1)));`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], { encoding: "utf8" });
    expect(JSON.parse(r.stdout)).toEqual({ data: { prefix: "cjs" } });
    expect(r.stderr).not.toContain(d); // no typeless-package warning about the project's files
  });
  it("an enum is named, with the fix: a union of strings", () => {
    const r = run({ "refract.config.ts": 'enum Kind { A = "a" }\nexport default { prefix: Kind.A };\n' });
    expect(r.failure!.problem).toContain("refract.config.ts could not be loaded");
    expect(r.failure!.fix).toContain("write a union of strings, not an enum");
  });
  it("a parameter property and a namespace are named", () => {
    const pp = run({ "refract.config.ts": 'class A { constructor(public x: number) {} }\nexport default new A(1);\n' });
    expect(pp.failure!.fix).toContain("parameter property");
    const ns = run({ "refract.config.ts": 'namespace N { export const x = 1; }\nexport default { prefix: "a" };\n' });
    expect(ns.failure!.fix).toContain("namespace");
  });
  it("an extensionless relative import says to import ./shared.ts with its extension", () => {
    const r = run({ "shared.ts": 'export const p = "x";\n', "refract.config.ts": 'import { p } from "./shared";\nexport default { prefix: p };\n' });
    expect(r.failure!.fix).toBe('import "./shared.ts" with its extension: Node does not add one');
  });
  it("a .js import of a .ts file says to import the .ts name", () => {
    const r = run({ "shared.ts": 'export const p = "x";\n', "refract.config.ts": 'import { p } from "./shared.js";\nexport default { prefix: p };\n' });
    expect(r.failure!.fix).toBe('import "./shared.ts", the file\'s real name: a .js import of a .ts file is not resolved');
  });
  it("a tsconfig path alias says it is not read", () => {
    const r = run({ "refract.config.ts": 'import { p } from "@/shared";\nexport default { prefix: p };\n' });
    expect(r.failure!.fix).toContain("tsconfig path alias");
  });
  it("a syntax error keeps the file and line", () => {
    const r = run({ "refract.config.ts": "export default { prefix: ;\n" });
    expect(r.failure).toMatchObject({ file: join(r.dir, "refract.config.ts"), line: 1 });
    expect(r.failure!.problem).toContain("refract.config.ts could not be loaded");
  });
  it("an error in an imported file points at that file and line", () => {
    const r = run({ "shared.ts": "\n\nexport const p = ;\n", "refract.config.ts": 'import { p } from "./shared.ts";\nexport default { prefix: p };\n' });
    expect(r.failure).toMatchObject({ file: join(r.dir, "shared.ts"), line: 3 });
    expect(r.failure!.problem).toContain("shared.ts:3");
  });
  it("an error thrown by the file, and a missing default export", () => {
    expect(run({ "refract.config.ts": 'throw new Error("boom");\nexport default {};\n' }).failure!.problem).toContain("boom");
    expect(run({ "refract.config.ts": "export const config = {};\n" }).failure!.problem).toContain("no default export");
  });
});

describe("8. the examples (build-config, child-themes, brands)", () => {
  // The corpus lives in the notes repo, beside the library: REFRACT_EXAMPLES_DIR names it; the test is skipped where it is not found.
  const candidates = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url)), fileURLToPath(new URL("../../../../scratch/subsystem-examples", import.meta.url))];
  const corpus = candidates.find((c) => c !== undefined && existsSync(join(c, "build-config")));
  const load = async (rel: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ pathToFileURL(join(corpus!, rel)).href)) as Record<string, unknown>;
  const source = (rel: string): string => readFileSync(join(corpus!, rel), "utf8");
  // Where REFRACT_EXAMPLES_DIR names the corpus, a missing one fails; elsewhere (GitHub too) the suite is skipped.
  const required = Boolean(process.env["REFRACT_EXAMPLES_DIR"]);
  if (!corpus && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = corpus ? describe : describe.skip;
  const says = (rel: string, text: string) => expect(source(rel).includes(text), `${rel} says ${text}`).toBe(true);

  suite("clean", () => {
    // every config an example exports: `config` of each build-config file, the others a file names, and the `themes` lists of the child-themes and brands files
    const extra: Record<string, string[]> = { "03": ["longForm"], "04": ["atomic"], "06": ["short"], "11": ["named", "published"], "13": ["unprefixed"] };
    const files = corpus ? readdirSync(join(corpus, "build-config")).filter((f) => f.endsWith(".ts")).sort() : [];
    it("finds all 14 build-config examples", () => expect(files.length).toBe(14));
    for (const f of files) {
      it(`build-config/${f}: every exported config validates clean`, async () => {
        const mod = await load(`build-config/${f}`);
        if (f.startsWith("08")) {
          // the monorepo's configs are one per app
          const apps = Object.entries(mod["apps"] as Record<string, { config: unknown }>);
          expect(apps.length).toBe(2);
          for (const [app, a] of apps) expect(checkConfig(a.config), `${f} ${app}`).toEqual([]);
          return;
        }
        expect(mod["config"], "exports config").toBeDefined();
        for (const nme of ["config", ...(extra[f.slice(0, 2)] ?? [])]) expect(checkConfig(mod[nme]), `${f} ${nme}`).toEqual([]);
      });
    }
    it("the short form of 06 names its themes from their files", async () => {
      const short = (await load("build-config/06-several-unscoped-themes.ts"))["short"] as { themes: string[] };
      expect(short.themes).toEqual(["./theme.ts", "./admin.ts"]);
      expect(themeNames(short.themes)).toEqual(["theme", "admin"]);
    });
    const withThemes = corpus ? ["child-themes", "brands"].flatMap((d) => readdirSync(join(corpus, d)).filter((f) => /^\d.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
    for (const rel of withThemes) {
      it(`${rel}: an exported themes list validates clean`, async () => {
        const mod = await load(rel);
        if (mod["themes"] === undefined) return;
        expect(checkConfig({ themes: mod["themes"] }), rel).toEqual([]);
      });
    }
    it("at least five child-themes and brands files export a themes list", async () => {
      let count = 0;
      for (const rel of withThemes) if ((await load(rel))["themes"] !== undefined) count++;
      expect(count).toBeGreaterThanOrEqual(5);
    });
  });

  suite("facts the comments state", () => {
    it("the comments say what the tests below assert", () => {
      says("build-config/02-prefix-and-an-adapter-option.ts", "a key that is not in the config's key table is an error, and so is an option the adapter does not take");
      says("build-config/02-prefix-and-an-adapter-option.ts", "`forcedColors` is not a key of the config");
      says("build-config/07-scoped-themes.ts", "which only `\"mode\"` takes");
      says("build-config/06-several-unscoped-themes.ts", "A repeated `name` is an error");
      says("build-config/06-several-unscoped-themes.ts", "`strict` is not a key of the config");
      says("build-config/04-strategy-and-files.ts", "the two together are an error");
      says("build-config/11-a-published-system.ts", "both in one config is an error naming both");
      says("build-config/14-beast-mode.ts", "`link` and `package` at the top level exclude each other");
      says("build-config/03-switching-and-adding-adapters.ts", "the short form names each adapter");
      says("build-config/13-accessibility-and-output.ts", "`forcedColors` is the one that is an adapter instance option");
      says("build-config/01-no-config.ts", "The empty object stands for the config file that does not exist");
      says("build-config/06-several-unscoped-themes.ts", "`name` is optional in the long form too");
    });
    it("01: the empty object is a clean config, and the no-config defaults are the ones it lists", async () => {
      expect(checkConfig((await load("build-config/01-no-config.ts"))["config"])).toEqual([]);
      const d = CONFIG_DEFAULTS;
      expect([d.strategy, d.root, d.out, d.alias, d.strictTokens]).toEqual(["composed", ":root", "refract", "@refract-theme", true]);
      expect(d.themes).toEqual([{ theme: "./theme.ts" }]);
      expect(d.adapters).toEqual([{ use: "css" }]);
      expect(d).not.toHaveProperty("budget");
      expect(d).not.toHaveProperty("link");
      expect(d).not.toHaveProperty("package");
      says("build-config/01-no-config.ts", `strategy "composed", root ":root", out "refract", alias "@refract-theme"`);
      says("build-config/01-no-config.ts", `adapters [{ use: "css" }], strictTokens true`);
    });
    it("03: a name and the long form of a name are the same instances", async () => {
      const m = await load("build-config/03-switching-and-adding-adapters.ts");
      expect(checkConfig(m["config"])).toEqual([]);
      expect(checkConfig(m["longForm"])).toEqual([]);
    });
  });

  suite("mutated: every error a comment promises", () => {
    const cfg = async (rel: string, name = "config"): Promise<Record<string, any>> => structuredClone((await load(rel))[name]) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    it("02: an unknown key", async () => {
      const c = await cfg("build-config/02-prefix-and-an-adapter-option.ts");
      c["prefx"] = "x";
      expect(checkConfig(c)).toMatchObject([{ code: "shape.unknown-key", path: "prefx" }]);
    });
    it("02 and 13: forcedColors at the top level is not a key of the config", async () => {
      const c = await cfg("build-config/02-prefix-and-an-adapter-option.ts");
      c["forcedColors"] = true;
      expect(checkConfig(c)).toMatchObject([{ code: "shape.unknown-key", path: "forcedColors" }]);
      const e = await cfg("build-config/13-accessibility-and-output.ts");
      expect(checkConfig({ ...e, forcedColors: true })).toMatchObject([{ path: "forcedColors" }]);
      // and where it is allowed, 02 has it on the css instance
      expect((await cfg("build-config/02-prefix-and-an-adapter-option.ts"))["adapters"][0].forcedColors).toBe(true);
    });
    it("02/09: an option the adapter does not take", async () => {
      const c = await cfg("build-config/02-prefix-and-an-adapter-option.ts");
      c["adapters"][0].js = false; // a styled-components option
      expect(checkConfig(c)).toMatchObject([{ code: "config.adapter-option", path: "adapters[0].js" }]);
      const n = await cfg("build-config/09-output-destinations.ts");
      n["adapters"][1].forcedColors = true; // json takes none
      expect(checkConfig(n)).toMatchObject([{ code: "config.adapter-option", path: "adapters[1].forcedColors" }]);
    });
    it("06: strict is not a key of the config, and additions is the one", async () => {
      const c = await cfg("build-config/06-several-unscoped-themes.ts");
      c["strict"] = true;
      const m = checkConfig(c);
      expect(m).toMatchObject([{ code: "shape.unknown-key", path: "strict" }]);
      expect(m[0]!.fix).toContain("additions");
    });
    it("06: a repeated name is an error (two theme.ts files in different folders)", async () => {
      const c = await cfg("build-config/06-several-unscoped-themes.ts");
      c["themes"].push({ name: "admin", theme: "./other/admin.ts" });
      expect(checkConfig(c)).toMatchObject([{ code: "name.clash", path: "themes[4]" }]);
      const short = await cfg("build-config/06-several-unscoped-themes.ts", "short");
      short["themes"].push("./apps/admin.ts");
      expect(checkConfig(short)).toMatchObject([{ code: "name.clash", path: "themes[2]" }]);
    });
    it("07: selector without route: mode (on an island, and on an unscoped theme)", async () => {
      const c = await cfg("build-config/07-scoped-themes.ts");
      const blue = c["themes"].find((e: any) => e.name === "blue"); // eslint-disable-line @typescript-eslint/no-explicit-any
      blue.selector = ".blue";
      expect(checkConfig(c)).toMatchObject([{ code: "config.selector", path: `themes[${c["themes"].indexOf(blue)}].selector` }]);
      delete blue.selector;
      c["themes"][0].selector = ".main";
      expect(checkConfig(c)).toMatchObject([{ code: "config.selector", path: "themes[0].selector" }]);
      const partner = c["themes"].find((e: any) => e.name === "partner"); // eslint-disable-line @typescript-eslint/no-explicit-any
      delete c["themes"][0].selector;
      partner.route = "island";
      expect(checkConfig(c)).toMatchObject([{ code: "config.selector" }]);
    });
    it("11/14: link and package together", async () => {
      const c = await cfg("build-config/11-a-published-system.ts");
      c["package"] = "@acme/theme";
      expect(checkConfig(c)).toMatchObject([{ code: "config.link-package" }]);
      const b = await cfg("build-config/14-beast-mode.ts");
      expect(checkConfig({ ...b, link: "@acme/theme", package: "@acme/theme" })).toMatchObject([{ code: "config.link-package" }]);
    });
    it("04: files: components under atomic", async () => {
      const c = await cfg("build-config/04-strategy-and-files.ts", "atomic");
      c["adapters"] = [{ use: "css", files: "components" }];
      expect(checkConfig(c)).toMatchObject([{ code: "config.atomic-files", path: "adapters[0].files" }]);
      const composed = await cfg("build-config/04-strategy-and-files.ts");
      composed["strategy"] = "atomic";
      expect(checkConfig(composed)).toMatchObject([{ code: "config.atomic-files" }]);
    });
    it("04/12: a budget is a size in kB, and its keys are closed", async () => {
      const c = await cfg("build-config/04-strategy-and-files.ts");
      c["budget"].css = "120";
      expect(checkConfig(c)).toMatchObject([{ code: "shape.pattern", path: "budget.css" }]);
      c["budget"] = { terms: 2 };
      expect(checkConfig(c)).toMatchObject([{ code: "shape.unknown-key", path: "budget.terms" }]);
    });
    it("14: an instance name that is reserved, or that repeats", async () => {
      const c = await cfg("build-config/14-beast-mode.ts");
      c["adapters"][1].name = "components";
      expect(checkConfig(c)).toMatchObject([{ code: "name.reserved", path: "adapters[1].name" }]);
      c["adapters"][1].name = "shadow"; // the next instance's name
      expect(checkConfig(c)).toMatchObject([{ code: "name.clash", path: "adapters[2]" }]);
    });
    it("14: an instance building from a theme that has no entry; a message code that is no area", async () => {
      const c = await cfg("build-config/14-beast-mode.ts");
      c["adapters"][6].theme = "ios";
      expect(checkConfig(c)).toMatchObject([{ code: "config.unknown-theme", path: "adapters[6].theme" }]);
      c["adapters"][6].theme = "native";
      c["messages"] = { "zz.nope": "off" };
      expect(checkConfig(c)).toMatchObject([{ code: "config.message-code" }]);
    });
    it("14: the error list of the beast config is empty and each mutation above is the only fault", async () => {
      expect(checkConfig(await cfg("build-config/14-beast-mode.ts"))).toEqual([]);
    });
  });
});
