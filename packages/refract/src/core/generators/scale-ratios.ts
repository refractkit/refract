// The named ratios of a scale, and a ratio as a number: read by the scale generator and by `fluid` (a leaf).
import { hasOwn } from "../is-obj.js";

/** The named ratios (0.1's `TYPOGRAPHY_RATIOS` =). */
export const SCALE_RATIOS = {
  "minor-second": 1.067,
  "major-second": 1.125,
  "minor-third": 1.2,
  "major-third": 1.25,
  "perfect-fourth": 1.333,
  "augmented-fourth": 1.414,
  "perfect-fifth": 1.5,
  golden: 1.618,
} as const;
/** A named ratio or a number as a number; undefined for anything else. */
export function ratioOf(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  return typeof v === "string" && hasOwn(SCALE_RATIOS, v) ? SCALE_RATIOS[v as keyof typeof SCALE_RATIOS] : undefined;
}
