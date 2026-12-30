import type { Override } from "../_runtime.js";

export type TypographyCondition = "print";
export type TypographyValue = "lg";

export interface TypographyOverrides {
  fontSize?: Override<TypographyValue, TypographyCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _typography: object;
export default _typography;
