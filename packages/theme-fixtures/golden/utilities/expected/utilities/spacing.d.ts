import type { Override } from "../_runtime.js";

export type SpacingCondition = "rtl" | "md" | "lg" | "@card/md";
export type SpacingValue = "auto" | "md" | "-md" | "lg" | "-lg";
export type SpacingValue2 = "md" | "lg";

export interface SpacingOverrides {
  marginTop?: Override<SpacingValue, SpacingCondition> | undefined;
  padding?: Override<SpacingValue2, SpacingCondition> | undefined;
  paddingInline?: Override<SpacingValue2, SpacingCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _spacing: object;
export default _spacing;
