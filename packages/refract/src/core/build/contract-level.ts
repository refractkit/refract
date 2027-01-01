// What an adapter of an older contract level gets in place of a model member that came later (ADR 0010 decision 10; docs/output-interface-0.2.md, "The freeze at M2.1"). Level 2 added the sizes that grow with the width: below it a token
// adapter, and one that resolves, reads their small ends, and a CSS-family one is refused, since a page that ignores the large end is a wrong page.
import type { Adapter } from "../output/adapter.js";
import type { ThemeModel } from "../model/types.js";
import { copyValues } from "./readers.js";

type Dict = Record<string, unknown>;
const isObj = (x: unknown): x is Dict => x !== null && typeof x === "object";
/** The `fluid` of a length or of a scale's derivation data (`null` in a cell that takes it away). A mode or an axis may be called `fluid` too: its value is a text or describes its values. */
const isGrowth = (v: unknown): boolean => v === null || (isObj(v) && typeof v["from"] === "number" && typeof v["to"] === "number");
const isUse = (x: unknown): boolean => isObj(x) && x["key"] === "fluid" && "data" in x && "source" in x;

const grows = (x: unknown): boolean => {
  if (Array.isArray(x)) return x.some(grows);
  if (!isObj(x)) return false;
  return (x["kind"] === "fluid" && "small" in x) || (isObj(x["fluid"]) && isGrowth(x["fluid"])) || Object.values(x).some(grows);
};
/** The tokens of a model, and of the islands in it, that grow with the width. */
export const growing = (model: ThemeModel, skip: ReadonlySet<string>): string[] => [
  ...new Set([model, ...(model.scopes ?? []).flatMap((s) => (s.model === undefined ? [] : [s.model]))].flatMap((m) => m.tokens.filter((t) => !skip.has(t.kind) && grows([t.value, t.computed, t.overrides])).map((t) => t.path))),
];

/** The model with each size that grows at its small end, and no other change. The values core worked out for it, and for the islands in it, are read at the small end too. `made`: the copies so far, one map per instance, so an island's model is one object wherever the adapter meets it. */
export function atSmallEnds(model: ThemeModel, made = new Map<object, unknown>()): ThemeModel {
  const low = (x: unknown): unknown => {
    if (!isObj(x)) return x;
    const proto: unknown = Object.getPrototypeOf(x);
    if (!Array.isArray(x) && proto !== Object.prototype && proto !== null) return x;
    if (made.has(x)) return made.get(x);
    let out: unknown;
    if (Array.isArray(x)) out = Object.freeze(x.filter((v) => !isUse(v)).map(low));
    else if (x["kind"] === "fluid" && "small" in x) out = low(x["small"]);
    else {
      out = Object.freeze(Object.fromEntries(Object.entries(x).filter(([k, v]) => k !== "fluid" || !isGrowth(v)).map(([k, v]) => [k, low(v)])));
      copyValues(x, out as object, low);
    }
    made.set(x, out);
    return out;
  };
  return low(model) as ThemeModel;
}

/** Whether the adapter is written for the level that knows sizes that grow with the width. */
export const knowsGrowth = (a: Adapter): boolean => (a.api ?? 1) >= 2;
