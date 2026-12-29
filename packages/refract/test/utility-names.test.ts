// M2.5.T1.S2 (step 109): utility names, the value part (ADR 0007 decision 4; Q420, Q421), read off the published catalogue (`schema/catalogue.v1.json`) and the theme's token paths.
import { describe, expect, it } from "vitest";
import { pathToFileURL } from "node:url";
import { golden } from "@theme-registry/theme-fixtures";
import catalogueJson from "../schema/catalogue.v1.json";
import type { CatalogueData } from "../src/query";
import { build } from "../src/build";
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
    expect(fails({ short: "text", token: "layout.spacing.md" })).toMatchObject({ kind: "unknown-short" });
    expect(name({ property: "color", token: "layout.spacing.md" })).toBe("text-layout-spacing-md");
  });
});

describe("utilityName: a keyword and a token of one name", () => {
  const tokens = [...TOKENS, "layout.sizes.full", "layout.spacing.auto", "typography.fontSize.current"];
  it("the keyword wins (form 1 comes first): w-full stays the keyword, and the token layout.sizes.full takes its full path", () => {
    expect(name({ property: "width", keyword: "full" }, {}, tokens)).toBe("w-full");
    const t = utilityName({ property: "width", token: "layout.sizes.full" }, catalogue, tokens);
    expect(t).toMatchObject({ name: "w-layout-sizes-full", form: 3 });
    // its negative follows it
    expect(name({ property: "margin", token: "layout.spacing.auto", negative: true }, {}, tokens)).toBe("-m-layout-spacing-auto");
    expect(name({ property: "margin", token: "layout.spacing.auto" }, {}, tokens)).toBe("m-layout-spacing-auto");
  });
  it("any keyword of the short counts, whichever property it serves (text-current is color's)", () => {
    expect(name({ short: "text", token: "typography.fontSize.current" }, {}, tokens)).toBe("text-typography-font-size-current");
  });
  it("utilityNames: no clash, the keyword and the token each have a class", () => {
    const { clashes, names } = utilityNames({ sizing: true, radii: true }, catalogue, [...tokens, "borders.radius.full"]);
    expect(clashes).toEqual([]);
    const set = new Set(names.map((n) => n.name));
    for (const n of ["w-full", "w-layout-sizes-full", "rounded-full", "rounded-borders-radius-full"]) expect(set.has(n), n).toBe(true);
  });
  it("a keyword of another property (text-left is text-align's) and a token named like it is a clash", () => {
    const { clashes } = utilityNames({ colors: true, typography: true }, catalogue, ["colors.left"]);
    expect(clashes.map((c) => c.problem)).toEqual(['the utility class "text-left" is the keyword text-left (text-align: left) and the token colors.left (color)']);
  });
});

describe("utilityName: the root of a short several properties share", () => {
  it("prints the property's CSS name (font-family, ADR 0007 decision 4): no value picks the property", () => {
    const tokens = ["typography.fontFamily", "typography.fontWeight", "borders.width", "colors"];
    expect(name({ property: "fontFamily", token: "typography.fontFamily" }, {}, tokens)).toBe("font-family");
    expect(name({ short: "font", token: "typography.fontWeight" }, {}, tokens)).toBe("font-weight");
    expect(name({ property: "borderWidth", token: "borders.width" }, {}, tokens)).toBe("border-width");
    expect(utilityNames({ typography: true, borders: true }, catalogue, tokens).clashes).toEqual([]);
  });
  it("a short of one property keeps the bare short (p, rounded)", () => {
    expect(name({ property: "borderRadius", token: "borders.radius" }, {}, ["borders.radius"])).toBe("rounded");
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
    for (const n of ["p-md", "px-sm", "m-auto", "-m-md", "gap-md", "p", "bg-ink", "text-ink", "bg-brand-600", "border-ink", "text-current"]) expect(set.has(n), n).toBe(true);
    expect(set.has("text-sm"), "typography is not in the starter set").toBe(false);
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
      fix: "rename one of the two tokens (nothing is renamed for you, so adding a token never changes a class), or leave one out of its family with exclude",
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
    ["the worked example", golden("theme", "theme.ts")],
    ["the extras shapes (brands, utilities)", golden("extras", "theme", "shapes.ts")],
  ])("%s", async (_, file) => {
    const theme = (await import(pathToFileURL(file).href)).default as Record<string, unknown>;
    const r = await build({ ...theme, utilities: Object.fromEntries(FAMILIES.map((f) => [f, true])) }, { prefix: "df" });
    expect(r.model, r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}: ${m.problem}`).join("\n")).toBeDefined();
    expect(r.messages.filter((m) => m.code === "name.clash")).toEqual([]);
    const { names, clashes } = utilityNames(Object.fromEntries(FAMILIES.map((f) => [f, true])), catalogue, r.model!.tokens.map((t) => t.path), { prefix: "df" });
    expect(clashes).toEqual([]);
    expect(names.length).toBeGreaterThan(100);
  });
});
