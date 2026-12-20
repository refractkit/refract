// What a range bound is in px (ADR 0002 decision 13, Q1029): a breakpoint name, or a literal width (the model writes it as px). Plain code, and apart from `range-px.ts`:
// the query bundle reads bounds only, and the adapter and query bundles are budgeted.
import { widthPx } from "../grammar/width.js";
import type { Context } from "./types.js";

export type Bps = Pick<Context, "breakpoints">;
/** A bound in px: a literal width as it is, a breakpoint name by the theme's breakpoints; `undefined` for a name the theme does not declare. @experimental */
export function boundPx(bound: string, context: Bps): number | undefined {
  const w = widthPx(bound);
  if (w !== undefined) return w;
  for (const b of context.breakpoints) if (b.name === bound) return b.px;
  return undefined;
}
