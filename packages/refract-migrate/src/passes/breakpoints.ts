// What the migrated theme's `breakpoints` is (step 221, Q1229, Q1265, ADR 0002 decision 13). 0.1's `breakpoints: { name: px }` is 0.2's `breakpoints` with the same names and widths. 0.1's "omit for the default
// breakpoints" (xs 0, sm 576, md 768, lg 992, xl 1280) is kept: a theme that names a breakpoint and wrote none gets 0.1's defaults written, so every query prints the same widths (0.2's starter set has other ones).
// The structures pass reads `effective` for its overlap check, so it compares the widths the built theme has.
import { isObj } from "../path.js";
import { DEFAULT_BREAKPOINTS } from "./conditions.js";
import type { Dict } from "../types.js";

export interface BreakpointPlan {
  /** Where the widths come from: the 0.1 theme's own key, or 0.1's defaults written because the theme uses a breakpoint and wrote none. `none`: the theme uses no breakpoint. */
  how: "written" | "defaults" | "none";
  /** What the 0.2 theme's `breakpoints` is, before the zero-width rule; undefined when nothing is written. */
  write: Dict | undefined;
  /** The widths the built theme has (numbers only; the zero-width breakpoint is counted, it holds at every width). */
  effective: Record<string, number>;
}

/** Every string a 0.1 `breakpoint` key holds, anywhere in the theme. */
export function namedBreakpoints(node: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(node)) node.forEach((x) => namedBreakpoints(x, out));
  else if (isObj(node))
    for (const [k, v] of Object.entries(node)) {
      if (k === "breakpoint" && typeof v === "string") out.add(v);
      else namedBreakpoints(v, out);
    }
  return out;
}

/** Whether the theme's `utilities` ask for breakpoint classes (0.1's `breakpoints: true` or a list of families, on a category or a family): they name breakpoints too. */
export function utilitiesNameBreakpoints(old: Dict): boolean {
  const u = old["utilities"];
  if (!isObj(u)) return false;
  const on = (v: unknown): boolean => v === true || (Array.isArray(v) && v.length > 0);
  return Object.values(u).some((c) => isObj(c) && (on(c["breakpoints"]) || (isObj(c["families"]) && Object.values(c["families"]).some((f) => isObj(f) && f["breakpoints"] === true))));
}

/** Whether 0.1 printed a fixed container, which steps through the breakpoints' widths: the container, or one of its variants, is `fixed` or names no mode, and a theme with `layout` and no container had a fixed one. */
export function fixedContainer(old: Dict): boolean {
  const layout = old["layout"];
  if (!isObj(layout) || Object.keys(layout).length === 0) return false;
  const fixed = (v: unknown): boolean => v === "fixed" || (isObj(v) && (v["base"] === undefined || v["base"] === "fixed"));
  const c = layout["container"];
  return c === undefined || fixed(c) || (isObj(c) && isObj(c["variants"]) && Object.values(c["variants"]).some(fixed));
}

export function planBreakpoints(old: Dict, child = false): BreakpointPlan {
  const own = old["breakpoints"];
  const numbers = (o: Dict): Record<string, number> => Object.fromEntries(Object.entries(o).filter((e): e is [string, number] => typeof e[1] === "number"));
  if (isObj(own)) return { how: "written", write: { ...own }, effective: numbers(own) };
  // no key: 0.1 applied its own defaults, so a theme that names a breakpoint, or prints a fixed container, keeps them (Q1265); 0.2's starter set has other widths
  // a child has no breakpoints of its own to write: its parent's are the ones it reads
  if (!child && (namedBreakpoints(old).size > 0 || utilitiesNameBreakpoints(old) || fixedContainer(old))) return { how: "defaults", write: { ...DEFAULT_BREAKPOINTS }, effective: { ...DEFAULT_BREAKPOINTS } };
  return { how: "none", write: undefined, effective: {} };
}
