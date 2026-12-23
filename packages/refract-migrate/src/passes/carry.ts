// The `carry` pass (step 215a, Q1179, Q1196), always last: every 0.1 key and subtree no earlier pass claimed is copied as it is and listed once as `unmigrated`, under "Not built yet". A key some pass
// claimed only in part (a pass that took `components.button` and left `components.card`) is entered, so the rest of it is carried at its own depth. It writes through `ctx.set` like any pass: where
// a pass already wrote the same 0.2 path, that is the pass's bug (it should have claimed what it took), and `set` throws.
import { clone, isObj } from "../path.js";
import type { Dict, Pass } from "../types.js";

export const WHAT = "this 0.1 key has no rewrite yet (a later release of migrate)";
export const FIX = "it is copied as it is: rewrite it by hand in the 0.2 grammar, or migrate again when its rewrite is built";

export const carry: Pass = {
  name: "carry",
  run(ctx) {
    const walk = (node: Dict, path: readonly string[]): void => {
      for (const [key, value] of Object.entries(node)) {
        const here = [...path, key];
        if (ctx.claimed(here)) continue;
        if (isObj(value) && ctx.claimedBelow(here)) {
          walk(value, here);
          continue;
        }
        const hasNull = (v: unknown): boolean => v === null || (isObj(v) && Object.values(v).some(hasNull));
        if (hasNull(value)) {
          // a `null` is a removal: it is listed with where it goes, and not copied (a copy at the 0.1 path fails the build)
          ctx.claim(here);
          ctx.item({ kind: "unmigrated", path: here, what: `null removes something here in 0.1 (${JSON.stringify(value)}), and 0.2 has no null at this place`, fix: "write the null at the 0.2 path of what it removes (a token's variant is a child of the token: layout.spacing.lg: null), or remove it from the written theme by hand" });
          continue;
        }
        ctx.set(here, clone(value));
        ctx.item({ kind: "unmigrated", path: here, what: WHAT, fix: FIX });
      }
    };
    walk(ctx.old, []);
  },
};
