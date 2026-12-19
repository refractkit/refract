// Step 121 (M1.T4.S3): the mode graph of ADR 0003 decision 4, proven by case. The graph lives in src/core/build/values.ts (M1.T3.S8). Cases test/model-values.test.ts already proves are listed
// here, not repeated: edges alias/colour-derivation/shadow field (111a, 111c), vary/dep chains (111a), the cycle on the union (111a, both cycle tests), cells by combination (111b), the fold (111b, Q333).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { valueAt } from "../src/core/build/values";
import type { Token } from "../src/core/model/types";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
/** The brands as islands: the union graph over the theme and its brands is the same rule on either route; the brand-mode route's entries are step 127's tests (brand-mode.test.ts). */
const ISLANDS = { adapters: [], brands: "island" } as unknown as RefractConfig;
const make = async (theme: R, config: RefractConfig = NONE) => {
  const r = await build({ format: 2, ...theme } as never, config);
  return { r, t: Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x])) as Record<string, Token> };
};
const errors = (r: { messages: { level: string; code: string; path: string }[] }): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
const MODES = { theme: ["light", "dark"], density: ["compact", "comfortable"] };

describe("121.1 edges", () => {
  it("alias by reference; adjust, contrast (two sources) and a ladder step by value; multiply and join by reference; a shadow's colour field by value", async () => {
    const { r, t } = await make({
      colors: { a: "#336699", b: "#cc3366", same: { ref: "colors.a" }, adj: { ref: "colors.a", modifiers: [{ adjust: { l: 40 } }] }, mixed: { ref: "colors.a", modifiers: [{ contrast: [{ ref: "colors.b" }, { ref: "colors.a" }] }] }, brand: { ladder: "#6d28d9" } },
      layout: { sizes: { s: "8px", twice: { ref: "layout.sizes.s", modifiers: [{ multiply: 2 }] }, text: { join: [{ ref: "layout.sizes.s" }, " ", { ref: "layout.sizes.s" }] } } },
      effects: { shadow: { md: { offsetY: 2, blur: 4, color: { ref: "colors.a", modifiers: [{ alpha: 0.2 }] } } } },
    });
    expect(errors(r)).toEqual([]);
    expect(t["colors.same"]!.reads).toEqual([{ path: "colors.a", by: "reference" }]);
    expect(t["colors.adj"]!.reads).toEqual([{ path: "colors.a", by: "value" }]);
    expect(t["colors.mixed"]!.reads).toEqual(expect.arrayContaining([{ path: "colors.a", by: "value" }, { path: "colors.b", by: "value" }]));
    const step = Object.values(t).find((x) => x.path.startsWith("colors.brand.") && (x.reads?.length ?? 0) > 0)!;
    expect(step.reads!.every((x) => x.by === "value")).toBe(true);
    expect(t["layout.sizes.twice"]!.reads).toEqual([{ path: "layout.sizes.s", by: "reference" }]);
    expect(t["layout.sizes.text"]!.reads).toEqual([{ path: "layout.sizes.s", by: "reference" }]);
    expect(t["colors.a"]!.reads).toEqual([]);
    expect(t["effects.shadow.md"]!.reads).toEqual([{ path: "colors.a", by: "value" }]);
  });
});

describe("121.2 vary, dep and cells on two modes", () => {
  const theme = {
    modes: MODES,
    colors: {
      ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
      alias: { ref: "colors.ink" },
      soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] },
      chain: { ref: "colors.soft" },
    },
    layout: { sizes: { pad: { base: "8px", modes: { density: { comfortable: "16px" } } } } },
  };
  it("an alias to a moded token has the mode in vary, not dep; a colour derivation has it in both; a chain closes transitively", async () => {
    const { r, t } = await make(theme);
    expect(errors(r)).toEqual([]);
    const at = (p: string): R => ({ vary: t[p]!.vary, dep: t[p]!.dep });
    expect(at("colors.alias")).toEqual({ vary: ["theme"], dep: [] });
    expect(at("colors.soft")).toEqual({ vary: ["theme"], dep: ["theme"] });
    expect(at("colors.chain")).toEqual({ vary: ["theme"], dep: [] });
    expect(at("colors.ink")).toEqual({ vary: ["theme"], dep: ["theme"] });
    expect(at("layout.sizes.pad")).toEqual({ vary: ["density"], dep: ["density"] });
    expect(t["colors.alias"]!.cells).toBeUndefined();
    // a token whose dep is empty has computed only; its default-mode value is the referent's
    expect(t["colors.chain"]!.cells).toBeUndefined();
    expect(t["colors.chain"]!.computed).toEqual(t["colors.soft"]!.computed);
  });
  it("transitive: alias -> derivation -> table: the table's mode reaches the alias in vary, the derivation in both", async () => {
    const { r, t } = await make({ modes: MODES, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, top: { ref: "colors.soft" }, deep: { ref: "colors.top", modifiers: [{ alpha: 0.5 }] } } });
    expect(errors(r)).toEqual([]);
    expect(t["colors.top"]!.vary).toEqual(["theme"]);
    expect(t["colors.top"]!.dep).toEqual([]);
    expect(t["colors.soft"]!.dep).toEqual(["theme"]);
    expect(t["colors.deep"]!.vary).toEqual(["theme"]);
    expect(t["colors.deep"]!.dep).toEqual(["theme"]);
  });
  it("cells exist per combination of dep only; valueAt gives any other combination; the product of vary is never stored", async () => {
    const { r, t } = await make({
      ...theme,
      colors: { ...theme.colors, mixed: { ref: "colors.soft", modifiers: [{ contrast: [{ ref: "colors.tone" }, { ref: "colors.ink" }] }] }, tone: { base: "#336699", modes: { density: { comfortable: "#993366" } } } },
    });
    expect(errors(r)).toEqual([]);
    // mixed: by value over soft (theme) and tone (density): dep = both, four cells
    const m = t["colors.mixed"]!;
    expect(m.dep).toEqual(["theme", "density"]);
    expect(m.vary).toEqual(["theme", "density"]);
    expect(m.cells!.map((c) => c.modes)).toEqual([
      { theme: "light", density: "compact" },
      { theme: "light", density: "comfortable" },
      { theme: "dark", density: "compact" },
      { theme: "dark", density: "comfortable" },
    ]);
    expect(m.computed).toEqual(m.cells![0]!.computed); // every mode at its default
    expect(new Set(m.cells!.map((c) => JSON.stringify(c.computed))).size).toBeGreaterThan(1);
    // soft depends on theme only: two cells, not four; alias varies with theme but stores none
    expect(t["colors.soft"]!.cells).toHaveLength(2);
    expect(t["colors.alias"]!.vary).toEqual(["theme"]);
    expect(t["colors.alias"]!.cells).toBeUndefined();
    // a combination the model does not hold, on request, equals the stored cell where one exists
    const dark = valueAt(r.model!, "colors.alias", { theme: "dark" });
    const light = valueAt(r.model!, "colors.alias", { theme: "light" });
    expect(dark).toEqual(valueAt(r.model!, "colors.ink", { theme: "dark" }));
    expect(dark).not.toEqual(light);
    expect(valueAt(r.model!, "colors.alias", { theme: "dark", density: "comfortable" })).toEqual(dark);
    expect(valueAt(r.model!, "colors.alias", { theme: "dark" })).toEqual(dark); // asked again: the same answer (the memo is internal; computedOf copies, so identity is not observable)
    // by value outside its dep: soft's dep is theme; asking with density set changes nothing
    expect(valueAt(r.model!, "colors.soft", { theme: "dark", density: "comfortable" })).toEqual(valueAt(r.model!, "colors.soft", { theme: "dark" }));
    expect(valueAt(r.model!, "colors.alias")).toEqual(t["colors.alias"]!.computed); // a mode it does not vary with changes nothing
    const cell = m.cells!.find((c) => c.modes.theme === "dark" && c.modes.density === "comfortable")!;
    expect(valueAt(r.model!, "colors.mixed", { theme: "dark", density: "comfortable" })).toEqual(cell.computed);
  });
});

describe("121.3 the union graph over the theme and its brands", () => {
  it("a cycle only the union holds: parent t -> u, brand a u -> t and t -> w (each alone acyclic) is one ref.cycle naming both, written in brands.a", async () => {
    const { r } = await make({ colors: { t: { ref: "colors.u" }, u: "#111111", w: "#222222" }, brands: { a: { colors: { u: { ref: "colors.t" }, t: { ref: "colors.w" } } } } }, ISLANDS);
    const m = r.messages.filter((x) => x.code === "ref.cycle");
    expect(m).toHaveLength(1);
    expect(["colors.t", "colors.u"]).toContain(m[0]!.path);
    expect(m[0]!.problem).toContain("colors.t reads colors.u in the theme");
    expect(m[0]!.problem).toContain("colors.u reads colors.t in brands.a");
    expect(m[0]!.problem).toContain("the theme and its brands together");
    expect(r.model).toBeUndefined();
  });
  it("a cycle in one graph names the modes reason, not the brands one", async () => {
    const { r } = await make({ modes: { theme: ["light", "dark"] }, colors: { a: { base: { ref: "colors.b" }, modes: { theme: { dark: "#222222" } } }, b: { base: "#111111", modes: { theme: { dark: { ref: "colors.a" } } } } } });
    const m = r.messages.filter((x) => x.code === "ref.cycle");
    expect(m).toHaveLength(1);
    expect(m[0]!.problem).toContain("the graph over all modes holds a cycle");
    expect(m[0]!.problem).not.toContain("brands together");
  });
  it("a cycle through a by-value edge is found too", async () => {
    const { r } = await make({ colors: { a: { ref: "colors.b", modifiers: [{ alpha: 0.5 }] }, b: { ref: "colors.a" } } });
    expect(r.messages.filter((x) => x.code === "ref.cycle")).toHaveLength(1);
  });
  it("an edge by value in any brand is by value in the union, whichever layer holds it", async () => {
    const modes = { theme: ["light", "dark"] };
    const ink = { base: "#111111", modes: { theme: { dark: "#eeeeee" } } };
    // the brand derives, the parent aliases
    const one = await make({ modes, colors: { ink, soft: { ref: "colors.ink" } }, brands: { sun: { colors: { soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } } } });
    expect(errors(one.r)).toEqual([]);
    expect(one.t["colors.soft"]!.reads).toEqual([{ path: "colors.ink", by: "value" }]);
    expect(one.t["colors.soft"]!.dep).toEqual(["theme", "brand"]);
    // the parent derives, the brand aliases
    const two = await make({ modes, colors: { ink, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } }, brands: { sun: { colors: { soft: { ref: "colors.ink" } } } } });
    expect(errors(two.r)).toEqual([]);
    expect(two.t["colors.soft"]!.reads).toEqual([{ path: "colors.ink", by: "value" }]);
    expect(two.t["colors.soft"]!.dep).toEqual(["theme", "brand"]);
  });
  it("a mode in any brand's table counts for the union; a mode declared but listed nowhere stays out", async () => {
    const { r, t } = await make({
      modes: { theme: ["light", "dark"], tone: ["calm", "loud"], density: ["compact", "comfortable"] },
      colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, alias: { ref: "colors.soft" } },
      brands: { a: { colors: { ink: { base: "#222222", modes: { tone: { loud: "#ff0000" } } } } }, b: { colors: { ink: { base: "#333333", modes: { theme: { dark: "#eeeeee" } } } } } },
    });
    expect(errors(r)).toEqual([]);
    // the union is the theme and its brand-mode brands (an island is outside it, Q153: island-scope.test.ts); the generated `brand` mode follows the registry's modes
    for (const p of ["colors.ink", "colors.soft", "colors.alias"]) expect(t[p]!.vary, p).toEqual(["theme", "tone", "brand"]); // two brands: the registry's order
    expect(t["colors.soft"]!.dep).toEqual(["theme", "tone", "brand"]);
    expect(t["colors.alias"]!.dep).toEqual([]);
    expect(t["colors.soft"]!.vary).not.toContain("density");
  });
});

describe("121.4 fold (Q333)", () => {
  it("fill.hover = adjust(fill), fill a tone table of aliases: one resolved cell per mode value, no generated token, no push-through", async () => {
    const colors = { a: "#336699", b: "#cc3366", fill: { base: { ref: "colors.a" }, modes: { theme: { dark: { ref: "colors.b" } } } }, hover: { ref: "colors.fill", modifiers: [{ adjust: { l: 40 } }] } };
    const { r, t } = await make({ modes: { theme: ["light", "dark"] }, colors });
    expect(errors(r)).toEqual([]);
    const h = t["colors.hover"]!;
    expect(h.cells!.map((c) => c.modes)).toEqual([{ theme: "light" }, { theme: "dark" }]);
    expect(h.vary).toEqual(["theme"]);
    expect(h.cells![0]!.computed).toEqual(valueAt(r.model!, "colors.hover", { theme: "light" }));
    expect(h.cells![0]!.computed).not.toEqual(h.cells![1]!.computed);
    // each cell is adjust(source under that mode), the values of the two seeds adjusted alone
    const one = await make({ colors: { a: "#336699", b: "#cc3366", ha: { ref: "colors.a", modifiers: [{ adjust: { l: 40 } }] }, hb: { ref: "colors.b", modifiers: [{ adjust: { l: 40 } }] } } });
    expect(h.cells![0]!.computed).toEqual(one.t["colors.ha"]!.computed);
    expect(h.cells![1]!.computed).toEqual(one.t["colors.hb"]!.computed);
    expect(h.computed).toEqual(h.cells![0]!.computed);
    // fill has its own table, so its dep holds theme (ADR: the modes of its own table plus by-value sources)
    expect(t["colors.fill"]!.vary).toEqual(["theme"]);
    expect(t["colors.fill"]!.dep).toEqual(["theme"]);
    expect(h.form).toEqual({ css: "resolved", values: "resolved" });
    expect(Object.keys(t).sort()).toEqual(Object.keys(colors).map((k) => `colors.${k}`).sort());
    expect(Object.keys(t).some((p) => /(^|\.)g-|generated/.test(p))).toBe(false);
  });
});
