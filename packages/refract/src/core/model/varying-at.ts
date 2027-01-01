// The leaf of a `Varying` under a mode combination (step 148's `core.varyingAt`, step 150's queries). Its own module (step 152) so a reader of a
// finished model (`./query`, the adapter's `core`) does not carry the varying pass.
import type { Varying, VaryingLeaf } from "./types.js";

type Combo = Readonly<Record<string, string | true>>;
const covers = (cell: Combo, combo: Readonly<Record<string, string | boolean>>): boolean => Object.entries(cell).every(([m, v]) => combo[m] === v);
/** The cell in force under a combination: the one with the most mode keys among those covering it; "gap" when two tie. */
export function cellAt<T extends { readonly mode: Combo }>(cells: readonly T[], combo: Readonly<Record<string, string | boolean>>): T | undefined | "gap" {
  const on = cells.filter((c) => covers(c.mode, combo));
  if (on.length === 0) return undefined;
  const most = Math.max(...on.map((c) => Object.keys(c.mode).length));
  const top = on.filter((c) => Object.keys(c.mode).length === most);
  return top.length === 1 ? top[0] : "gap";
}
export function varyingAt(v: Varying, combo: Readonly<Record<string, string | boolean>>): VaryingLeaf {
  const found = cellAt(v.cells, combo);
  const cell = found === "gap" ? v.cells.find((c) => covers(c.mode, combo)) : found;
  const value = cell ? (cell.unset ? undefined : cell.value) : v.base;
  if (value !== undefined) return { kind: "value", value };
  if (!cell && v.fallback !== undefined) return { kind: "fallback", suffix: v.fallback };
  return { kind: "unlisted" };
}
