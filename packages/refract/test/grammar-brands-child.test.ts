// M1.T1.S16 (step 78a): `brands`, the child markers `$new` / `$replace`, two breakpoints with one width.
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { golden } from "@theme-registry/theme-fixtures";
import { describe, expect, expectTypeOf, it } from "vitest";
import { checkShape, emitJsonSchema } from "../src/core/schema/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import type { AnyNode } from "../src/core/schema/index";
import type { RawThemePartial, RawTheme as RawThemeType } from "../src/index";

const theme = (o: object) => ({ format: 2, ...o });
const partial = RawTheme.partial();
const errors = (d: unknown, node: AnyNode = RawTheme) => checkShape(node, d).filter((m) => m.level === "error");
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validatePartial = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(partial));
/** Accepted by the runtime check and by Ajv. */
const pass = (d: unknown) => {
  expect(errors(d)).toEqual([]);
  expect(validate(d)).toBe(true);
};
const passP = (d: unknown) => {
  expect(errors(d, partial)).toEqual([]);
  expect(validatePartial(d)).toBe(true);
};
/** Rejected by both; returns the runtime messages. */
const fail = (d: unknown) => {
  const m = errors(d);
  expect(m.length).toBeGreaterThan(0);
  expect(validate(d)).toBe(false);
  return m;
};
const failP = (d: unknown) => {
  const m = errors(d, partial);
  expect(m.length).toBeGreaterThan(0);
  expect(validatePartial(d)).toBe(false);
  return m;
};
const brand = (b: unknown) => theme({ brands: { b } });

describe("1. brands", () => {
  it("accepts a seed, a route, a font family", () => {
    pass(theme({ brands: { blue: { colors: { brand: "#2563eb" } } } }));
    pass(theme({ brands: { blue: { colors: { brand: "#2563eb" }, route: "island" } } }));
    pass(theme({ brands: { blue: { colors: { brand: "#000" }, route: "island" } } }));
    pass(theme({ brands: { blue: { typography: { fontFamily: { base: "Georgia, serif" } }, $description: "serif" } } }));
    pass(theme({ brands: { "blue-2": { layout: { spacing: { base: 4 } } }, green: { borders: { radius: 4 } } } }));
  });
  it("default is reserved, with the rule", () => {
    const m = fail(theme({ brands: { default: { colors: { brand: "#000" } } } }));
    expect(m[0]!.problem + m[0]!.fix).toContain("default");
    expect(m[0]!.fix).toContain("name the brand");
  });
  it("kebab-unique names", () => {
    // refine-only (Ajv can't compare kebab forms): the runtime check alone
    const m = errors(theme({ brands: { fooBar: { colors: { brand: "#000" } }, "foo-bar": { colors: { brand: "#000" } } } }));
    expect(m.map((x) => x.path)).toEqual(["brands.foo-bar"]);
    expect(m[0]!.problem).toContain("print the same name");
  });
  it("an entry that holds more than values is refused with its rule", () => {
    const cases: [string, unknown, RegExp][] = [
      ["globals", { globals: {} }, /put element rules in the theme, or make the brand a child file/],
      ["external", { external: { prefix: "x" } }, /external is the theme's/],
      ["extends", { extends: "x" }, /extends this theme already/],
      ["modes", { modes: {} }, /make it a child file with a themes entry/],
      ["states", { states: {} }, /child file/],
      ["components", { components: {} }, /child file/],
      ["utilities", { utilities: {} }, /child file/],
      ["brands", { brands: {} }, /child file/],
      ["presets", { presets: {} }, /child file/],
      ["breakpoints", { breakpoints: { md: 768 } }, /a media or container query can't read a variable/],
      ["rootSize", { rootSize: 16 }, /breakpoints or container sizes/],
      ["queryUnit", { queryUnit: "px" }, /breakpoints or container sizes/],
      ["containers", { containers: { card: {} } }, /breakpoints or container sizes/],
    ];
    for (const [key, entry, re] of cases) {
      const m = fail(brand({ colors: { brand: "#000" }, ...(entry as object) }));
      const hit = m.find((x) => x.path === `brands.b.${key}`);
      expect(hit, key).toBeDefined();
      expect(`${hit!.problem}; ${hit!.fix}`, key).toMatch(re);
    }
  });
  it("fontFaces inside a brand's typography is the theme root's", () => {
    const m = errors(brand({ typography: { fontFaces: { Inter: "/fonts/inter.woff2" } } }));
    expect(m.map((x) => x.path)).toEqual(["brands.b.typography.fontFaces"]);
    expect(m[0]!.problem).toContain("set once, at the theme root");
  });
  it("a brand changes token values only (Q575): no null, $new, $replace, mixins or structure settings", () => {
    const refused = (b: unknown, path: string, re: RegExp) => {
      for (const node of [RawTheme, partial]) {
        const m = errors({ format: 2, brands: { b } }, node);
        const hit = m.find((x) => x.path.replace(/\["([^"]+)"\]/g, ".$1") === path);
        expect(hit, `${path} in ${node === RawTheme ? "full" : "child"}`).toBeDefined();
        expect(`${hit!.problem}; ${hit!.fix}`).toMatch(re);
      }
    };
    const only = /a brand changes token values only.*make it a child file with a themes entry/;
    refused({ colors: { accent: null } }, "brands.b.colors.accent", only);
    refused({ colors: { brand: { base: "#000", hover: null } } }, "brands.b.colors.brand.hover", only);
    refused({ colors: { accent: { base: "#000", $new: true } } }, "brands.b.colors.accent.$new", only);
    refused({ colors: { accent: { base: "#000", $replace: true } } }, "brands.b.colors.accent.$replace", only);
    refused({ colors: { mixins: { solid: { css: { color: "red" } } } } }, "brands.b.colors.mixins", only);
    for (const k of ["columns", "stacks", "grids", "container"]) refused({ layout: { [k]: {} } }, `brands.b.layout.${k}`, only);
    refused({ colors: { brand: "#000" }, typography: { fontFaces: { Inter: "/f.woff2" } } }, "brands.b.typography.fontFaces", /set once, at the theme root/);
    // a partial value is fine: base only, one child
    pass(brand({ colors: { brand: { base: "#000" } } }));
    pass(brand({ colors: { brand: { hover: { base: "#111" } } } }));
  });
  it("an entry with no non-empty domain is shape.empty", () => {
    for (const b of [{ colors: {} }, { $description: "x" }, { route: "island" }, { colors: { $description: "x" } }]) {
      expect(errors(brand(b)).map((m) => m.code)).toContain("shape.empty");
    }
  });
  it("brands: \"island\" and a bare value point at the form", () => {
    expect(errors(theme({ brands: "island" }))[0]!.fix).toContain("refract.config's key");
    expect(errors(brand("#2563eb"))[0]!.fix).toContain('{ colors: { brand: "#2563eb" } }');
  });
  it("the types: brands has no default; a brand token has no marker in its domain slots' keys", () => {
    // @ts-expect-error default is the parent's value
    const d: RawThemeType = { format: 2, brands: { default: { colors: { brand: "#000" } } } };
    expect(d).toBeDefined();
  });
  it("fontFaces inside a brand is refused in a child theme as well", () => {
    const m = errors({ format: 2, brands: { b: { typography: { fontFaces: { Inter: "/f.woff2" } } } } }, partial);
    expect(m.map((x) => x.path)).toEqual(["brands.b.typography.fontFaces"]);
  });
  it("an empty entry is shape.empty; route is island only", () => {
    expect(fail(brand({})).map((m) => m.code)).toContain("shape.empty");
    fail(brand({ colors: { brand: "#000" }, route: "mode" }));
    fail(theme({ brands: {} }));
  });
  it("the entry takes the child grammar of the theme's domains: an unknown key is refused", () => {
    fail(brand({ colours: { brand: "#000" } }));
    fail(brand({ colors: { brand: { base: "#000", nope: 1, "$bad": 1 } } }));
  });
  it("a child theme: null removes a brand", () => {
    passP({ format: 2, brands: { blue: null } });
    passP({ format: 2, brands: { blue: { colors: { brand: "#2563eb" } } } });
    failP({ format: 2, brands: { default: null } });
  });
});

describe("2. child markers", () => {
  it("a partial takes $new and $replace on a token, a child, a component, a part, a mixin", () => {
    passP({ format: 2, colors: { brand: { base: "#000", $new: true }, accent: { base: "#111", $replace: true, hover: { base: "#222", $new: true } } } });
    passP({ format: 2, colors: { brand: { base: "#000", $new: true } } });
    passP({ format: 2, components: { card: { $new: true, parts: { root: { css: { color: "red" } }, label: { $new: true, css: { color: "blue" } } } } } });
    passP({ format: 2, components: { chip: { $replace: true, css: { color: "red" } } } });
    passP({ format: 2, components: { mixins: { rounded: { $new: true, css: { borderRadius: "4px" } } } } });
    passP({ format: 2, layout: { mixins: { stack: { $replace: true, css: { display: "grid" } } } } });
  });
  it("$new: false and $replace: false are errors: remove the key", () => {
    for (const k of ["$new", "$replace"]) {
      const d = { format: 2, colors: { brand: { base: "#000", [k]: false } } };
      const m = failP(d);
      expect(m[0]!.fix).toBe("remove the key");
    }
    failP({ format: 2, components: { card: { $new: false, parts: { root: { css: {} } } } } });
  });
  it("marker slips: alone, together, a wrong value, a wrong place", () => {
    const m = (d: unknown) => errors({ format: 2, ...(d as object) }, partial).map((x) => `${x.problem} / ${x.fix}`).join("\n");
    expect(m({ colors: { a: { $new: true } } })).toContain("an added token needs a value");
    expect(m({ colors: { a: { base: "#000", $new: true, $replace: true } } })).toContain("one or the other: $new adds, $replace replaces what the parent has");
    expect(m({ colors: { a: { base: "#000", $new: "yes" } } })).toContain("write $new: true");
    expect(m({ components: { c: { $new: true } } })).toContain("an added component needs its content");
    for (const d of [{ colors: { $new: true } }, { globals: { $new: true } }, { components: { card: { axes: { size: { $new: true } }, parts: { root: {} } } } }]) expect(m(d)).toContain("markers go on a token, a token child, a component, a part, a mixin or an axis value");
    // a child writes the token form to mark a bare value; a bare value with a marker is the token form
    passP({ format: 2, colors: { a: { base: "#000", $new: true } } });
  });
  it("a full theme refuses both: only a child theme marks", () => {
    for (const k of ["$new", "$replace"]) {
      for (const d of [
        theme({ colors: { brand: { base: "#000", [k]: true } } }),
        theme({ colors: { brand: { base: "#000", hover: { base: "#111", [k]: true } } } }),
        theme({ components: { card: { [k]: true, parts: { root: { css: { color: "red" } } } } } }),
        theme({ components: { card: { [k]: true, css: { color: "red" } } } }),
        theme({ components: { card: { parts: { root: { [k]: true, css: { color: "red" } } } } } }),
        theme({ components: { mixins: { m: { [k]: true, css: { color: "red" } } } } }),
      ]) {
        const m = fail(d);
        expect(m.some((x) => x.fix?.includes("only a child theme marks additions or replacements"))).toBe(true);
      }
    }
  });
  it("the TS types: RawThemePartial carries them as true, RawTheme does not", () => {
    const ok: RawThemePartial = { format: 2, extends: "./parent.json", colors: { brand: { base: "#000", $new: true } }, components: { card: { $replace: true, parts: { root: {} } } }, brands: { blue: null } };
    expect(ok).toBeDefined();
    // @ts-expect-error only true
    const bad: RawThemePartial = { format: 2, colors: { brand: { base: "#000", $new: false } } };
    expect(bad).toBeDefined();
    // A full theme's token has an index signature for its children, so TS admits `$new` there (the types are a superset; the check refuses it).
    // @ts-expect-error a brand holds values only
    const wide: RawThemeType = { format: 2, brands: { b: { globals: {} } } };
    expect(wide).toBeDefined();
    const brandOk: RawThemeType = { format: 2, brands: { blue: { colors: { brand: "#2563eb" }, route: "island" } } };
    expectTypeOf(brandOk).toEqualTypeOf<RawThemeType>();
    // @ts-expect-error route is island only
    const mode: RawThemeType = { format: 2, brands: { b: { colors: {}, route: "mode" } } };
    expect(mode).toBeDefined();
  });
});

describe("3. breakpoints with one width", () => {
  it("two names with one width are an error naming both", () => {
    const m = errors(theme({ breakpoints: { md: 768, tablet: "48rem" } }));
    expect(m.map((x) => x.path)).toEqual(["breakpoints.tablet"]);
    expect(m[0]!.problem).toContain('"md"');
    expect(m[0]!.problem).toContain('"tablet"');
    expect(m[0]!.problem).toContain("same width");
    expect(errors(theme({ breakpoints: { a: "48em", b: "48rem", c: 768 } })).length).toBe(2);
  });
  it("distinct widths, and a width of 0, pass; Ajv does not carry the rule", () => {
    pass(theme({ breakpoints: { base: 0, md: 768, lg: "64rem" } }));
    pass(theme({ breakpoints: { md: 768, lg: 1024 } }));
    // refine-only: the runtime check refuses it, Ajv accepts the shape
    expect(validate(theme({ breakpoints: { md: 768, tablet: "48rem" } }))).toBe(true);
  });
});

describe("4. the shapes fixture (brands and utilities, golden/extras/*/shapes)", () => {
  // Beside the extras golden, not in it: utilities are not built (M2.5) and a brand adds a mode block, so no expected output exists.
  it("checks clean in TS and JSON, and Ajv agrees", async () => {
    const mod = (await import(pathToFileURL(golden("extras", "theme", "shapes.ts")).href)) as { default: unknown };
    expect(errors(mod.default)).toEqual([]);
    expect(validate(mod.default)).toBe(true);
    const j = JSON.parse(readFileSync(golden("extras", "json", "shapes.json"), "utf8")) as unknown;
    expect(checkShape(RawThemeJson, j).filter((m) => m.level === "error")).toEqual([]);
    expect(new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson))(j)).toBe(true);
  });
});
