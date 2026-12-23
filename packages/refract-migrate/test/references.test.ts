// Step 216b (M1.T7.S8 part b): `references` finishes the migrated theme (every reference a full 0.2 path), and `externals` renames the theme-level keys. 0.1's own rules for a relative reference
// (a bare name is the same property's variant, `"base"` the property, a dotted path absolute, a recipe field a bare token name) were checked against 0.1's dist by a scratch script, not here.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { parseJson } from "@theme-registry/refract/build";
import { migrateWith, PASSES, renamesOf, renderReport } from "../src/index.ts";
import { migrate as migrateAll } from "../src/index.ts";
import type { Pass } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
// 216b's tests read the references inside 0.1's recipes as written: they run every pass but `components` (217), which makes the recipes mixins; the last describe checks the same references reach them.
const BEFORE_217 = PASSES.filter((p) => p.name !== "components");
const migrate = (t: R, o: Parameters<typeof migrateAll>[1] = {}): ReturnType<typeof migrateAll> => migrateWith(BEFORE_217, t, o);
const text = readFileSync(`${__dirname}/fixtures/0.1/references.json`, "utf8");
const fixture = (): R => JSON.parse(text) as R;
const errorsOf = async (raw: unknown): Promise<string[]> => {
  const b = await build(raw as never, { prefix: "df", adapters: [] } as never, { json: true } as never);
  return b.messages.filter((m) => m.level === "error").map((m) => `${m.path ?? ""}: ${m.problem}`);
};

const RESOLVED: { at: (string | number)[]; was: string; now: string }[] = [
  { at: ["colors", "brand", "pressed", "ref"], was: "colors.brand.hover", now: "colors.brand.hover" },
  { at: ["colors", "link", "again", "ref"], was: "colors.link.hover", now: "colors.link.hover" },
  { at: ["colors", "accent", "ref"], was: "colors.brand.complement", now: "colors.brand-complement" },
  { at: ["colors", "onHover", "ref"], was: "colors.brand.hover.text", now: "colors.brand.text" },
  { at: ["typography", "fontSize", "big", "ref"], was: "typography.fontSize.lg", now: "typography.fontSize.lg" },
  { at: ["typography", "fontSize", "same", "ref"], was: "typography.fontSize", now: "typography.fontSize" },
  { at: ["components", "recipes", "buttons", "primary", "css", "color", "ref"], was: "colors.brand.complement", now: "colors.brand-complement" },
  { at: ["components", "recipes", "buttons", "primary", "css", "outlineColor", "join", 1, "ref"], was: "colors.brand.hover.text", now: "colors.brand.text" },
  { at: ["components", "recipes", "buttons", "primary", "css", "background", "ref"], was: "colors.sage.900", now: "colors.sage.900" },
  { at: ["colors", "recipes", "solid", "primary", "background"], was: "colors.brand", now: "colors.brand" },
  { at: ["colors", "recipes", "solid", "primary", "color"], was: "colors.brand.text", now: "colors.brand.text" },
  { at: ["colors", "recipes", "solid", "primary", "borderColor"], was: "colors.brand.complement", now: "colors.brand-complement" },
  { at: ["typography", "recipes", "heading", "h1", "fontSize"], was: "typography.fontSize.3xl", now: "typography.fontSize.3xl" },
  { at: ["typography", "recipes", "heading", "h1", "lineHeight"], was: "typography.lineHeight.tight", now: "typography.lineHeight.tight" },
  { at: ["typography", "recipes", "heading", "h1", "fontFamily"], was: "typography.fontFamily", now: "typography.fontFamily" },
  { at: ["layout", "recipes", "padding", "card", "paddingY"], was: "layout.spacing.md", now: "layout.spacing.md" },
  { at: ["layout", "recipes", "padding", "card", "paddingX"], was: "layout.spacing.none", now: "layout.spacing.none" },
  { at: ["layout", "recipes", "padding", "card", "gap"], was: "layout.spacing", now: "layout.spacing" },
  { at: ["effects", "recipes", "card", "x", "boxShadow"], was: "effects.shadow.lift", now: "effects.shadow.lift" },
  { at: ["effects", "shadow", "base", "color"], was: "colors.brand.complement", now: "colors.brand-complement" },
  { at: ["effects", "shadow", "variants", "lift", "color"], was: "colors.brand.hover.text", now: "colors.brand.text" },
  { at: ["effects", "gradient", "variants", "fade", "stops", 0, "color"], was: "colors.brand.complement", now: "colors.brand-complement" },
  { at: ["borders", "recipes", "frame", "card", "color"], was: "colors.brand.complement", now: "colors.brand-complement" },
  { at: ["borders", "recipes", "frame", "card", "radius"], was: "borders.radius", now: "borders.radius" },
];
const at = (root: R, path: (string | number)[]): unknown => path.reduce<any>((n, k) => n?.[k], root); // eslint-disable-line @typescript-eslint/no-explicit-any

describe("1. references are full 0.2 paths", () => {
  const out = migrate(fixture());
  const raw = out.raw as R;

  it("each reference of the fixture is the path 0.1 resolved it to, under 0.2's names", () => {
    const renames = [...renamesOf(fixture())];
    const renamed = (p: string): string => renames.reduce((q, [from, to]) => (q === from || q.startsWith(`${from}.`) ? to + q.slice(from.length) : q), p);
    for (const r of RESOLVED) {
      // a structured colour is written as a reference: 0.2 reads a bare path there as a literal colour
      if (r.at[r.at.length - 1] === "color" && r.now.startsWith("colors.") && !r.at.includes("recipes")) expect(at(raw, r.at), r.at.join(".")).toEqual({ ref: r.now });
      else expect(at(raw, r.at), r.at.join(".")).toBe(r.now);
      expect(renamed(r.was), `${r.was} under 0.2's names`).toBe(r.now);
    }
    // untouched: a colour that is no palette, and a literal that looks like a step, are CSS
    expect(raw.colors.recipes.solid.primary).toMatchObject({ outlineColor: "white", fill: "900" });
    expect(out.rewrites["reference"]).toBeGreaterThanOrEqual(12);
    expect(out.items.filter((i) => i.kind === "ambiguous-ref")).toEqual([]);
  });

  it("the migrated fixture builds, but for what 217 and S13 own (recipes, components, structured effects and borders)", async () => {
    const m = structuredClone(out.raw) as R;
    for (const d of ["colors", "typography", "layout"]) delete m[d].recipes;
    delete m.components;
    delete m.effects;
    delete m.borders;
    expect(await errorsOf(m)).toEqual([]);
  });
});

describe("1b. the plain alias of `base`", () => {
  it("is the enclosing token's own path, for typography and for a colour mode entry", async () => {
    const t = migrate({ typography: { fontSize: { base: 16, variants: { lg: 20, same: { ref: "base" } } } }, colors: { link: { base: "#1c7ed6", variants: { x: "#000000" }, modes: [{ mode: "dark", ref: "base" }] } } });
    expect((t.raw as R).typography.fontSize.same).toEqual({ ref: "typography.fontSize" });
    expect((t.raw as R).colors.link.modes.theme.dark).toEqual({ ref: "colors.link" });
    expect(await errorsOf({ format: 2, typography: (t.raw as R).typography })).toEqual([]);
  });
});

describe("2. a reference that resolves to no token (Q1210)", () => {
  // 0.1 rejects these themes (a `ref` at a token that does not exist fails its build), so there is no 0.1 resolution to compare with
  const steps = (): R => ({ a: { base: "#336699", steps: [900] }, b: { base: "#996633", steps: [900] } });
  const located = parseJson(text, "references.json");

  it("a { ref } two or more tokens end in is kept as written and listed once with its candidates", () => {
    const m = migrate({ colors: steps(), components: { recipes: { b: { p: { css: { background: { ref: "900" } } } } } } });
    const items = m.items.filter((i) => i.kind === "ambiguous-ref");
    expect(items.map((i) => i.path)).toEqual(["components.recipes.b.p.css.background.ref"]);
    expect(items[0]!.entries).toEqual(["colors.a.900", "colors.b.900"]);
    expect((m.raw as R).components.recipes.b.p.css.background).toEqual({ ref: "900" });
  });

  it("a literal in a recipe is never one (fill: \"900\", colorScheme: \"dark\"), and one candidate or none is kept with no item", () => {
    const lit = migrate({ colors: { ...steps(), recipes: { s: { p: { fill: "900", colorScheme: "dark", background: "a" } } } } });
    expect(lit.items.filter((i) => i.kind === "ambiguous-ref")).toEqual([]);
    expect((lit.raw as R).colors.recipes.s.p).toEqual({ fill: "900", colorScheme: "dark", background: "colors.a" });
    const one = migrate({ colors: { a: { base: "#336699", steps: [900] } }, components: { recipes: { b: { p: { css: { background: { ref: "900" } } } } } } });
    expect(one.items.filter((i) => i.kind === "ambiguous-ref")).toEqual([]);
    expect((one.raw as R).components.recipes.b.p.css.background).toEqual({ ref: "900" });
    const none = migrate({ colors: { a: { base: "#336699" }, b: { ref: "nope" } } });
    expect((none.raw as R).colors.b).toEqual({ ref: "nope" });
    expect(none.items.filter((i) => i.kind === "ambiguous-ref")).toEqual([]);
  });

  it("a bare name 216a would complete to a token the palette lacks is kept as 0.1 wrote it", () => {
    const m = migrate({ colors: { a: { base: "#336699", variants: { deep: { ref: "900" } } }, ...{ b: { base: "#996633", steps: [900] }, c: { base: "#663399", steps: [900] } } } });
    expect((m.raw as R).colors.a.deep).toEqual({ ref: "900" });
    expect(m.items.filter((i) => i.kind === "ambiguous-ref").map((i) => i.entries)).toEqual([["colors.b.900", "colors.c.900"]]);
    // where the palette has it, it is completed
    const ok = migrate({ colors: { a: { base: "#336699", steps: [900], variants: { deep: { ref: "900" } } } } });
    expect((ok.raw as R).colors.a.deep).toEqual({ ref: "colors.a.900" });
  });

  it("the item line has the 0.1 source line, and more than 8 candidates are cut with a count", () => {
    const colors: R = {};
    for (let i = 0; i < 10; i++) colors[`p${i}`] = { base: "#336699", steps: [900] };
    const m = migrate({ colors, components: { recipes: { b: { p: { css: { background: { ref: "900" } } } } } } }, { file: "t.json" });
    const item = m.items.find((i) => i.kind === "ambiguous-ref")!;
    expect(item.entries).toHaveLength(9);
    expect(item.entries[8]).toBe("and 2 more");
    const withLines = migrate(JSON.parse(text) as R, { file: "references.json", locate: located.locate });
    const rename = withLines.items.find((i) => i.kind === "rename")!;
    expect(rename.source.line).toBeGreaterThan(0);
    expect(renderReport({ items: m.items, deltaE: 2 })).toContain("ambiguous-ref: components.recipes.b.p.css.background.ref");
  });
});

describe("3. externals and nesting", () => {
  const out = migrate(fixture());
  const raw = out.raw as R;
  it("extends.prefix is external.prefix, a --var external is { var }, a path external stays as written, nesting is dropped; each kind is counted on its own", () => {
    expect(raw.external).toEqual({ prefix: "ds" });
    expect(raw).not.toHaveProperty("extends");
    expect(raw.colors.parent).toEqual({ var: "--mat-sys-surface" });
    expect(raw.colors.named).toEqual({ external: "colors.brand" });
    expect(raw).not.toHaveProperty("modes");
    expect(out.rewrites).toMatchObject({ external: 1, var: 1, nesting: 1 });
  });
  it("only nesting goes from modes, an empty extends is dropped and counted, and a var external keeps its other keys", () => {
    const m = migrate({ modes: { nesting: ["theme"], size: ["sm", "lg"] }, extends: {}, colors: { s: { external: "--x", text: "#fff" } } });
    expect((m.raw as R).modes).toEqual({ size: ["sm", "lg"] });
    expect(m.raw).not.toHaveProperty("extends");
    expect((m.raw as R).colors.s).toEqual({ var: "--x", text: "#fff" });
    expect(m.rewrites).toMatchObject({ extends: 1, var: 1, nesting: 1 });
  });
});

describe("4. the finishing pass", () => {
  const first: Pass = { name: "first", run: (ctx) => ctx.set(["a"], { b: 1 }) };
  it("only a finishing pass may edit, only what a pass wrote, and never a key that is not there", () => {
    const sneaky: Pass = { name: "sneaky", run: (ctx) => ctx.edit(["a"], 1) };
    expect(() => migrateWith([sneaky], {})).toThrow(/finishing pass/);
    const late: Pass = { name: "late", finishing: true, run: (ctx) => ctx.edit(["a"], 1) };
    expect(() => migrateWith([late], {})).toThrow(/no pass wrote/);
    const adds: Pass = { name: "adds", finishing: true, run: (ctx) => ctx.edit(["a", "c"], 1) };
    expect(() => migrateWith([first, adds], {})).toThrow(/never adds a key/);
    const ok: Pass = { name: "ok", finishing: true, run: (ctx) => ctx.edit(["a", "b"], 2) };
    expect(migrateWith([first, ok], {}).raw).toEqual({ format: 2, a: { b: 2 } });
  });
  it("the tree is read only, a finishing pass cannot set, and a finishing pass comes last", () => {
    const writes: Pass = { name: "writes", finishing: true, run: (ctx) => void ((ctx.tree["a"] as R)["b"] = 3) };
    expect(() => migrateWith([first, writes], {})).toThrow(/read only/);
    const sets: Pass = { name: "sets", finishing: true, run: (ctx) => ctx.set(["z"], 1) };
    expect(() => migrateWith([first, sets], {})).toThrow(/ctx.set/);
    const fin: Pass = { name: "fin", finishing: true, run: () => undefined };
    expect(() => migrateWith([fin, first], {})).toThrow(/finishing pass fin: a finishing pass comes last/);
  });
  it("an item under a value a pass restructured takes the line of the nearest 0.1 ancestor", () => {
    const p: Pass = { name: "p", run: (ctx) => { ctx.set(["a"], { moved: 1 }, ["a"]); ctx.item({ kind: "rename", path: "a.moved", what: "w", fix: "f" }); } };
    const locate = ((path: string) => (path === "a" ? { line: 7 } : undefined)) as never;
    expect(migrateWith([p], { a: { old: 1 } }, { file: "t.json", locate }).items[0]!.source.line).toBe(7);
  });
  it("references runs after carry, the same input gives the same output, and a theme with no reference to change is unchanged", () => {
    expect(PASSES.map((p) => p.name)).toEqual(["values", "structures", "domains", "externals", "components", "media", "carry", "references"]);
    expect(JSON.stringify(migrate(fixture()).raw)).toBe(JSON.stringify(migrate(fixture()).raw));
    expect(migrate({ colors: { a: "#ffffff", b: { base: "#000000", variants: { x: "#111111" } } } }).rewrites["reference"]).toBeUndefined();
  });
});

describe("5. with the components pass (217)", () => {
  it("the references reach the mixins and the components, renamed", () => {
    const raw = migrateAll(fixture()).raw as R;
    expect(raw.colors.mixins.solid.primary.css).toMatchObject({ background: { ref: "colors.brand" }, color: { ref: "colors.brand.text" }, borderColor: { ref: "colors.brand-complement" }, outlineColor: "white", fill: "900" });
    expect(raw.typography.mixins.heading.h1.css).toMatchObject({ fontSize: { ref: "typography.fontSize.3xl" }, fontFamily: { ref: "typography.fontFamily" } });
    expect(raw.layout.mixins.padding.card.css).toMatchObject({ paddingBlock: { ref: "layout.spacing.md" }, gap: { ref: "layout.spacing" } });
    expect(JSON.stringify(raw.components)).toContain('"ref":"colors.brand-complement"');
    expect(JSON.stringify(raw.components)).not.toContain("colors.brand.complement");
  });
});
