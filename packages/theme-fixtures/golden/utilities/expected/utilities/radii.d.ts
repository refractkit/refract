import type { Override } from "../_runtime.js";

export type RadiiCondition = never;
/** What `borderRadius` takes. */
export type BorderRadiusValue = "full" | "none" | "md";

/** The radii utilities as a part helper's overrides. */
export interface RadiiOverrides {
  borderRadius?: Override<BorderRadiusValue, RadiiCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _radii: object;
export default _radii;
