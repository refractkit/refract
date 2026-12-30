// Step 129a (M1.T4.S9 part 1): the neutral derivation data on `ThemeModel.derivations` (ADR 0008 decision 6): seeds by raw path, forms, resolved colours with their chain and ladder parameters, the ladders and scales,
// the functions the data uses; the island models on `model.scopes[i].model`. The worked example's data against the golden is in refract-css (it needs the printer); this file reads the data itself.
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter";
import type { Derivations, ThemeModel } from "../src/adapter";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { golden } from "@theme-registry/theme-fixtures";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const probe = () => {
  const calls: { brand?: string; model: ThemeModel; ctx: R }[] = [];
  const adapter = defineAdapter({ name: "probe", capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers" }, print: (model, _core, ctx) => (calls.push({ ...(ctx.brand !== undefined && { brand: ctx.brand }), model, ctx: ctx as never }), []) });
  return { calls, adapter };
};
const run = async (theme: R, config: R = {}) => {
  const p = probe();
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: p.adapter }], ...config } as unknown as RefractConfig);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { r, ...p, d: p.calls.find((c) => c.brand === undefined)!.model.derivations as Derivations };
};
const worked = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
const blue = async (): Promise<R> => (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;

describe("the derivation data of a small theme", () => {
  const theme = { colors: { ink: { base: "oklch(40% 0.1 250)", ladder: { curve: "linear", labels: [100, 500], at: { 100: { l: 90, c: 0.5 } } } }, wash: { ref: "colors.ink.500" } }, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } } };
  it("a group's literal is a seed at <group>.base, a leaf's at its own path; a scale's ratio is a seed of no token", async () => {
    const { d } = await run({ ...theme, typography: { fontSize: { base: 16, scale: "major-third" }, fontWeight: 400 } });
    expect(d.seeds["colors.ink.base"]).toEqual({ token: "colors.ink", value: "oklch(40% 0.1 250)" });
    expect(d.seeds["typography.fontWeight"]).toMatchObject({ token: "typography.fontWeight", unit: null });
    expect(d.seeds["typography.fontSize.base"]).toEqual({ token: "typography.fontSize", px: 16, unit: "rem" });
    expect(d.seeds["typography.fontSize.scale.ratio"]).toEqual({ token: null, value: 1.25, unit: null });
    expect(d.tokens["colors.ink"]).toMatchObject({ form: "seed", seed: "colors.ink.base", dep: [] });
  });
  it("a pinned ladder step carries its parameters, an unpinned one the curve's, an alias is an expression", async () => {
    const { d } = await run(theme);
    expect(d.resolved["colors.ink.100"]).toMatchObject({ fn: "ladder", source: "colors.ink", l: 0.9, c: 0.5, h: 0, pin: true });
    expect(d.resolved["colors.ink.500"]).toMatchObject({ fn: "ladder", source: "colors.ink", l: 0.5, c: 1, h: 0 });
    expect((d.resolved["colors.ink.500"] as { pin?: unknown }).pin).toBeUndefined();
    expect(d.resolved["colors.ink.500"]!.cells).toEqual([{ chain: ["colors.ink"], colour: expect.objectContaining({ l: 0.5 }) }]);
    expect(d.tokens["colors.ink.500"]!.form).toBe("value");
    expect(d.tokens["colors.wash"]!.form).toBe("expression");
    expect(d.ladders["colors.ink"]).toEqual({ curve: "linear", labels: [100, 500], at: { 100: { l: 90, c: 0.5 } } });
  });
  it("a step pinned to a plain colour is a resolved ladder step (its share of the seed's chroma, its hue offset), not a seed", async () => {
    const { d } = await run({ colors: { ink: { base: "oklch(50% 0.1 250)", ladder: { curve: "linear", labels: [100, 500], at: { 100: "oklch(90% 0.02 260)" } } } } });
    expect(d.tokens["colors.ink.100"]).toEqual({ form: "value", dep: [] });
    expect(d.resolved["colors.ink.100"]).toMatchObject({ fn: "ladder", source: "colors.ink", pin: "oklch(90% 0.02 260)" });
    expect(Object.keys(d.seeds)).toEqual(["colors.ink.base"]);
  });
  it("the multiples scale lists its factors and its seed; its steps are tokens of form value with the scale's path", async () => {
    const { d } = await run(theme);
    expect(d.scales["layout.spacing"]).toEqual({ curve: "multiples", base: "layout.spacing.base", unit: "px", precision: 4, steps: { sm: 2, md: 4 } });
    expect(d.tokens["layout.spacing.sm"]).toEqual({ form: "value", dep: [], scale: "layout.spacing" });
  });
  it("the functions are only those the data uses: a theme with no ladder has no ladder function, one with no colour no normalize; a colour seed brings the parser and the map `retheme` reads it with", async () => {
    expect((await run(theme)).d.functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse", "ladder", "scale.multiples"]);
    expect((await run({ colors: { ink: "#111111", mid: { ref: "colors.ink" } } })).d.functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse"]);
    expect((await run({ layout: { spacing: { base: 4, scale: { md: 4 } } }, typography: { fontWeight: { base: 400 } } })).d.functions.map((f) => f.name)).toEqual(["scale.multiples"]);
    expect((await run({ colors: { ink: { ladder: "#111111" } } })).d.functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse", "ladder.table", "ladder"]);
    expect((await run({ colors: { ink: "#111111", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } })).d.functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse", "alpha"]);
    expect((await run({ layout: { spacing: { base: 4, scale: { md: 4 } } } })).d.functions.map((f) => f.name)).toEqual(["scale.multiples"]);
  });
  it("every function is self-contained source: no import, no reference outside the module's own declarations", async () => {
    const { d } = await run({ ...theme, colors: { ...theme.colors, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, on: { ref: "colors.ink", modifiers: [{ contrast: ["#ffffff", "#000000"] }] } } });
    expect(d.functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse", "ladder", "alpha", "contrast", "scale.multiples"]);
    for (const f of d.functions) {
      expect(f.source, f.name).not.toMatch(/\bimport\b|\brequire\(/);
      expect(f.exports.length).toBeGreaterThan(0);
    }
  });
});

describe("the worked example", () => {
  const built = async () => run(await worked(), { themes: [{ name: "diffract", theme: await worked() }, { name: "blue", theme: await blue(), route: "island" }] });
  it("the island's model is on the theme's call only, by name, with its scope set; the brand's own call has none", async () => {
    const { calls } = await built();
    const themeCall = calls.find((c) => c.brand === undefined)!;
    expect(themeCall.model.scopes!.map((x) => x.name)).toEqual(["blue"]);
    expect(themeCall.model.scopes![0]!.model!.scope!.name).toBe("blue");
    expect(calls.find((c) => c.brand === "blue")!.model.scopes?.[0]?.model).toBeUndefined();
    expect(calls.find((c) => c.brand === "blue")!.model.derivations).toBeUndefined();
  });
  it("an authored base under a group of one key is the seed <group>.base (Token.rawPath)", async () => {
    const { d, calls } = await built();
    expect(d.seeds["animation.easing.base"]).toMatchObject({ token: "animation.easing", value: "cubic-bezier(0.2, 0, 0, 1)", unit: null });
    expect(calls.find((c) => c.brand === undefined)!.model.tokens.find((t) => t.path === "animation.easing")!.rawPath).toBe("animation.easing.base");
  });
  it("accent.on has a theme cell and an island cell whose chain differs; danger.on only the theme's", async () => {
    const { d } = await built();
    expect(d.resolved["colors.accent.on"]!.cells.map((c) => [c.scope, c.chain])).toEqual([[undefined, ["colors.accent", "colors.violet.400"]], ["blue", ["colors.accent", "colors.blue.400"]]]);
    expect(d.resolved["colors.danger.on"]!.cells).toHaveLength(1);
    expect((d.resolved["colors.accent.on"] as { args: unknown }).args).toEqual([["colors.white", "colors.neutral.900"], "wcag2"]);
    expect(d.resolved["colors.blue.500"]).toMatchObject({ fn: "ladder", source: "colors.blue", anchor: true });
  });
  it("the data is frozen with the model", async () => {
    const { d } = await built();
    expect(Object.isFrozen(d)).toBe(true);
    expect(Object.isFrozen(d.seeds)).toBe(true);
  });
});

describe("review fixes (129c): modes, chains, units, pins", () => {
  const moded = { modes: { theme: ["light", "dark"] }, colors: { a: "#336699", b: "#993366", accent: { base: { ref: "colors.a" }, modes: { theme: { dark: { ref: "colors.b" } } } }, veil: { ref: "colors.accent", modifiers: [{ alpha: 0.5 }] } } };
  it("Q815: a mode-varying alias under alpha has one cell per mode, each with its own chain and colour", async () => {
    const { d } = await run(moded);
    const cells = d.resolved["colors.veil"]!.cells;
    expect(cells.map((c) => [c.modes, c.chain])).toEqual([[{ theme: "light" }, ["colors.accent", "colors.a"]], [{ theme: "dark" }, ["colors.accent", "colors.b"]]]);
    expect(cells[0]!.colour).not.toEqual(cells[1]!.colour);
  });
  it("Q815: an island that changes only a dark-only value has a cell for that mode", async () => {
    const theme = { modes: { theme: ["light", "dark"] }, colors: { a: { base: "#336699", modes: { theme: { dark: "#112233" } } }, veil: { ref: "colors.a", modifiers: [{ alpha: 0.5 }] } } };
    const island = { format: 2, extends: theme, colors: { a: { base: "#336699", modes: { theme: { dark: "#445566" } } } } };
    const { d } = await run(theme, { themes: [{ name: "diffract", theme }, { name: "dusk", theme: island, route: "island" }] });
    const cells = d.resolved["colors.veil"]!.cells;
    expect(cells.filter((c) => c.scope === undefined)).toHaveLength(2);
    expect(cells.filter((c) => c.scope === "dusk").map((c) => c.modes)).toEqual([{ theme: "dark" }]);
  });
  it("Q816: a chain of two functions is an entry of ordered steps; a one-function chain keeps fn and args", async () => {
    const { d } = await run({ colors: { ink: "#336699", tint: { ref: "colors.ink", modifiers: [{ adjust: { c: 0.5 } }, { alpha: 0.4 }] }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.4 }] } } });
    expect(d.resolved["colors.tint"]).toMatchObject({ fn: "chain", source: "colors.ink", steps: [{ fn: "adjust", args: [{ c: 0.5 }] }, { fn: "alpha", args: [0.4] }] });
    expect(d.resolved["colors.soft"]).toMatchObject({ fn: "alpha", args: [0.4] });
    expect(d.functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse", "adjust", "alpha"]);
  });
  it("Q816/Q817: data that uses a function with no source text is a build error (build.derivation-source-missing)", async () => {
    const p = probe();
    const { COLOUR_FUNCTIONS } = await import("../src/subsystems/colors/functions");
    const saved = COLOUR_FUNCTIONS["alpha"] as { source?: string };
    const source = saved.source;
    delete saved.source;
    try {
      const r = await build({ format: 2, colors: { ink: "#336699", soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] } } } as never, { prefix: "df", adapters: [{ use: p.adapter }] } as unknown as RefractConfig);
      expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["build.derivation-source-missing", "alpha"]]);
    } finally {
      saved.source = source;
    }
  });
  it("Q818: a time scale's unit is ms, a length's is its seed's, and a scale writes the precision it rounded to", async () => {
    const { d } = await run({ animation: { duration: { base: 100, scale: { fast: 1, slow: 2 } } }, layout: { spacing: { base: 4, scale: { md: 4 } } } });
    expect(d.scales["animation.duration"]).toMatchObject({ unit: "ms", curve: "multiples" });
    expect(d.scales["layout.spacing"]).toMatchObject({ unit: "px", precision: 4 });
    for (const s of Object.values(d.scales)) expect(s.unit === null || typeof s.unit === "string").toBe(true);
  });
  it("Q819: a step pinned to a plain colour is `pin: <colour>`, with no l, c or h", async () => {
    const { d } = await run({ colors: { ink: { base: "oklch(50% 0 0)", ladder: { curve: "linear", labels: [100, 500], at: { 100: "oklch(90% 0.02 260)" } } } } });
    const r = d.resolved["colors.ink.100"] as unknown as Record<string, unknown>;
    expect(r["pin"]).toBe("oklch(90% 0.02 260)");
    expect(r["l"]).toBeUndefined();
    expect(r["c"]).toBeUndefined();
  });
  it("Q821: the island's model is on its scope entry and Token.rawPath is always set", async () => {
    const { calls } = await run(await worked(), { themes: [{ name: "diffract", theme: await worked() }, { name: "blue", theme: await blue(), route: "island" }] });
    const themeCall = calls.find((c) => c.brand === undefined)!;
    expect(themeCall.ctx["brandModels"]).toBeUndefined();
    expect(themeCall.model.tokens.every((t) => typeof t.rawPath === "string")).toBe(true);
  });
  it("a seed marked live carries `live`, and a live scale's ratio seed does too (M1.T4.S10: the seeds `retheme` returns in `vars`)", async () => {
    const { d } = await run({ colors: { brand: { base: "#336699", live: true }, ink: "#111111" }, typography: { fontSize: { base: 16, live: true, scale: { ratio: 1.25 } } }, layout: { spacing: { base: 4, scale: { md: 4 } } } });
    expect(d.seeds["colors.brand.base"]).toMatchObject({ token: "colors.brand", live: true });
    expect(d.seeds["colors.ink"]).not.toHaveProperty("live");
    expect(d.seeds["typography.fontSize.base"]).toMatchObject({ live: true });
    expect(d.seeds["typography.fontSize.scale.ratio"]).toMatchObject({ token: null, live: true });
    expect(d.seeds["layout.spacing.base"]).not.toHaveProperty("live");
  });
  it("a live scale prints no multiples function", async () => {
    const { d } = await run({ layout: { spacing: { base: 4, live: true, scale: { md: 4 } } } });
    expect(d.scales["layout.spacing"]).toBeDefined();
    expect(d.functions.map((f) => f.name)).not.toContain("scale.multiples");
  });
});

describe("a brand's own model in the data", () => {
  const theme = { colors: { ink: { ladder: "#336699" }, wash: { ref: "colors.ink.500" } }, layout: { spacing: { base: 4, scale: { sm: 2 } } } };
  it("each brand of the main sheet has its model, the theme with the brand's values, with the derivation data read off it", async () => {
    const { d } = await run({ ...theme, brands: { acme: { colors: { ink: "#993366" }, layout: { spacing: { base: 5 } } }, zed: { colors: { wash: "#abcdef" } } } });
    expect(Object.keys(d.brands!)).toEqual(["acme", "zed"]);
    const acme = d.brands!["acme"]!.derivations!;
    expect(Object.values(acme.seeds).find((s) => s.token === "colors.ink")).toMatchObject({ value: "#993366" });
    expect(Object.values(acme.seeds).find((s) => s.token === "layout.spacing")).toMatchObject({ px: 5 });
    expect(d.brands!["zed"]!.derivations!.tokens["colors.wash"]!.form).toBe("seed");
    expect(d.tokens["colors.wash"]!.form).toBe("expression");
    expect(acme.functions).toEqual(d.functions);
    expect(Object.isFrozen(d.brands!["acme"])).toBe(true);
  });
  it("a theme with no brands, or with an island only, has none", async () => {
    const root = { format: 2, ...theme };
    expect((await run(theme)).d.brands).toBeUndefined();
    const island = await run(theme, { themes: [{ name: "main", theme: root }, { name: "blue", theme: { extends: root, colors: { ink: "#0000aa" } }, route: "island" }] });
    expect(island.d.brands).toBeUndefined();
  });
});

describe("what a mode changes in how a value is made", () => {
  const alpha = (path: string, a: number): R => ({ ref: path, modifiers: [{ alpha: a }] });
  const modes = { theme: ["light", "dark"], density: ["roomy", "compact"] };
  const colors = { ink: "#1a1a2e", paper: "#ffffff" };
  const cellIn = (cells: readonly R[], mode: string, value: string): R => cells.find((c) => c["modes"]?.[mode] === value)!;

  it("another function, source or argument in a mode is in the cell's own; a token that is derived in one mode only keeps its form", async () => {
    const { d } = await run({ modes, colors: { ...colors, soft: { base: alpha("colors.ink", 0.1), modes: { theme: { dark: alpha("colors.paper", 0.3) } } }, part: { base: "#abcdef", modes: { theme: { dark: alpha("colors.ink", 0.4) } } }, back: { base: alpha("colors.ink", 0.4), modes: { theme: { dark: { ref: "colors.paper" } } } } } });
    const soft = d.resolved["colors.soft"]!;
    expect(soft).toMatchObject({ fn: "alpha", source: "colors.ink", args: [0.1] });
    expect(cellIn(soft.cells, "theme", "light")).not.toHaveProperty("own");
    expect(cellIn(soft.cells, "theme", "dark")).toMatchObject({ chain: ["colors.paper"], own: { fn: "alpha", source: "colors.paper", args: [0.3] } });
    expect(d.tokens["colors.part"]).toMatchObject({ form: "seed", seed: "colors.part.base" });
    expect(cellIn(d.resolved["colors.part"]!.cells, "theme", "dark")["own"]).toEqual({ fn: "alpha", source: "colors.ink", args: [0.4] });
    expect(cellIn(d.resolved["colors.back"]!.cells, "theme", "dark")["own"]).toEqual({ fn: "chain", source: "colors.paper", steps: [] });
  });
  it("a ladder's pins and anchor in a mode are its steps' own there", async () => {
    const { d } = await run({ modes, colors: { brand: { base: "oklch(50% 0.15 250)", ladder: true, modes: { theme: { dark: { base: "oklch(80% 0.1 250)", ladder: { anchor: 200, at: { 900: { l: 20 }, 800: "#f0f0ff" } } } } } } } });
    const dark = (step: number): R => cellIn(d.resolved[`colors.brand.${step}`]!.cells, "theme", "dark")["own"] as R;
    expect(dark(900)).toMatchObject({ l: 0.2, pin: true });
    expect(dark(800)).toMatchObject({ pin: "#f0f0ff" });
    expect(dark(200)).toMatchObject({ label: 200, anchor: 200 });
    expect(dark(300)).toMatchObject({ label: 300, anchor: 200 });
  });
  it("a colour worked out inside a shadow has an entry of its own, by its place in the text; a reference there has none", async () => {
    const layer = (color: unknown): R => ({ offsetX: 0, offsetY: 1, blur: 2, color });
    const { d } = await run({ modes, colors, effects: { shadow: { md: { base: [layer(alpha("colors.ink", 0.1)), layer(alpha("colors.paper", 0.2))], modes: { theme: { dark: layer(alpha("colors.ink", 0.5)) } } }, plain: layer({ ref: "colors.ink" }) } } });
    expect(Object.keys(d.resolved)).toEqual(["effects.shadow.md#0", "effects.shadow.md#1"]);
    expect(d.resolved["effects.shadow.md#1"]).toMatchObject({ fn: "alpha", source: "colors.paper", args: [0.2] });
    expect(cellIn(d.resolved["effects.shadow.md#0"]!.cells, "theme", "dark")["own"]).toEqual({ fn: "alpha", source: "colors.ink", args: [0.5] });
    expect(d.functions.map((f) => f.name)).toContain("alpha");
  });
  it("a scale's cell holds what the mode changes, and the pins that hold there", async () => {
    const { d } = await run({ modes, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, modes: { density: { compact: { base: 8, scale: { ratio: 1.1, at: { lg: 9 } } } } } }, gutters: { base: 4, scale: { sm: 2, md: 4 }, modes: { density: { compact: { scale: { md: 3 } } } } }, sizes: { base: 4, scale: { sm: 2 }, modes: { theme: { dark: 5 } } } } });
    const every = d.scales["layout.spacing"]!.steps; // another ratio makes every step another way
    expect(d.scales["layout.spacing"]!.cells).toEqual([{ modes: { density: "compact" }, value: 8, ratio: 1.1, steps: every, at: { lg: 9 } }]);
    expect(d.scales["layout.gutters"]!.cells).toEqual([{ modes: { density: "compact" }, steps: { md: 3 }, at: {} }]);
    expect(d.scales["layout.sizes"]!.cells).toEqual([{ modes: { theme: "dark" }, value: 5, at: {} }]);
  });
  it("of two modes that hold together, a scale's cell lists the steps it makes itself: a base alone lists none", async () => {
    const both = { density: { compact: { base: 5, modes: { theme: { dark: 4 } } } }, theme: { dark: { scale: { b: 3 } } } };
    const { d } = await run({ modes, layout: { spacing: { base: 6, scale: { a: 1.5, b: 2 }, modes: both } } });
    expect(d.scales["layout.spacing"]!.cells).toEqual([
      { modes: { density: "compact", theme: "dark" }, value: 4, at: {} },
      { modes: { density: "compact" }, value: 5, at: {} },
      { modes: { theme: "dark" }, steps: { b: 3 }, at: {} },
    ]);
  });
  it("a seed whose slot has a floor or a ceiling says them; a delay, which may be negative, has none", async () => {
    const { d } = await run({ effects: { opacity: { half: 0.5 } }, animation: { duration: { fast: 100 }, delay: { late: 50 } } });
    expect(d.seeds["effects.opacity.half"]).toMatchObject({ min: 0, max: 1 });
    expect(d.seeds["animation.duration.fast"]).toEqual({ token: "animation.duration.fast", value: 100, unit: "ms", min: 0 });
    expect(d.seeds["animation.delay.late"]).toEqual({ token: "animation.delay.late", value: 50, unit: "ms" });
  });
  it("a time or an opacity scale says the places its steps are rounded to; a scale over a reference has its token's unit", async () => {
    const { d } = await run({ animation: { duration: { base: 200, scale: { fast: 0.333 } } }, effects: { opacity: { base: 0.8, scale: { half: 0.333 } } }, layout: { sizes: { base: 4 }, spacing: { base: { ref: "layout.sizes" }, scale: { ratio: 1.5 } } } });
    expect(d.scales["animation.duration"]).toMatchObject({ unit: "ms", precision: 0 });
    expect(d.scales["effects.opacity"]).toMatchObject({ unit: null, precision: 2 });
    expect(d.scales["layout.spacing"]).toMatchObject({ unit: "px", precision: 0 });
  });
  it("a length written with a unit of its own is text, with the unit a plain number gets", async () => {
    const { d } = await run({ layout: { sizes: { full: "100%", wide: "20rem", side: "12px" } } });
    expect(d.seeds["layout.sizes.full"]).toEqual({ token: "layout.sizes.full", value: "100%", unit: "px" });
    expect(d.seeds["layout.sizes.wide"]).toEqual({ token: "layout.sizes.wide", value: "20rem", unit: "px" });
    expect(d.seeds["layout.sizes.side"]).toEqual({ token: "layout.sizes.side", px: 12, unit: "px" });
  });
  it("a scale whose pins are all taken away has none: the data of the scale written without them", async () => {
    const scale = (at?: R): R => ({ layout: { spacing: { base: 10, scale: { ratio: 1.25, ...(at !== undefined && { at }) } } } });
    const plain = (await run(scale())).d;
    expect((await run(scale({}))).d.scales).toEqual(plain.scales);
    expect(plain.scales["layout.spacing"]).not.toHaveProperty("at");
    // a child that takes both of a parent's pins away
    const child = await run({ extends: { format: 2, ...scale({ sm: 9, lg: 20 }) }, layout: { spacing: { scale: { at: { sm: null, lg: null } } } } });
    expect(child.d.scales).toEqual(plain.scales);
    expect(child.d.resolved).toEqual(plain.resolved);
  });
});
