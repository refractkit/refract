// The `globals` pass (step 232a, ADR 0009 decision 5): 0.1's `globals.preset` is `globals.reset` in 0.2 (same values: `reset`, `normalize`, `preflight`; renamed so it is not confused with ADR 0012's headless presets).
// The rest of `globals` is not rewritten yet: it is copied as it is and listed once, as `carry` would. A theme whose only key is `preset` has nothing left to list.
import { clone, isObj } from "../path.js";
import { FIX, WHAT } from "./carry.js";
import type { Ctx, Dict } from "../types.js";

const hasNull = (v: unknown): boolean => v === null || (isObj(v) && Object.values(v).some(hasNull));

/** Run by the `domains` pass (the order of the passes is the contract of step 216b: no pass is added). */
export function globalsReset(ctx: Ctx): void {
  const g = ctx.old["globals"];
  if (!isObj(g) || !("preset" in g) || "reset" in g || hasNull(g) || ctx.claimed(["globals"]) || ctx.claimedBelow(["globals"])) return;
  const out: Dict = {};
  for (const [k, v] of Object.entries(g)) out[k === "preset" ? "reset" : k] = clone(v);
  ctx.set(["globals"], out, ["globals"]);
  ctx.claim(["globals"]);
  ctx.rewrite("globals-reset");
  if (Object.keys(g).length > 1) ctx.item({ kind: "unmigrated", path: ["globals"], what: WHAT, fix: FIX });
}
