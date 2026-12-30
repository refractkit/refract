// M2.5.T1.S2 (step 109): utility names, the value part (ADR 0007 decision 4; Q420, Q421), read off the published catalogue (`schema/catalogue.v1.json`) and the theme's token paths.
import { describe, expect, it } from "vitest";
import { pathToFileURL } from "node:url";
import { golden } from "@theme-registry/theme-fixtures";
import catalogueJson from "../schema/catalogue.v1.json";
import type { CatalogueData } from "../src/query";
import { build } from "../src/build";
import { tokenValues } from "../src/core/names/css-text";
import { utilityName, utilityNames } from "../src/core/names/utility";
import type { UtilityNameResult, UtilityValue } from "../src/core/names/utility";
import { FAMILIES, STARTER_FAMILIES } from "../src/core/grammar/utilities";

const catalogue: CatalogueData = catalogueJson;
const TOKENS = [
  "colors.ink",
  "colors.surface",
  "colors.brand",
  "colors.brand.600",
  "layout.spacing",
  "layout.spacing.sm",
  "layout.spacing.md",
  "layout.sizes.prose",
  "typography.fontSize.sm",
  "typography.fontSize.lg",
  "typography.fontWeight.bold",
  "typography.fontFamily.sans",
  "borders.width.thin",
  "animation.delay.short",
];
const name = (v: UtilityValue, o?: { prefix?: string; atom?: boolean }, tokens: readonly string[] = TOKENS): string => {
  const r = utilityName(v, catalogue, tokens, o);
  if ("error" in r) throw new Error(`${r.error.kind}: ${r.error.problem}`);
  return r.name;
};
const fails = (v: UtilityValue, tokens: readonly string[] = TOKENS): Extract<UtilityNameResult, { error: unknown }>["error"] => {
  const r = utilityName(v, catalogue, tokens);
  if (!("error" in r)) throw new Error(`expected an error, got ${r.name}`);
  return r.error;
};
const form = (v: UtilityValue): number => {
  const r = utilityName(v, catalogue, TOKENS);
  if ("error" in r) throw new Error(r.error.problem);
  return r.form;
};

describe("utilityName: the value forms (ADR 0007 decision 4)", () => {
  it("form 1, a keyword: the catalogue gives the whole name", () => {
    expect(name({ property: "display", keyword: "flex" })).toBe("flex");
    expect(name({ property: "display", keyword: "hidden" })).toBe("hidden");
    expect(name({ property: "alignItems", keyword: "items-center" })).toBe("items-center");
    expect(name({ property: "width", keyword: "full" })).toBe("w-full");
    expect(name({ property: "margin", keyword: "auto" })).toBe("m-auto");
    expect(form({ property: "width", keyword: "full" })).toBe(1);
  });
  it("form 2, a token of the short domain: its path inside the domain, segments joined by -", () => {
    expect(name({ property: "padding", token: "layout.spacing.md" })).toBe("p-md");
    expect(name({ property: "paddingInline", token: "layout.spacing.md" })).toBe("px-md");
    expect(name({ property: "backgroundColor", token: "colors.brand.600" })).toBe("bg-brand-600");
    expect(name({ property: "backgroundColor", token: "colors.brand" })).toBe("bg-brand");
    expect(name({ property: "width", token: "layout.sizes.prose" })).toBe("w-prose");
    expect(form({ property: "padding", token: "layout.spacing.md" })).toBe(2);
  });
  it("form 2, a token at the domain's root: no value part", () => {
    expect(name({ property: "padding", token: "layout.spacing" })).toBe("p");
    expect(name({ property: "gap", token: "layout.spacing" })).toBe("gap");
  });
  it("form 3, any other token: its full path, a later default domain's included", () => {
    // width reads layout.sizes, then layout.spacing: a spacing token is not in the short domain
    expect(name({ property: "width", token: "layout.spacing.md" })).toBe("w-layout-spacing-md");
    expect(name({ property: "width", short: "size", token: "layout.spacing.md" })).toBe("size-layout-spacing-md");
    expect(name({ property: "padding", token: "colors.ink" })).toBe("p-colors-ink");
    expect(form({ property: "width", token: "layout.spacing.md" })).toBe(3);
  });
  it("a property with no short uses its CSS name, kebab", () => {
    expect(name({ property: "animationDelay", token: "animation.delay.short" })).toBe("animation-delay-short");
    expect(name({ property: "animationDelay", token: "animation.delay" }, {}, [...TOKENS, "animation.delay"])).toBe("animation-delay");
  });
  it("segments print kebab (a camelCase group, a digit step)", () => {
    expect(name({ property: "padding", token: "layout.spacing.insetX.md" }, {}, ["layout.spacing.insetX.md"])).toBe("p-inset-x-md");
  });
});

describe("utilityName: a short serving several properties is picked by the token's domain", () => {
  it("text: a colour is color, a font size is font-size", () => {
    const ink = utilityName({ short: "text", token: "colors.ink" }, catalogue, TOKENS);
    const sm = utilityName({ short: "text", token: "typography.fontSize.sm" }, catalogue, TOKENS);
    expect(ink).toMatchObject({ name: "text-ink", property: "color", form: 2 });
    expect(sm).toMatchObject({ name: "text-sm", property: "fontSize", form: 2 });
    expect(utilityName({ short: "text", keyword: "current" }, catalogue, TOKENS)).toMatchObject({ name: "text-current", property: "color", form: 1 });
  });
  it("font: a weight is font-weight, a family is font-family", () => {
    expect(utilityName({ short: "font", token: "typography.fontWeight.bold" }, catalogue, TOKENS)).toMatchObject({ name: "font-bold", property: "fontWeight" });
    expect(utilityName({ short: "font", token: "typography.fontFamily.sans" }, catalogue, TOKENS)).toMatchObject({ name: "font-sans", property: "fontFamily" });
  });
  it("border: a width is border-width, a colour is border-color", () => {
    expect(utilityName({ short: "border", token: "borders.width.thin" }, catalogue, TOKENS)).toMatchObject({ name: "border-thin", property: "borderWidth" });
    expect(utilityName({ short: "border", token: "colors.ink" }, catalogue, TOKENS)).toMatchObject({ name: "border-ink", property: "borderColor" });
  });
  it("a token in no domain of the short is an error: name the property for the full path form", () => {
    expect(fails({ short: "text", token: "layout.spacing.md" })).toMatchObject({ kind: "no-domain" });
    expect(name({ property: "color", token: "layout.spacing.md" })).toBe("text-layout-spacing-md");
  });
});

describe("utilityName and utilityNames: a keyword and a token of one name (ADR 0007 decision 4, amended M2.5.T1.S2)", () => {
  const tokens = ["layout.sizes.full", "typography.fontSize.current", "borders.radius.full", "colors.left", "typography.fontSize.left"];
  it("a token of a keyword's name prints the keyword's class (the clash, or the same value, is utilityNames')", () => {
    expect(utilityName({ property: "width", token: "layout.sizes.full" }, catalogue, tokens)).toMatchObject({ name: "w-full", form: 2 });
    expect(name({ property: "borderRadius", token: "borders.radius.full" }, {}, tokens)).toBe("rounded-full");
  });
  it("A, the same value: one class reading the token, no error, the keyword's entry gone", () => {
    const { clashes, names } = utilityNames({ radii: true }, catalogue, ["borders.radius.full"], { values: new Map([["borders.radius.full", "9999px"]]) });
    expect(clashes).toEqual([]);
    expect(names.filter((n) => n.name === "rounded-full").map((n) => n.token ?? n.keyword)).toEqual(["borders.radius.full"]);
    // every short that has the keyword: the token's class replaces the keyword's in each (rounded-t-full ... too)
    expect(names.some((n) => n.keyword === "full" && n.property === "borderRadius")).toBe(false);
  });
  it("A, a different value is an error naming the token and the keyword", () => {
    const { clashes } = utilityNames({ radii: true }, catalogue, ["borders.radius.full"], { values: new Map([["borders.radius.full", "12px"]]) });
    expect(clashes).toHaveLength(1);
    expect(clashes[0]!.names).toContain("rounded-full");
    expect(clashes[0]!.problem).toMatch(/the keyword full \(border-[a-z-]*radius: 9999px\) and the token borders\.radius\.full \(border-[a-z-]*radius\)/);
  });
  it("A, a token whose value is unknown (a reference) is an error too", () => {
    expect(utilityNames({ radii: true }, catalogue, ["borders.radius.full"]).clashes).toHaveLength(1);
  });
  it("a token named like another property's keyword is always an error (text-left is text-align's), even with that keyword's value", () => {
    const { clashes } = utilityNames({ colors: true, typography: true }, catalogue, ["colors.left"], { values: new Map([["colors.left", "left"]]) });
    expect(clashes.map((c) => c.problem)).toEqual(['the utility class "text-left" is the keyword text-left (text-align: left) and the token colors.left (color)']);
  });
  it("a three-way clash: the keyword and two tokens print text-left, one error per pair", () => {
    const { clashes } = utilityNames({ colors: true, typography: true }, catalogue, ["colors.left", "typography.fontSize.left"]);
    expect(clashes).toHaveLength(2);
    expect(clashes.map((c) => [c.first, c.second].map((e) => e.keyword ?? e.token).sort())).toEqual([["colors.left", "typography.fontSize.left"], ["colors.left", "text-left"]]);
    expect(clashes.every((c) => c.names.includes("text-left"))).toBe(true);
  });
});

describe("utilityName: the root of a short several properties share (the catalogue marks the owner)", () => {
  const tokens = ["typography.fontFamily", "typography.fontWeight", "typography.fontSize", "borders.width", "colors", "borders.radius"];
  it("the owner's root prints the bare short, the others' their CSS name", () => {
    expect(name({ property: "fontWeight", token: "typography.fontWeight" }, {}, tokens)).toBe("font");
    expect(name({ property: "fontFamily", token: "typography.fontFamily" }, {}, tokens)).toBe("font-family");
    expect(name({ property: "borderWidth", token: "borders.width" }, {}, tokens)).toBe("border");
    expect(name({ property: "borderColor", token: "colors" }, {}, tokens)).toBe("border-color");
    expect(name({ property: "fontSize", token: "typography.fontSize" }, {}, tokens)).toBe("text");
    expect(name({ property: "color", token: "colors" }, {}, tokens)).toBe("color");
    expect(utilityNames({ typography: true, borders: true, colors: true }, catalogue, tokens).clashes).toEqual([]);
  });
  it("the owner is data: exactly one property of each shared short has root, the catalogue's field", () => {
    const by = new Map<string, string[]>();
    for (const [p, e] of Object.entries(catalogue.properties)) for (const s of e.shorts) by.set(s.short, [...(by.get(s.short) ?? []), `${p}${s.root ? "*" : ""}`]);
    const shared = [...by].filter(([, ps]) => ps.length > 1);
    const sides = ["b", "be", "bs", "e", "l", "r", "s", "t", "x", "y"].map((k) => `border-${k}`);
    expect(shared.map(([s]) => s).sort()).toEqual(["border", ...sides, "decoration", "font", "outline", "text"]);
    for (const [s, ps] of shared) expect(ps.filter((x) => x.endsWith("*")), s).toHaveLength(1);
  });
  it("a short of one property keeps the bare short (p, rounded), and the owner needs no rename when a property joins", () => {
    expect(name({ property: "borderRadius", token: "borders.radius" }, {}, ["borders.radius"])).toBe("rounded");
  });
  it("a root clashes with a token of the same name: font-family is the root of typography.fontFamily and typography.fontWeight.family", () => {
    const { clashes } = utilityNames({ typography: true }, catalogue, ["typography.fontFamily", "typography.fontWeight.family"]);
    expect(clashes.map((c) => c.names)).toEqual([["font-family"]]);
  });
});

describe("utilityName: negatives, prefix and atom", () => {
  it("a negative where the entry is negative: -m-md, -top-md", () => {
    expect(name({ property: "margin", token: "layout.spacing.md", negative: true })).toBe("-m-md");
    expect(name({ property: "top", token: "layout.spacing.md", negative: true })).toBe("-top-md");
  });
  it("no negative on an entry that takes none, nor on a keyword", () => {
    expect(fails({ property: "padding", token: "layout.spacing.md", negative: true }).kind).toBe("no-negative");
    expect(fails({ property: "margin", keyword: "auto", negative: true }).kind).toBe("no-negative");
  });
  it("the theme prefix first, then - for a utility or _ for an atom", () => {
    expect(name({ property: "padding", token: "layout.spacing.md" }, { prefix: "df" })).toBe("df-p-md");
    expect(name({ property: "padding", token: "layout.spacing.md" }, { prefix: "df", atom: true })).toBe("df_p-md");
    expect(name({ property: "padding", token: "layout.spacing.md" }, { atom: true })).toBe("_p-md");
    expect(name({ property: "padding", token: "layout.spacing.md" }, { prefix: "" })).toBe("p-md");
    expect(name({ property: "display", keyword: "flex" }, { prefix: "df" })).toBe("df-flex");
    expect(name({ property: "margin", token: "layout.spacing.md", negative: true }, { prefix: "df" })).toBe("df--m-md");
    expect(name({ property: "margin", token: "layout.spacing.md", negative: true }, { prefix: "df", atom: true })).toBe("df_-m-md");
    const r = utilityName({ property: "padding", token: "layout.spacing.md" }, catalogue, TOKENS, { prefix: "df" });
    expect(r).toMatchObject({ name: "df-p-md", value: "p-md" });
  });
});

describe("utilityName: typed errors", () => {
  it("names what is wrong", () => {
    expect(fails({ property: "paddingFoo", token: "layout.spacing.md" }).kind).toBe("unknown-property");
    expect(fails({ property: "padding", short: "m", token: "layout.spacing.md" }).kind).toBe("unknown-short");
    expect(fails({ short: "nope", token: "layout.spacing.md" }).kind).toBe("unknown-short");
    expect(fails({ property: "padding", token: "layout.spacing.huge" }).kind).toBe("unknown-token");
    expect(fails({ property: "width", keyword: "huge" }).kind).toBe("unknown-keyword");
    expect(fails({ property: "padding" }).kind).toBe("no-value");
    expect(fails({ property: "padding", token: "layout.spacing.md", keyword: "auto" }).kind).toBe("no-value");
    expect(fails({ token: "layout.spacing.md" }).kind).toBe("no-short");
  });
});

describe("utilityNames: a theme's families", () => {
  it("the starter set is spacing and colours (Q419)", () => {
    expect(STARTER_FAMILIES).toEqual(["spacing", "colors"]);
  });
  it("utilities: true is spacing and colours; each family prints its properties × keywords and tokens", () => {
    const { names, clashes } = utilityNames(true, catalogue, TOKENS);
    const set = new Set(names.map((n) => n.name));
    for (const n of ["p-md", "px-sm", "m-auto", "-m-md", "gap-md", "bg-ink", "text-ink", "bg-brand-600", "border-ink", "text-current"]) expect(set.has(n), n).toBe(true);
    expect(set.has("text-sm"), "typography is not in the starter set").toBe(false);
    for (const n of ["p", "px", "-m", "mt", "gap", "gap-x"]) expect(set.has(n), `${n}: a spacing class names its step`).toBe(false);
    const other = new Set(utilityNames({ radii: true, borders: true, layout: true }, catalogue, TOKENS).names.map((n) => n.name));
    for (const n of ["rounded", "border", "inset"]) expect(other.has(n), n).toBe(TOKENS.includes({ rounded: "borders.radius", border: "borders.width", inset: "layout.spacing" }[n]!));
    expect(set.has("w-prose"), "sizing is not in the starter set").toBe(false);
    expect(clashes).toEqual([]);
  });
  it("the prefix is on every name", () => {
    const { names } = utilityNames({ spacing: true }, catalogue, TOKENS, { prefix: "df" });
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n.name.startsWith("df-")).toBe(true);
  });
  it("include and exclude narrow the tokens and properties (a group covers its children, a token map keys by slot)", () => {
    const { names } = utilityNames(
      { colors: { include: { properties: ["bg"], tokens: ["brand"] } }, spacing: { include: { properties: ["p"] }, exclude: ["sm"] }, typography: { include: { tokens: { fontSize: ["sm"] } } } },
      catalogue,
      TOKENS,
    );
    const set = new Set(names.map((n) => n.name));
    expect(set.has("bg-brand")).toBe(true);
    expect(set.has("bg-brand-600")).toBe(true);
    expect(set.has("bg-ink")).toBe(false);
    expect(set.has("text-brand")).toBe(false);
    expect(set.has("p-md")).toBe(true);
    expect(set.has("p-sm")).toBe(false);
    expect(set.has("m-md")).toBe(false);
    expect(set.has("text-sm")).toBe(true);
    expect(set.has("text-lg")).toBe(false);
  });
  it("a token map keyed by a domain matches only that domain: sizes: [md] never prints w-layout-spacing-md (review finding 4)", () => {
    const tokens = ["layout.sizes.md", "layout.sizes.lg", "layout.spacing.md", "layout.spacing.sm"];
    const { names } = utilityNames({ sizing: { include: { properties: ["w"], tokens: { sizes: ["md"] } } } }, catalogue, tokens);
    const set = new Set(names.filter((n) => n.token !== undefined).map((n) => n.name));
    expect([...set]).toEqual(["w-md"]);
    // the keywords stay: include.tokens narrows tokens only
    expect(names.some((n) => n.name === "w-full")).toBe(true);
    // a list names tokens by path, relative to any domain of the row: md reaches both
    const flat = utilityNames({ sizing: { include: { properties: ["w"], tokens: ["md"] } } }, catalogue, tokens).names.filter((n) => n.token !== undefined).map((n) => n.name);
    expect(flat.sort()).toEqual(["w-layout-spacing-md", "w-md"]);
  });
  it("a null family is not printed (a child removed it)", () => {
    expect(utilityNames({ spacing: null, colors: true }, catalogue, TOKENS).names.some((n) => n.family === "spacing")).toBe(false);
  });
});

describe("the clash check (Q420): two classes with one name are an error naming both token paths, nothing renamed", () => {
  const theme = { colors: { ink: "#111111", sm: "#222222" }, typography: { fontSize: { sm: 14, md: 16 } }, utilities: { colors: true, typography: true } };
  it("utilityNames: a colour and a font size both named sm under text", () => {
    const { clashes, names } = utilityNames(theme.utilities, catalogue, ["colors.ink", "colors.sm", "typography.fontSize.sm", "typography.fontSize.md"]);
    expect(clashes).toHaveLength(1);
    expect(clashes[0]!.names).toEqual(["text-sm"]);
    expect(clashes[0]!.problem).toBe('the utility class "text-sm" would be printed for two tokens, colors.sm (color) and typography.fontSize.sm (font-size)');
    // nothing renamed: both keep their form-2 name
    expect(names.filter((n) => n.name === "text-sm").map((n) => n.token)).toEqual(["colors.sm", "typography.fontSize.sm"]);
  });
  it("two tokens that print one name in one domain (colors.brand.600 and colors.brand-600)", () => {
    const { clashes } = utilityNames({ colors: { include: { properties: ["bg"] } } }, catalogue, ["colors.brand.600", "colors.brand-600"]);
    expect(clashes.map((c) => c.problem)).toEqual(['the utility class "bg-brand-600" would be printed for two tokens, colors.brand.600 (background-color) and colors.brand-600 (background-color)']);
  });
  it("one pair meeting under several shorts is one clash listing the classes", () => {
    const { clashes } = utilityNames({ colors: { include: { properties: ["border", "outline"] } }, borders: true }, catalogue, ["colors.thin", "borders.width.thin"]);
    expect(clashes).toHaveLength(1);
    expect(clashes[0]!.names).toEqual(["border-thin", "outline-thin"]);
    expect(clashes[0]!.problem).toBe('the utility classes "border-thin", "outline-thin" would be printed for two tokens, colors.thin and borders.width.thin');
  });
  it("the build reports it as name.clash, whichever adapters (none here), with both paths", async () => {
    const r = await build(theme, { prefix: "df" });
    const clash = r.messages.filter((m) => m.code === "name.clash");
    expect(clash).toHaveLength(1);
    expect(clash[0]).toMatchObject({
      level: "error",
      path: "utilities.typography",
      problem: 'the utility class "df-text-sm" would be printed for two tokens, colors.sm (color) and typography.fontSize.sm (font-size)',
      fix: "rename one of the two tokens, or leave one out of its family with exclude",
    });
  });
  it("no clash when the families that meet are not both listed", async () => {
    const r = await build({ ...theme, utilities: { colors: true } }, { prefix: "df" });
    expect(r.messages.filter((m) => m.code === "name.clash")).toEqual([]);
  });
});

describe("adding a token renames nothing (ADR 0007 decision 4)", () => {
  const all = Object.fromEntries(FAMILIES.map((f) => [f, true]));
  const byValue = (tokens: readonly string[]): Map<string, string> =>
    new Map(utilityNames(all, catalogue, tokens, { prefix: "df" }).names.map((n) => [`${n.family}|${n.property}|${n.short ?? ""}|${n.token ?? `kw:${n.keyword}`}|${n.negative ? "-" : ""}`, n.name] as const));
  it.each([
    ["a step in a short domain", "layout.spacing.xl"],
    ["a token that sorts first", "colors.aaa"],
    ["a domain root", "layout.sizes"],
    ["a token of a later domain", "layout.spacing.xs"],
    ["a new domain", "effects.blur.sm"],
  ])("%s: the old names are a subset of the new, byte-equal", (_, added) => {
    const before = byValue(TOKENS);
    const after = byValue([...TOKENS, added]);
    for (const [k, n] of before) expect(after.get(k), k).toBe(n);
    const names = new Set(after.values());
    for (const n of before.values()) expect(names.has(n)).toBe(true);
    expect(after.size).toBeGreaterThan(before.size);
  });
});

describe("the worked example's tokens, every family listed: names, no error", () => {
  it.each([
    ["the worked example", golden("theme", "theme.ts"), 3236, ["df-p-md", "df-flex", "df-rounded-full", "df-w-full"]],
    ["the extras shapes (brands, utilities)", golden("extras", "theme", "shapes.ts"), 341, ["df-flex", "df-w-full"]],
  ])("%s", async (_, file, COUNT, samples) => {
    const theme = (await import(pathToFileURL(file).href)).default as Record<string, unknown>;
    const r = await build({ ...theme, utilities: Object.fromEntries(FAMILIES.map((f) => [f, true])) }, { prefix: "df" });
    expect(r.model, r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`).join("\n")).toBeDefined();
    expect(r.messages.filter((m) => m.code === "name.clash")).toEqual([]);
    const { names, clashes } = utilityNames(Object.fromEntries(FAMILIES.map((f) => [f, true])), catalogue, r.model!.tokens.map((t) => t.path), { prefix: "df", values: tokenValues(r.model!.tokens) });
    expect(clashes).toEqual([]);
    expect(names.length).toBe(COUNT);
    const set = new Set(names.map((n) => n.name));
    for (const n of samples) expect(set.has(n), n).toBe(true);
  });
});

describe("the clash check reads the brands' tokens (ADR 0003: a brand changes values; it may add a font family, nothing else)", () => {
  const base = { format: 2, typography: { fontWeight: { bold: 700 }, fontFamily: { sans: "Inter, sans-serif" } }, colors: { ink: "#111111" }, utilities: { typography: true } };
  const run = async (brands: object) => (await build({ ...base, brands } as never, { adapters: [] } as never)).messages;
  it("a brand cannot add a colour (merge.scoped-structure), so only a family can add a class", async () => {
    const m = await run({ acme: { colors: { fresh: "#222222" } } });
    expect(m.filter((x) => x.level === "error").map((x) => x.code)).toEqual(["merge.scoped-structure"]);
  });
  it("a font family added by a brand that is named like a weight clashes: font-bold", async () => {
    const m = await run({ acme: { typography: { fontFamily: { bold: "Bold Sans, sans-serif" } } } });
    expect(m.filter((x) => x.code === "name.clash").map((x) => x.problem)).toEqual([expect.stringContaining('font-bold"')]);
  });
});
