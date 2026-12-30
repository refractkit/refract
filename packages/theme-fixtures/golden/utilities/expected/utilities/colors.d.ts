import type { Override } from "../_runtime.js";

export type ColorsCondition = "hover" | "disabled" | "data-state=open" | "aria-busy" | "group-hover" | "dark" | "size=md";
/** What `backgroundColor` takes. */
export type BackgroundColorValue = "current" | "inherit" | "transparent" | "ink";

/** The colors utilities as a part helper's overrides. */
export interface ColorsOverrides {
  backgroundColor?: Override<BackgroundColorValue, ColorsCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _colors: object;
export default _colors;
