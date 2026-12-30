// Which entry of a token applies (ADR 0003 decision 4, "The winner for one token"): one reading for the evaluator and for a generator that reads a seed's value where a cell holds.
import type { Override, Range } from "./types.js";

/** A viewport width to read a token at: `px` in a range, min inclusive, max exclusive; `range` gives an `at` in px. */
export interface AtWidth {
  readonly px: number;
  readonly range: (at: Range) => readonly [number, number] | undefined;
}
/**
 * The entry that applies under a combination (the winner order of `Override`): the most mode keys among those whose modes all hold, then the narrower width; index -1 and no override is the base.
 * A width entry holds only when `width` is given; a container entry never does (no container is in a token's context).
 */
export function pickOverride<O extends Pick<Override, "condition"> = Override>(t: { readonly overrides: readonly O[] }, at: (mode: string) => string | boolean | undefined, width?: AtWidth): { index: number; override?: O } {
  let best: { index: number; override?: O } = { index: -1 };
  let keys = -1, lo = 0, hi = Infinity;
  t.overrides.forEach((o, index) => {
    const c = o.condition;
    const k = Object.entries(c.mode ?? {});
    const r = c.at === undefined ? ([0, Infinity] as const) : width?.range(c.at);
    if (c.container !== undefined || r === undefined || (c.at !== undefined && !(width!.px >= r[0] && width!.px < r[1])) || !k.every(([m, v]) => at(m) === v)) return;
    if (k.length < keys || (k.length === keys && !(r[0] > lo || (r[0] === lo && r[1] < hi)))) return;
    [keys, lo, hi] = [k.length, r[0], r[1]];
    best = { index, override: o };
  });
  return best;
}
