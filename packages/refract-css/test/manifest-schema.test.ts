// M1.T6.S10 (step 170): the manifest's JSON Schema, `diagnostics.json`, `className == classMap` per output, and the whole golden `manifest.json` equal (ADR 0005 decisions 1, 2, 3 and 6).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden, validateSchema as validate } from "@theme-registry/theme-fixtures";
import { defineAdapter, FIRST_PARTY_KINDS } from "@theme-registry/refract/adapter";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const gold = (...p: string[]): R => JSON.parse(readFileSync(golden(...p), "utf8")) as R;
// the schema as a consumer reaches it: through the package's export
const read = (spec: string): R => JSON.parse(readFileSync(createRequire(`${process.cwd()}/package.json`).resolve(spec), "utf8")) as R;
const schema = read("@theme-registry/refract/manifest.schema.json");
const dschema = read("@theme-registry/refract/diagnostics.schema.json");
const GOLDENS: [string, string[]][] = [
  ["css-only", ["expected", "css-only", "manifest.json"]],
  ["css-components", ["expected", "css-components", "manifest.json"]],
  ["full", ["expected", "full", "manifest.json"]],
  ["extras", ["extras", "expected", "manifest.json"]],
  ["harmony", ["harmony", "expected", "manifest.json"]],
  ["structures", ["structures", "expected", "manifest.json"]],
];
const errors = (r: { messages: { level: string }[] }) => r.messages.filter((m) => m.level === "error");
const worked = async (adapters: (R | string)[], extra: R = {}, avail: R = { css }) => {
  const theme = await load("theme", "theme.ts");
  const r = await build(theme as never, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters, ...extra } as never, { adapters: avail, theme: "diffract" } as never);
  return { r, manifest: JSON.parse(r.files["manifest.json"] as string) as R, diagnostics: r.files["diagnostics.json"] === undefined ? undefined : (JSON.parse(r.files["diagnostics.json"] as string) as R) };
};
const one = async (dir: string, file: string, prefix: string, name: string) => {
  const theme = await load(dir, "theme", file);
  const r = await build(theme as never, { prefix, themes: [{ name, theme }], adapters: ["css"] } as never, { adapters: { css }, theme: name } as never);
  expect(errors(r)).toEqual([]);
  return JSON.parse(r.files["manifest.json"] as string) as R;
};

describe("the manifest's JSON Schema", () => {
  it("is versioned: a relative $id that is its file name, reached by a versioned and an unversioned export (Q974), manifest 1", () => {
    expect(schema["$id"]).toBe("manifest.v1.schema.json");
    expect(read("@theme-registry/refract/manifest.v1.schema.json")).toEqual(schema);
    expect(readdirSync("../refract/schema")).toContain(schema["$id"]);
    expect(read("@theme-registry/refract/diagnostics.v1.schema.json")).toEqual(dschema);
    expect(readdirSync("../refract/schema")).toContain(dschema["$id"]);
    expect(schema["properties"]["manifest"]["const"]).toBe(1);
    expect(schema["additionalProperties"]).toBe(false);
  });
  for (const [name, path] of GOLDENS)
    it(`the ${name} golden validates`, () => {
      expect(validate(schema, gold(...path))).toEqual([]);
    });
  it("the manifests the build writes validate: the worked example, extras, harmony and structures", async () => {
    expect(validate(schema, (await worked([{ use: "css", forcedColors: true }])).manifest)).toEqual([]);
    expect(validate(schema, (await worked([{ use: "css", forcedColors: true, files: "components" }])).manifest)).toEqual([]);
    expect(validate(schema, await one("extras", "extras.ts", "ex", "extras"))).toEqual([]);
    expect(validate(schema, await one("harmony", "harmony.ts", "hm", "harmony"))).toEqual([]);
    expect(validate(schema, await one("structures", "structures.ts", "st", "structures"))).toEqual([]);
  });
  it("variables (Q1096): the generated, component-local and private variables the build prints, each with its owner; absent when there is none", async () => {
    const m = await one("extras", "extras.ts", "ex", "extras");
    expect(m["variables"]).toEqual([
      { name: "--_ex-card-header-padding-block", kind: "generated", owner: { part: "card.header", property: "paddingBlock", modes: ["density"] } },
      { name: "--ex-card-pad", kind: "component", owner: { property: "components.card.pad", token: "layout.spacing.md" } },
      { name: "--ex-_pad-density-1", kind: "private", owner: { mode: "density" } },
    ]);
    expect(validate(schema, m)).toEqual([]);
    expect((await one("harmony", "harmony.ts", "hm", "harmony"))["variables"]).toBeUndefined();
  });
  describe("a mutated document is refused", () => {
    const base = () => gold("expected", "css-only", "manifest.json");
    const refused = (mutate: (m: R) => void, expected: string) => {
      const m = base();
      mutate(m);
      const errs = validate(schema, m);
      expect(errs.length, expected).toBeGreaterThan(0);
      expect(errs.join("\n")).toContain(expected);
    };
    it("a variable of a kind that is not generated, component or private", () => refused((m) => (m["variables"] = [{ name: "--x", kind: "toggle", owner: {} }]), "$.variables"));
    it("a variable without its owner", () => refused((m) => (m["variables"] = [{ name: "--x", kind: "private" }]), "missing owner"));
    it("an unknown top-level key", () => refused((m) => (m["extra"] = 1), "extra is not allowed"));
    it("a missing top-level key", () => refused((m) => delete m["tokens"], "missing tokens"));
    it("another manifest version", () => refused((m) => (m["manifest"] = 2), "$.manifest"));
    it("a strategy that is not composed or atomic", () => refused((m) => (m["theme"]["strategy"] = "mixed"), "$.theme.strategy"));
    it("a token kind that is not a string", () => refused((m) => (m["tokens"]["colors.neutral"]["kind"] = 5), "$.tokens"));
    it("a scope route that is not island or mode", () => refused((m) => (m["scopes"]["blue"]["route"] = "page"), "$.scopes.blue"));
    it("an island without its depth", () => refused((m) => delete m["scopes"]["blue"]["depth"], "$.scopes.blue"));
    it("an output without its subpath", () => refused((m) => delete m["outputs"]["css"]["subpath"], "missing subpath"));
    it("a part element that is a library component without its export", () => refused((m) => (m["components"]["button"]["parts"]["root"]["element"] = { import: "x" }), "element"));
    it("a font without its crossorigin", () => refused((m) => (m["fonts"] = [{ href: "/a.woff2", type: "font/woff2", family: "A" }]), "$.fonts[0]"));
    it("a utility class that is not a string", () => refused((m) => (m["utilities"] = { spacing: { sm: 4 } }), "$.utilities"));
    it("a mode with no values", () => refused((m) => (m["modes"]["tone"]["values"] = []), "$.modes.tone.values"));
    it("a structure carried as a part (it has no axes)", () => refused((m) => (m["structures"] = { layout: { stacks: { x: { ...m["components"]["button"]["parts"]["root"] } } } }), "$.structures"));
    it("an unknown key on a part", () => refused((m) => (m["components"]["button"]["parts"]["root"]["selector"] = ".x"), "selector is not allowed"));
    it("a part without its class string", () => refused((m) => delete m["components"]["button"]["parts"]["root"]["className"], "missing className"));
    it("axis values that are not a list", () => refused((m) => (m["components"]["button"]["axes"]["kind"]["values"] = "solid"), "$.components.button.axes.kind.values"));
    it("a property whose reads is a string", () => refused((m) => (m["components"]["button"]["parts"]["root"]["styles"]["properties"]["gap"]["reads"] = "--x"), "reads"));
    it("an output without its adapter", () => refused((m) => delete m["outputs"]["css"]["adapter"], "missing adapter"));
    it("a mode with a wrong default type", () => refused((m) => (m["modes"]["theme"]["default"] = 1), "$.modes.theme.default"));
  });
  it("an open kind passes, and the optional $schema at the root", () => {
    const m = gold("expected", "css-only", "manifest.json");
    m["tokens"]["colors.neutral"]["kind"] = "integer";
    m["$schema"] = "./manifest.v1.schema.json";
    expect(validate(schema, m)).toEqual([]);
  });
  it("{} and [] are valid for every map and list", () => {
    const m = gold("expected", "css-only", "manifest.json");
    m["utilities"] = { spacing: { sm: "df-u-sm" } };
    expect(validate(schema, m)).toEqual([]);
    for (const k of ["modes", "breakpoints", "containers", "components", "elements", "scopes", "presets", "structures", "utilities", "tokens", "peers", "outputs"]) m[k] = {};
    m["fonts"] = [];
    expect(validate(schema, m)).toEqual([]);
  });
});

describe("the whole golden manifest.json equal (parsed: the golden is hand-compact, so the text is not the build's; the key order is pinned)", () => {
  const same = (built: R, g: R): void => expect(JSON.stringify(built)).toBe(JSON.stringify(g));
  it("css-only and css-components: every key, every value, in order", async () => {
    same((await worked([{ use: "css", forcedColors: true }])).manifest, gold("expected", "css-only", "manifest.json"));
    same((await worked([{ use: "css", forcedColors: true, files: "components" }])).manifest, gold("expected", "css-components", "manifest.json"));
  });
  it("full: every key but peers and the scss and styled outputs (their adapters are not built yet)", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true }]);
    const g = gold("expected", "full", "manifest.json");
    expect(JSON.stringify(manifest["outputs"]["css"])).toBe(JSON.stringify(g["outputs"]["css"]));
    for (const m of [manifest, g]) {
      delete m["peers"];
      delete m["outputs"];
    }
    same(manifest, g);
  });
  it("extras: every key but fonts and the fonts.css subpath (T6.S21)", async () => {
    const m = await one("extras", "extras.ts", "ex", "extras");
    const g = gold("extras", "expected", "manifest.json");
    expect(m["outputs"]["css"]["subpath"]).toBe(g["outputs"]["css"]["subpath"]);
    for (const x of [m, g]) {
      delete x["fonts"];
      delete x["outputs"]["css"]["subpaths"];
    }
    same(m, g);
  });
  it("harmony and structures: every key, every value, in order", async () => {
    same(await one("harmony", "harmony.ts", "hm", "harmony"), gold("harmony", "expected", "manifest.json"));
    same(await one("structures", "structures.ts", "st", "structures"), gold("structures", "expected", "manifest.json"));
  });
});

const EXAMPLES = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
const REQUIRED = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);

describe("diagnostics.json", () => {
  it("is written beside manifest.json: version 1, rules by owner path and part, what has no rule", async () => {
    const { r, diagnostics: d } = await worked([{ use: "css", forcedColors: true }]);
    expect(Object.keys(r.files)).toEqual(["manifest.json", "diagnostics.json"]);
    expect(Object.keys(d!)).toEqual(["diagnostics", "rules", "noRules", "size"]);
    expect(d!["diagnostics"]).toBe(1);
    const root = d!["rules"]["components.button.root"];
    expect(root.kind).toBe("part");
    expect(root.count).toBeUndefined();
    expect(root.rules[0]).toEqual({ condition: "base", source: expect.any(String) });
    expect(root.rules.map((x: R) => x.condition)).toContain("kind=soft:hover");
    expect(Object.keys(d!["noRules"])).toEqual(["parts", "axisValues", "utilities"]);
    expect(validate(dschema, d)).toEqual([]);
  });
  it("lists no default value: the golden's solid and none have no rules, and are the defaults", async () => {
    const { diagnostics: d } = await worked([{ use: "css", forcedColors: true }]);
    expect(d!["noRules"]).toEqual({ parts: [], axisValues: [], utilities: [] });
  });
  it("lists a non-default axis value that has no rules", async () => {
    const theme = await load("theme", "theme.ts");
    const button = theme["components"]["button"];
    const changed = { ...theme, components: { ...theme["components"], button: { ...button, axes: { ...button["axes"], kind: { ...button["axes"]["kind"], ghost: {} } } } } };
    const r = await build(changed as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(errors(r)).toEqual([]);
    const d = JSON.parse(r.files["diagnostics.json"] as string) as R;
    expect(d["noRules"]["axisValues"]).toEqual([{ owner: "components.button", axis: "kind", value: "ghost" }]);
    expect(validate(dschema, d)).toEqual([]);
  });
  it("is written without any adapter, and validates against its schema", async () => {
    const { r, diagnostics } = await worked([], {}, {});
    expect(r.files["diagnostics.json"]).toBeDefined();
    expect(validate(dschema, diagnostics)).toEqual([]);
  });
  it("is refused when mutated: another version, a count key, an unknown key", async () => {
    const { diagnostics } = await worked([{ use: "css" }]);
    for (const mutate of [(d: R) => (d["diagnostics"] = 2), (d: R) => (d["unused"] = {}), (d: R) => delete d["noRules"], (d: R) => (d["rules"]["components.button.root"]["count"] = 1)]) {
      const d = structuredClone(diagnostics) as R;
      mutate(d);
      expect(validate(dschema, d).length).toBeGreaterThan(0);
    }
  });
  it("credits a mixin's rules to each part that uses it, and counts its axis values as used (components/10)", async () => {
    if (EXAMPLES === undefined) return;
    const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(EXAMPLES, "components", "10-component-mixins.ts")).href)) as R)["default"];
    const r = await build(structuredClone(theme), { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(errors(r)).toEqual([]);
    const d = JSON.parse(r.files["diagnostics.json"] as string) as R;
    const field = d["rules"]["components.field.root"].rules as R[];
    expect(field.some((x) => x["via"] === "components.mixins.control-box" && x["condition"] === "tone=danger")).toBe(true);
    expect(d["rules"]["components.select.root"].rules.some((x: R) => x["via"] === "components.mixins.control-box")).toBe(true);
    expect(d["rules"]["components.mixins.control-box"].kind).toBe("mixin");
    expect(d["noRules"]["axisValues"]).toEqual([]);
    expect(validate(dschema, d)).toEqual([]);
  });
});

describe("the examples corpus: every manifest and diagnostics file it writes validates", () => {
  if (EXAMPLES === undefined && REQUIRED) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const files = EXAMPLES === undefined ? [] : readdirSync(EXAMPLES, { withFileTypes: true }).filter((x) => x.isDirectory()).flatMap((x) => readdirSync(join(EXAMPLES, x.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(EXAMPLES, x.name, f)));
  let written = 0;
  it.each(files)("%s", async (file) => {
    const t = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as R)["default"];
    if (t === undefined || typeof t !== "object") return;
    const r = await build(structuredClone(t), { prefix: "ex", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    if (r.files["manifest.json"] === undefined) return; // a theme that stops on a build error writes no manifest
    written++;
    expect(validate(schema, JSON.parse(r.files["manifest.json"] as string)), file).toEqual([]);
    expect(validate(dschema, JSON.parse(r.files["diagnostics.json"] as string)), file).toEqual([]);
  });
  it("most of the corpus writes a manifest", () => {
    if (EXAMPLES !== undefined) expect(written).toBeGreaterThan(files.length / 2);
  });
});

describe("className equals classMap, per output", () => {
  const classes = (map: Record<string, string>, name: string) =>
    defineAdapter({ name, capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, exports: () => ({ [`./${name}.css`]: `${name}.css` }), print: (_m, _c, ctx) => (ctx.brand === undefined ? [{ path: `${name}.css`, contents: "" }] : []), markup: () => ({ classes: map }) });
  const run = async (second: Record<string, string>, order: string[] = ["css", "scss"]) => {
    const theme = await load("theme", "theme.ts");
    return build(theme as never, { prefix: "df", adapters: order } as never, { adapters: { css, scss: classes(second, "scss") } } as never);
  };
  it("a second class-based output that agrees is listed, and the manifest's className is the writer's", async () => {
    const r = await run({ "button.root": "df-button" });
    expect(errors(r)).toEqual([]);
    const m = JSON.parse(r.files["manifest.json"] as string) as R;
    expect(Object.keys(m["outputs"])).toEqual(["css", "scss"]);
    expect(m["components"]["button"]["parts"]["root"]["className"]).toBe("df-button");
  });
  it("one that gives a part another class fails alone, and is not listed", async () => {
    const r = await run({ "button.root": "other-button" });
    const e = errors(r);
    expect(e.length).toBe(1);
    expect(JSON.stringify(e[0])).toContain("other-button");
    expect(r.outputs["scss"]).toBeUndefined();
    expect(r.outputs["css"]).toBeDefined();
    const m = JSON.parse(r.files["manifest.json"] as string) as R;
    expect(Object.keys(m["outputs"])).toEqual(["css"]);
  });
  it("every disagreeing part is named (up to three, then 'and N more')", async () => {
    const r = await run({ "button.root": "other", "button.icon": "other-icon" });
    expect(JSON.stringify(errors(r)[0])).toMatch(/button\.root.*button\.icon/);
  });
  it("the writer is the css adapter wherever it sits in the config: [scss-custom, css] lists the css classes", async () => {
    const r = await run({ "button.root": "df-button" }, ["scss", "css"]);
    expect(errors(r)).toEqual([]);
    const agree = JSON.parse(r.files["manifest.json"] as string) as R;
    expect(agree["components"]["button"]["parts"]["root"]["className"]).toBe("df-button");
    const bad = await run({ "button.root": "other-button" }, ["scss", "css"]);
    expect(errors(bad).length).toBe(1);
    expect(bad.outputs["css"]).toBeDefined();
    expect(bad.outputs["scss"]).toBeUndefined();
  });
  it("the css output's own classes are the manifest's, part by part", async () => {
    const { manifest } = await worked([{ use: "css", forcedColors: true }]);
    for (const c of Object.values(manifest["components"]) as R[]) for (const p of Object.values(c["parts"]) as R[]) expect(p["className"]).toBe(p["anchor"]);
  });
});
