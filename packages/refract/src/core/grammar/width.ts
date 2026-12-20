// A literal breakpoint width (ADR 0002 decision 13, "Literal widths", Q1016): `"700px"`, `"40rem"`, `"0.5em"`. A rem or em converts at 16px per
// unit whatever `rootSize` says (Q423), for ordering, overlap and printing. Plain code here: this module is in the adapter and query bundles, which are budgeted.

/** The source of the length pattern, for a bigger pattern to embed. */
export const WIDTH_SOURCE = "\\d*\\.?\\d+(?:px|rem|em)";
const PARTS = /^(\d*\.?\d+)(px|rem|em)$/;

/** Whether a range bound is a literal width and not a breakpoint name. */
export const isWidth = (s: string): boolean => PARTS.test(s);
/** A literal width in px (rem and em at 16px per unit), or `undefined` when `s` is not one. */
export function widthPx(s: string): number | undefined {
  const m = PARTS.exec(s);
  if (m === null) return undefined;
  return m[2] === "px" ? +m[1]! : +m[1]! * 16;
}
