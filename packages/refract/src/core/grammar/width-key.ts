// The canonical form of a literal width and the maximum keys (ADR 0002 decision 13, Q1029, Q1031): kept apart from `width.ts`, which the adapter and query entries bundle.
import { WIDTH_SOURCE, widthPx } from "./width.js";

/** A literal width as the model writes it: px, with no trailing zeros (`"40rem"` is `"640px"`, `"700.0px"` is `"700px"`); any other bound as written (Q1029). */
export const canonBound = (s: string): string => {
  const px = widthPx(s);
  return px === undefined ? s : `${Number(px.toFixed(4))}px`;
};
/** A maximum written as an at key or an `apply` prefix, as its bound: `max-[699px]` is the canonical px width, `max-md` is `md`; else `undefined` (Q1031). */
export const maxKeyBound = (s: string): string | undefined => {
  const w = new RegExp(`^max-\\[(${WIDTH_SOURCE})\\]$`).exec(s);
  if (w !== null) return canonBound(w[1]!);
  const n = /^max-([A-Za-z0-9][A-Za-z0-9_-]*)$/.exec(s);
  return n === null ? undefined : n[1];
};
