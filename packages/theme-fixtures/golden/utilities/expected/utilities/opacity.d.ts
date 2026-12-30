import type { Override } from "../_runtime.js";

export type OpacityCondition = "reduced-motion";
export type OpacityValue = "faint";

export interface OpacityOverrides {
  opacity?: Override<OpacityValue, OpacityCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _opacity: object;
export default _opacity;
