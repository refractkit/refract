// M1.T3.S14 (105a, 105b): the ladder curves. `table` (the default) against the probe's `TABLE` and `TAPER` through the worked-example resolver (`figma-first-colours.mjs` `ladder`, ties to the
// darker label, Q561) at four decimals; the anchor rules; `at` pins; the far-seed warning (C44); `linear` (0.1's `labelToL`, Q643); the seed forms and `ladder.anchor` per cell.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { BuildResult } from "../src/build";
import type { RefractConfig } from "../src/config";
import { fitToSrgb, normalizeColour, parseColour } from "../src/core/colour/index";
import type { ColourValue } from "../src/core/colour/index";
import { runTokens } from "../src/core/build/hooks";
import { evaluateChain } from "../src/core/functions/index";
import type { KindTable } from "../src/core/functions/evaluate";
import type { FunctionTable } from "../src/core/functions/index";
import { buildContext } from "../src/core/model/context";
import { buildTokens } from "../src/core/model/tokens";
import type { Expr, Token } from "../src/core/model/types";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { unitDefaults } from "../src/core/subsystem";
import { mergeBrands } from "../src/core/model/merge";
import { ladderAnchorFor, linearLightness, nearestLabel, tableLightness } from "../src/subsystems/colors/ladder";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const ELEVEN = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const FUNCTIONS: FunctionTable = Object.assign({}, ...[CORE_SUBSYSTEM, ...SUBSYSTEMS].map((x) => x.functions ?? {}));
const KINDS: KindTable = Object.assign({}, ...[CORE_SUBSYSTEM, ...SUBSYSTEMS].map((x) => x.kinds ?? {}));

const make = async (theme: R): Promise<{ r: BuildResult; tokens: Record<string, Token> }> => {
  const r = await build({ format: 2, ...theme } as never, NONE);
  return { r, tokens: Object.fromEntries((r.model?.tokens ?? []).map((t) => [t.path, t])) };
};
/** The token stage alone, over a theme as a child or a brand merge writes it. */
function stage(theme: R) {
  const raw = { format: 2, ...theme } as never;
  const { context } = buildContext(raw);
  const units = unitDefaults(SUBSYSTEMS);
  const walked = buildTokens(raw, context, { grammar: RawTheme, units });
  const ran = runTokens(SUBSYSTEMS, raw as Record<string, unknown>, { grammar: RawTheme, context, units }, walked.tokens, walked.messages);
  return { tokens: Object.fromEntries(ran.value.map((t) => [t.path, t])) as Record<string, Token>, messages: ran.messages };
}
const colourOf = (text: string): ColourValue => normalizeColour((parseColour(text) as { colour: ColourValue }).colour).colour;
/** A step's colour by the evaluator: the seed itself, a colour literal, or `adjust` of the seed (the seed taken as `seed`). */
function valueOf(e: Expr, seed: ColourValue): ColourValue {
  if (e.kind === "ref") return seed;
  if (e.kind === "literal") return colourOf(String((e.value as { value: unknown }).value));
  expect(e.kind).toBe("derive");
  const d = e as Extract<Expr, { kind: "derive" }>;
  const res = evaluateChain({ kind: "color", value: seed }, [{ [d.fn]: d.params }], { path: "colors.step", functions: FUNCTIONS, kinds: KINDS, resolve: () => undefined });
  expect(res.messages).toEqual([]);
  return res.value!.value as ColourValue;
}
/** The library's own map is the standard (step 102: `fitToSrgb`, a clip under half an 8-bit level counts as inside): the expected targets are mapped by it and compared to 1e-6. */
const near = (got: ColourValue, want: number[], what: string): void => {
  const w = fitToSrgb({ l: want[0]!, c: want[1]!, h: want[2]!, alpha: 1 });
  expect(Math.abs(got.l - w.l), `${what} L`).toBeLessThan(1e-6);
  expect(Math.abs(got.c - w.c), `${what} C`).toBeLessThan(1e-6);
  if (w.c > 1e-4) expect(Math.abs(got.h - w.h), `${what} h`).toBeLessThan(1e-4);
};
const problems = (messages: readonly { level: string }[]) => messages.filter((m) => m.level === "error" || m.level === "warning");

// Expected targets: the worked-example resolver's `ladder(seed)` formulas (probe `TABLE`, `TAPER`, Q311 neutral row; ties to the darker label) over each seed, [L, C, h] BEFORE the sRGB map, nine places; run once, pasted here.
const PROBE: Record<string, { seed: string; anchor: number; steps: Record<string, number[]> }> = {
  teal: { seed: "#0d9488", anchor: 500, steps: {"50":[0.975,0.031151218,184.703991652],"100":[0.941437989,0.051918697,184.703991652],"200":[0.879907635,0.077878046,184.703991652],"300":[0.801596275,0.103837394,184.703991652],"400":[0.700910241,0.103837394,184.703991652],"500":[0.600224207,0.103837394,184.703991652],"600":[0.518955479,0.103837394,184.703991652],"700":[0.446716609,0.103837394,184.703991652],"800":[0.374477739,0.103837394,184.703991652],"900":[0.30223887,0.103837394,184.703991652],"950":[0.23,0.103837394,184.703991652]} },
  violet: { seed: "#6d28d9", anchor: 700, steps: {"50":[0.975,0.072369514,292.580939352],"100":[0.946227713,0.120615857,292.580939352],"200":[0.893478519,0.180923786,292.580939352],"300":[0.826343182,0.241231715,292.580939352],"400":[0.74002632,0.241231715,292.580939352],"500":[0.653709458,0.241231715,292.580939352],"600":[0.567392595,0.241231715,292.580939352],"700":[0.490666496,0.241231715,292.580939352],"800":[0.403777664,0.241231715,292.580939352],"900":[0.316888832,0.241231715,292.580939352],"950":[0.23,0.241231715,292.580939352]} },
  slate: { seed: "#64748b", anchor: 600, steps: {"50":[0.975,0.012215107,257.416612752],"100":[0.945309953,0.020358511,257.416612752],"200":[0.890878201,0.030537767,257.416612752],"300":[0.821601425,0.040717023,257.416612752],"400":[0.732531285,0.040717023,257.416612752],"500":[0.643461144,0.040717023,257.416612752],"600":[0.554391004,0.040717023,257.416612752],"700":[0.473554622,0.040717023,257.416612752],"800":[0.332090954,0.040717023,257.416612752],"900":[0.210836382,0.040717023,257.416612752],"950":[0.13,0.040717023,257.416612752]} },
  neutral: { seed: "#737373", anchor: 600, steps: {"50":[0.975,0,0],"100":[0.945390124,0,0],"200":[0.891105351,0,0],"300":[0.82201564,0,0],"400":[0.733186011,0,0],"500":[0.644356383,0,0],"600":[0.555526754,0,0],"700":[0.474474039,0,0],"800":[0.332631788,0,0],"900":[0.211052715,0,0],"950":[0.13,0,0]} },
  pale: { seed: "#fbfcff", anchor: 50, steps: {"50":[0.991154648,0.004111526,271.370570167],"100":[0.96058111,0.002055763,271.370570167],"200":[0.904529624,0.003083644,271.370570167],"300":[0.833191369,0.004111526,271.370570167],"400":[0.741470756,0.004111526,271.370570167],"500":[0.649750143,0.004111526,271.370570167],"600":[0.558029529,0.004111526,271.370570167],"700":[0.476500095,0.004111526,271.370570167],"800":[0.333823585,0.004111526,271.370570167],"900":[0.211529434,0.004111526,271.370570167],"950":[0.13,0.004111526,271.370570167]} },
  ink: { seed: "#08101f", anchor: 900, steps: {"50":[0.975,0.010130683,261.866292444],"100":[0.943588988,0.016884472,261.866292444],"200":[0.886002134,0.025326708,261.866292444],"300":[0.812709774,0.033768944,261.866292444],"400":[0.718476739,0.033768944,261.866292444],"500":[0.624243704,0.033768944,261.866292444],"600":[0.530010669,0.033768944,261.866292444],"700":[0.446247972,0.033768944,261.866292444],"800":[0.299663251,0.033768944,261.866292444],"900":[0.174019205,0.033768944,261.866292444],"950":[0.13,0.033768944,261.866292444]} },
  deep: { seed: "oklch(0.18 0.07 260)", anchor: 950, steps: {"50":[0.975,0.021,260],"100":[0.942986577,0.035,260],"200":[0.884295302,0.0525,260],"300":[0.809597315,0.07,260],"400":[0.713557047,0.07,260],"500":[0.617516779,0.07,260],"600":[0.52147651,0.07,260],"700":[0.436107383,0.07,260],"800":[0.350738255,0.07,260],"900":[0.265369128,0.07,260],"950":[0.18,0.07,260]} },
  between: { seed: "oklch(0.685 0.13 250)", anchor: 500, steps: {"50":[0.975,0.039,250],"100":[0.949029851,0.065,250],"200":[0.90141791,0.0975,250],"300":[0.840820895,0.13,250],"400":[0.762910447,0.13,250],"500":[0.684999999,0.13,250],"600":[0.58512195,0.13,250],"700":[0.496341463,0.13,250],"800":[0.407560975,0.13,250],"900":[0.318780488,0.13,250],"950":[0.23,0.13,250]} },
  tealPinned: { seed: "#0d9488", anchor: 600, steps: {"50":[0.975,0.031151218,184.703991652],"100":[0.948545238,0.051918697,184.703991652],"200":[0.900044841,0.077878046,184.703991652],"300":[0.838317064,0.103837394,184.703991652],"400":[0.758952778,0.103837394,184.703991652],"500":[0.6,0.103837394,184.703991652],"600":[0.600224207,0.103837394,184.703991652],"700":[0.507668156,0.103837394,184.703991652],"800":[0.415112104,0.103837394,184.703991652],"900":[0.322556052,0.103837394,184.703991652],"950":[0.23,0.103837394,184.703991652]} },
};

describe("105a. table: the eleven steps equal the probe's, at four decimals", () => {
  for (const [name, want] of Object.entries(PROBE)) {
    it(`${name} (${want.seed}): anchored at ${want.anchor}, every step the probe's`, async () => {
      const { r, tokens } = await make({ colors: { c: { base: want.seed, ladder: name === "tealPinned" ? { at: { 500: { l: 60 } } } : true } } });
      expect(problems(r.messages)).toEqual([]);
      const seed = colourOf(want.seed);
      for (const l of ELEVEN) {
        const e = tokens[`colors.c.${l}`]!.value;
        if (l === want.anchor) expect(e, "the seed prints exactly at the anchor").toEqual({ kind: "ref", path: "colors.c" });
        else expect(e.kind).toBe("derive");
        near(valueOf(e, seed), want.steps[l]!, `${name} ${l}`);
      }
    });
  }
  it("the darker neutral row applies below chroma 0.05 (800/900/950 at 33/21/13), and not at 0.05 or above (Q311)", () => {
    const calm = colourOf("#64748b"); // chroma 0.0407
    expect(calm.c).toBeLessThan(0.05);
    expect(PROBE["slate"]!.steps["950"]![0]).toBeCloseTo(0.13, 6);
    expect(PROBE["teal"]!.steps["950"]![0]).toBeCloseTo(0.23, 6);
    expect(tableLightness(950, 600, 55, { 50: 97.5, 100: 94.5, 200: 89, 300: 82, 400: 73, 500: 64, 600: 55, 700: 47, 800: 33, 900: 21, 950: 13 })).toBeCloseTo(13, 9);
  });
  it("a seed exactly between two labels takes the darker one (Q561), and the nearest is by T", () => {
    const T = { 50: 97.5, 100: 94.5, 200: 89, 300: 82, 400: 73, 500: 64, 600: 55, 700: 47, 800: 39, 900: 31, 950: 23 };
    expect(nearestLabel(ELEVEN, T, 68.5)).toBe(500);
    expect(nearestLabel([...ELEVEN].reverse(), T, 68.5)).toBe(500);
    expect(nearestLabel(ELEVEN, T, 68.6)).toBe(400);
    expect(PROBE["between"]!.anchor).toBe(500);
  });
});

describe("105a. table: the anchor rules", () => {
  it("auto: the unpinned label nearest the seed; a pinned label is never k, and the probe's pinned ladder is matched", async () => {
    const { r, tokens } = await make({ colors: { c: { base: "#0d9488", ladder: { at: { 500: { l: 60 } } } } } });
    expect(problems(r.messages)).toEqual([]);
    expect(tokens["colors.c.600"]!.value).toEqual({ kind: "ref", path: "colors.c" });
    expect(tokens["colors.c.500"]!.value).toMatchObject({ kind: "derive", fn: "adjust", params: { l: 60 } });
    const seed = colourOf("#0d9488");
    for (const l of ELEVEN) near(valueOf(tokens[`colors.c.${l}`]!.value, seed), PROBE["tealPinned"]!.steps[l]!, `pinned ${l}`); // 300 and 400 too
    // the steps either side of the seed at 600 are re-spaced from the seed (L 60.02) as the probe does
    expect(valueOf(tokens["colors.c.700"]!.value, seed).l).toBeCloseTo(0.60022 + (0.47 - 0.55) * (0.23 - 0.60022) / (0.23 - 0.55), 3);
  });
  it("explicit: ladder.anchor wins over the nearest label, and the seed prints there", async () => {
    const { tokens } = await make({ colors: { c: { base: "#0d9488", ladder: { anchor: 300 } } } });
    expect(tokens["colors.c.300"]!.value).toEqual({ kind: "ref", path: "colors.c" });
    expect(tokens["colors.c.500"]!.value.kind).toBe("derive");
    const seed = colourOf("#0d9488");
    const l300 = tokens["colors.c.400"]!.value;
    expect(valueOf(l300, seed).l).toBeLessThan(seed.l);
    expect(valueOf(tokens["colors.c.200"]!.value, seed).l).toBeGreaterThan(seed.l);
  });
  it("fixed per palette: a mode's seed keeps k, a brand or child re-seed (anchorFrom) keeps it, and each re-derives the steps around its own seed", async () => {
    const t = await make({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: "#14b8a6" } } } } });
    expect(problems(t.r.messages)).toEqual([]);
    const k = t.tokens["colors.c.500"]!;
    expect(k.value).toEqual({ kind: "ref", path: "colors.c" });
    expect(k.overrides, "the seed step follows the mode's seed by being the seed").toEqual([]);
    const dark = colourOf("#14b8a6");
    const o = t.tokens["colors.c.700"]!.overrides;
    expect(o).toHaveLength(1);
    expect(o[0]!.condition).toMatchObject({ mode: { theme: "dark" } });
    // re-derived: the 700 step of the dark cell is the table's 700 re-spaced under the dark seed's lightness, anchored at the same 500
    expect(valueOf(o[0]!.value, dark).l).toBeCloseTo((dark.l * 100 + (47 - 64) * (23 - dark.l * 100) / (23 - 64)) / 100, 4);
    const kids = stage({ colors: { c: { base: "#34d399", ladder: { anchorFrom: "#0d9488" } } } });
    expect(kids.tokens["colors.c.500"]!.value, "anchored at the parent's label, though #34d399 is lighter").toEqual({ kind: "ref", path: "colors.c" });
    expect(kids.tokens["colors.c.400"]!.value).toMatchObject({ kind: "derive", fn: "adjust" });
  });
  it("the neutral row is read where the palette is defined: a vivid re-seed of a neutral does not switch rows (P2)", () => {
    const kids = stage({ colors: { c: { base: "#6d28d9", ladder: { anchorFrom: "#737373" } } } });
    const seed = colourOf("#6d28d9");
    expect(valueOf(kids.tokens["colors.c.950"]!.value, seed).l * 100, "the neutral row's 950 is 13, and the seed (L 49) sits at 600 (T 55)").toBeLessThan(23);
    expect(kids.tokens["colors.c.600"]!.value).toEqual({ kind: "ref", path: "colors.c" });
  });
  it("labels: a label not in the table needs a pin (error), the explicit anchor must be one of the labels", () => {
    const bad = stage({ colors: { c: { base: "#0d9488", ladder: { labels: [100, 150, 500] } } } });
    expect(bad.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error", path: "colors.c.ladder.labels" });
    const ok = stage({ colors: { c: { base: "#0d9488", ladder: { labels: [100, 150, 500], at: { 150: "#ff0000" } } } } });
    expect(problems(ok.messages)).toEqual([]);
    const off = stage({ colors: { c: { base: "#0d9488", ladder: { labels: [100, 500], anchor: 300 } } } });
    expect(off.messages.find((m) => m.path === "colors.c.ladder.anchor")).toMatchObject({ level: "error" });
  });
  it("the table curve reads the seed's colour: a seed that is a reference is followed; one with no colour is an error", () => {
    const viaRef = stage({ colors: { fill: "#0d9488", c: { base: { ref: "colors.fill" }, ladder: true } } });
    expect(problems(viaRef.messages)).toEqual([]);
    expect(viaRef.tokens["colors.c.500"]!.value).toEqual({ kind: "ref", path: "colors.c" });
    const gone = stage({ colors: { c: { base: { ref: "colors.nowhere" }, ladder: true } } });
    expect(gone.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error" });
    // linear does not read the seed
    expect(stage({ colors: { c: { base: { ref: "colors.nowhere" }, ladder: { curve: "linear" } } } }).messages.filter((m) => m.code === "build.generator-invalid")).toEqual([]);
  });
});

describe("105a. table: at pins in both forms, and a seed beyond the table's end", () => {
  it("a colour pin is the colour as written, an { l, c, h } pin follows the seed", async () => {
    const { tokens } = await make({ colors: { c: { base: "#0d9488", ladder: { at: { 750: "#ff8800", 300: { l: 80, c: 0.5, h: 10 } } } } } });
    expect(tokens["colors.c.750"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#ff8800" } });
    const seed = colourOf("#0d9488");
    const p = valueOf(tokens["colors.c.300"]!.value, seed);
    expect([p.l, p.c, p.h]).toEqual([expect.closeTo(0.8, 6), expect.closeTo(seed.c * 0.5, 4), expect.closeTo(seed.h + 10, 4)]);
    const moved = colourOf("#5eead4");
    expect(valueOf(tokens["colors.c.300"]!.value, moved).h).toBeCloseTo(moved.h + 10, 4);
  });
  it("Q323: a seed past the table's end squeezes the labels on that side between the seed and white (black)", () => {
    const T = { 50: 97.5, 100: 94.5, 200: 89, 300: 82, 400: 73, 500: 64, 600: 55, 700: 47, 800: 39, 900: 31, 950: 23 };
    for (const [l, want] of [[50, 99.9385], [100, 99.8648], [200, 99.7296], [300, 99.5575], [400, 99.3362]] as const) expect(tableLightness(l, 500, 99.115, T), `${l} lighter`).toBeCloseTo(want, 3);
    for (const [l, want] of [[600, 12.8906], [700, 11.0156], [800, 9.1406], [900, 7.2656], [950, 5.3906]] as const) expect(tableLightness(l, 500, 15, T), `${l} darker`).toBeCloseTo(want, 3);
    // the near side only: the far side keeps the table's own re-spacing
    expect(tableLightness(950, 500, 99.115, T)).toBeCloseTo(99.115 + (23 - 64) * (23 - 99.115) / (23 - 64), 6);
  });
  it("a brand's seed far from the anchor is built with the squeeze: the steps stay in the table's order", () => {
    const t = stage({ colors: { c: { base: "#fffbe0", ladder: { anchorFrom: "#0d9488" } } } });
    const seed = colourOf("#fffbe0");
    const ls = ELEVEN.map((l) => valueOf(t.tokens[`colors.c.${l}`]!.value, seed).l);
    for (let i = 1; i < ls.length; i++) expect(ls[i]!, `step ${ELEVEN[i]} below ${ELEVEN[i - 1]}`).toBeLessThan(ls[i - 1]!);
    expect(ls[0]).toBeLessThanOrEqual(1);
  });
});

describe("105a. the far-seed warning (Q323, C44)", () => {
  it("a re-seed nearer a label past the anchor's neighbour warns at the cell with C44's text; a near one does not", () => {
    const far = stage({ colors: { c: { base: "#fffbe0", ladder: { anchorFrom: "#0d9488" } } } });
    const w = far.messages.filter((m) => m.code === "value.far-seed");
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ level: "warning", path: "colors.c" });
    expect(w[0]!.problem).toMatch(/this seed .* is much lighter than the step it replaces \(500, lightness 64\).*nearest 50.*steps 50–400 get squeezed between it and white/);
    expect(w[0]!.fix).toContain("ladder: { anchor: 50 }");
    const close = stage({ colors: { c: { base: "#14b8a6", ladder: { anchorFrom: "#0d9488" } } } }); // teal-500 is a step lighter, not two
    expect(close.messages.filter((m) => m.code === "value.far-seed")).toEqual([]);
    const dark = stage({ colors: { c: { base: "#042f2e", ladder: { anchorFrom: "#0d9488" } } } });
    expect(dark.messages.find((m) => m.code === "value.far-seed")!.problem).toMatch(/darker.*between it and black/);
  });
  it("a mode cell warns at its own path; an explicit ladder.anchor in the cell, or the palette's own first seed, does not", () => {
    const mode = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: "#f0fdfa" } } } } });
    expect(mode.messages.filter((m) => m.code === "value.far-seed").map((m) => m.path)).toEqual(["colors.c.modes.theme.dark"]);
    const moved = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { base: "#f0fdfa", ladder: { anchor: 50 } } } } } } });
    expect(moved.messages.filter((m) => m.code === "value.far-seed")).toEqual([]);
    expect(moved.tokens["colors.c.50"]!.overrides, "the dark cell's seed is its 50").toEqual([expect.objectContaining({ value: { kind: "ref", path: "colors.c" } })]);
    const own = stage({ colors: { c: { base: "#f0fdfa", ladder: true } } });
    expect(own.messages.filter((m) => m.code === "value.far-seed")).toEqual([]);
  });
  it("only under the table curve: the linear curve never warns, and every colour form is read (oklch, hsl, a name)", () => {
    expect(stage({ colors: { c: { base: "#fffbe0", ladder: { curve: "linear", anchorFrom: "#0d9488" } } } }).messages.filter((m) => m.code === "value.far-seed")).toEqual([]);
    for (const seed of ["oklch(0.98 0.02 100)", "hsl(55 100% 94%)", "ivory"]) {
      const t = stage({ colors: { c: { base: seed, ladder: { anchorFrom: "#0d9488" } } } });
      expect(t.messages.filter((m) => m.code === "value.far-seed"), seed).toHaveLength(1);
    }
  });
  it("a brand through build reports it under brands.<name>", async () => {
    const r = await build({ format: 2, colors: { brand: { ladder: "#0d9488" } }, brands: { sunrise: { colors: { brand: "#fffbe0" } } } } as never, NONE);
    const w = r.messages.filter((m) => m.code === "value.far-seed");
    expect(w.map((m) => m.path)).toEqual(["brands.sunrise.colors.brand"]);
  });
});

describe("105b. linear: 0.1's labelToL, the lightness range (Q643), its errors", () => {
  const range = (lo: number, hi: number, label: number): number => Math.round((hi - (label / 1000) * (hi - lo)) * 100) / 100;
  it("the default is [100, 0]: label 0 is white, 1000 is black, any other (1000 − label) / 10, unclamped, steps eleven by default (P3)", async () => {
    const seed = colourOf("#336699");
    const { r, tokens } = await make({ colors: { c: { base: "#336699", ladder: { curve: "linear", labels: [0, 25, 50, 500, 950, 1000] } } } });
    expect(problems(r.messages)).toEqual([]);
    for (const l of [0, 25, 50, 500, 950, 1000]) {
      const c = valueOf(tokens[`colors.c.${l}`]!.value, seed);
      expect(c.l * 100, `label ${l}`).toBeCloseTo((1000 - l) / 10, 4);
      if (l > 0 && l < 1000) expect(c.h).toBeCloseTo(seed.h, 3);
    }
    const eleven = await make({ colors: { c: { base: "#336699", ladder: { curve: "linear" } } } });
    for (const l of ELEVEN) expect(valueOf(eleven.tokens[`colors.c.${l}`]!.value, seed).l * 100, String(l)).toBeCloseTo((1000 - l) / 10, 4);
    expect(eleven.tokens["colors.c.500"]!.value.kind, "the seed is no step: every step is derived").toBe("derive");
  });
  it("0.1's ladders, step for step: the same hue, the chroma mapped at the label's lightness, as the resolver's map()", async () => {
    // expected from colour.mjs `ladder(seed, labels)` with its clamp lifted (Q643): map({ L: (1000 − label) / 1000, C: seed.C, h: seed.h })
    const { tokens } = await make({ colors: { c: { base: "#6d28d9", ladder: { curve: "linear" } } } });
    const seed = colourOf("#6d28d9");
    for (const l of ELEVEN) near(valueOf(tokens[`colors.c.${l}`]!.value, seed), [(1000 - l) / 1000, seed.c, seed.h], `linear ${l}`); // the chroma at full precision, mapped by the library
    const edges = await make({ colors: { c: { base: "#6d28d9", ladder: { curve: "linear", labels: [0, 1000] } } } });
    near(valueOf(edges.tokens["colors.c.0"]!.value, seed), [1, seed.c, seed.h], "linear 0");
    near(valueOf(edges.tokens["colors.c.1000"]!.value, seed), [0, seed.c, seed.h], "linear 1000");
  });
  it("lightness: [hi, lo] gives label 0 hi and 1000 lo, rounded to two places, in the token and in a mode cell", async () => {
    for (const [hi, lo] of [[96, 10], [98, 12], [100, 0], [90, 20]] as const) for (const l of [0, 50, 333, 500, 1000]) expect(linearLightness(l, [hi, lo]), `${hi}/${lo} ${l}`).toBe(range(lo, hi, l));
    expect(linearLightness(333, [96, 10])).toBe(67.36);
    const { tokens } = await make({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#336699", ladder: { curve: "linear", lightness: [96, 10] }, modes: { theme: { dark: { ladder: { curve: "linear", lightness: [90, 5] } } } } } } });
    const seed = colourOf("#336699");
    expect(valueOf(tokens["colors.c.50"]!.value, seed).l * 100).toBeCloseTo(91.7, 4);
    expect(valueOf(tokens["colors.c.950"]!.value, seed).l * 100).toBeCloseTo(14.3, 4);
    const dark = tokens["colors.c.50"]!.overrides[0]!;
    expect(dark.condition).toMatchObject({ mode: { theme: "dark" } });
    expect(valueOf(dark.value, seed).l * 100).toBeCloseTo(85.75, 4);
  });
  it("errors: lightness under table names linear; anchor under linear names table; labels 0 and 1000 under table name colors.white / colors.black; a bad range", async () => {
    const msgs = async (ladder: unknown) => (await make({ colors: { c: { base: "#336699", ladder } } })).r.messages.filter((m) => m.level === "error");
    expect((await msgs({ lightness: [96, 10] }))[0]).toMatchObject({ path: "colors.c.ladder.lightness" });
    expect((await msgs({ lightness: [96, 10] }))[0]!.problem + (await msgs({ lightness: [96, 10] }))[0]!.fix).toContain("linear");
    const anchor = (await msgs({ curve: "linear", anchor: 500 }))[0]!;
    expect(anchor.path).toBe("colors.c.ladder.anchor");
    expect(anchor.fix).toContain("table");
    const zero = (await msgs({ labels: [0, 100] }))[0]!;
    expect(zero.problem + zero.fix).toContain("colors.white");
    expect((await msgs({ labels: [1000] }))[0]!.problem + (await msgs({ labels: [1000] }))[0]!.fix).toContain("colors.black");
    expect(await msgs({ curve: "linear", labels: [0, 1000] })).toEqual([]);
    expect(await msgs({ curve: "linear", lightness: [10, 96] })).not.toEqual([]);
    expect(await msgs({ curve: "linear", lightness: [96, 96] })).not.toEqual([]);
  });
});

describe("105b. the seed forms: ladder: '<colour>', a re-seed keeping the ladder, ladder.anchor per cell, anchorFrom read", () => {
  it("ladder: '<colour>' is the seed with the default ladder, equal to { base, ladder: true }", async () => {
    const a = await make({ colors: { c: { ladder: "#0d9488" } } });
    const b = await make({ colors: { c: { base: "#0d9488", ladder: true } } });
    expect(problems(a.r.messages)).toEqual([]);
    expect(a.r.model!.tokens.map((t) => [t.path, t.value])).toEqual(b.r.model!.tokens.map((t) => [t.path, t.value]));
    expect(a.tokens["colors.c"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#0d9488" } });
  });
  it("a { ladder: '#…' } or a bare colour in a child re-seeds, keeping the curve, labels and pins, and the parent's anchor", async () => {
    const parent = { format: 2, colors: { c: { base: "#0d9488", ladder: { curve: "table", labels: [100, 500, 900], at: { 750: "#ff8800" } } } } };
    for (const child of [{ colors: { c: { ladder: "#14b8a6" } } }, { colors: { c: "#14b8a6" } }]) {
      const r = await build({ extends: parent, ...child } as never, NONE);
      expect(problems(r.messages), JSON.stringify(child)).toEqual([]);
      const t = Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x]));
      expect(Object.keys(t).filter((p) => p.startsWith("colors.c.")).sort()).toEqual(["colors.c.100", "colors.c.500", "colors.c.750", "colors.c.900"]);
      expect(t["colors.c.500"]!.value, "the anchor stays the parent's label (the parent's seed is nearest 500)").toEqual({ kind: "ref", path: "colors.c" });
      expect(t["colors.c.750"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#ff8800" } });
      expect(t["colors.c"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#14b8a6" } });
    }
  });
  it("a brand re-seed keeps the ladder: the steps are the brand's, at the parent's anchor", async () => {
    const r = await build({ format: 2, colors: { c: { ladder: "#6d28d9" } }, brands: { sun: { colors: { c: "#7c3aed" } } } } as never, NONE);
    expect(problems(r.messages)).toEqual([]);
    const merged = mergeBrands({ format: 2, colors: { c: { ladder: "#6d28d9" } }, brands: { sun: { colors: { c: "#7c3aed" } } } }, { grammar: RawTheme });
    const brand = merged.brands[0]!.theme as R;
    expect(brand["colors"].c, "the merge carries the parent's anchor label beside anchorFrom (Q664)").toEqual({ base: "#7c3aed", ladder: { anchor: 700, anchorFrom: "#6d28d9" } });
    const t = stage(brand);
    expect(problems(t.messages)).toEqual([]);
    expect(t.tokens["colors.c.700"]!.value, "the parent's seed #6d28d9 anchored at 700").toEqual({ kind: "ref", path: "colors.c" });
    expect(Object.keys(t.tokens).filter((p) => p.startsWith("colors.c.")).length).toBe(11);
  });
  it("ladder.anchor in a brand or mode cell moves the roles on purpose: that cell's seed prints at the label and no warning is made", () => {
    const t = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { base: "#99f6e4", ladder: { anchor: 200 } } } } } } });
    expect(problems(t.messages)).toEqual([]);
    const o = t.tokens["colors.c.200"]!.overrides;
    expect(o).toHaveLength(1);
    expect(o[0]!.value).toEqual({ kind: "ref", path: "colors.c" });
    expect(t.tokens["colors.c.500"]!.overrides[0]!.value.kind, "in the dark cell the old anchor is re-spaced").toBe("derive");
    const brand = stage({ colors: { c: { base: "#99f6e4", ladder: { anchorFrom: "#0d9488", anchor: 200 } } } });
    expect(problems(brand.messages)).toEqual([]);
    expect(brand.tokens["colors.c.200"]!.value).toEqual({ kind: "ref", path: "colors.c" });
  });
  it("anchorFrom is read (not an unknown key) and is a colour: a bad one is an error naming it", () => {
    const bad = stage({ colors: { c: { base: "#0d9488", ladder: { anchorFrom: "nope" } } } });
    expect(bad.messages.find((m) => m.path === "colors.c.ladder.anchorFrom")).toMatchObject({ level: "error" });
  });
});

describe("105b (review fixes): Q663 a seed that is a reference, Q664 the carried anchor, Q665-Q667 the far-seed finding and computed seeds", () => {
  /** A step's lightness in the dark cell: its override, else the token's own value (the end steps are the table's own in every cell). */
  const deg = (t: Record<string, Token>, label: number, cond: string): number => {
    const tok = t[`colors.c.${label}`]!;
    const o = tok.overrides.find((x) => JSON.stringify(x.condition).includes(cond));
    return valueOf(o?.value ?? tok.value, colourOf("#5eead4")).l * 100;
  };
  it("Q663: a ladder over a reference seed makes the referent's mode values cells: each cell's steps come from that cell's seed, in the table's order", () => {
    const t = stage({ modes: { theme: ["light", "dark"] }, colors: { fill: { base: "#0d9488", modes: { theme: { dark: "#5eead4" } } }, c: { base: { ref: "colors.fill" }, ladder: true } } });
    expect(problems(t.messages)).toEqual([]);
    const dark = ELEVEN.map((l) => (l === 500 ? colourOf("#5eead4").l * 100 : deg(t.tokens, l, "dark")));
    for (let i = 1; i < dark.length; i++) expect(dark[i]!, `dark ${ELEVEN[i]} below ${ELEVEN[i - 1]}`).toBeLessThan(dark[i - 1]!);
    // the seed's own step is the seed: it follows the referent by being the reference
    expect(t.tokens["colors.c.500"]!.overrides).toEqual([]);
    expect(t.tokens["colors.c.400"]!.overrides).toHaveLength(1);
  });
  it("Q664: the merge carries the parent's anchor label; a child that pins it or adds labels does not move it, and only an explicit ladder.anchor does", async () => {
    expect(ladderAnchorFor({ labels: [100, 300, 700] }, "#0d9488"), "the nearest of the parent's own labels").toEqual({ anchor: 700 });
    expect(ladderAnchorFor({ at: { 500: "#ff0000" } }, "#0d9488"), "the parent's own pin is not k").toEqual({ anchor: 600 });
    expect(ladderAnchorFor(true, "#6d28d9")).toEqual({ anchor: 700 });
    expect(ladderAnchorFor({ curve: "linear" }, "#6d28d9")).toBeUndefined();
    expect(ladderAnchorFor(true, "not a colour")).toBeUndefined();
    const r = await build({ extends: { format: 2, colors: { c: { ladder: "#0d9488" } } }, colors: { c: { base: "#34d399", ladder: { at: { 500: "#ff0000" } } } } } as never, NONE);
    expect(problems(r.messages), "pinning the parent's k is no error").toEqual([]);
    const t = Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x]));
    expect(t["colors.c.500"]!.value).toEqual({ kind: "literal", value: { kind: "color", value: "#ff0000" } });
    expect(t["colors.c.600"]!.value.kind, "k stayed 500: the seed is not moved to 600").toBe("derive");
    const moved = await build({ extends: { format: 2, colors: { c: { ladder: "#0d9488" } } }, colors: { c: { base: "#34d399", ladder: { anchor: 400 } } } } as never, NONE);
    expect(Object.fromEntries((moved.model?.tokens ?? []).map((x) => [x.path, x]))["colors.c.400"]!.value).toEqual({ kind: "ref", path: "colors.c" });
  });
  it("Q665: it fires past the end of the table one label from k, past the last own label, and for the palette's own first seed; it prints the row's values", () => {
    const own = stage({ colors: { c: { base: "#fbfcff", ladder: { anchor: 100 } } } });
    const w = own.messages.filter((m) => m.code === "value.far-seed");
    expect(w, "the own first seed, one label from k").toHaveLength(1);
    expect(w[0]!.problem).toMatch(/lighter than the lightest step of the table \(50, lightness 97.5\)/);
    expect(w[0]!.level).toBe("warning");
    const sparse = stage({ colors: { c: { base: "#f3f4f6", ladder: { labels: [100, 500, 900], anchorFrom: "#0d9488", anchor: 500 } } } });
    expect(sparse.messages.filter((m) => m.code === "value.far-seed"), "past the last own label on that side").toHaveLength(1);
    const none = stage({ colors: { c: { base: "#fbfcff", ladder: true } } });
    expect(none.messages.filter((m) => m.code === "value.far-seed"), "k is 50: nothing to squeeze").toEqual([]);
    const neutral = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#262626", ladder: true, modes: { theme: { dark: "#f5f5f5" } } } } });
    const n = neutral.messages.find((m) => m.code === "value.far-seed")!;
    expect(n.problem, "the neutral row's value for 900").toContain("(900, lightness 21)");
    expect(n.problem).not.toContain("lightness 31");
  });
  it("Q666: a mode cell's finding is a note, a brand or child re-seed's a warning (one code)", () => {
    const mode = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: "#f0fdfa" } } } } });
    expect(mode.messages.find((m) => m.code === "value.far-seed")).toMatchObject({ level: "note", path: "colors.c.modes.theme.dark" });
    const reseed = stage({ colors: { c: { base: "#fffbe0", ladder: { anchorFrom: "#0d9488", anchor: 500 } } } });
    expect(reseed.messages.find((m) => m.code === "value.far-seed")).toMatchObject({ level: "warning" });
  });
  it("Q665 (3): a cell's explicit anchor is compared too: the finding follows the effective anchor", () => {
    const t = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { base: "#f0fdfa", ladder: { anchor: 900 } } } } } } });
    expect(t.messages.filter((m) => m.code === "value.far-seed")).toHaveLength(1);
  });
  it("Q667: a seed that is a derivation, a reference to a generated step, or a derivation in a mode cell is evaluated, not refused", () => {
    const derived = stage({ colors: { fill: "#0d9488", c: { base: { ref: "colors.fill", modifiers: [{ shift: -10 }] }, ladder: true } } });
    expect(problems(derived.messages)).toEqual([]);
    expect(derived.tokens["colors.c.700"]!.value, "fill L 60 shifted to 50 is nearest 700 (47)").toEqual({ kind: "ref", path: "colors.c" });
    const step = stage({ colors: { teal: { base: "#0d9488", ladder: true }, c: { base: { ref: "colors.teal.700" }, ladder: true } } });
    expect(problems(step.messages)).toEqual([]);
    expect(step.tokens["colors.c.700"]!.value).toEqual({ kind: "ref", path: "colors.c" });
    const cell = stage({ modes: { theme: ["light", "dark"] }, colors: { fill: "#0d9488", c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { ref: "colors.fill", modifiers: [{ shift: 8 }] } } } } } });
    expect(problems(cell.messages)).toEqual([]);
    expect(cell.tokens["colors.c.400"]!.overrides).toHaveLength(1);
  });
  it("F7: a cell's ladder.anchor gets the base's checks: not a label, or pinned there", () => {
    const off = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: { labels: [100, 500] }, modes: { theme: { dark: { ladder: { anchor: 300 } } } } } } });
    expect(off.messages.find((m) => m.path === "colors.c.modes.theme.dark.ladder.anchor")).toMatchObject({ level: "error" });
    const pinned = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { ladder: { anchor: 300, at: { 300: "#ffffff" } } } } } } } });
    expect(pinned.messages.find((m) => m.problem.includes("never the anchor"))).toMatchObject({ level: "error" });
  });
  it("F10: a cell with no colour is an error and builds no step (not a black one)", () => {
    const t = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#0d9488", ladder: true, modes: { theme: { dark: { ref: "colors.nowhere" } } } } } });
    expect(t.messages.find((m) => m.code === "build.generator-invalid")).toMatchObject({ level: "error" });
    for (const l of ELEVEN) expect(t.tokens[`colors.c.${l}`]!.overrides, String(l)).toEqual([]);
  });
  it("a mode cell needs no curve repeated for lightness; under table it is an error at the cell naming linear; anchor under linear names table", () => {
    const { tokens } = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#336699", ladder: { curve: "linear", lightness: [96, 10] }, modes: { theme: { dark: { ladder: { lightness: [90, 5] } } } } } } });
    expect(valueOf(tokens["colors.c.50"]!.overrides[0]!.value, colourOf("#336699")).l * 100).toBeCloseTo(85.75, 4);
    const bad = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#336699", ladder: true, modes: { theme: { dark: { ladder: { lightness: [90, 5] } } } } } } });
    expect(bad.messages.find((m) => m.path === "colors.c.modes.theme.dark.ladder.lightness")!.problem).toContain("linear");
    const anchor = stage({ modes: { theme: ["light", "dark"] }, colors: { c: { base: "#336699", ladder: { curve: "linear" }, modes: { theme: { dark: { ladder: { anchor: 500 } } } } } } });
    expect(anchor.messages.find((m) => m.path === "colors.c.modes.theme.dark.ladder.anchor")!.fix).toContain("table");
  });
  it("through the build: a seed between T50 and 100, and the neutral row in a mode cell", async () => {
    const r = await build({ format: 2, modes: { theme: ["light", "dark"] }, colors: { c: { base: "#262626", ladder: true, modes: { theme: { dark: "#e5e5e5" } } }, p: { ladder: "#f4f5f7" } } } as never, NONE);
    expect(problems(r.messages), "an own seed at lightness 96 is nearest 50: nothing past the table").toEqual([]);
    const t = Object.fromEntries((r.model?.tokens ?? []).map((x) => [x.path, x]));
    expect(t["colors.p.50"]!.value, "nearest 50 (97.5) to L 96, 100 is 94.5: 50 is nearer").toEqual({ kind: "ref", path: "colors.p" });
    expect(t["colors.c.900"]!.value, "the neutral row puts L 26.8 at 900 (21)").toEqual({ kind: "ref", path: "colors.c" });
    const dark = t["colors.c.800"]!.overrides[0]!;
    expect(valueOf(dark.value, colourOf("#e5e5e5")).l * 100, "the cell's 800 is the neutral row's 33 re-spaced under the dark seed, anchored at 900").toBeGreaterThan(colourOf("#e5e5e5").l * 100 * 0.1);
  });
});
