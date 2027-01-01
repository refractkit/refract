// Step 111 (M1.T3.S8): the model step. 111a: edges (by value, by reference), `vary` and `dep` over the union of the theme and its brands, the cycle check on the union, and the `form`
// of each token (one test per row of ADR 0008 decision 3's table). 111b: the value per combination of modes (`cells`, `computed`), normalize on seeds, literals and results, a derivation
// over a moded alias, the alternatives warning, `contrast` over a source the build cannot know, and the goldens' values.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { varName } from "./var-name";
import { golden } from "@theme-registry/theme-fixtures";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { mapToSrgb, mappedChroma } from "../src/core/colour/gamut";
import type { ColourValue } from "../src/core/colour/convert";
import { oklchText } from "../src/core/colour/text";
import { resolveValues, valueAt } from "../src/core/build/values";
import { tablesOf } from "../src/core/functions/tables";
import type { Computed, Context, Expr, ThemeModel, Token } from "../src/core/model/types";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
/** The brands as islands: the union graph over the theme and its brands is the same rule on either route; the brand-mode route's entries are step 127's tests (brand-mode.test.ts). */
const ISLANDS = { adapters: [], brands: "island" } as unknown as RefractConfig;
const make = async (theme: R, config: RefractConfig = NONE): Promise<{ r: BuildResult; t: Record<string, Token> }> => {
  // an `{ external }` path needs the parent's prefix to be named (Q796, value.external-no-prefix): the tests that use one share this
  const r = await build({ format: 2, external: { prefix: "host" }, ...theme } as never, config);
  return { r, t: Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x])) };
};
const errors = (r: BuildResult): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
/** A computed colour spelled as the printers will (four decimals): the numeric value is the model's. */
const colour = (c: unknown): ColourValue => (c as { value: ColourValue }).value;
const spelled = (c: unknown): string | undefined => (c === undefined ? undefined : oklchText(colour(c)));
const text = (t: Token): string => spelled(t.computed)!;
const alpha = (path: string, a = 0.5): R => ({ ref: path, modifiers: [{ alpha: a }] });
const MODES = { theme: ["light", "dark"], tone: ["calm", "loud"] };

describe("111a. edges, vary and dep", () => {
  it("an alias reads by reference, a colour derivation by value; a literal reads nothing", async () => {
    const { r, t } = await make({ colors: { seed: "#336699", same: { ref: "colors.seed" }, soft: alpha("colors.seed") } });
    expect(errors(r)).toEqual([]);
    expect(t["colors.seed"]!.reads).toEqual([]);
    expect(t["colors.same"]!.reads).toEqual([{ path: "colors.seed", by: "reference" }]);
    expect(t["colors.soft"]!.reads).toEqual([{ path: "colors.seed", by: "value" }]);
  });

  it("vary follows every edge, dep only the by-value ones, both as the registry orders the modes", async () => {
    const { r, t } = await make({
      modes: MODES,
      colors: {
        ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
        tint: { base: "#cc3366", modes: { tone: { loud: "#ff0044" } } },
        alias: { ref: "colors.ink" },
        soft: alpha("colors.ink"),
        deep: { ref: "colors.soft" },
        both: { ref: "colors.soft", modifiers: [{ contrast: [{ ref: "colors.ink" }, { ref: "colors.tint" }] }] },
      },
    });
    expect(errors(r)).toEqual([]);
    const at = (p: string): R => ({ vary: t[p]!.vary, dep: t[p]!.dep });
    expect(at("colors.ink")).toEqual({ vary: ["theme"], dep: ["theme"] });
    expect(at("colors.alias")).toEqual({ vary: ["theme"], dep: [] }); // var(--ink) follows whichever block is in force
    expect(at("colors.soft")).toEqual({ vary: ["theme"], dep: ["theme"] });
    expect(at("colors.deep")).toEqual({ vary: ["theme"], dep: [] }); // a reference to a derivation that is re-declared
    expect(at("colors.both")).toEqual({ vary: ["theme", "tone"], dep: ["theme", "tone"] }); // theme listed before tone: the registry's order
  });

  it("one graph across brands: vary and dep take a brand's table and edges", async () => {
    const theme = { modes: { theme: ["light", "dark"] }, colors: { ink: "#111111", soft: alpha("colors.ink"), alias: { ref: "colors.soft" } }, brands: { sun: { colors: { ink: { base: "#222222", modes: { theme: { dark: "#dddddd" } } } } } } };
    const { r, t } = await make(theme);
    expect(errors(r)).toEqual([]);
    // the theme has no table on ink; the brand does: the union varies with theme (and the brand mode), and the theme's own soft prints per theme value
    expect(t["colors.soft"]!.vary).toEqual(["theme", "brand"]);
    expect(t["colors.soft"]!.dep).toEqual(["theme", "brand"]);
    expect(t["colors.alias"]!.dep).toEqual([]);
    expect(t["colors.soft"]!.cells!.map((c) => c.modes)).toEqual([{ theme: "light", brand: "default" }, { theme: "light", brand: "sun" }, { theme: "dark", brand: "default" }, { theme: "dark", brand: "sun" }]);
    // the theme's own cells hold one value (its own ink does not vary): the union is the print's shape, each layer's value its own
    const own = t["colors.soft"]!.cells!.filter((c) => c.modes["brand"] === "default");
    expect(own.map((c) => c.computed)).toEqual([own[0]!.computed, own[0]!.computed]);
    expect(t["colors.soft"]!.computed).toEqual(own[0]!.computed);
  });

  it("a cycle that no mode combination shows is an error on the union graph, naming the edges", async () => {
    const { r } = await make({ modes: { theme: ["light", "dark"] }, colors: { a: { base: { ref: "colors.b" }, modes: { theme: { dark: "#222222" } } }, b: { base: "#111111", modes: { theme: { dark: { ref: "colors.a" } } } } } });
    const m = r.messages.filter((x) => x.code === "ref.cycle");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("colors.a reads colors.b");
    expect(m[0]!.problem).toContain("colors.b reads colors.a");
    expect(r.model).toBeUndefined();
  });

  it("a cycle across the theme and a brand names both layers", async () => {
    const { r } = await make({ colors: { a: { ref: "colors.b" }, b: "#111111" }, brands: { sun: { colors: { b: { ref: "colors.a" } } } } });
    const m = r.messages.find((x) => x.code === "ref.cycle")!;
    expect(m.problem).toContain("the theme");
    expect(m.problem).toContain("brands.sun");
  });
});

describe("111a. form: one test per row of the table (ADR 0008 decision 3)", () => {
  const forms = async (colors: R): Promise<Record<string, Token>> => {
    const { r, t } = await make({ colors });
    expect(errors(r)).toEqual([]);
    return t;
  };
  it("a folding kind, resolved: both classes print the resolved value", async () => {
    const t = await forms({ seed: "#336699", soft: alpha("colors.seed") });
    expect(t["colors.soft"]!.form).toEqual({ css: "resolved", values: "resolved" });
  });
  it("a folding kind in a live seed's tree: CSS prints the expression, value outputs the value", async () => {
    const t = await forms({ brand: { base: "#336699", live: true }, soft: alpha("colors.brand"), softer: alpha("colors.soft", 0.2) });
    expect(t["colors.soft"]!.form).toEqual({ css: "expression", values: "resolved" });
    expect(t["colors.softer"]!.form).toEqual({ css: "expression", values: "resolved" });
    expect(t["colors.soft"]!.computed).toBeDefined();
    expect(t["colors.soft"]!.reads).toEqual([{ path: "colors.brand", by: "reference" }]);
  });
  it("over { external } or { var }: CSS prints the expression, value outputs the derivation; no computed", async () => {
    const t = await forms({ page: { external: "colors.surface" }, veil: alpha("colors.page"), flat: { var: "--host-ink", fallback: "#111111" }, tinted: alpha("colors.flat") });
    for (const p of ["colors.veil", "colors.tinted"]) {
      expect(t[p]!.form, p).toEqual({ css: "expression", values: "derivation" });
      expect(t[p]!.computed, p).toBeUndefined();
      expect(t[p]!.cells, p).toBeUndefined();
    }
    expect(t["colors.page"]!.computed).toBeUndefined();
    expect(t["colors.veil"]!.reads).toEqual([{ path: "colors.page", by: "reference" }]);
  });
  it("another kind through functions with a live form: the expression, and the value", async () => {
    const { r, t } = await make({ layout: { sizes: { a: "8px", b: { ref: "layout.sizes.a", modifiers: [{ multiply: 2 }] } } } });
    expect(errors(r)).toEqual([]);
    expect(t["layout.sizes.b"]!.form).toEqual({ css: "expression", values: "resolved" });
    expect(t["layout.sizes.b"]!.computed).toEqual({ kind: "length", value: 16, unit: "px" });
    expect(t["layout.sizes.b"]!.reads).toEqual([{ path: "layout.sizes.a", by: "reference" }]);
  });
  it("another kind through a function with no live form: the resolved value in both", () => {
    // no shipped function of a non-folding kind lacks a live form: a toy table holds one
    const length = { kind: "length" as const, value: 10, unit: "px" as const };
    const tokens: Token[] = [
      { path: "layout.sizes.a", kind: "length", value: { kind: "literal", value: length }, overrides: [], rawPath: "layout.sizes.a" },
      { path: "layout.sizes.b", kind: "length", value: { kind: "derive", fn: "snap", args: [{ kind: "ref", path: "layout.sizes.a" }, { kind: "literal", value: { kind: "number", value: 4 } }] }, overrides: [], rawPath: "layout.sizes.b" },
    ];
    const tables = tablesOf([CORE_SUBSYSTEM, { key: "toy", schema: {}, functions: { snap: { returns: "same", takes: ["length"], live: false, argument: { form: "operand", kind: "number", ref: false, derivation: false, describe: "a step", fix: "a number" }, js: (v: number, step: number) => Math.floor(v / step) * step } } } as never]);
    const out = resolveValues([{ scope: "", tokens, context: { modes: {} } as unknown as Context }], tables, 16).tokens[0]!;
    expect(out[1]!.form).toEqual({ css: "resolved", values: "resolved" });
    expect(out[1]!.reads).toEqual([{ path: "layout.sizes.a", by: "value" }]);
    expect(out[1]!.computed).toEqual({ kind: "length", value: 8, unit: "px" }); // 10 floored to 4s: the function ran
  });
  it("an alias and a literal: an alias prints var(), a literal its value", async () => {
    const t = await forms({ seed: "#336699", same: { ref: "colors.seed" } });
    expect(t["colors.seed"]!.form).toEqual({ css: "resolved", values: "resolved" });
    expect(t["colors.same"]!.form).toEqual({ css: "expression", values: "resolved" });
  });
});

describe("111b. cells, computed and normalize", () => {
  it("cells: one per combination of the modes in vary, in the registry's order; computed is the all-defaults cell; each override its own", async () => {
    const { r, t } = await make({
      modes: MODES,
      colors: { c: { base: "#111111", modes: { theme: { dark: { base: "#222222", modes: { tone: { loud: "#444444" } } } }, tone: { loud: "#333333" } } }, d: alpha("colors.c") },
    });
    expect(errors(r)).toEqual([]);
    const c = t["colors.c"]!;
    expect(c.cells!.map((x) => x.modes)).toEqual([
      { theme: "light", tone: "calm" },
      { theme: "light", tone: "loud" },
      { theme: "dark", tone: "calm" },
      { theme: "dark", tone: "loud" },
    ]);
    const value = (x: { computed?: unknown }): string => spelled(x.computed)!;
    expect(c.computed).toEqual(c.cells![0]!.computed);
    expect(new Set(c.cells!.map(value)).size).toBe(4);
    // each override: its own condition's value, the other modes at their defaults
    const defaults: R = { theme: "light", tone: "calm" };
    for (const o of c.overrides) {
      const own = { ...defaults, ...o.condition.mode };
      expect(value(o), JSON.stringify(o.condition.mode)).toBe(value(c.cells!.find((x) => Object.entries(own).every(([m, v]) => x.modes[m] === v))!));
    }
    // a reference reads the referent's value in the same combination
    const d = t["colors.d"]!;
    expect(d.cells!.map((x) => value(x).replace(" / 0.5", ""))).toEqual(c.cells!.map(value));
  });

  it("a width entry has cells too, one per combination that holds its modes", async () => {
    const { r, t } = await make({ modes: { theme: ["light", "dark"] }, breakpoints: { md: 768 }, layout: { sizes: { w: { base: "8px", modes: { theme: { dark: "12px" } }, when: [{ if: { at: "md" }, value: "16px" }] } } } });
    expect(errors(r)).toEqual([]);
    const o = t["layout.sizes.w"]!.overrides.find((x) => x.condition.at !== undefined)!;
    expect(o.computed).toMatchObject({ kind: "length", value: 16, unit: "px" });
    expect(o.cells!.map((c) => c.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]);
    // the entry's own value in each: 16px, whatever the mode's own cell holds
    expect(o.cells!.map((c) => c.computed)).toEqual([{ kind: "length", value: 16, unit: "px" }, { kind: "length", value: 16, unit: "px" }]);
    expect(t["layout.sizes.w"]!.cells!.map((c) => c.computed)).toEqual([{ kind: "length", value: 8, unit: "px" }, { kind: "length", value: 12, unit: "px" }]);
  });

  it("normalize: a seed outside sRGB is mapped before a derivation reads it; the token's value stays as written", async () => {
    // `adjust` halves the chroma: of the mapped seed that is half 0.1377; of the raw 0.4 it would be 0.2, mapped back to 0.1377
    const { t } = await make({ colors: { wild: "oklch(70% 0.4 150)", haze: { ref: "colors.wild", modifiers: [{ adjust: { c: 0.5 } }] } } });
    expect(t["colors.wild"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "oklch(70% 0.4 150)" } });
    const c0 = mappedChroma(0.7, 0.4, 150);
    expect(colour(t["colors.wild"]!.computed).c).toBeCloseTo(c0, 6);
    expect(colour(t["colors.wild"]!.computed).c).toBeLessThan(0.4);
    expect(colour(t["colors.haze"]!.computed).c).toBeCloseTo(c0 / 2, 6);
    expect(mapToSrgb({ l: 0.7, c: 0.2, h: 150, alpha: 1 }).c).toBeCloseTo(c0, 6); // what an unmapped seed would have given
  });

  it("normalize: a time is in ms, a gradient has its type; the authored value stays", async () => {
    const { r, t } = await make({
      animation: { duration: { base: "0.2s", slow: 600 } },
      colors: { ink: "#111111", paper: "#ffffff" },
      effects: { gradient: { fade: { angle: 180, stops: [{ color: { ref: "colors.ink" } }, { color: { ref: "colors.paper" }, position: 1 }] } } },
    });
    expect(errors(r)).toEqual([]);
    expect(t["animation.duration"]!.value).toEqual({ kind: "literal", value: { kind: "string", value: "0.2s" } });
    expect(t["animation.duration"]!.computed).toEqual({ kind: "number", value: 200 });
    expect(t["animation.duration.slow"]!.computed).toEqual({ kind: "number", value: 600 });
    const g = t["effects.gradient.fade"]!.computed as { kind: string; value: R[] };
    expect(g.kind).toBe("gradient");
    expect(g.value[0]!["type"]).toEqual({ kind: "string", value: "linear" });
    expect((t["effects.gradient.fade"]!.value as unknown as { layers: R[] }).layers[0]!["type"]).toBeUndefined();
  });

  it("a derivation over a moded alias folds: one value per mode value, no generated token (ADR 0003, Q333)", async () => {
    const colors = { a: "#336699", b: "#cc3366", fill: { base: { ref: "colors.a" }, modes: { theme: { dark: { ref: "colors.b" } } } }, "fill-hover": { ref: "colors.fill", modifiers: [{ adjust: { l: 40 } }] }, "on-a": { ref: "colors.a", modifiers: [{ adjust: { l: 40 } }] }, "on-b": { ref: "colors.b", modifiers: [{ adjust: { l: 40 } }] } };
    const { r, t } = await make({ modes: { theme: ["light", "dark"] }, colors });
    expect(errors(r)).toEqual([]);
    const h = t["colors.fill-hover"]!;
    expect(h.vary).toEqual(["theme"]);
    expect(h.dep).toEqual(["theme"]);
    expect(h.form).toEqual({ css: "resolved", values: "resolved" });
    expect(h.cells!.map((c) => c.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]);
    expect(h.cells![0]!.computed).toEqual(t["colors.on-a"]!.computed);
    expect(h.cells![1]!.computed).toEqual(t["colors.on-b"]!.computed);
    expect(h.overrides).toHaveLength(0);
    expect(Object.keys(t).sort()).toEqual(Object.keys(colors).map((k) => `colors.${k}`).sort()); // nothing generated
  });

  it("alternatives: the legs a declaration prints in a block (the product of the other modes' value counts) above 64 is a warning at the token, naming the modes that multiply (Q775)", async () => {
    const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `v${i}`);
    const entries = (n: number, hex: string): R => Object.fromEntries(names(n).slice(1).map((v, i) => [v, `#${hex}${String(i).padStart(2, "0")}`.slice(0, 7)]));
    // y reads x (mode `side`, 2 values) and z (mode `big`) by value: it depends on both
    const make2 = (big: number) => make({ modes: { side: names(2), big: names(big) }, colors: { ink: "#111111", x: { base: "#111111", modes: { side: entries(2, "22") } }, z: { base: "#111111", modes: { big: entries(big, "33") } }, y: { ref: "colors.x", modifiers: [{ contrast: [{ ref: "colors.z" }, { ref: "colors.ink" }] }] } } });
    const warned = async (big: number) => (await make2(big)).r.messages.filter((m) => m.code === "value.alternatives");
    // the block of `side` holds one leg per value of `big`: 64 pass, 65 warn; the block of `big` holds 2
    expect(await warned(64)).toEqual([]);
    const w = await warned(65);
    expect(w.map((m) => m.path)).toEqual(["colors.y"]);
    expect(w[0]!.level).toBe("warning");
    expect(w[0]!.problem).toContain("65 alternatives in the block of side");
    expect(w[0]!.fix).toContain("big");
    expect(errors((await make2(65)).r)).toEqual([]);
    // one mode alone prints one leg per block, however many values: no warning
    const alone = await make({ modes: { big: names(66) }, colors: { x: { base: "#111111", modes: { big: entries(66, "22") } } } });
    expect(alone.r.messages.filter((m) => m.code === "value.alternatives")).toEqual([]);
  });

  it("alternatives of a brand's own table are reported", async () => {
    const names = (n: number): string[] => Array.from({ length: n }, (_, i) => `v${i}`);
    const table = Object.fromEntries(names(65).slice(1).map((v, i) => [v, `#22${String(i).padStart(2, "0")}`.padEnd(7, "0")]));
    const { r } = await make({
      modes: { side: names(2), big: names(65) },
      colors: { ink: "#111111", x: { base: "#111111", modes: { side: { v1: "#222222" } } }, z: "#111111", y: { ref: "colors.x", modifiers: [{ contrast: [{ ref: "colors.z" }, { ref: "colors.ink" }] }] } },
      brands: { sun: { colors: { z: { base: "#111111", modes: { big: table } } } } },
    }, ISLANDS);
    const w = r.messages.filter((m) => m.code === "value.alternatives");
    expect(w.length).toBeGreaterThan(0);
    expect(w.every((m) => m.path.includes("colors.y"))).toBe(true);
  });

  it("contrast over { external }, { var } or a live source is an error naming the pick; over a known one it resolves", async () => {
    const pick = { modifiers: [{ contrast: ["#ffffff", "#000000"] }] };
    for (const [name, colors] of [
      ["external", { page: { external: "colors.surface" }, on: { ref: "colors.page", ...pick } }],
      ["var", { page: { var: "--ink" }, on: { ref: "colors.page", ...pick } }],
      ["live", { page: { base: "#336699", live: true }, on: { ref: "colors.page", ...pick } }],
    ] as const) {
      const { r } = await make({ colors });
      expect(errors(r), name).toEqual(["value.function-live colors.on.modifiers[0].contrast"]);
    }
    const ok = await make({ colors: { page: "#336699", on: { ref: "colors.page", ...pick } } });
    expect(errors(ok.r)).toEqual([]);
    expect(text(ok.t["colors.on"]!)).toBe("oklch(1 0 0)");
    // each source says what it is
    const says = async (colors: R): Promise<string> => (await make({ colors })).r.messages.find((m) => m.code === "value.function-live")!.problem;
    expect(await says({ page: { external: "colors.surface" }, on: { ref: "colors.page", ...pick } })).toContain("{ external:");
    expect(await says({ page: { var: "--ink" }, on: { ref: "colors.page", ...pick } })).toContain("{ var:");
    expect(await says({ page: "currentColor", on: { ref: "colors.page", ...pick } })).toContain("keyword with no colour value");
    // any other colour derivation over an unknowable source is not an error
    expect(errors((await make({ colors: { page: { external: "colors.surface" }, veil: alpha("colors.page") } })).r)).toEqual([]);
  });

  it("an unknown reference is ref.unknown-token's alone: the values stage adds nothing", async () => {
    const { r } = await make({ colors: { soft: alpha("colors.nope") } });
    expect(errors(r)).toEqual(["ref.unknown-token colors.soft.ref"]);
  });
});

describe("111b. the goldens' values", () => {
  const read = (...p: string[]): string => readFileSync(golden(...p), "utf8");
  const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
  /** The declarations of each block of a golden's `refract.tokens` layer: the selector, then property to value. */
  const blocks = (css: string): { selector: string; decls: [string, string][] }[] => {
    const layer = css.slice(css.indexOf("@layer refract.tokens {"), css.indexOf("@layer refract.reset"));
    return [...layer.matchAll(/^ {2}([^\n{@]+?) \{\n([\s\S]*?)\n {2}\}/gm)].map((m) => ({ selector: m[1]!, decls: [...m[2]!.matchAll(/^\s*(--[\w-]+): ([^;]+);/gm)].map((d): [string, string] => [d[1]!, d[2]!]) }));
  };
  const spell = (v: Computed | undefined): string | undefined => (v === undefined ? undefined : v.kind === "color" ? oklchText((v as { value: ColourValue }).value) : v.kind === "length" ? `${(v as { value: number }).value}${(v as { unit: string }).unit}` : String((v as { value: unknown }).value));
  /** What a golden states of a token under a block's modes, read two ways that must agree: `valueAt`, and the cell whose modes are exactly the block's over the token's own `dep` (others at their defaults). */
  const under = (model: ThemeModel, t: Token, modes: Record<string, string>): string | undefined => {
    const full = Object.fromEntries((t.dep ?? []).map((m) => [m, modes[m] ?? (model.context.modes[m] as { default?: string }).default!]));
    const cell = t.cells?.find((c) => Object.entries(full).every(([m, v]) => c.modes[m] === v));
    const at = spell(valueAt(model, t.path, modes));
    expect(spell((cell ?? { computed: t.computed }).computed), `${t.path} cell vs valueAt`).toBe(at);
    return at;
  };
  /** Each value a golden's `refract.tokens` layer states (colours as `oklch()`, lengths in px), against the model under that block's modes. */
  const compare = (model: ThemeModel, prefix: string, css: string, states: RegExp): { checked: number; off: string[] } => {
    const by = new Map(model.tokens.map((t) => [varName(t.path, prefix), t]));
    let checked = 0;
    const off: string[] = [];
    for (const b of blocks(css)) {
      const m = new RegExp(`^\\[data-${prefix}-(\\w+)="(\\w+)"\\]$`).exec(b.selector);
      const modes = b.selector === ":root" ? {} : m ? { [m[1]!]: m[2]! } : undefined;
      if (modes === undefined) continue;
      for (const [prop, want] of b.decls) {
        const t = by.get(prop);
        if (!t || !states.test(want)) continue;
        checked++;
        const got = under(model, t, modes);
        if (got !== want) off.push(`${b.selector} ${prop}: ${got} vs ${want}`);
      }
    }
    return { checked, off };
  };

  it("the worked example: every token has a computed value; each value its golden states equals it, in :root and in each mode block, by cell and by valueAt", async () => {
    const r = await build((await load("theme", "theme.ts")) as never, { adapters: [], prefix: "df" } as never);
    expect(errors(r)).toEqual([]);
    const tokens = r.model!.tokens;
    expect(tokens.filter((t) => t.computed === undefined).map((t) => t.path)).toEqual([]);
    expect(tokens.every((t) => (t.cells ?? []).every((c) => c.computed !== undefined))).toBe(true);
    const { checked, off } = compare(r.model!, "df", read("expected", "css-only", "theme.css"), /^oklch\(/);
    expect(off).toEqual([]);
    expect(checked).toBeGreaterThan(50);
  });

  it("the extras golden builds (a component's container: true declares its container); the lengths and colours it states equal the model's; what reads a parent's variable has no value", async () => {
    const r = await build((await load("extras", "theme", "extras.ts")) as never, { adapters: [], prefix: "ex" } as never);
    expect(errors(r)).toEqual([]);
    expect(r.model!.context.containers.map((c) => c.name).sort()).toEqual(["panel", "sheet"]);
    const { checked, off } = compare(r.model!, "ex", read("extras", "expected", "theme.css"), /^(oklch\(\d|-?[\d.]+px$)/);
    expect(off).toEqual([]);
    expect(checked).toBe(4);
    // the spacing steps grow with the window: both ends of each clamp() are the model's
    const grown = [...read("extras", "expected", "theme.css").matchAll(/--ex-spacing-(\w+): clamp\((\d+)px, .*, (\d+)px\);/g)].map((m) => [m[1]!, Number(m[2]), Number(m[3])]);
    expect(grown).toHaveLength(4);
    expect(grown).toEqual(r.model!.tokens.flatMap((t) => { const c = t.computed as { value: number; fluid?: { max: number } } | undefined; return c?.fluid === undefined || t.path === "layout.spacing.gap" ? [] : [[t.path.split(".").pop(), c.value, c.fluid.max]]; }));
    expect(r.model!.tokens.filter((t) => t.computed === undefined).map((t) => t.path).sort()).toEqual(expect.arrayContaining(["colors.page", "colors.veil"]));
    expect(r.model!.tokens.find((t) => t.path === "colors.brand.soft")?.form).toEqual({ css: "expression", values: "resolved" });
  });

  it("the harmony golden: all 37 resolved colours equal expected/theme.css, from the model's computed value", async () => {
    const r = await build((await load("harmony", "theme", "harmony.ts")) as never, { adapters: [], prefix: "hm" } as never);
    const want = new Map([...read("harmony", "expected", "theme.css").matchAll(/--hm-(color-[\w-]+): (oklch\([^)]*\));/g)].map((m) => [m[1]!, m[2]!]));
    const got = new Map(r.model!.tokens.map((t) => [varName(t.path).slice(2), text(t)]));
    expect(want.size).toBe(37);
    expect(r.model!.tokens.filter((t) => t.computed === undefined)).toEqual([]);
    expect([...got]).toEqual([...want]);
  });

  it("the structures golden: every length it states equals the model's", async () => {
    const r = await build((await load("structures", "theme", "structures.ts")) as never, { adapters: [], prefix: "st" } as never);
    expect(errors(r)).toEqual([]);
    const { checked, off } = compare(r.model!, "st", read("structures", "expected", "theme.css"), /px$|rem$/);
    expect(off).toEqual([]);
    expect(checked).toBe(8);
  });
});

describe("111c. review fixes: laziness, keywords, nested derivations, layers", () => {
  it("a keyword colour is a source the build cannot know: no computed, the expression form, contrast over it an error", async () => {
    const { r, t } = await make({ colors: { here: "currentColor", haze: alpha("colors.here"), ink: "#111111" } });
    expect(errors(r)).toEqual([]);
    expect(t["colors.here"]!.computed).toBeUndefined();
    expect(t["colors.haze"]!.computed).toBeUndefined();
    expect(t["colors.haze"]!.form).toEqual({ css: "expression", values: "derivation" });
    expect(t["colors.ink"]!.computed).toBeDefined();
    // `transparent` has a colour value: it is not one
    expect((await make({ colors: { clear: "transparent", haze: alpha("colors.clear") } })).t["colors.haze"]!.computed).toBeDefined();
  });

  it("a folding derivation inside a structured value is an edge by value, and the form says which fields print resolved", async () => {
    const { r, t } = await make({
      modes: { theme: ["light", "dark"] },
      colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, edge: "#cccccc" },
      effects: { shadow: { md: { offsetY: 2, blur: 4, color: alpha("colors.ink", 0.2) }, plain: { offsetY: 2, blur: 4, color: { ref: "colors.edge" } } } },
    });
    expect(errors(r)).toEqual([]);
    const md = t["effects.shadow.md"]!;
    expect(md.reads).toEqual([{ path: "colors.ink", by: "value" }]);
    expect(md.dep).toEqual(["theme"]);
    expect(md.form).toEqual({ css: "resolved", values: "resolved", fields: { offsetY: "resolved", blur: "resolved", color: "resolved" } });
    expect(md.cells!.map((c) => c.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]);
    // a reference field prints var(): by reference, and the token prints as an expression
    expect(t["effects.shadow.plain"]!.reads).toEqual([{ path: "colors.edge", by: "reference" }]);
    expect(t["effects.shadow.plain"]!.form).toEqual({ css: "expression", values: "resolved", fields: { offsetY: "resolved", blur: "resolved", color: "expression" } });
  });

  it("an alias of a token that varies with eight modes holds no product: no cells, valueAt on request, memoised, and a build in well under a second", async () => {
    const modes = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`m${i}`, ["a", "b", "c", "d"]]));
    const sizes: R = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`s${i}`, { base: `${i + 1}px`, modes: { [`m${i}`]: { b: `${i + 20}px` } } }]));
    const parts = Array.from({ length: 8 }, (_, i) => [{ ref: `layout.sizes.s${i}` }, " "]).flat();
    sizes["all"] = { join: parts };
    for (let i = 0; i < 200; i++) sizes[`alias${i}`] = { ref: "layout.sizes.all" };
    const before = process.memoryUsage().heapUsed;
    const started = performance.now();
    const { r, t } = await make({ modes, layout: { sizes } });
    const took = performance.now() - started;
    expect(errors(r)).toEqual([]);
    expect(t["layout.sizes.alias7"]!.vary).toHaveLength(8);
    expect(t["layout.sizes.alias7"]!.dep).toEqual([]);
    expect(t["layout.sizes.alias7"]!.cells).toBeUndefined();
    expect(took).toBeLessThan(1000);
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(200 * 1024 * 1024);
    // any combination, on request; the same ask is the same answer
    expect(valueAt(r.model!, "layout.sizes.s3", { m3: "b" })).toEqual({ kind: "length", value: 23, unit: "px" });
    expect(valueAt(r.model!, "layout.sizes.s3", { m3: "b", m1: "c" })).toEqual(valueAt(r.model!, "layout.sizes.s3", { m3: "b" }));
    expect(valueAt(r.model!, "layout.sizes.s3")).toEqual(t["layout.sizes.s3"]!.computed);
    expect(valueAt(r.model!, "layout.sizes.nope")).toBeUndefined();
  });

  it("computed is the all-defaults value even when the default is not the first value", async () => {
    const { t } = await make({ modes: { density: { values: ["compact", "regular"], default: "regular" } }, layout: { sizes: { gap: { base: "8px", modes: { density: { compact: "4px" } } } } } });
    const g = t["layout.sizes.gap"]!;
    expect(g.cells!.map((c) => c.modes)).toEqual([{ density: "compact" }, { density: "regular" }]);
    expect(g.computed).toEqual({ kind: "length", value: 8, unit: "px" });
  });

  it("a derivation whose operands do not fit its function is an error, never guessed", () => {
    const length = { kind: "length" as const, value: 8, unit: "px" as const };
    const tokens: Token[] = [
      { path: "layout.sizes.a", kind: "length", value: { kind: "literal", value: length }, overrides: [], rawPath: "layout.sizes.a" },
      { path: "layout.sizes.b", kind: "length", value: { kind: "derive", fn: "multiply", args: [{ kind: "ref", path: "layout.sizes.a" }] }, overrides: [], rawPath: "layout.sizes.b" },
    ];
    const r = resolveValues([{ scope: "", tokens, context: { modes: {} } as unknown as Context }], tablesOf([CORE_SUBSYSTEM]), 16);
    expect(r.messages[0]!.map((m) => `${m.code} ${m.path}`)).toEqual(["value.function-entry layout.sizes.b"]);
    expect(r.tokens[0]![1]!.computed).toBeUndefined();
  });

  it("each layer's values are its own: a brand's token holds the brand's value, and a brand-only excess is its own", () => {
    const lit = (v: string) => ({ kind: "literal" as const, value: { kind: "color" as const, value: v } });
    const token = (v: string): Token => ({ path: "colors.ink", kind: "color", value: lit(v), overrides: [], rawPath: "colors.ink" });
    const soft: Token = { path: "colors.soft", kind: "color", value: { kind: "derive", fn: "alpha", args: [{ kind: "ref", path: "colors.ink" }, { kind: "literal", value: { kind: "number", value: 0.5 } }] }, overrides: [], rawPath: "colors.soft" };
    const context = { modes: {} } as unknown as Context;
    const r = resolveValues([{ scope: "", tokens: [token("#111111"), soft], context }, { scope: "brands.sun", tokens: [token("#eeeeee"), soft], context }], tablesOf([CORE_SUBSYSTEM, ...SUBSYSTEMS]), 16);
    const [theme, brand] = r.tokens;
    expect(spelled(theme![0]!.computed)).not.toBe(spelled(brand![0]!.computed));
    expect(colour(theme![1]!.computed).alpha).toBe(0.5);
    expect(colour(brand![1]!.computed).l).toBeCloseTo(colour(brand![0]!.computed).l, 6);
    expect(colour(theme![1]!.computed).l).not.toBeCloseTo(colour(brand![1]!.computed).l, 3);
    expect(r.at[1]!("colors.soft")).toEqual(brand![1]!.computed);
  });
});

describe("111b. the model's shape", () => {
  it("every token of a plain build carries reads, vary, dep and form, and no cells; an expression's value is never rewritten", async () => {
    const { r, t } = await make({ colors: { seed: "#336699", soft: alpha("colors.seed") }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } });
    expect(errors(r)).toEqual([]);
    for (const x of r.model!.tokens) {
      expect(x.reads, x.path).toBeDefined();
      expect(x.vary, x.path).toEqual([]);
      expect(x.dep, x.path).toEqual([]);
      expect(x.form, x.path).toBeDefined();
      expect(x.cells, x.path).toBeUndefined(); // one value, and `computed` is it
    }
    expect((t["colors.soft"]!.value as Extract<Expr, { kind: "derive" }>).fn).toBe("alpha");
    expect(t["layout.spacing.md"]!.computed).toEqual({ kind: "length", value: 16, unit: "px" });
  });
  it("the values stage ran", async () => {
    const r = await build({ colors: { ink: "#111111" } } as never, NONE);
    expect(r.stages.find((s) => s.name === "values")!.status).toBe("ran");
  });
});
