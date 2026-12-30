import type { Override } from "../_runtime.js";

export type LayoutCondition = never;
export type LayoutValue = "block" | "contents" | "flex" | "grid" | "hidden" | "inline" | "inline-block" | "inline-flex" | "inline-grid";

export interface LayoutOverrides {
  display?: Override<LayoutValue, LayoutCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _layout: object;
export default _layout;
