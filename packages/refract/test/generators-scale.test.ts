// M1.T3.S7 (104a, 104b): core's scale generators `modular` and `multiples`. A step is a DERIVATION of the seed through registered functions (never a value), and the one evaluator
// resolves it: each step is turned back into the raw theme's own chain (`{ ref, modifiers }`), checked to be the chain's expression (`chainExpression`) and evaluated by `evaluateChain`
// against the examples' stated values (scratch/subsystem-examples, 0.1's rounding). Part 2 (104b) is the live scales, the mode entries' merge (Q356) and the open item.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import type { KindTable } from "../src/core/functions/evaluate";
import { evaluateChain, evaluateExpr } from "../src/core/functions/index";
import type { FunctionTable } from "../src/core/functions/index";
import { mergeScale, scaleForm, scaleSteps, SCALE_RATIOS } from "../src/core/generators/scale";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import type { Expr, Token } from "../src/core/model/types";
import type { FnValue } from "../src/core/subsystem";
import { mergeTheme } from "../src/core/model/merge";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";
import { runTokens } from "../src/core/build/hooks";
import { buildContext } from "../src/core/model/context";
import { buildTokens } from "../src/core/model/tokens";
import { unitDefaults } from "../src/core/subsystem";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const FUNCTIONS: FunctionTable = { ...CORE_SUBSYSTEM.functions };
/** The registry's own kind table (core's and every subsystem's), not a hand-made one. */
const KINDS: KindTable = Object.assign({}, ...[CORE_SUBSYSTEM, ...SUBSYSTEMS].map((x) => x.kinds ?? {}));

const make = async (theme: R, extra: R = {}): Promise<{ r: BuildResult; tokens: Record<string, Token>; order: string[] }> => {
  const r = await build({ format: 2, ...extra, ...theme } as never, NONE);
  const list = r.model?.tokens ?? [];
  return { r, tokens: Object.fromEntries(list.map((t) => [t.path, t])), order: list.map((t) => t.path) };
};
/** The tokens and messages of the token stage alone: `build` drops the model when any message is an error, and a test of an error wants the tokens beside it. */
function stage(theme: R) {
  const raw = { format: 2, modes: { density: ["default", "compact"] }, ...theme } as never;
  const { context } = buildContext(raw);
  const units = unitDefaults(SUBSYSTEMS);
  const walked = buildTokens(raw, context, { grammar: RawTheme, units });
  const ran = runTokens(SUBSYSTEMS, raw as Record<string, unknown>, { grammar: RawTheme, context, units }, walked.tokens, walked.messages);
  return { tokens: Object.fromEntries(ran.value.map((t) => [t.path, t])) as Record<string, Token>, messages: ran.messages };
}
const errors = (r: BuildResult): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);

// ---- a step's expression back to the raw chain, and the evaluator on it

const operand = (x: Expr): unknown => (x.kind === "literal" ? (x.value as { value: number }).value : x.kind === "ref" ? { ref: x.path } : chainOf(x));
function chainOf(e: Expr): { ref: string; modifiers: unknown[] } {
  if (e.kind === "ref") return { ref: e.path, modifiers: [] };
  if (e.kind !== "derive") throw new Error(`not a derivation: ${JSON.stringify(e)}`);
  const inner = chainOf(e.args[0]!);
  return { ref: inner.ref, modifiers: [...inner.modifiers, { [e.fn]: operand(e.args[1]!) }] };
}
const fnValue = (t: Token): FnValue => {
  const v = (t.value as Extract<Expr, { kind: "literal" }>).value as { kind: string; value: number; unit?: string };
  return v.kind === "length" ? { kind: "length", value: v.value, unit: v.unit } : { kind: v.kind === "number" ? (t.kind === "number" ? "number" : t.kind) : v.kind, value: v.value };
};
/** The value of a step by the evaluator (`evaluateExpr`: each node is the evaluator's chain of one entry), over the literal tokens it reads. */
function resolve(tokens: Record<string, Token>, path: string): FnValue {
  const t = tokens[path]!;
  expect(t.value.kind, `${path} is a derivation, not a value`).toBe("derive");
  return valueOf(tokens, t.value, path);
}
/** An expression's value; `values` replace what a token reads (a mode's seed). */
function valueOf(tokens: Record<string, Token>, e: Expr, path: string, values: Record<string, FnValue> = {}): FnValue {
  const res = evaluateExpr(e, {
    path,
    functions: FUNCTIONS,
    kinds: KINDS,
    resolve: (p) => {
      const tok = tokens[p];
      return values[p] ?? (tok && tok.value.kind === "literal" ? fnValue(tok) : undefined);
    },
  });
  expect(res, path).toBeDefined();
  return res!;
}
const values = (tokens: Record<string, Token>, seed: string, names: string[]): number[] => names.map((n) => resolve(tokens, `${seed}.${n}`).value as number);

describe("104a. modular and multiples expand into derivations the evaluator resolves", () => {
  it("scale: 'major-third' and scale: 1.25 are the same six steps, anchored at md (typography/01)", async () => {
    for (const scale of ["major-third", 1.25]) {
      const { r, tokens, order } = await make({ typography: { fontSize: { base: 16, scale } } });
      expect(errors(r)).toEqual([]);
      expect(order.filter((p) => p.startsWith("typography.fontSize."))).toEqual(["xs", "sm", "md", "lg", "xl", "2xl"].map((s) => `typography.fontSize.${s}`));
      expect(values(tokens, "typography.fontSize", ["xs", "sm", "md", "lg", "xl", "2xl"])).toEqual([10, 13, 16, 20, 25, 31]);
      for (const n of ["xs", "md", "2xl"]) expect(tokens[`typography.fontSize.${n}`]!.value.kind).toBe("derive");
    }
  });
  it("every named ratio is a number, and the full form's defaults are modular, md and the six steps", () => {
    expect(Object.keys(SCALE_RATIOS)).toEqual(["minor-second", "major-second", "minor-third", "major-third", "perfect-fourth", "augmented-fourth", "perfect-fifth", "golden"]);
    expect(scaleForm("golden")).toEqual({ curve: "modular", ratio: 1.618 });
    expect(scaleForm({ xs: 1 })).toEqual({ curve: "multiples", factors: { xs: 1 } });
    expect(scaleForm({ ratio: 1.2, precision: 2 })).toEqual({ curve: "modular", ratio: 1.2, precision: 2 });
    expect((scaleSteps(scaleForm(1.5)!) as { name: string; exponent: number }[]).map((s) => `${s.name}:${s.exponent}`)).toEqual(["xs:-2", "sm:-1", "md:0", "lg:1", "xl:2", "2xl:3"]);
  });
  it("a factor map is the multiples curve (layout/02): xs 4, sm 8, md 16, lg 24, xl 32, 2xl 48", async () => {
    const { r, tokens } = await make({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4, lg: 6, xl: 8, "2xl": 12 } } } });
    expect(errors(r)).toEqual([]);
    expect(values(tokens, "layout.spacing", ["xs", "sm", "md", "lg", "xl", "2xl"])).toEqual([4, 8, 16, 24, 32, 48]);
  });
  it("the full form: your steps, anchor and precision (typography/05), the multiples curve in full (layout/06), a modular width scale", async () => {
    const t = await make({
      typography: { fontSize: { base: 16, scale: { curve: "modular", ratio: 1.2, steps: ["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"], anchor: "md", precision: 0 } } },
      layout: {
        spacing: { base: 4, scale: { curve: "multiples", factors: { "2xs": 0.5, xs: 1, sm: 2, md: 4, lg: 6, xl: 8, "2xl": 12, "3xl": 16 } } },
        sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["xs", "sm", "md", "lg", "xl"], anchor: "md", precision: 0 } },
      },
    });
    expect(errors(t.r)).toEqual([]);
    expect(values(t.tokens, "typography.fontSize", ["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl", "4xl"])).toEqual([9, 11, 13, 16, 19, 23, 28, 33, 40]);
    expect(values(t.tokens, "layout.spacing", ["2xs", "xs", "sm", "md", "lg", "xl", "2xl", "3xl"])).toEqual([2, 4, 8, 16, 24, 32, 48, 64]);
    expect(values(t.tokens, "layout.sizes", ["xs", "sm", "md", "lg", "xl"])).toEqual([107, 160, 240, 360, 540]);
  });
  it("precision rounds the px value: modular defaults to whole px, multiples to four places (1.1 × 3 is 3.3, not a float tail)", async () => {
    const t = await make({
      typography: { fontSize: { base: 10, scale: { ratio: 1.2, precision: 2 } } },
      layout: { spacing: { base: 1.1, scale: { a: 3 } }, gutters: { base: 10, scale: { curve: "multiples", factors: { a: 0.333333 }, precision: 1 } }, sizes: { base: 10, scale: 1.2 } },
    });
    expect(errors(t.r)).toEqual([]);
    expect(values(t.tokens, "typography.fontSize", ["xs", "lg", "xl", "2xl"])).toEqual([6.94, 12, 14.4, 17.28]);
    expect(values(t.tokens, "layout.spacing", ["a"])).toEqual([3.3]);
    expect(values(t.tokens, "layout.gutters", ["a"])).toEqual([3.3]);
    expect(values(t.tokens, "layout.sizes", ["xs", "lg", "2xl"])).toEqual([7, 12, 17]);
  });
  it("a scale grows from a number or a reference to one: a text base is an error naming the number form (Q660)", async () => {
    for (const base of ["1rem", "10em"]) {
      const t = stage({ typography: { fontSize: { base, scale: "major-third" } } });
      expect(t.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "typography.fontSize.scale" });
      expect(t.messages[0]!.fix).toContain("base: 200");
      expect(t.tokens["typography.fontSize.lg"]).toBeUndefined();
    }
    // unit: "rem" is how it prints; the base stays a number of px, and a reference is a valid seed
    const ok = await make({ typography: { fontSize: { base: 16, unit: "rem", scale: "major-third" } }, layout: { sizes: { base: { ref: "typography.fontSize" }, scale: 1.5 } } });
    expect(errors(ok.r)).toEqual([]);
    expect(values(ok.tokens, "typography.fontSize", ["xs", "lg"])).toEqual([10, 20]);
  });
  it("numeric slots round by their kind: opacity 2 places in 0–1, z-index an integer, times whole ms (effects/10, animation/04)", async () => {
    const t = await make({
      effects: { opacity: { base: 0.8, scale: { strong: 1, muted: 0.75, faint: 0.5, odd: 0.4321 } }, zIndex: { base: 10, scale: { raised: 1, overlay: 10, top: 100, odd: 1.55 }, below: -1 } },
      animation: { duration: { base: 200, scale: { fast: 0.6, slow: 1.6, slower: 2.4 } }, delay: { base: 100, scale: { short: 0.5, long: 1.5 } } },
    });
    expect(errors(t.r)).toEqual([]);
    expect(values(t.tokens, "effects.opacity", ["strong", "muted", "faint", "odd"])).toEqual([0.8, 0.6, 0.4, 0.35]);
    expect(values(t.tokens, "effects.zIndex", ["raised", "overlay", "top", "odd"])).toEqual([10, 100, 1000, 16]);
    expect(values(t.tokens, "animation.duration", ["fast", "slow", "slower"])).toEqual([120, 320, 480]);
    expect(values(t.tokens, "animation.delay", ["short", "long"])).toEqual([50, 150]);
    const half = await make({ animation: { duration: { base: 333, scale: { half: 0.5 } } } });
    expect(values(half.tokens, "animation.duration", ["half"])).toEqual([167]);
    // the seed and the hand step stay values
    expect(t.tokens["effects.zIndex.below"]!.value.kind).toBe("literal");
    expect(t.tokens["effects.opacity"]!.value.kind).toBe("literal");
  });
  it("an opacity step outside 0–1 is an error naming the step and the seed, not a clamp (spec 72 P8)", async () => {
    const t = stage({ effects: { opacity: { base: 0.8, scale: { ok: 1, over: 1.5 } } } });
    const m = t.messages.find((x) => x.code === "build.generator-invalid");
    expect(m).toMatchObject({ level: "error", path: "effects.opacity.scale" });
    const full = await make({ effects: { opacity: { base: 0.8, scale: { ok: 1, over: 1.5 } } } });
    expect(errors(full.r)).toEqual(["build.generator-invalid effects.opacity.scale"]);
    expect(m!.problem).toContain("over");
    expect(m!.problem).toContain("1.2");
    expect(m!.fix).toBeTruthy();
    expect(t.tokens["effects.opacity.ok"]).toBeDefined();
    expect(t.tokens["effects.opacity.over"]).toBeUndefined();
  });
  it("a step named like a parameter, or ratio, px or fluid, is an error; so is writing a token at ratio or px (the ratio goes in the scale)", async () => {
    for (const bad of ["curve", "ratio", "steps", "anchor", "precision", "px", "fluid"]) {
      const t = await make({ typography: { fontSize: { base: 16, scale: { ratio: 1.2, steps: ["sm", bad] } } } });
      expect(errors(t.r).some((e) => e.startsWith("name.reserved")), bad).toBe(true);
      expect(t.order.filter((p) => p.startsWith("typography.fontSize.")), `${bad} makes nothing`).toEqual([]);
    }
    const at = await make({ typography: { fontSize: { base: 16, scale: "major-third", ratio: 1.5 } } });
    const m = at.r.messages.find((x) => x.code === "name.reserved" && x.path.endsWith(".ratio"))!;
    expect(m.problem).toContain("generated");
    expect(m.fix).toContain("scale: { ratio: 1.5 }");
    const px = await make({ layout: { spacing: { base: 4, scale: { xs: 1 }, px: 4 } } });
    expect(px.r.messages.some((x) => x.code === "name.reserved" && x.path.endsWith(".px"))).toBe(true);
  });
  it("generated tokens sit right after their seed, before the hand steps and the next token (Q624)", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: { ratio: 1.25, steps: ["sm", "md", "lg"] }, hero: 72 }, lineHeight: { base: 1.5 } } });
    expect(errors(t.r)).toEqual([]);
    expect(t.order.filter((p) => p.startsWith("typography."))).toEqual(["typography.fontSize", "typography.fontSize.sm", "typography.fontSize.md", "typography.fontSize.lg", "typography.fontSize.hero", "typography.lineHeight"]);
  });
  it("a hand-written token with a step's name is a name clash, not a broken generator", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: "major-third", md: 20 } } });
    expect(t.r.messages.some((m) => m.code === "build.hook-failed")).toBe(false);
    expect(errors(t.r).some((e) => e.startsWith("name.clash"))).toBe(true);
  });
  it("a theme with no generator keys generates nothing (R-CORE-2, R-CORE-3)", async () => {
    const values = { typography: { fontSize: { base: 16, sm: 14, lg: 20 }, lineHeight: { base: 1.5 } }, layout: { spacing: { base: 4, wide: 24 } }, colors: { ink: "#111111", brand: "#336699" }, effects: { opacity: { base: 0.8, faint: 0.2 } } };
    const t = await make(values);
    expect(errors(t.r)).toEqual([]);
    expect(t.order).toEqual(["typography.fontSize", "typography.fontSize.sm", "typography.fontSize.lg", "typography.lineHeight", "layout.spacing", "layout.spacing.wide", "colors.ink", "colors.brand", "effects.opacity", "effects.opacity.faint"]);
    for (const tok of Object.values(t.tokens)) expect(tok.value.kind).toBe("literal");
  });
});

describe("104b. live scales", () => {
  it("live: true makes ratio a child token the steps read; each step is multiply(seed, pow(ratio, n)) then round (typography/09)", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: "major-third", live: true } } });
    expect(errors(t.r)).toEqual([]);
    const ratio = t.tokens["typography.fontSize.ratio"]!;
    expect(ratio).toMatchObject({ kind: "number", live: true, value: { kind: "literal", value: { kind: "number", value: 1.25 } } });
    const px = t.tokens["typography.fontSize.px"]!;
    expect(px).toMatchObject({ kind: "number", live: true, value: { kind: "literal", value: { kind: "number", value: 16 } } });
    expect(t.order.filter((p) => p.startsWith("typography.fontSize."))).toEqual(["ratio", "px", "xs", "sm", "md", "lg", "xl", "2xl"].map((s) => `typography.fontSize.${s}`));
    const lg = t.tokens["typography.fontSize.lg"]!;
    expect(lg.live).toBe(true);
    // the step reads the unitless px seed and the ratio token: round(multiply(px, pow(ratio, 1)), 1)
    expect(chainOf(lg.value)).toEqual({ ref: "typography.fontSize.px", modifiers: [{ multiply: { ref: "typography.fontSize.ratio", modifiers: [{ pow: 1 }] } }, { round: 1 }] });
    // …and the evaluator gets the same px values as the plain scale
    const live = values(t.tokens, "typography.fontSize", ["xs", "sm", "md", "lg", "xl", "2xl"]);
    expect(live).toEqual([10, 13, 16, 20, 25, 31]);
  });
  it("a live modular scale on opacity builds: its ratio token is a number, not an opacity (Q837), while an opacity out of range is still an error", async () => {
    const t = await make({ effects: { opacity: { base: 0.5, scale: { curve: "modular", ratio: 1.1, steps: ["xs", "sm", "md", "lg"], anchor: "md" }, live: true } } });
    expect(errors(t.r)).toEqual([]);
    expect(t.tokens["effects.opacity.ratio"]).toMatchObject({ kind: "number", value: { kind: "literal", value: { kind: "number", value: 1.1 } } });
    expect(errors((await make({ effects: { opacity: { base: 1.5 } } })).r).length).toBeGreaterThan(0);
  });
  it("a multiples live scale adds no variable: the factor stays a literal in each step (layout/09), and px and ratio exist only where the scale rounds", async () => {
    const t = await make({
      layout: {
        spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, live: true },
        sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["xs", "sm", "md", "lg", "xl"], anchor: "md", precision: 0 }, live: true },
      },
    });
    expect(errors(t.r)).toEqual([]);
    expect(t.order.filter((p) => p.startsWith("layout.spacing."))).toEqual(["xs", "sm", "md"].map((s) => `layout.spacing.${s}`));
    expect(chainOf(t.tokens["layout.spacing.md"]!.value)).toEqual({ ref: "layout.spacing", modifiers: [{ multiply: 4 }] });
    expect(t.tokens["layout.spacing.md"]!.live).toBe(true);
    expect(t.tokens["layout.sizes.ratio"]).toBeDefined();
    expect(t.tokens["layout.sizes.px"]).toBeDefined();
    expect(values(t.tokens, "layout.sizes", ["xs", "sm", "md", "lg", "xl"])).toEqual([107, 160, 240, 360, 540]);
    // a precision written on a live multiples scale rounds, from the px seed
    const p = await make({ layout: { spacing: { base: 4, scale: { curve: "multiples", factors: { a: 1.5 }, precision: 0 }, live: true } } });
    expect(chainOf(p.tokens["layout.spacing.a"]!.value)).toEqual({ ref: "layout.spacing.px", modifiers: [{ multiply: 1.5 }, { round: 1 }] });
    // a non-length kind rounds by its kind, from the seed (no px)
    const o = await make({ effects: { opacity: { base: 0.8, scale: { muted: 0.75 }, live: true } } });
    expect(chainOf(o.tokens["effects.opacity.muted"]!.value)).toEqual({ ref: "effects.opacity", modifiers: [{ multiply: 0.75 }, { round: 0.01 }] });
    expect(o.tokens["effects.opacity.px"]).toBeUndefined();
  });
  it("a plain scale has no ratio or px token; the live flag is the slot's alone", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: "major-third" } } });
    expect(t.tokens["typography.fontSize.ratio"]).toBeUndefined();
    expect(t.tokens["typography.fontSize.px"]).toBeUndefined();
    expect(t.tokens["typography.fontSize.lg"]!.live).toBeUndefined();
  });
  it("a live rounded scale whose base is not a px or rem literal is an error naming the base", async () => {
    const t = await make({ layout: { sizes: { base: "10em", scale: 1.5, live: true } } });
    expect(t.r.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "layout.sizes.scale" });
  });
});

describe("104b. a mode entry's scale merges into the parent's full form (Q356)", () => {
  const scaleOf = (data: unknown) => scaleForm(data)!;
  it("a name or number sets the ratio only; an object sets the fields it names; steps are replaced only when given", () => {
    const parent = scaleOf({ ratio: 1.25, steps: ["sm", "md", "lg"], anchor: "md", precision: 1 });
    expect(mergeScale(parent, "minor-third")).toEqual({ ...parent, ratio: 1.2 });
    expect(mergeScale(parent, 1.1)).toEqual({ ...parent, ratio: 1.1 });
    expect(mergeScale(parent, { precision: 0 })).toEqual({ ...parent, precision: 0 });
    expect(mergeScale(parent, { steps: ["a", "b"], anchor: "b" })).toEqual({ ...parent, steps: ["a", "b"], anchor: "b" });
    expect(mergeScale(parent, { factors: { a: 1 } })).toEqual({ curve: "multiples", factors: { a: 1 }, precision: 1 });
  });
  it("a ratio over a factor map is an error naming the full form (the open item); a factor map merges step by step", () => {
    const factors = scaleOf({ xs: 1, sm: 2 });
    const e = mergeScale(factors, 1.2);
    expect(e).toMatchObject({ problem: expect.stringContaining("factor map has no ratio"), fix: expect.stringContaining('curve: "modular"') });
    expect(mergeScale(factors, { sm: 3 })).toEqual({ curve: "multiples", factors: { xs: 1, sm: 3 } });
    expect(mergeScale(scaleOf("major-third"), { xs: 1 })).toEqual({ curve: "multiples", factors: { xs: 1 } });
  });
  it("density: compact re-derives the whole scale from base 14 and ratio minor-third, keeping the steps (typography/07)", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: "major-third", modes: { density: { compact: { base: 14, scale: "minor-third" } } } } } });
    expect(errors(t.r)).toEqual([]);
    const lg = t.tokens["typography.fontSize.lg"]!;
    expect(lg.overrides).toHaveLength(1);
    expect(lg.overrides[0]!.condition.mode).toEqual({ density: "compact" });
    // under compact the step is the seed times the compact ratio (the seed's own value under compact is 14)
    expect(valueOf(t.tokens, lg.overrides[0]!.value, "lg", { "typography.fontSize": { kind: "length", value: 14, unit: "px" } }).value).toBe(17);
    // md is the anchor: it reads the seed (14 under compact) times ratio^0
    const compact = ["xs", "sm", "md", "lg", "xl", "2xl"].map((n) => {
      const tok = t.tokens[`typography.fontSize.${n}`]!;
      return valueOf(t.tokens, tok.overrides[0]?.value ?? tok.value, n, { "typography.fontSize": { kind: "length", value: 14, unit: "px" } }).value;
    });
    expect(compact).toEqual([10, 12, 14, 17, 20, 24]);
  });
  it("a mode that only re-bases the seed needs no override on the steps: they read the seed (layout/07)", async () => {
    const t = await make({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, modes: { density: { compact: { base: 3 } } } } } });
    expect(errors(t.r)).toEqual([]);
    expect(t.tokens["layout.spacing"]!.overrides).toHaveLength(1);
    for (const n of ["xs", "sm", "md"]) expect(t.tokens[`layout.spacing.${n}`]!.overrides).toEqual([]);
    // evaluated under compact (the seed is 3) the same derivations give 3, 6, 12; under the default (4) 4, 8, 16
    const under = (seed: number) => ["xs", "sm", "md"].map((n) => evaluateChain({ kind: "length", value: seed, unit: "px" }, chainOf(t.tokens[`layout.spacing.${n}`]!.value).modifiers, { path: n, functions: FUNCTIONS, kinds: KINDS, resolve: () => undefined }).value!.value);
    expect(under(3)).toEqual([3, 6, 12]);
    expect(under(4)).toEqual([4, 8, 16]);
  });
  it("a changed seed re-derives: a child theme that re-bases and re-ratios builds the new steps from the merged scale", async () => {
    const parent = { format: 2, typography: { fontSize: { base: 16, scale: "major-third" } } };
    const merged = mergeTheme(parent, { format: 2, typography: { fontSize: { base: 20, scale: "perfect-fourth" } } }, { grammar: RawTheme });
    expect(merged.messages.filter((m) => m.level === "error")).toEqual([]);
    const t = await make(merged.theme as R);
    expect(errors(t.r)).toEqual([]);
    expect(values(t.tokens, "typography.fontSize", ["xs", "sm", "md", "lg", "xl", "2xl"])).toEqual([11, 15, 20, 27, 36, 47]);
    // the parent alone gives lg 20 (16 × 1.25); the child's merged scale gives 27
    expect(resolve((await make(parent as R)).tokens, "typography.fontSize.lg").value).toBe(20);
  });
  it("a live scale's mode ratio changes the ratio token only; the steps read it (a mode that is not user-flipped, Q360)", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: "major-third", live: true, modes: { density: { compact: { scale: "minor-third" } } } } } }, { modes: { density: { values: ["roomy", "compact"], flip: false } } });
    expect(errors(t.r)).toEqual([]);
    expect(t.tokens["typography.fontSize.ratio"]!.overrides).toMatchObject([{ condition: { mode: { density: "compact" } }, value: { kind: "literal", value: { kind: "number", value: 1.2 } } }]);
    expect(t.tokens["typography.fontSize.lg"]!.overrides).toEqual([]);
  });
  it("a mode entry that adds a step, or has a ratio over factors, is an error at the entry; the others still expand", async () => {
    const adds = stage({ typography: { fontSize: { base: 16, scale: "major-third", modes: { density: { compact: { scale: { steps: ["xs", "sm", "md", "lg", "xl", "2xl", "3xl"] } } } } } } });
    expect(adds.messages.find((m) => m.code === "build.token-mode-adds")).toMatchObject({ level: "error", path: "typography.fontSize.modes.density.compact.scale" });
    const over = stage({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 }, modes: { density: { compact: { scale: 1.2 } } } } } });
    expect(over.messages.find((m) => m.code === "merge.ratio-over-factors")).toMatchObject({ level: "error", path: "layout.spacing.modes.density.compact.scale" });
    expect(over.tokens["layout.spacing.xs"]).toBeDefined();
  });
});

describe("104b. child themes and brands merge the same way; a ratio over a factor map is an error there too", () => {
  const parent = { layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } }, typography: { fontSize: { base: 16, scale: { ratio: 1.25, steps: ["sm", "md", "lg"] } } } };
  it("a name over a parent's full form sets the ratio only (the steps stay); over a factor map it is merge.ratio-over-factors", async () => {
    const child = { typography: { fontSize: { scale: "minor-third" } } };
    const merge = (p: object, c: object) => mergeTheme({ format: 2, ...p }, { format: 2, ...c }, { grammar: RawTheme });
    const ok = merge(parent, child);
    expect(ok.messages.filter((m) => m.level === "error")).toEqual([]);
    expect((ok.theme as R)["typography"].fontSize.scale).toEqual({ ratio: "minor-third", steps: ["sm", "md", "lg"] });
    const bad = merge(parent, { layout: { spacing: { scale: 1.2 } } });
    const m = bad.messages.find((x) => x.code === "merge.ratio-over-factors")!;
    expect(m).toMatchObject({ level: "error", path: "layout.spacing.scale" });
    expect(m.fix).toContain('curve: "modular"');
    // the parent's factor map stays
    expect((bad.theme as R)["layout"].spacing.scale).toEqual({ xs: 1, sm: 2 });
  });
});

describe("104b. the open item: a ratio written over a factor-map scale", () => {
  it("is an error in a brand's merge too, at the brand's path, naming the full form", async () => {
    const t = await make({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } }, brands: { acme: { layout: { spacing: { scale: 1.2 } } } } });
    const m = t.r.messages.find((x) => x.code === "merge.ratio-over-factors");
    expect(m).toMatchObject({ level: "error", path: "brands.acme.layout.spacing.scale" });
    expect(m!.problem).toContain("factor map has no ratio");
  });
  it("a ratio written over a parent's modular scale is fine, and so is a full form over a factor map", async () => {
    const parent = { format: 2, layout: { spacing: { base: 4, scale: { xs: 1, sm: 2 } } }, typography: { fontSize: { base: 16, scale: "major-third" } } };
    const merge = (c: object) => mergeTheme(parent, { format: 2, ...c }, { grammar: RawTheme });
    expect(merge({ typography: { fontSize: { scale: 1.2 } } }).messages.filter((m) => m.level === "error")).toEqual([]);
    const full = merge({ layout: { spacing: { scale: { curve: "modular", ratio: 1.5 } } } });
    expect(full.messages.filter((m) => m.code === "merge.ratio-over-factors")).toEqual([]);
  });
});

describe("104b review fixes: the plain step, the cells, the seeds", () => {
  it("a plain modular step stores multiply(seed, pow(<ratio literal>, n)): the ratio and n stay in the model (Q657)", async () => {
    const t = await make({ typography: { fontSize: { base: 16, scale: "major-third" } } });
    const lit = (value: number): Expr => ({ kind: "literal", value: { kind: "number", value } });
    expect((t.tokens["typography.fontSize.xs"]!.value as Extract<Expr, { kind: "derive" }>).args[0]).toEqual({
      kind: "derive",
      fn: "multiply",
      args: [{ kind: "ref", path: "typography.fontSize" }, { kind: "derive", fn: "pow", args: [lit(1.25), lit(-2)] }],
    });
  });
  it("P8 is checked in every cell through the evaluator: a mode's base and a mode's factor, and a live scale's", () => {
    const base = stage({ effects: { opacity: { base: 0.5, scale: { hi: 1.5 }, modes: { density: { compact: { base: 0.8 } } } } } });
    expect(base.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "effects.opacity.modes.density.compact.base" });
    expect(base.messages.find((m) => m.code === "build.generator-invalid")!.problem).toContain("compact");
    const factor = stage({ effects: { opacity: { base: 0.5, scale: { hi: 1.5 }, modes: { density: { compact: { scale: { hi: 3 } } } } } } });
    expect(factor.messages.filter((m) => m.code === "build.generator-invalid")).toHaveLength(1);
    expect(factor.tokens["effects.opacity.hi"]!.overrides).toEqual([]);
    const live = stage({ effects: { opacity: { base: 0.8, scale: { hi: 1.5 }, live: true } } });
    expect(live.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ path: "effects.opacity.scale" });
  });
  it("a mode's precision on a live multiples scale reads the px seed in that cell only; px follows a reference override and a reference seed (Q662)", () => {
    const t = stage({ layout: { spacing: { base: 4, scale: { a: 1.3 }, live: true, modes: { density: { compact: { scale: { precision: 1 } } } } } } });
    expect(t.messages.filter((m) => m.level === "error")).toEqual([]);
    const a = t.tokens["layout.spacing.a"]!;
    expect(a.value).toEqual({ kind: "derive", fn: "multiply", args: [{ kind: "ref", path: "layout.spacing" }, { kind: "literal", value: { kind: "number", value: 1.3 } }] });
    const n = (value: number): Expr => ({ kind: "literal", value: { kind: "number", value } });
    expect(a.overrides[0]!.value).toEqual({ kind: "derive", fn: "round", args: [{ kind: "derive", fn: "multiply", args: [{ kind: "ref", path: "layout.spacing.px" }, n(1.3)] }, n(0.1)] });
    expect(t.tokens["layout.spacing.px"]).toBeDefined();
    const viaRef = stage({ layout: { sizes: { base: 240, scale: 1.5, live: true, modes: { density: { compact: { base: { ref: "layout.sizes.other" } } } } }, gutters: { base: { ref: "layout.sizes" }, scale: 1.5, live: true } } });
    expect(viaRef.tokens["layout.sizes.px"]!.overrides).toMatchObject([{ condition: { mode: { density: "compact" } }, value: { kind: "derive", fn: "multiply", args: [{ kind: "ref", path: "layout.sizes" }, { kind: "literal", value: { kind: "number", value: 1 } }] } }]);
    expect(viaRef.tokens["layout.gutters.px"]!.value).toEqual({ kind: "derive", fn: "multiply", args: [{ kind: "ref", path: "layout.gutters" }, { kind: "literal", value: { kind: "number", value: 1 } }] });
  });
  it("a scale only in a mode entry is build.token-mode-adds and makes no step", () => {
    const t = stage({ layout: { spacing: { base: 4, modes: { density: { compact: { scale: { xs: 1 } } } } } } });
    expect(t.messages.find((m) => m.code === "build.token-mode-adds")).toMatchObject({ level: "error", path: "layout.spacing.modes.density.compact.scale" });
    expect(t.tokens["layout.spacing.xs"]).toBeUndefined();
  });
  it("data a mode entry writes for a generator that does not read mode entries is an error naming the generator", () => {
    const here = { condition: { mode: { x: "y" } }, value: { kind: "literal", value: { kind: "color", value: "#336699" } }, source: "colors.brand.modes.x.y" };
    const tok = { path: "colors.brand", kind: "color", value: here.value, source: "colors.brand", overrides: [{ ...here, generators: [{ key: "harmony", data: "triadic", source: "colors.brand.modes.x.y.harmony" }] }], generators: [{ key: "harmony", data: "complement", source: "colors.brand.harmony" }] } as unknown as Token;
    const { context } = buildContext({ format: 2 } as never);
    const ran = runTokens(SUBSYSTEMS, {}, { grammar: RawTheme, context, units: {} }, [tok], []);
    expect(ran.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "colors.brand.modes.x.y.harmony" });
    expect(ran.messages[0]!.problem).toContain("harmony generator");
  });
  it("two generated steps with one name: the clash names both makers; a hand token and a step name the path exactly", () => {
    const t = stage({ typography: { fontSize: { base: 16, scale: "major-third", md: 20 } } });
    const m = t.messages.find((x) => x.code === "name.clash")!;
    expect(m).toMatchObject({ level: "error", path: "typography.fontSize.scale" });
    expect(m.problem).toBe('"typography.fontSize.md" is made twice: by the scale of typography.fontSize, and written by hand');
    const one = stage({ layout: { spacing: { base: 4, scale: { a: 1 } } } });
    expect(one.messages.find((x) => x.code === "name.clash")).toBeUndefined();
  });
});
