// The colours' four functions (ADR 0002 "Colour functions", spec 72 section 4; M1.T3.S5), over step 102's maths: `adjust`, `shift`, `alpha`, `contrast`. Each is a pure JS form on a
// `ColourValue` (lightness 0–1 in the model, the argument's 0–100 points converted here), with its argument as data. A result stays unmapped until the end of its chain, where the
// evaluator maps it once (`fitToSrgb`); `contrast` judges mapped colours. Ported from 0.1's `utils.ts`: `adjust` is `adjust`, `shift` is `lighten`/`darken` by a signed delta, `alpha`
// takes 0–1 (0.1's 0–100 percent).
import type { ColourValue } from "../../core/colour/convert.js";
import { CODES } from "../../core/messages/codes.js";
import type { Message } from "../../core/messages/index.js";
import type { FunctionSpec } from "../../core/subsystem.js";

/**
 * The one source of each colour function (ADR 0008 decision 6, "one set of functions"): import-free text of a function declaration named as the function, which the build evaluates to get the function it runs and
 * the derivations module prints as it is. A function works on colours as they come (lightness 0-1, chroma, hue, alpha) and never maps them into sRGB: the caller maps once, at the end of a chain.
 */
const fromSource = <F extends (...args: never[]) => unknown>(source: string): F => new Function(`return ${source}`)() as F;
const ALPHA = "function alpha(colour, opacity) { return { l: colour.l, c: colour.c, h: colour.h, alpha: opacity }; }";
const ADJUST = `function adjust(colour, dials) {
  return {
    l: dials.l === undefined ? colour.l : Math.min(100, Math.max(0, dials.l)) / 100,
    c: dials.c === undefined ? colour.c : Math.max(0, colour.c * dials.c),
    h: dials.h === undefined ? colour.h : (((colour.h + dials.h) % 360) + 360) % 360,
    alpha: colour.alpha,
  };
}`;
const SHIFT = "function shift(colour, points) { return { l: Math.min(1, Math.max(0, colour.l + points / 100)), c: colour.c, h: colour.h, alpha: colour.alpha }; }";
/** The candidate that reads best on the background, as the index and the two best scores (WCAG 2 or APCA, over the channels the build prints: the colour mapped into sRGB, whole 0-255); a tie keeps the first.
 * A list of backgrounds (Q1056, Q1062), the source first: a candidate that reaches AA on the source (4.5:1, APCA Lc 60) beats one that does not; then the best worst score over every
 * background wins. `best` and `second` are worst scores; `at` is the background where the pick scores worst (0 the source). */
const CONTRAST = `function contrast(background, candidates, method) {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const toSrgb = (c) => (c >= 0.0031308 ? 1.055 * Math.pow(c, 1 / 2.4) - 0.055 : 12.92 * c);
  const linear = (l, c, h) => {
    const hr = h / (180 / Math.PI);
    const a = c * Math.cos(hr);
    const b = c * Math.sin(hr);
    const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = l - 0.0894841775 * a - 1.291485548 * b;
    const L = l_ * l_ * l_;
    const M = m_ * m_ * m_;
    const S = s_ * s_ * s_;
    return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
  };
  const inside = (lin) => lin.every((v) => v >= -1e-6 && v <= 1 + 1e-6);
  const map = (c) => {
    const l = clamp(c.l, 0, 1);
    let chroma = c.c;
    if (!inside(linear(l, c.c, c.h))) {
      let lo = 0;
      let hi = c.c;
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        if (inside(linear(l, mid, c.h))) lo = mid;
        else hi = mid;
      }
      chroma = lo;
    }
    return { l, c: chroma, h: c.h };
  };
  const fit = (c) => {
    const l = clamp(c.l, 0, 1);
    return Math.max(...linear(l, c.c, c.h).map((v) => { const s = toSrgb(v); return Math.max(0, -s, s - 1); })) < 1 / 510 ? { l, c: c.c, h: c.h } : map(c);
  };
  const rgb = (c) => { const m = map(fit(c)); return linear(m.l, m.c, m.h).map((v) => Math.round(toSrgb(clamp(v, 0, 1)) * 255)); };
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = (x) => 0.2126 * lin(x[0] / 255) + 0.7152 * lin(x[1] / 255) + 0.0722 * lin(x[2] / 255);
  const apcaY = (x) => 0.2126729 * Math.pow(x[0] / 255, 2.4) + 0.7151522 * Math.pow(x[1] / 255, 2.4) + 0.072175 * Math.pow(x[2] / 255, 2.4);
  const soft = (y) => (y > 0.022 ? y : y + Math.pow(0.022 - y, 1.414));
  const one = (fg, bg) => {
    if (method !== "apca") {
      const a = lum(fg);
      const b = lum(bg);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }
    const yt = soft(apcaY(fg));
    const yb = soft(apcaY(bg));
    if (Math.abs(yb - yt) < 0.0005) return 0;
    let out;
    if (yb > yt) {
      const s = (Math.pow(yb, 0.56) - Math.pow(yt, 0.57)) * 1.14;
      out = s < 0.1 ? 0 : s - 0.027;
    } else {
      const s = (Math.pow(yb, 0.65) - Math.pow(yt, 0.62)) * 1.14;
      out = s > -0.1 ? 0 : s + 0.027;
    }
    return Math.abs(out * 100);
  };
  const bgs = [].concat(background).map(rgb);
  const aa = method === "apca" ? 60 : 4.5;
  const scored = candidates.map((c, index) => { const fg = rgb(c); const all = bgs.map((bg) => one(fg, bg)); const s = Math.min(...all); return { s, index, ok: all[0] >= aa, at: all.indexOf(s) }; }).sort((x, y) => y.ok - x.ok || y.s - x.s || x.index - y.index);
  return { index: scored[0].index, best: scored[0].s, second: scored[1].s, at: scored[0].at };
}`;
const adjustFn = fromSource<(value: ColourValue, dials: { l?: number; c?: number; h?: number }) => ColourValue>(ADJUST);
const alphaFn = fromSource<(value: ColourValue, opacity: number) => ColourValue>(ALPHA);
const shiftFn = fromSource<(value: ColourValue, points: number) => ColourValue>(SHIFT);
const contrastFn = fromSource<(background: ColourValue | readonly ColourValue[], candidates: readonly ColourValue[], method: string) => { index: number; best: number; second: number; at: number }>(CONTRAST);
const SOURCE = { returns: "colour", takes: ["colour"], sourceFix: "write it on a colour" } as const;

export const COLOUR_FUNCTIONS = {
  alpha: {
    ...SOURCE,
    argument: { form: "operand", kind: "number", ref: true, derivation: false, derived: "a derived opacity", range: { min: 0, max: 1 }, describe: "a number from 0 to 1 or a ref to an opacity token", fix: "write the opacity from 0 (clear) to 1 (opaque): { alpha: 0.4 }; a derived opacity gets its own token" },
    source: ALPHA,
    js: alphaFn,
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
      describe: 'a list of candidates, or { candidates, method, over }',
      fix: 'the source is the background: write contrast: [ref("colors.white"), ref("colors.ink")] to pick the more readable on it; for APCA write { candidates: [...], method: "apca" }',
    },
    source: CONTRAST,
    js: (value: ColourValue, arg: { candidates: ColourValue[]; method: string; over?: ColourValue[] }, context): ColourValue => {
      const backgrounds = [value, ...(arg.over ?? [])];
      const { index, best, second, at } = contrastFn(arg.over ? backgrounds : value, arg.candidates, arg.method);
      if (backgrounds.some((b) => b.alpha < 1) || arg.candidates.some((c) => c.alpha < 1)) context.report("value.contrast-alpha", "contrast judges the colours without their alpha: a translucent colour is read as if opaque", "judge against the colour it sits on, or give the candidates no alpha");
      const tie: ContrastPick = { method: arg.method, pick: index, best, second, margin: best - second, ...(arg.over && { at }) };
      context.data(tie);
      return arg.candidates[index]!;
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
    source: ADJUST,
    js: adjustFn,
  },
  shift: {
    ...SOURCE,
    argument: { form: "operand", kind: "number", ref: true, derivation: true, range: { min: -100, max: 100 }, describe: "a number from -100 to 100 (lightness points) or a ref", fix: "write the points to move the lightness on the 0 to 100 scale: { shift: 10 } lighter, { shift: -10 } darker" },
    source: SHIFT,
    js: shiftFn,
  },
} as const satisfies Record<string, FunctionSpec>;

/** What `contrast` hands back through `context.data`: the pick (an index into the candidates), the two best scores and their margin, by method. */
export interface ContrastPick {
  readonly method: string;
  readonly pick: number;
  readonly best: number;
  readonly second: number;
  readonly margin: number;
  /** With `over`: the background where the pick scores worst, 0 the source, 1 the first of `over`. */
  readonly at?: number;
}
/** A pick within this margin of the second best is a near tie: WCAG 2 within 0.5:1, APCA within Lc 5 (a small change to the seed could flip it). */
export const NEAR_TIE = { wcag2: 0.5, apca: 5 } as const;

/** The score under which the best pick does not reach WCAG AA for body text: 4.5:1, or APCA Lc 60 (Q1056). */
export const LOW = { wcag2: 4.5, apca: 60 } as const;

/**
 * The `value.contrast-low` notes of a build (Q1056), one per token: the best candidate's score (its worst over the backgrounds, with `over`) is under `LOW` in some mode combination. The
 * pick stands; the note says no candidate reaches AA there, with the lowest score.
 */
export function lowMessages(items: readonly { readonly token: string; readonly path: string; readonly data: unknown; readonly modes?: Readonly<Record<string, unknown>> }[]): Message[] {
  const worst = new Map<string, { path: string; pick: ContrastPick; modes?: Readonly<Record<string, unknown>> | undefined }>();
  for (const it of items) {
    const d = it.data as Partial<ContrastPick> | undefined;
    if (!d || typeof d.best !== "number" || (d.method !== "wcag2" && d.method !== "apca") || d.best >= LOW[d.method]) continue;
    const had = worst.get(it.token);
    if (!had || d.best < had.pick.best) worst.set(it.token, { path: it.path, pick: d as ContrastPick, modes: it.modes });
  }
  return [...worst.entries()].map(([token, { path, pick, modes }]) => {
    const apca = pick.method === "apca";
    const where = pick.at === undefined ? "" : pick.at === 0 ? " on its source" : ` on over[${pick.at - 1}]`;
    const combo = modes && Object.keys(modes).length > 0 ? ` (${Object.entries(modes).map(([m, v]) => `${m}: ${String(v)}`).join(", ")})` : "";
    return {
      code: "value.contrast-low",
      level: CODES["value.contrast-low"].level,
      path: token || path,
      problem: `the picked candidate reads ${apca ? "Lc " + pick.best.toFixed(1) : pick.best.toFixed(2) + ":1"}${where}${combo}, under ${apca ? "Lc 60" : "4.5:1 (WCAG AA for body text)"}`,
      fix: "add a candidate that reads better, or move the background (or the state backgrounds in over) further from the candidates",
    };
  });
}

/**
 * The `value.contrast-near-tie` notes of a build (ADR 0008 `checks` row), one per token: `items` are the `data` of the chain results of every mode combination of every token, keyed by
 * the token's path; a token whose pick is a near tie in any combination is reported once, at its own path, with the nearest margin. The colours' build report `contrastNearTie`
 * (checks.ts) calls it on the values stage's `data`.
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
