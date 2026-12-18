// The colours' four functions (ADR 0002 "Colour functions", spec 72 section 4; M1.T3.S5), over step 102's maths: `adjust`, `shift`, `alpha`, `contrast`. Each is a pure JS form on a
// `ColourValue` (lightness 0–1 in the model, the argument's 0–100 points converted here), with its argument as data. A result stays unmapped until the end of its chain, where the
// evaluator maps it once (`fitToSrgb`); `contrast` judges mapped colours. Ported from 0.1's `utils.ts`: `adjust` is `adjust`, `shift` is `lighten`/`darken` by a signed delta, `alpha`
// takes 0–1 (0.1's 0–100 percent).
import type { ColourValue } from "../../core/colour/convert.js";
import { CODES } from "../../core/messages/codes.js";
import type { Message } from "../../core/messages/index.js";
import type { FunctionSpec } from "../../core/subsystem.js";
import { apcaLc, rgbOf, wcagRatio } from "./contrast.js";

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const SOURCE = { returns: "colour", takes: ["colour"], sourceFix: "write it on a colour" } as const;

export const COLOUR_FUNCTIONS = {
  alpha: {
    ...SOURCE,
    argument: { form: "operand", kind: "number", ref: true, derivation: false, derived: "a derived opacity", range: { min: 0, max: 1 }, describe: "a number from 0 to 1 or a ref to an opacity token", fix: "write the opacity from 0 (clear) to 1 (opaque): { alpha: 0.4 }; a derived opacity gets its own token" },
    js: (value: ColourValue, opacity: number): ColourValue => ({ ...value, alpha: opacity }),
  },
  contrast: {
    ...SOURCE,
    live: false,
    liveFix: "drop `live` from the seed, or write the pick as a literal or a ref() to a fixed colour",
    argument: {
      form: "candidates",
      kind: "colour",
      min: 2,
      methods: ["wcag2", "apca"],
      describe: 'a list of candidates, or { candidates, method }',
      fix: 'the source is the background: write contrast: [ref("colors.white"), ref("colors.ink")] to pick the more readable on it; for APCA write { candidates: [...], method: "apca" }',
    },
    js: (value: ColourValue, arg: { candidates: ColourValue[]; method: string }, context): ColourValue => {
      const bg = rgbOf(value);
      const apca = arg.method === "apca";
      const score = (c: ColourValue): number => (apca ? Math.abs(apcaLc(rgbOf(c), bg)) : wcagRatio(rgbOf(c), bg));
      const scored = arg.candidates.map((c, index) => ({ c, s: score(c), index })).sort((x, y) => y.s - x.s || x.index - y.index);
      const [best, second] = scored;
      if (value.alpha < 1 || arg.candidates.some((c) => c.alpha < 1)) context.report("value.contrast-alpha", "contrast judges the colours without their alpha: a translucent colour is read as if opaque", "judge against the colour it sits on, or give the candidates no alpha");
      const tie: ContrastPick = { method: arg.method, pick: best!.index, best: best!.s, second: second!.s, margin: best!.s - second!.s };
      context.data(tie);
      return best!.c;
    },
  },
  adjust: {
    ...SOURCE,
    argument: {
      form: "keys",
      keys: { l: { min: 0, max: 100 }, c: { min: 0 }, h: {} },
      describe: "an adjustment: { l?, c?, h? } with numbers",
      fix: "write { l: 62 }, { c: 0.8 } or { h: 30 }, or several together, as numbers; adjust takes literals only",
    },
    js: (value: ColourValue, dials: { l?: number; c?: number; h?: number }): ColourValue => ({
      l: dials.l === undefined ? value.l : clamp(dials.l, 0, 100) / 100,
      c: dials.c === undefined ? value.c : Math.max(0, value.c * dials.c),
      h: dials.h === undefined ? value.h : (((value.h + dials.h) % 360) + 360) % 360,
      alpha: value.alpha,
    }),
  },
  shift: {
    ...SOURCE,
    argument: { form: "operand", kind: "number", ref: true, derivation: true, range: { min: -100, max: 100 }, describe: "a number from -100 to 100 (lightness points) or a ref", fix: "write the points to move the lightness on the 0 to 100 scale: { shift: 10 } lighter, { shift: -10 } darker" },
    js: (value: ColourValue, points: number): ColourValue => ({ ...value, l: clamp(value.l + points / 100, 0, 1) }),
  },
} as const satisfies Record<string, FunctionSpec>;

/** What `contrast` hands back through `context.data`: the pick (an index into the candidates), the two best scores and their margin, by method. */
export interface ContrastPick {
  readonly method: string;
  readonly pick: number;
  readonly best: number;
  readonly second: number;
  readonly margin: number;
}
/** A pick within this margin of the second best is a near tie: WCAG 2 within 0.5:1, APCA within Lc 5 (a small change to the seed could flip it). */
export const NEAR_TIE = { wcag2: 0.5, apca: 5 } as const;

/**
 * The `value.contrast-near-tie` notes of a build (ADR 0008 `checks` row), one per token: `items` are the `data` of the chain results of every mode combination of every token, keyed by
 * the token's path; a token whose pick is a near tie in any combination is reported once, at its own path, with the nearest margin. Until the `checks` query reads chain data
 * (S8), the caller of the evaluator collects `ChainResult.data` and calls this.
 */
export function nearTieMessages(items: readonly { readonly token: string; readonly path: string; readonly data: unknown }[]): Message[] {
  const worst = new Map<string, { path: string; pick: ContrastPick }>();
  for (const it of items) {
    const d = it.data as Partial<ContrastPick> | undefined;
    if (!d || typeof d.margin !== "number" || (d.method !== "wcag2" && d.method !== "apca")) continue;
    if (d.margin >= NEAR_TIE[d.method]) continue;
    const had = worst.get(it.token);
    if (!had || d.margin < had.pick.margin) worst.set(it.token, { path: it.path, pick: d as ContrastPick });
  }
  return [...worst.entries()].map(([token, { path, pick }]) => {
    const unit = pick.method === "apca" ? " Lc" : ":1";
    const num = (n: number): string => (pick.method === "apca" ? n.toFixed(1) : n.toFixed(2));
    return {
      code: "value.contrast-near-tie",
      level: CODES["value.contrast-near-tie"].level,
      path: token || path,
      problem: `the two best contrast candidates score ${num(pick.best)}${unit} and ${num(pick.second)}${unit}, within ${NEAR_TIE[pick.method as "wcag2" | "apca"]}${unit}: a small change to the seed could flip the pick`,
      fix: "write the pick you want as a literal or a ref() to a fixed colour, or move one candidate further away",
    };
  });
}
