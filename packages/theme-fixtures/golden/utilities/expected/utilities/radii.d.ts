import type { Override } from "../_runtime.js";

export type RadiiCondition = never;
export type RadiiValue = "full" | "none" | "md";

export interface RadiiOverrides {
  borderRadius?: Override<RadiiValue, RadiiCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _radii: object;
export default _radii;
