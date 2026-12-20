// A range as its px interval (ADR 0002 decision 13, Q1029): the one reading every consumer of an `at` range shares (the token adapters, the responsive axes, an adapter's printer).
import { boundPx } from "./bound-px.js";
import type { Bps } from "./bound-px.js";
import type { Range } from "./types.js";

/** A breakpoint range as the px interval `[from, to)` it covers (`Infinity` for no upper edge); `only` reads names, a width has no next breakpoint. `undefined` when a name is not declared. @experimental */
export function rangePx(range: Range, context: Bps): [number, number] | undefined {
  const bps = context.breakpoints;
  let lo = 0;
  let hi = Infinity;
  if (range.only !== undefined) {
    const i = bps.findIndex((b) => b.name === range.only);
    if (i < 0) return undefined;
    lo = bps[i]!.px;
    if (i + 1 < bps.length) hi = bps[i + 1]!.px;
  }
  if (range.min !== undefined) {
    const v = boundPx(range.min, context);
    if (v === undefined) return undefined;
    lo = v;
  }
  if (range.max !== undefined) {
    const v = boundPx(range.max, context);
    if (v === undefined) return undefined;
    hi = v;
  }
  return [lo, hi];
}
