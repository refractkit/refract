// M1.T7.S4 part b: a DTCG 2025.10 file without Refract's profile imports as tokens only (ADR 0009 decision 3, ADR 0008's path hints).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { grouper, RESERVED_TOKEN_NAMES } from "../src/names.ts";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** `fromDTCG` with the raw theme typed for the assertions. */
const imp = async (...a: Parameters<typeof fromDTCG>): Promise<{ raw: R; messages: Awaited<ReturnType<typeof fromDTCG>>["messages"] }> => {
  const r = await fromDTCG(...a);
  return { raw: r.raw as R, messages: r.messages };
};
const dir = (name: string): Record<string, string> => {
  const d = new URL(`./fixtures/${name}/`, import.meta.url);
  return Object.fromEntries(readdirSync(d).map((f) => [f, readFileSync(new URL(f, d), "utf8")]));
};
const foreign = dir("foreign");
const single = dir("single");
const PROFILE = "com.refractkit.profile";
const line = (m: { level: string; code: string; path?: string; problem: string }): string => `${m.level} ${m.code} ${m.path}: ${m.problem}`;
const errors = (ms: { level: string; code: string; path?: string; problem: string }[]): string[] => ms.filter((m) => m.level === "error").map(line);
/** The raw theme builds with no error (no adapter: the model is checked). */
const builds = async (raw: R): Promise<void> => {
  const r = await build(raw as never, { prefix: "df", adapters: [] } as never);
  expect(errors(r.messages)).toEqual([]);
};
/** Every token leaf of a raw theme (a `$type`-less entry): its path to its base value, to compare placements. */
const entry = (raw: R, path: string): R => path.split(".").reduce((o, k) => o?.[k], raw);
/** The entry without its profile extension; one that holds only a `base` is the base value itself. */
const plain = (e: R): R => {
  if (e === null || typeof e !== "object" || Array.isArray(e)) return e;
  const { $extensions: _x, ...rest } = e;
  const keys = Object.keys(rest);
  if (keys.length === 1 && keys[0] === "base") return plain(rest["base"]);
  return Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, k === "css" || k === "modes" ? v : plain(v)]));
};
const tok = (raw: R, path: string): R => plain(entry(raw, path));


const px = (v: number): R => ({ value: v, unit: "px" });
const hex = (h: string): R => ({ colorSpace: "srgb", components: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), alpha: 1, hex: h });
const dim = (v: number): R => ({ $type: "dimension", $value: px(v) });
const colour = (h: string): R => ({ $type: "color", $value: hex(h) });
const codes = (ms: { code: string }[]): string[] => ms.map((m) => m.code);
const msg = (ms: { code: string; problem: string; fix?: string; path?: string }[], code: string): { code: string; problem: string; fix?: string; path?: string } => ms.find((m) => m.code === code)!;
/** Imports `files`, and when no error is expected checks the raw theme builds. */
const impBuilds = async (files: Record<string, unknown>, options?: Parameters<typeof fromDTCG>[1]): Promise<ReturnType<typeof imp>> => {
  const r = await imp({ files }, options);
  expect(errors(r.messages)).toEqual([]);
  await builds(r.raw);
  return r;
};
const unplacedOf = (raw: R): R => raw["$extensions"]?.[PROFILE]?.unplaced ?? {};

const foreignImport = await imp({ files: foreign });
describe("the foreign fixture (a Figma variables export through a resolver)", () => {
  const { raw, messages } = foreignImport;

  it("each modifier is a registry mode, its contexts the values", () => {
    expect(raw["modes"]).toEqual({
      theme: { values: ["light", "dark"], default: "light" },
      density: { values: ["comfortable", "compact"], default: "comfortable" },
    });
  });
  it("the cells that differ from the base (the default contexts) are the tokens' `modes`", () => {
    expect(entry(raw, "colors.surface").modes).toEqual({ theme: { dark: "#0e1117" } });
    expect(entry(raw, "layout.spacing.md").modes).toEqual({ density: { compact: 12 } });
    expect(entry(raw, "layout.spacing.lg").modes).toBeUndefined();
  });
  it("places spacing, radius, font size and colours by their hints", () => {
    expect(entry(raw, "layout.spacing.md").base).toBe(16);
    expect(entry(raw, "layout.spacing.lg").base).toBe(24);
    expect(entry(raw, "borders.radius.sm").base).toBe(4);
    expect(entry(raw, "typography.fontSize.sm").base).toBe("14px");
    expect(entry(raw, "colors.brand.600").base).toBe("#2b5fd9");
  });
  it("a number named spacing.4 is a length in layout.spacing, read as px (Q1151)", () => expect(entry(raw, "layout.spacing.4").base).toBe(16));
  it("a px length in a rem slot or a unitless one keeps its meaning as text; a member named base is base_", () => {
    expect(entry(raw, "typography.fontSize.base_").base).toBe("16px");
    expect(entry(raw, "typography.lineHeight.body").base).toBe("24px");
  });
  it("the composite is a foundation mixin, the alias a ref", () => {
    expect(tok(raw, "typography.mixins.body").css).toEqual({ fontFamily: "Inter", fontSize: { ref: "typography.fontSize.base_" }, fontWeight: 400, lineHeight: 1.5, letterSpacing: 0 });
    expect(entry(raw, "colors.action").base).toEqual({ ref: "colors.brand.600" });
  });
  it("the unmatched token and the tie are kept under `unplaced` as written, in one grouped warning", () => {
    const unplaced = unplacedOf(raw);
    expect(Object.keys(unplaced)).toEqual(["misc.thing", "gap.radius.tight"]);
    expect(unplaced["misc.thing"].token).toMatchObject({ $type: "dimension", $value: { value: 7, unit: "px" } });
    const w = messages.filter((m) => m.code === "import.unplaced");
    expect(w).toHaveLength(1);
    expect(w[0]!.level).toBe("warning");
    expect(w[0]!.problem).toMatch(/misc\.thing \(no hint matched \(nearest: /);
    expect(w[0]!.problem).toMatch(/gap\.radius\.tight \(a tie between layout\.spacing and borders\.radius\)/);
    expect(w[0]!.fix).toMatch(/groupMapping/);
    expect(tok(raw, "layout.sizes")).toBeUndefined();
  });
  it("Figma ids are in the profile's `ids.figma`, and `com.figma` keeps its place", () => {
    const ext = entry(raw, "colors.brand.600").$extensions;
    expect(ext["com.figma"].variableId).toBe("VariableID:1:1");
    expect(ext[PROFILE]).toEqual({ source: "colors.brand.600", name: "color.brand.600", ids: { figma: "VariableID:1:1" } });
  });
  it("gives no error, one summary, and the raw theme builds", async () => {
    expect(errors(messages)).toEqual([]);
    expect(codes(messages).sort()).toEqual(["import.renamed", "import.summary", "import.unplaced"]);
    expect(msg(messages, "import.renamed").problem).toMatch(/font-size\.base → typography\.fontSize\.base_/);
    expect(msg(messages, "import.summary").problem).toBe("placed 12, unplaced 2, renamed 1 of 14 tokens");
    await builds(raw);
  });
});

describe("groupMapping", () => {
  it("places a group by hand, and the warning for it goes away", async () => {
    const { raw, messages } = await imp({ files: foreign }, { groupMapping: { misc: "layout.sizes" } });
    expect(entry(raw, "layout.sizes.thing").base).toBe(7);
    expect(msg(messages, "import.unplaced").problem).not.toMatch(/misc/);
    expect(Object.keys(unplacedOf(raw))).toEqual(["gap.radius.tight"]);
    await builds(raw);
  });
  it("the longest prefix wins, and it wins over hints", async () => {
    const { raw } = await imp({ files: single }, { groupMapping: { size: "layout.sizes", "size.font": "typography.fontSize", "size.padding": "layout.gutters" } });
    expect(tok(raw, "typography.fontSize.small")).toBe("12px");
    expect(tok(raw, "layout.gutters.medium")).toBe(16); // `size.padding` would be layout.spacing by hint
    expect(raw["layout"].spacing).toBeUndefined();
  });
  it("a slot the table does not have is a warning, and the hints place the token", async () => {
    const { raw, messages } = await imp({ files: single }, { groupMapping: { "size.padding": "layout.nope" } });
    expect(messages.filter((m) => m.level === "warning").map((m) => m.code)).toEqual(["import.group-mapping"]);
    expect(tok(raw, "layout.spacing.medium")).toBe(16);
  });
  it("a slot that does not take the token's $type keeps the token unplaced, and says so", async () => {
    const files = { "base.tokens.json": { misc: { a: dim(4), b: colour("#000000") } } };
    const { raw, messages } = await impBuilds(files, { groupMapping: { misc: "typography.fontWeight" } });
    expect(Object.keys(unplacedOf(raw))).toEqual(["misc.a", "misc.b"]);
    expect(msg(messages, "import.unplaced").problem).toMatch(/takes fontWeight tokens, not \$type dimension/);
  });
  it("places a composite by a prefix of its domain, and names the mixin after it", async () => {
    const t = { type: { $type: "typography", body: { $value: { fontFamily: "Inter", fontSize: px(16), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } } } };
    const { raw } = await impBuilds({ "base.tokens.json": t }, { groupMapping: { type: "typography.fontSize" } });
    expect(tok(raw, "typography.mixins.body").css.fontFamily).toBe("Inter");
    const other = await imp({ files: { "base.tokens.json": t } }, { groupMapping: { type: "layout.spacing" } });
    expect(Object.keys(unplacedOf(other.raw))).toEqual(["type.body"]);
  });
});

const singleImport = await imp({ files: single });
describe("a single token file, no resolver (Style Dictionary style)", () => {
  const { raw, messages } = singleImport;
  it("imports with no modes and builds", async () => {
    expect(codes(messages)).toEqual(["import.prefix-dropped", "import.renamed", "import.summary"]); // size.padding.medium: `size` is dropped
    expect(raw["modes"]).toBeUndefined();
    expect(raw["$extensions"]).toBeUndefined();
    expect(tok(raw, "colors.base-gray.light")).toBe("#e5e7eb"); // a colour is a token and its children: `base.gray` is joined
    expect(tok(raw, "colors.base-gray.dark")).toBe("#374151");
    expect(tok(raw, "typography.fontSize.small")).toBe("12px");
    expect(tok(raw, "typography.fontSize.base_")).toBe("16px");
    expect(tok(raw, "layout.spacing.medium")).toBe(16);
    await builds(raw);
  });
  it("a file with several files and no resolver is still an error", async () => {
    expect(codes((await imp({ files: { "a.json": "{}", "b.json": "{}" } })).messages)).toEqual(["import.no-resolver"]);
  });
});

describe("the resolver (A)", () => {
  const sets = {
    "a.json": { spacing: { md: dim(1) } },
    "b.json": { spacing: { md: dim(2) } },
    "c.json": { spacing: { md: dim(3), xl: dim(9) } },
  };
  it("a source later in the order wins, and every set is read", async () => {
    const files = { ...sets, "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "a.json" }, { $ref: "b.json" }] }, brand: { sources: [{ $ref: "c.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/sets/brand" }] } };
    const { raw } = await impBuilds(files);
    expect(tok(raw, "layout.spacing.md")).toBe(3);
    expect(tok(raw, "layout.spacing.xl")).toBe(9);
  });
  it("without resolutionOrder every set is read, in order", async () => {
    const files = { ...sets, "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "a.json" }, { $ref: "b.json" }] }, brand: { sources: [{ $ref: "c.json" }] } } } };
    const { raw } = await impBuilds(files);
    expect(tok(raw, "layout.spacing.md")).toBe(3);
  });
  it("a set the resolutionOrder leaves out is not applied, and a message says so", async () => {
    const files = { ...sets, "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "a.json" }] }, brand: { sources: [{ $ref: "c.json" }] } }, resolutionOrder: [{ $ref: "#/sets/base" }] } };
    const { raw, messages } = await imp({ files });
    expect(tok(raw, "layout.spacing.md")).toBe(1);
    expect(tok(raw, "layout.spacing.xl")).toBeUndefined();
    expect(msg(messages, "import.resolver-skipped").problem).toMatch(/sets\.brand/);
  });
  it("a resolver with modifiers and no sets imports: the default context is the base", async () => {
    const files = {
      "theme.resolver.json": { version: "2025.10", modifiers: { Theme: { contexts: { Light: [{ $ref: "l.json" }], Dark: [{ $ref: "d.json" }] }, default: "Light" } }, resolutionOrder: [{ $ref: "#/modifiers/Theme" }] },
      "l.json": { color: { ink: colour("#111111") } },
      "d.json": { color: { ink: colour("#eeeeee") } },
    };
    const { raw } = await impBuilds(files);
    expect(raw["modes"]).toEqual({ theme: { values: ["light", "dark"], default: "light" } });
    expect(tok(raw, "colors.ink")).toEqual({ base: "#111111", modes: { theme: { dark: "#eeeeee" } } });
  });
  it("inline sources are read, and `$ref` pointers alias the token", async () => {
    const files = {
      "theme.resolver.json": {
        version: "2025.10",
        sets: { base: { sources: [{ color: { a: colour("#123456"), b: { $type: "color", $value: { $ref: "#/color/a" } }, c: { $type: "color", $value: "{color.a.$value}" } } }] } },
      },
    };
    const { raw } = await impBuilds(files);
    expect(tok(raw, "colors.b")).toEqual({ ref: "colors.a" });
    expect(tok(raw, "colors.c")).toEqual({ ref: "colors.a" });
  });
  it("inline contexts are read", async () => {
    const files = { "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ spacing: { md: dim(8) } }] } }, modifiers: { density: { contexts: { cosy: [{ spacing: { md: dim(8) } }], tight: [{ spacing: { md: dim(4) } }] }, default: "cosy" } } } };
    const { raw } = await impBuilds(files);
    expect(entry(raw, "layout.spacing.md").modes).toEqual({ density: { tight: 4 } });
  });
  it("a file nothing is read from says so, and a lone resolver-shaped file with no tokens too", async () => {
    expect(codes((await imp({ files: { "my.resolver.json": { version: "2025.10", sets: {} } } })).messages)).toEqual(["import.no-tokens"]);
    expect(codes((await imp({ files: { "base.tokens.json": {} } })).messages)).toEqual(["import.no-tokens"]);
  });
});

describe("names (B)", () => {
  it("Figma names with spaces and capitals are written as the grammar's names, and the theme builds", async () => {
    const files = {
      "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "b.json" }] } }, modifiers: { "Color Theme": { contexts: { Light: [{ $ref: "l.json" }], "Dark Mode": [{ $ref: "d.json" }] }, default: "Light" } } },
      "b.json": {},
      "l.json": { Color: { "Brand Blue": { 600: colour("#2b5fd9") } } },
      "d.json": { Color: { "Brand Blue": { 600: colour("#1e40af") } } },
    };
    const { raw, messages } = await impBuilds(files);
    expect(raw["modes"]).toEqual({ "color-theme": { values: ["light", "dark-mode"], default: "light" } });
    expect(tok(raw, "colors.brand-blue.600")).toEqual({ base: "#2b5fd9", modes: { "color-theme": { "dark-mode": "#1e40af" } } });
    expect(msg(messages, "import.renamed").problem).toMatch(/Color\.Brand Blue\.600 → colors\.brand-blue\.600/);
  });
  it("two names with one kebab form are two tokens: the later one takes a `_`", async () => {
    const { raw, messages } = await impBuilds({ "base.tokens.json": { color: { Gray: { 100: colour("#eeeeee") }, gray: { 100: colour("#dddddd") } } } });
    expect(tok(raw, "colors.gray.100")).toBe("#eeeeee");
    expect(tok(raw, "colors.gray.100_")).toBe("#dddddd");
    expect(Object.keys(unplacedOf(raw) ?? {})).toEqual([]);
    expect(msg(messages, "import.renamed").problem).toMatch(/color\.gray\.100 → colors\.gray\.100_/);
  });
  it("a hint in the last segment: the token is named by the segment before it", async () => {
    const files = { "base.tokens.json": { button: { padding: dim(12) }, card: { padding: dim(16) }, heading: { "font-size": dim(32) }, md: { sys: { typescale: { "body-large": { size: dim(16) } } } } } };
    const { raw } = await impBuilds(files);
    expect(tok(raw, "layout.spacing.button-padding")).toBe(12);
    expect(tok(raw, "layout.spacing.card-padding")).toBe(16);
    expect(tok(raw, "typography.fontSize.heading-font-size")).toBe("32px");
    expect(tok(raw, "layout.sizes.body-large-size")).toBe(16);
    expect(entry(raw, "layout.spacing").base).toBeUndefined();
  });
  it("a path that is only the hint is unplaced", async () => {
    expect(Object.keys(unplacedOf((await imp({ files: { "base.tokens.json": { padding: dim(4) } } })).raw))).toEqual(["padding"]);
  });
  it("a member named base is base_ in every slot, and `on` under a colour is on_", async () => {
    const { raw } = await impBuilds({ "base.tokens.json": { radius: { base: dim(4) }, color: { fill: { on: colour("#ffffff") } } } });
    expect(tok(raw, "borders.radius.base_")).toBe(4);
    expect(tok(raw, "colors.fill.on_")).toBe("#ffffff");
  });
  it("a colour's siblings stay together: .base is the colour's own value", async () => {
    const files = { "base.tokens.json": { color: { brand: { primary: { base: colour("#0a5fd9"), hover: colour("#0a4fb0") } }, gray: { 900: { $root: colour("#111111"), alpha: colour("#222222") } } } } };
    const { raw } = await impBuilds(files);
    expect(tok(raw, "colors.brand-primary")).toEqual({ base: "#0a5fd9", hover: "#0a4fb0" });
    expect(tok(raw, "colors.gray-900")).toEqual({ base: "#111111", alpha: "#222222" });
  });
});

describe("prefixes (C)", () => {
  it("the hint matches anywhere, in colours too; the prefix is dropped with one grouped note", async () => {
    const files = { "base.tokens.json": { md: { sys: { color: { primary: colour("#111111"), secondary: colour("#222222") } } }, global: { colors: { blue: { 500: colour("#3355ff") } } }, old: { spacing: { z: dim(3) } } } };
    const { raw, messages } = await impBuilds(files);
    expect(tok(raw, "colors.primary")).toBe("#111111");
    expect(tok(raw, "colors.blue.500")).toBe("#3355ff");
    expect(tok(raw, "layout.spacing.z")).toBe(3);
    const dropped = messages.filter((m) => m.code === "import.prefix-dropped");
    expect(dropped.map((m) => m.problem)).toEqual([
      "the prefix `md.sys` before the path hint is dropped (2): md.sys.color.primary, md.sys.color.secondary",
      "the prefix `global` before the path hint is dropped: global.colors.blue.500",
      "the prefix `old` before the path hint is dropped: old.spacing.z",
    ]);
  });
  it("a clash after dropping keeps the prefix in the name (M8), with one grouped note", async () => {
    const { raw, messages } = await impBuilds({ "base.tokens.json": { a: { spacing: { m: dim(1) } }, b: { spacing: { m: dim(2) } } } });
    expect(tok(raw, "layout.spacing.m")).toBe(1);
    expect(tok(raw, "layout.spacing.b-m")).toBe(2);
    expect(codes(messages)).not.toContain("import.unplaced");
    expect(msg(messages, "import.prefix-kept").problem).toMatch(/`b` stays in the name.*: b\.spacing\.m → layout\.spacing\.b-m/);
  });
});

describe("types (D)", () => {
  it("an alias without a $type takes its target's type through the chain", async () => {
    const { raw, messages } = await impBuilds({ "base.tokens.json": { color: { a: colour("#123456"), b: { $value: "{color.a}" }, c: { $value: "{color.b}" } } } });
    expect(tok(raw, "colors.b")).toEqual({ ref: "colors.a" });
    expect(tok(raw, "colors.c")).toEqual({ ref: "colors.b" });
    expect(codes(messages)).toEqual(["import.summary"]);
  });
  it("an older draft's hex strings and \"16px\" strings are read, with one note", async () => {
    const files = { "base.tokens.json": { color: { a: { $type: "color", $value: "#336699" }, b: { $type: "color", $value: "#33669980" } }, spacing: { md: { $type: "dimension", $value: "16px" } }, "font-size": { lg: { $type: "dimension", $value: "1.5rem" } }, motion: { duration: { fast: { $type: "duration", $value: "200ms" } } } } };
    const { raw, messages } = await impBuilds(files);
    expect(tok(raw, "colors.a")).toBe("#336699");
    expect(tok(raw, "colors.b")).toBe("rgb(51 102 153 / 0.502)");
    expect(tok(raw, "layout.spacing.md")).toBe(16);
    expect(tok(raw, "typography.fontSize.lg")).toBe("1.5rem");
    expect(tok(raw, "animation.duration.fast")).toBe(200);
    expect(messages.filter((m) => m.code === "import.legacy-values")).toHaveLength(1);
  });
  it("a Tokens Studio file: its types are named in one warning, the tokens are kept", async () => {
    const files = { "base.tokens.json": { spacing: { md: { $type: "spacing", $value: "16" } }, radius: { sm: { $type: "borderRadius", $value: "4" } }, font: { size: { $type: "fontSizes", $value: "14" } }, shadow: { md: { $type: "boxShadow", $value: "0 2px 4px #000" } } } };
    const { raw, messages } = await imp({ files });
    expect(codes(messages)).toEqual(["import.tokens-studio", "import.summary"]);
    expect(msg(messages, "import.tokens-studio").problem).toMatch(/\(4\)/);
    expect(msg(messages, "import.tokens-studio").fix).toMatch(/sd-transforms/);
    expect(Object.keys(unplacedOf(raw))).toHaveLength(4);
  });
  it("a legacy Style Dictionary file ({ value, type }) says what it is, and never gives {} in silence", async () => {
    const { raw, messages } = await imp({ files: { "base.tokens.json": { color: { base: { red: { value: "#ff0000", type: "color" } } }, size: { m: { value: "16px" } } } } });
    expect(raw).toEqual({});
    expect(codes(messages)).toEqual(["import.legacy-format", "import.no-tokens"]);
    expect(messages.find((m) => m.code === "import.no-tokens")).toMatchObject({ level: "error" }); // S55 item 8: an error, so `refract import` writes nothing and exits 1
    expect(msg(messages, "import.legacy-format").problem).toMatch(/\(2\): color\.base\.red, size\.m/);
  });
  it("an opacity above 1 is a percentage, with a note", async () => {
    const { raw, messages } = await impBuilds({ "base.tokens.json": { opacity: { a: { half: { $type: "number", $value: 50 } }, b: { full: { $type: "number", $value: 0.8 } } } } });
    expect(tok(raw, "effects.opacity.a-half")).toBe(0.5);
    expect(tok(raw, "effects.opacity.b-full")).toBe(0.8);
    expect(codes(messages)).toContain("import.opacity-percent");
  });
});

describe("nothing is silent (E)", () => {
  const resolver = (extra: R = {}): R => ({ version: "2025.10", sets: { base: { sources: [{ $ref: "b.json" }] } }, modifiers: { theme: { contexts: { light: [{ $ref: "l.json" }], dark: [{ $ref: "d.json" }] }, default: "light" } }, ...extra });
  it("an unplaced token keeps its mode cells", async () => {
    const files = { "theme.resolver.json": resolver(), "b.json": { misc: { thing: dim(7) } }, "l.json": { misc: { thing: dim(7) } }, "d.json": { misc: { thing: dim(9) } } };
    const { raw } = await impBuilds(files);
    expect(unplacedOf(raw)["misc.thing"]).toEqual({ why: expect.stringMatching(/^no hint matched \(nearest: /), token: dim(7), modes: { theme: { dark: px(9) } } });
  });
  it("a composite's mode cell is kept under `unplaced`, with a warning", async () => {
    const t = (size: number): R => ({ typography: { body: { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(size), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } } } });
    const files = { "theme.resolver.json": resolver(), "b.json": t(16), "l.json": t(16), "d.json": t(18) };
    const { raw, messages } = await impBuilds(files);
    expect(entry(raw, "typography.mixins.body").css.fontSize).toBe("16px");
    expect(unplacedOf(raw)["typography.body"].modes.theme.dark.fontSize).toEqual(px(18));
    expect(msg(messages, "import.composite-modes").problem).toMatch(/typography\.body \(theme=dark\)/);
  });
  it("$deprecated is kept in the profile slot of the entry", async () => {
    const { raw } = await impBuilds({ "base.tokens.json": { spacing: { old: { ...dim(4), $deprecated: "use spacing.md" } } } });
    expect(entry(raw, "layout.spacing.old").$extensions[PROFILE]).toEqual({ source: "layout.spacing.old", name: "spacing.old", deprecated: "use spacing.md" });
  });
  it("an on/off modifier: the false file folds into the base, and `true` is the mode's cell", async () => {
    const files = { "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "b.json" }] } }, modifiers: { dense: { contexts: { false: [{ $ref: "f.json" }], true: [{ $ref: "t.json" }] }, default: "false" } } }, "b.json": {}, "f.json": { gutter: { page: dim(12) } }, "t.json": { gutter: { page: dim(8) } } };
    const { raw } = await impBuilds(files);
    expect(raw["modes"]).toEqual({ dense: { values: [true] } });
    expect(tok(raw, "layout.gutters.page")).toEqual({ base: 12, modes: { dense: { true: 8 } } });
  });
  it("an on/off modifier that is on by default is a two-value mode, on and off", async () => {
    const files = { "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "b.json" }] } }, modifiers: { dense: { contexts: { false: [{ $ref: "f.json" }], true: [{ $ref: "t.json" }] }, default: "true" } } }, "b.json": {}, "f.json": { gutter: { page: dim(16) } }, "t.json": { gutter: { page: dim(8) } } };
    const { raw } = await impBuilds(files);
    expect(raw["modes"]).toEqual({ dense: { values: ["on", "off"], default: "on" } });
    expect(tok(raw, "layout.gutters.page")).toEqual({ base: 8, modes: { dense: { off: 16 } } });
  });
  it("an alias cycle is reported at import, and its tokens are unplaced", async () => {
    const { raw, messages } = await impBuilds({ "base.tokens.json": { color: { a: { $type: "color", $value: "{color.b}" }, b: { $type: "color", $value: "{color.a}" }, ok: colour("#000000") } } });
    expect(Object.keys(unplacedOf(raw))).toEqual(["color.a", "color.b"]);
    expect(msg(messages, "import.alias-cycle").problem).toMatch(/\(2\): color\.a, color\.b/);
    expect(tok(raw, "colors.ok")).toBe("#000000");
  });
  it("an alias to a composite says it is a mixin, not that it is unplaced", async () => {
    const body = { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(16), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } };
    const { messages } = await imp({ files: { "base.tokens.json": { typography: { body, alt: { $type: "typography", $value: "{typography.body}" } } } } });
    expect(msg(messages, "import.alias-unplaced").problem).toMatch(/is placed as the mixin `typography\.mixins\.body`/);
  });
  it("shadow and easing are placed with their values", async () => {
    const files = { "base.tokens.json": { shadow: { md: { $type: "shadow", $value: { color: hex("#000000"), offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(0) } } }, motion: { easing: { out: { $type: "cubicBezier", $value: [0, 0, 0.2, 1] } } } } };
    const { raw, messages } = await impBuilds(files);
    expect(codes(messages)).toContain("import.colour-lifted");
    expect(tok(raw, "effects.shadow.md")).toEqual({ offsetY: 2, blur: 4, color: { ref: "colors.shadow-md-color" } }); // a structured field holds a colour token, so the colour is lifted out
    expect(tok(raw, "colors.shadow-md-color")).toBe("#000000");
    expect(tok(raw, "animation.easing.out")).toBe("cubic-bezier(0, 0, 0.2, 1)");
  });
  it("the summary counts placed, unplaced and renamed tokens", async () => {
    const { messages } = await imp({ files: { "base.tokens.json": { spacing: { Md: dim(1) }, misc: { x: dim(2) } } } });
    expect(msg(messages, "import.summary").problem).toBe("placed 1, unplaced 1, renamed 1 of 2 tokens");
  });
});

describe("export, then import again", () => {
  it("the foreign theme re-exports with every placed value at its new path, and `unplaced` stays in the root's settings", async () => {
    const { raw } = await imp({ files: foreign });
    const r = await build(raw as never, { prefix: "df", adapters: [{ use: "dtcg", profile: true }] } as never, { adapters: { dtcg } });
    expect(errors(r.messages)).toEqual([]);
    const out = Object.fromEntries(Object.entries(r.outputs["dtcg"] as Record<string, string>).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
    const tokens = JSON.parse(out["base.tokens.json"]!) as R;
    expect(tokens.colors.brand["600"].$value.hex).toBe("#2b5fd9");
    expect(tokens.layout.spacing.md.$value).toEqual({ value: 16, unit: "px" });
    expect(tokens.layout.spacing.lg.$value).toEqual({ value: 24, unit: "px" });
    expect(tokens.borders.radius.sm.$value).toEqual({ value: 4, unit: "px" });
    expect(tokens.colors.action.$value).toBe("{colors.brand.600}");
    expect(JSON.parse(out["theme.dark.tokens.json"]!).colors.surface.$value.hex).toBe("#0e1117");
    expect(JSON.parse(out["density.compact.tokens.json"]!).layout.spacing.md.$value).toEqual({ value: 12, unit: "px" });
    const profile = JSON.parse(out["theme.resolver.json"]!).sets.base.$extensions[PROFILE] as R;
    expect(profile.settings.$extensions[PROFILE].unplaced).toEqual(raw["$extensions"][PROFILE].unplaced);
    // a second import reads the profile: the same raw theme, but for `settings.format`, and the ids, which the exporter writes as `com.refractkit.figma.id`
    const again = await imp({ files: out });
    expect(errors(again.messages)).toEqual([]);
    const idsOf = (o: R): string[] => {
      const found: string[] = [];
      JSON.stringify(o, (k, v) => (found.push(...(k === "figma" && typeof v === "string" ? [v] : k === "com.refractkit.figma" ? [v.id] : [])), v));
      return found.sort();
    };
    expect(idsOf(again.raw)).toEqual(idsOf(raw));
    expect(idsOf(raw)).toHaveLength(12);
    const strip = (o: R): R => JSON.parse(JSON.stringify(o, (k, v) => (k === "ids" || k === "com.refractkit.figma" || k === "format" || (k === PROFILE && Object.keys(v).every((x) => ["ids", "source", "name"].includes(x))) ? undefined : v)));
    expect(strip(again.raw)).toEqual(strip(raw));
  });
});

describe("the built package loads the slots table (ESM and CJS, Node 24)", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const tokens = JSON.stringify({ spacing: { md: { $type: "dimension", $value: { value: 16, unit: "px" } } } });
  const show = "console.log(JSON.stringify(r.raw.layout.spacing.md.base))";
  const newest = (d: string): number => Math.max(0, ...readdirSync(d).map((f) => statSync(`${d}/${f}`).mtimeMs));
  it("dist exists and is newer than src (run `pnpm -r build` first)", () => {
    for (const f of ["index.esm.js", "index.cjs"]) expect(existsSync(`${root}dist/${f}`), `dist/${f} is missing: run \`pnpm -r build\``).toBe(true);
    expect(statSync(`${root}dist/index.esm.js`).mtimeMs, "dist is older than src: run `pnpm -r build`").toBeGreaterThanOrEqual(newest(`${root}src`));
  });
  it("import of dist/index.esm.js", () => {
    const code = `const { fromDTCG } = await import("./dist/index.esm.js"); const r = await fromDTCG({ files: { "base.tokens.json": ${tokens} } }); ${show}`;
    expect(execFileSync(process.execPath, ["--input-type=module", "-e", code], { cwd: root, encoding: "utf8" }).trim()).toBe("16");
  });
  it("require of dist/index.cjs", () => {
    const code = `const { fromDTCG } = require("./dist/index.cjs"); (async () => { const r = await fromDTCG({ files: { "base.tokens.json": ${tokens} } }); ${show} })();`;
    expect(execFileSync(process.execPath, ["-e", code], { cwd: root, encoding: "utf8" }).trim()).toBe("16");
  });
});

// ---- round 3 (blind review of round 2)
/** A resolver with one base set and the modifiers given, each modifier a map of context to a token file name. */
const mres = (mods: Record<string, { default: string; contexts: Record<string, string[]> }>, order?: unknown[]): R => ({
  version: "2025.10",
  sets: { base: { sources: [{ $ref: "base.json" }] } },
  modifiers: Object.fromEntries(Object.entries(mods).map(([n, m]) => [n, { default: m.default, contexts: Object.fromEntries(Object.entries(m.contexts).map(([c, fs]) => [c, fs.map((f) => ({ $ref: f }))])) }])),
  ...(order !== undefined && { resolutionOrder: order }),
});

describe("H1 reserved names", () => {
  it("every name the grammar reserves gets a trailing _, a note, and the theme builds", async () => {
    expect(RESERVED_TOKEN_NAMES).toEqual(expect.arrayContaining(["default", "at", "unit", "step", "harmony", "external", "var", "local", "literal", "ratio", "px"]));
    for (const n of RESERVED_TOKEN_NAMES) {
      const { raw, messages } = await impBuilds({ "base.tokens.json": { spacing: { [n]: dim(4), ok: dim(8) }, color: { [n]: colour("#ff0000"), bg: { [n]: colour("#00ff00"), x: colour("#0000ff") } } } });
      expect(entry(raw, `layout.spacing.${n}_`).base, n).toBe(4);
      expect(entry(raw, `colors.${n}_`).base, n).toBe("#ff0000");
      expect(entry(raw, `layout.spacing.${n}_`).$extensions[PROFILE]).toMatchObject({ source: `layout.spacing.${n}_`, name: `spacing.${n}` });
      expect(msg(messages, "import.renamed").problem).toContain(`spacing.${n} → layout.spacing.${n}_`);
    }
  });
  it("`on` is reserved under a colour only", async () => {
    const { raw } = await impBuilds({ "base.tokens.json": { spacing: { on: dim(4) }, color: { bg: { on: colour("#00ff00"), x: colour("#0000ff") } } } });
    expect(entry(raw, "layout.spacing.on").base).toBe(4);
    expect(entry(raw, "colors.bg.on_").base).toBe("#00ff00");
  });
});

describe("H2 a modifier named brand", () => {
  it("is brand_ (any case), with a note, the original recorded, and the theme builds", async () => {
    for (const name of ["brand", "Brand", "BRAND"]) {
      const files = { "theme.resolver.json": mres({ [name]: { default: "a", contexts: { a: ["a.json"], "Globex Corp": ["g.json"] } } }), "base.json": { spacing: { s: dim(1) } }, "a.json": { color: { c: colour("#ff0000") } }, "g.json": { color: { c: colour("#00ff00") } } };
      const { raw, messages } = await impBuilds(files);
      expect(Object.keys(raw["modes"])).toEqual(["brand_"]);
      expect(entry(raw, "colors.c").modes).toEqual({ brand_: { "globex-corp": "#00ff00" } });
      expect(msg(messages, "import.renamed").problem).toContain(`mode ${name} → brand_`);
      expect(unplacedOf(raw)).toEqual({});
      expect(raw["$extensions"][PROFILE].modeNames).toEqual({ brand_: { name, values: { "globex-corp": "Globex Corp" } } });
    }
  });
});

describe("H3 composite members take the slot's unit rule", () => {
  it("letterSpacing 2px and a lineHeight print as written, and the mixin builds", async () => {
    const { raw } = await impBuilds({ "base.tokens.json": { typography: { heading: { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(32), fontWeight: 700, lineHeight: 1.2, letterSpacing: px(2) } } } } });
    expect(entry(raw, "typography.mixins.heading").css).toMatchObject({ fontSize: "32px", lineHeight: 1.2, letterSpacing: "2px" });
    const b = await build({ ...raw, components: { title: { use: ["typography.mixins.heading"] } } } as never, { prefix: "x", adapters: ["css"] } as never, { adapters: { css } } as never);
    expect(errors(b.messages)).toEqual([]);
    const text = String((b.outputs as R).css["theme.css"]);
    expect(text).toMatch(/letter-spacing: 2px/);
    expect(text).toMatch(/line-height: 1\.2/);
    expect(text).toMatch(/font-size: 32px/);
  });
});

describe("H4 resolver order across contexts", () => {
  const T = (f: string): R => ({ color: { bg: colour(f) } });
  it("a default context that overrides an earlier value gives the other contexts a cell with the earlier value", async () => {
    const files = { "theme.resolver.json": mres({ theme: { default: "dark", contexts: { light: ["l.json"], dark: ["d.json"], contrast: ["c.json"] } } }), "base.json": T("#ffffff"), "l.json": {}, "d.json": T("#111111"), "c.json": T("#000000") };
    const { raw } = await impBuilds(files);
    expect(entry(raw, "colors.bg").base).toBe("#111111");
    expect(entry(raw, "colors.bg").modes).toEqual({ theme: { light: "#ffffff", contrast: "#000000" } });
  });
  it("a set later in resolutionOrder than a modifier wins in every context", async () => {
    const files = { "theme.resolver.json": { ...mres({ theme: { default: "light", contexts: { light: ["l.json"], dark: ["d.json"] } } }, [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }, { $ref: "#/sets/over" }]), sets: { base: { sources: [{ $ref: "base.json" }] }, over: { sources: [{ $ref: "o.json" }] } } }, "base.json": T("#ffffff"), "l.json": {}, "d.json": T("#111111"), "o.json": T("#ff00ff") };
    const { raw } = await impBuilds(files);
    expect(entry(raw, "colors.bg").base).toBe("#ff00ff");
    expect(entry(raw, "colors.bg").modes).toBeUndefined();
  });
  it("two modifiers with cells for one token get the combination written, and the theme builds", async () => {
    const files = { "theme.resolver.json": mres({ theme: { default: "light", contexts: { light: ["l.json"], dark: ["d.json"] } }, tone: { default: "a", contexts: { a: ["a.json"], b: ["b.json"] } } }), "base.json": T("#ffffff"), "l.json": {}, "d.json": T("#111111"), "a.json": {}, "b.json": T("#00ff00") };
    const { raw } = await impBuilds(files);
    expect(entry(raw, "colors.bg").modes.theme.dark.modes).toEqual({ tone: { b: "#00ff00" } });
  });
});

describe("M5 loose types under a groupMapping", () => {
  it("number reaches fontWeight, integer and length slots, string reaches fontFamily", async () => {
    const files = { "base.tokens.json": { "Font Weight": { Bold: { $type: "number", $value: 700 } }, "Font Family": { Body: { $type: "string", $value: "Inter" } }, "Z Index": { Modal: { $type: "number", $value: 1000 } } } };
    const { raw, messages } = await impBuilds(files, { groupMapping: { "Font Weight": "typography.fontWeight", "Font Family": "typography.fontFamily", "Z Index": "effects.zIndex" } });
    expect(entry(raw, "typography.fontWeight.bold").base).toBe(700);
    expect(entry(raw, "typography.fontFamily.body").base).toBe("Inter");
    expect(entry(raw, "effects.zIndex.modal").base).toBe(1000);
    expect(codes(messages)).not.toContain("import.unplaced");
  });
});

describe("M6 an unreadable cell", () => {
  it("goes to unplaced, and the message speaks of the cell", async () => {
    const files = { "theme.resolver.json": mres({ density: { default: "cozy", contexts: { cozy: ["c.json"], compact: ["k.json"] } } }), "base.json": { spacing: { a: dim(4) } }, "c.json": {}, "k.json": { spacing: { a: { $type: "dimension", $value: "50%" } } } };
    const { raw, messages } = await impBuilds(files);
    expect(entry(raw, "layout.spacing.a").modes).toBeUndefined();
    expect(unplacedOf(raw)["spacing.a"]).toEqual({ why: "density=compact: dimension: 50% has no px or rem", modes: { density: { compact: "50%" } } });
    expect(msg(messages, "import.value-unread").problem).toMatch(/a mode's value could not be read \(the cell is kept under `unplaced`\).*spacing\.a \(density=compact/);
  });
});

describe("M7 colour lifting", () => {
  const shadow = (c: R): R => ({ $type: "shadow", $value: { color: c, offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(0) } });
  it("one colour token per field with the cells' colours as its modes; the shadow keeps one ref; a taken name gets a suffix", async () => {
    const files = { "theme.resolver.json": mres({ theme: { default: "light", contexts: { light: ["l.json"], dark: ["d.json"] } } }), "base.json": { shadow: { card: shadow(hex("#000000")) }, color: { "shadow-card-color": colour("#ff0000") } }, "l.json": {}, "d.json": { shadow: { card: shadow(hex("#ffffff")) } } };
    const { raw } = await impBuilds(files);
    const card = entry(raw, "effects.shadow.card");
    expect(card.base.color).toEqual({ ref: "colors.shadow-card-color-2" });
    expect(card.modes).toBeUndefined(); // the cell differs only in the colour, which the lifted token holds
    expect(entry(raw, "colors.shadow-card-color-2")).toMatchObject({ base: "#000000", modes: { theme: { dark: "#ffffff" } } });
    expect(entry(raw, "colors.shadow-card-color").base).toBe("#ff0000");
  });
  it("a cell with a literal colour where the base is a reference is lifted too", async () => {
    const files = { "theme.resolver.json": mres({ theme: { default: "light", contexts: { light: ["l.json"], dark: ["d.json"] } } }), "base.json": { color: { black: colour("#000000") }, shadow: { card: shadow({ $ref: "#/color/black" }) } }, "l.json": {}, "d.json": { shadow: { card: shadow(hex("#ffffff")) } } };
    const { raw } = await impBuilds(files);
    expect(entry(raw, "effects.shadow.card").modes.theme.dark.color).toEqual({ ref: "colors.shadow-card-color" });
  });
});

describe("M9 the original path is recorded", () => {
  it("source is the raw path, name the producer's original path, ids the Figma id (ADR 0002)", async () => {
    const files = { "base.tokens.json": { Spacing: { "Control/Padding": { ...dim(12), $extensions: { "com.figma": { variableId: "VariableID:12:34" } } } } } };
    const { raw } = await impBuilds(files);
    const e = entry(raw, "layout.spacing.control-padding");
    expect(e.$extensions[PROFILE]).toEqual({ source: "layout.spacing.control-padding", name: "Spacing.Control/Padding", ids: { figma: "VariableID:12:34" } });
  });
});

describe("M10 grouped items are listed once", () => {
  it("the same item twice is one item", () => {
    const messages: never[] = [];
    const g = grouper(messages);
    g.add("x.code", "note", "things", "fix it", "a.b");
    g.add("x.code", "note", "things", "fix it", "a.b");
    g.add("x.code", "note", "things", "fix it", "c.d");
    g.flush();
    expect((messages[0] as { problem: string }).problem).toBe("things (2): a.b, c.d");
  });
});

describe("L11 / L13 modifier shapes", () => {
  it("a token found only in a non-default context is the base, with a note", async () => {
    const files = { "theme.resolver.json": mres({ theme: { default: "light", contexts: { light: ["l.json"], dark: ["d.json"] } } }), "base.json": { spacing: { s: dim(1) } }, "l.json": {}, "d.json": { spacing: { only: dim(5) } } };
    const { raw, messages } = await impBuilds(files);
    expect(entry(raw, "layout.spacing.only").base).toBe(5);
    expect(msg(messages, "import.context-only").problem).toContain("spacing.only (theme=dark)");
  });
  it("a single-context modifier folds into the base: no mode", async () => {
    const files = { "theme.resolver.json": mres({ primitives: { default: "values", contexts: { values: ["p.json"] } } }), "base.json": { spacing: { s: dim(1) } }, "p.json": { spacing: { p: dim(2) } } };
    const { raw } = await impBuilds(files);
    expect(raw["modes"]).toBeUndefined();
    expect(entry(raw, "layout.spacing.p").base).toBe(2);
  });
});

describe("L12 number heuristics per group", () => {
  it("opacity groups are decided by their own maximum; a line height above 4 is px, with a note", async () => {
    const files = { "base.tokens.json": { opacity: { pct: { a: { $type: "number", $value: 40 }, b: { $type: "number", $value: 100 } }, ratio: { c: { $type: "number", $value: 0.5 } } }, "line-height": { body: { $type: "number", $value: 24 }, tight: { $type: "number", $value: 1.2 } } } };
    const { raw, messages } = await impBuilds(files);
    expect(tok(raw, "effects.opacity.pct-a")).toBe(0.4);
    expect(tok(raw, "effects.opacity.ratio-c")).toBe(0.5);
    expect(tok(raw, "typography.lineHeight.body")).toBe("24px");
    expect(tok(raw, "typography.lineHeight.tight")).toBe(1.2);
    expect(codes(messages)).toEqual(expect.arrayContaining(["import.opacity-percent", "import.line-height-px"]));
  });
});

describe("L15 one unplaced shape", () => {
  it("unplaced[path] is { why, token?, modes? }, with no # keys", async () => {
    const files = { "theme.resolver.json": mres({ theme: { default: "light", contexts: { light: ["l.json"], dark: ["d.json"] } } }), "base.json": { misc: { thing: dim(7) }, typography: { body: { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(16), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } } } }, "l.json": {}, "d.json": { misc: { thing: dim(9) }, typography: { body: { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(18), fontWeight: 400, lineHeight: 1.5, letterSpacing: px(0) } } } } };
    const { raw } = await impBuilds(files);
    const u = unplacedOf(raw);
    expect(Object.keys(u).sort()).toEqual(["misc.thing", "typography.body"]);
    expect(Object.keys(u["misc.thing"]).sort()).toEqual(["modes", "token", "why"]);
    expect(Object.keys(u["typography.body"])).toEqual(["why", "modes"]);
    expect(Object.keys(u).some((k) => k.includes("#"))).toBe(false);
  });
});

describe("Tokens Studio single file", () => {
  it("is said once: the sets are top-level keys", async () => {
    const { messages } = await imp({ files: { "base.tokens.json": { $themes: [], $metadata: { tokenSetOrder: ["global", "light"] }, global: { color: { blue: colour("#3b82f6") } }, light: { bg: { $type: "color", $value: "{color.blue}" } } } } });
    const w = messages.filter((m) => m.code === "import.tokens-studio-sets");
    expect(w).toHaveLength(1);
    expect(w[0]!.problem).toMatch(/sets .* are top-level keys/);
    expect(codes(messages)).not.toContain("import.alias-unplaced");
  });
});
