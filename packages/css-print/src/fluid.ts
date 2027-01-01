// The `clamp()` of a fluid length, and the two number spellings it needs. No imports: the JSON adapter's bundle takes this one file from its source (packages/refract-json/rollup.config.mjs).

export const digits = (n: number): string => {
  const s = String(n);
  if (!/e/i.test(s)) return s === "-0" ? "0" : s;
  return n.toFixed(20).replace(/\.?0+$/, "");
};

export const rounded = (n: number): string => digits(Math.round(n * 1e4) / 1e4 || n);

/** A length that grows with the width: `value` is its small end, held up to `from`; `max` its large end, held past `to` (both px). */
export interface FluidLength {
  readonly value: number;
  readonly unit: string;
  readonly fluid: { readonly max: number; readonly from: number; readonly to: number; readonly follow?: string };
}

/** `clamp(<low>, <a> + <b>vw, <high>)` in the length's own unit: the straight line from the small end at `from` to the large end at `to`, held outside them; `cqi` where it follows a container. */
export function fluidText(v: FluidLength, rootSize: number): string {
  const { max, from, to, follow } = v.fluid;
  const px = v.unit === "rem" ? rootSize : 1;
  const slope = ((max - v.value) * px) / (to - from);
  const text = (n: number): string => `${digits(Math.round(n * 1e4) / 1e4)}${v.unit}`;
  return `clamp(${text(Math.min(v.value, max))}, ${text(v.value - (slope * from) / px)} ${slope < 0 ? "-" : "+"} ${rounded(Math.abs(slope * 100))}${follow === undefined ? "vw" : "cqi"}, ${text(Math.max(v.value, max))})`;
}
