import type { Override } from "../_runtime.js";

export type LayoutCondition = never;
/** What `display` takes. */
export type DisplayValue = "block" | "contents" | "flex" | "grid" | "hidden" | "inline" | "inline-block" | "inline-flex" | "inline-grid";

/** The layout utilities as a part helper's overrides. */
export interface LayoutOverrides {
  display?: Override<DisplayValue, LayoutCondition> | undefined;
}
/** The table the component modules read to name a class. */
declare const _layout: object;
export default _layout;
