import type { Override } from "../_runtime.js";

export type SpacingCondition = "rtl" | "md" | "lg" | "@card/md";
/** What `marginTop` takes. */
export type MarginTopValue = "auto" | "md" | "-md" | "lg" | "-lg";
/** What `padding`, `paddingInline` take. */
export type SpacingValue = "md" | "lg";

/** The spacing utilities as a part helper's overrides. */
export interface SpacingOverrides {
  marginTop?: Override<MarginTopValue, SpacingCondition> | undefined;
  padding?: Override<SpacingValue, SpacingCondition> | undefined;
  paddingInline?: Override<SpacingValue, SpacingCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _spacing: object;
export default _spacing;
