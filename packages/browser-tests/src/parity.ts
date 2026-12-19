// The JS/CSS parity fixture (M1.T3.S6): one theme of live trees, built with the CSS adapter. Every derived token is printed by the build as the CSS form (`oklch(from var(--seed) …)`, `calc()`, `round()`, `pow()`) over a
// live seed; the JS form is the printed derivations module's own functions (ADR 0008 decision 6, Q817: the one source text the build runs and the module prints), run over the seed the model holds.
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { css } from "@theme-registry/refract-css";

export interface Built {
  css: string;
  model: ThemeModel;
  core: Core;
  derivations: string;
  messages: { level: string; code: string; problem: string }[];
}

/** A raw theme built once with the css adapter alone (prefix `df`), keeping the model and core the theme's print call got. */
export async function buildTheme(theme: Record<string, unknown>): Promise<Built> {
  let kept: { model: ThemeModel; core: Core } | undefined;
  const spy = defineAdapter({ ...css, print: (model, core, ctx) => ((kept = { model, core }), css.print(model, core, ctx)) });
  const r = await build(theme as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css: spy } } as never);
  const errors = r.messages.filter((m) => m.level === "error");
  if (errors.length > 0 || kept === undefined) throw new Error(`the fixture theme did not build: ${errors.map((m) => `${m.code} ${m.problem}`).join("; ")}`);
  return { css: (r.outputs["css"]?.["theme.css"] ?? "") as string, ...kept, derivations: (r.outputs["css"]?.["derivations.js"] ?? "") as string, messages: r.messages };
}

export interface Colour {
  l: number;
  c: number;
  h: number;
  alpha: number;
}
interface Fns {
  alpha(c: Colour, opacity: number): Colour;
  adjust(c: Colour, dials: { l?: number; c?: number; h?: number }): Colour;
  shift(c: Colour, points: number): Colour;
  ladder(seed: Colour, l: number, c: number, h: number): Colour;
  normalize(c: Colour, seed: boolean): Colour;
}
/** The printed derivations module, imported as printed (it imports nothing): the JS forms the build and `retheme` run. */
export async function jsForms(built: Built): Promise<Fns> {
  if (built.derivations === "") throw new Error("the build printed no derivations module");
  return (await import(`data:text/javascript;base64,${Buffer.from(built.derivations).toString("base64")}`)) as Fns;
}

export type Step = { alpha: number } | { adjust: { l?: number; c?: number; h?: number } } | { shift: number };

/** The JS form of a chain over a seed, each step unmapped; the build maps once at the end of a chain, so the mapped colour is `normalize(result, false)`. */
export function runChain(f: Fns, seed: Colour, steps: readonly Step[]): Colour {
  let c = seed;
  for (const s of steps) {
    if ("alpha" in s) c = f.alpha(c, s.alpha);
    else if ("adjust" in s) c = f.adjust(c, s.adjust);
    else c = f.shift(c, s.shift);
  }
  return c;
}

export interface ColourSeed {
  /** The raw-theme key under `colors`. */
  key: string;
  /** What it is for. */
  note: string;
  /** The seed as written: a colour text, or a host variable (`{ var }`) that the page sets to `host`. */
  base: string;
  source: "literal" | "var";
}

/** Seeds of the fixtures: in gamut, out of sRGB (the seed is fitted on the way in), achromatic, a hue near the wrap, translucent; and host-supplied sRGB values (a `{ var }` source), three of them with low chroma. */
export const LITERAL_SEEDS: readonly ColourSeed[] = [
  { key: "inGamut", note: "in gamut", base: "#0a5", source: "literal" },
  { key: "oklchSeed", note: "oklch literal", base: "oklch(0.62 0.19 250)", source: "literal" },
  { key: "wide", note: "out of sRGB (fitted as a seed)", base: "oklch(0.7 0.35 150)", source: "literal" },
  { key: "grey", note: "achromatic", base: "#808080", source: "literal" },
  { key: "wrapHue", note: "hue near 360", base: "oklch(0.6 0.15 350)", source: "literal" },
  { key: "veil", note: "translucent", base: "oklch(0.6 0.15 250 / 0.5)", source: "literal" },
];
/** Host-supplied sRGB values: the engines read these as hex, not as oklch(), which is where Chrome treats a low-chroma hue as missing (P3). */
export const HOST_SEEDS: readonly ColourSeed[] = [
  { key: "hostInk", note: "host hex, chroma about 0.005", base: "#1b1b1f", source: "var" },
  { key: "hostSlate", note: "host hex, chroma about 0.02", base: "#3a3d4a", source: "var" },
  { key: "hostGrey", note: "host hex, exact grey", base: "#808080", source: "var" },
  { key: "hostGreen", note: "host hex, saturated", base: "#0a5", source: "var" },
];

export interface ColourCase {
  /** The token's key under `colors`. */
  key: string;
  seed: ColourSeed;
  /** The function the case is for (`ladder` for a ladder step). */
  fn: "alpha" | "adjust" | "shift" | "ladder" | "chain";
  steps: readonly Step[];
  /** A ladder step's resolved-data path. */
  ladderPath?: string;
}

const ALPHAS = [0, 0.3, 1];
const ADJUSTS: [string, { l?: number; c?: number; h?: number }][] = [
  ["l90", { l: 90 }],
  ["l10", { l: 10 }],
  ["c0", { c: 0 }],
  ["c25", { c: 2.5 }],
  ["h30", { h: 30 }],
  ["hNeg60", { h: -60 }],
  ["h400", { h: 400 }],
  ["all", { l: 62, c: 0.9, h: 4 }],
];
const SHIFTS = [10, -10, 50, -50];

/** Every case over one seed: alpha, adjust (lightness, chroma, hue wrap, all), shift (to the clamps), and two chains. */
export function casesFor(seed: ColourSeed): ColourCase[] {
  const out: ColourCase[] = [];
  for (const a of ALPHAS) out.push({ key: `${seed.key}Alpha${String(a).replace(".", "p")}`, seed, fn: "alpha", steps: [{ alpha: a }] });
  for (const [name, dials] of ADJUSTS) out.push({ key: `${seed.key}Adjust${name[0]!.toUpperCase()}${name.slice(1)}`, seed, fn: "adjust", steps: [{ adjust: dials }] });
  for (const p of SHIFTS) out.push({ key: `${seed.key}Shift${p < 0 ? "Neg" : ""}${Math.abs(p)}`, seed, fn: "shift", steps: [{ shift: p }] });
  out.push({ key: `${seed.key}ChainAdjAlpha`, seed, fn: "chain", steps: [{ adjust: { l: 85, c: 1.4, h: 40 } }, { alpha: 0.4 }] });
  out.push({ key: `${seed.key}ChainShiftAdj`, seed, fn: "chain", steps: [{ shift: 20 }, { adjust: { c: 0.5, h: -30 } }] });
  return out;
}

/** The colours of the fixture theme: seeds and their cases (the ladder steps come from the seeds that write `ladder: true`), the plain twin of each host seed (the JS side reads it), and the host variables the page sets. */
export function colourTheme(): { theme: Record<string, unknown>; cases: ColourCase[]; ladderSeeds: ColourSeed[]; hostVars: Record<string, string> } {
  const colors: Record<string, unknown> = {};
  const cases: ColourCase[] = [];
  const hostVars: Record<string, string> = {};
  const ladderSeeds = [LITERAL_SEEDS[0]!, LITERAL_SEEDS[1]!, LITERAL_SEEDS[2]!];
  for (const s of LITERAL_SEEDS) colors[s.key] = { base: s.base, live: true, ...(ladderSeeds.includes(s) && { ladder: true }) };
  for (const s of HOST_SEEDS) {
    const variable = `--host-${s.key}`;
    hostVars[variable] = s.base;
    colors[s.key] = { var: variable, fallback: "#ff00ff" };
    colors[`${s.key}Twin`] = s.base;
  }
  for (const s of [...LITERAL_SEEDS, ...HOST_SEEDS]) {
    for (const c of casesFor(s)) {
      colors[c.key] = { ref: `colors.${s.key}`, modifiers: c.steps };
      cases.push(c);
    }
  }
  return { theme: { format: 2, colors }, cases, ladderSeeds, hostVars };
}

export interface NumberCase {
  path: string;
  /** The function the token's chain is made of, the group in the table. */
  fn: "multiply" | "add" | "pow" | "round" | "scale";
  /** The property the token is read through: `margin-left` for a length (it may be negative), `flex-grow` for a number, `opacity` for an opacity. */
  prop: "margin-left" | "flex-grow" | "opacity";
  /** A short note for the table (`rem slot`, `tie`). */
  note?: string;
}

/**
 * The number functions over live seeds: scale steps (`calc()` of the seed), written chains over a live spacing (`layout.gutters`: multiply, add, round with ties and a negative), a live modular scale of px lengths
 * (`layout.sizes`), of rem lengths (`typography.fontSize`) and of opacities (a number: bare), with written pow chains.
 */
export function numberTheme(): { theme: Record<string, unknown>; cases: NumberCase[] } {
  const chain = (...modifiers: unknown[]): unknown => ({ ref: "layout.spacing", modifiers });
  const gutters: Record<string, [NumberCase["fn"], unknown]> = {
    mul15: ["multiply", chain({ multiply: 1.5 })],
    mul25: ["multiply", chain({ multiply: 2.5 })],
    mulSmall: ["multiply", chain({ multiply: 0.375 })],
    addPx: ["add", chain({ add: "3px" })],
    addRem: ["add", chain({ add: "0.5rem" })],
    addNeg: ["add", chain({ add: "-9px" })],
    roundWhole: ["round", chain({ multiply: 1.37 }, { round: 2 })],
    roundFine: ["round", chain({ multiply: 1.37 }, { round: 0.25 })],
    mixed: ["round", chain({ multiply: 1.5 }, { add: "3px" }, { round: 4 })],
    // 6px * 0.25 = 1.5: a tie, rounded to the nearest whole px, ties toward +infinity (CSS round() nearest, JS Math.round)
    roundTie: ["round", chain({ multiply: 0.25 }, { round: 1 })],
    // 6px - 8.5px = -2.5: a negative tie, which both forms round toward +infinity (-2)
    roundNegTie: ["round", chain({ add: "-8.5px" }, { round: 1 })],
    roundNeg: ["round", chain({ add: "-11px" }, { round: 4 })],
  };
  const steps = ["xs", "sm", "md", "lg", "xl"];
  const cases: NumberCase[] = [
    ...["sm", "md", "lg"].map((s) => ({ path: `layout.spacing.${s}`, fn: "scale" as const, prop: "margin-left" as const })),
    ...Object.entries(gutters).map(([k, [fn]]) => ({ path: `layout.gutters.${k}`, fn, prop: "margin-left" as const })),
    ...steps.map((s) => ({ path: `layout.sizes.${s}`, fn: "pow" as const, prop: "margin-left" as const, note: "px slot" })),
    ...["xs", "sm", "md", "lg", "xl", "2xl"].map((s) => ({ path: `typography.fontSize.${s}`, fn: "pow" as const, prop: "margin-left" as const, note: "rem slot" })),
    ...["xs", "sm", "lg"].map((s) => ({ path: `effects.opacity.${s}`, fn: "pow" as const, prop: "opacity" as const, note: "number" })),
    { path: "effects.opacity.sq", fn: "pow" as const, prop: "opacity" as const },
    { path: "effects.opacity.sq3", fn: "round" as const, prop: "opacity" as const },
  ];
  const theme = {
    format: 2,
    layout: {
      spacing: { base: 6, live: true, scale: { sm: 2, md: 4, lg: 7.5 } },
      gutters: Object.fromEntries(Object.entries(gutters).map(([k, [, v]]) => [k, v])),
      sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps, anchor: "md", precision: 0 }, live: true },
    },
    typography: { fontSize: { unit: "rem", base: 16, scale: "major-third", live: true } },
    effects: {
      opacity: {
        base: 0.5,
        scale: { curve: "modular", ratio: 1.1, steps: ["xs", "sm", "md", "lg"], anchor: "md" },
        live: true,
        sq: { ref: "effects.opacity", modifiers: [{ pow: 2 }] },
        sq3: { ref: "effects.opacity", modifiers: [{ pow: 3 }, { multiply: 0.5 }, { add: 0.1 }, { round: 0.01 }] },
      },
    },
  };
  return { theme, cases };
}

/** The ladder curve's lightness, taken from the printed module (it keeps the function inside, not exported): the module's text without its exports, asked for the function in its own table. */
export const ladderLightnessOf = (js: string): ((label: number, anchor: number, lightness: number, neutral: boolean) => number) =>
  new Function(`${js.replace(/^export \{[^}]*\};$/m, "").replace(/^export /gm, "")}\nreturn functions.ladderLightness;`)() as never;
