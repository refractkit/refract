import type { Override } from "../_runtime.js";

export type TypographyCondition = "print";
/** What `fontSize` takes. */
export type FontSizeValue = "lg";

/** The typography utilities as a part helper's overrides. */
export interface TypographyOverrides {
  fontSize?: Override<FontSizeValue, TypographyCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _typography: object;
export default _typography;
