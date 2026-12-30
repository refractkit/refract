import type { Override } from "../_runtime.js";

export type ColorsCondition = "hover" | "disabled" | "data-state=open" | "aria-busy" | "group-hover" | "dark" | "size=md";
export type ColorsValue = "current" | "inherit" | "transparent" | "ink";

export interface ColorsOverrides {
  backgroundColor?: Override<ColorsValue, ColorsCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _colors: object;
export default _colors;
