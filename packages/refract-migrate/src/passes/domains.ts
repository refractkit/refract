// The `domains` pass (step 215a, Q1197): the token domains of 0.1 (its subsystems that hold tokens: colors, typography, layout, borders, effects, animation) copied as they are, so a theme of plain
// literal tokens migrates to a 0.2 theme that builds. What is 0.1-only inside them (`variants`, `recipes`, `responsive`, ...) is copied too and listed, one `unmigrated` item each, so a check error
// under it reads as "not built yet", not as a decision. The rewrites of those keys come with later releases. `components` and `globals` are subsystems too, but not token domains.
import { clone, isObj } from "../path.js";
import { FIX, WHAT } from "./carry.js";
import type { Dict, Pass } from "../types.js";

// 0.1's token domains: migrate names them, since it reads 0.1's shape (core's no-domain-branch test, `grammar-slices`, leaves this package out).
export const TOKEN_DOMAINS: readonly string[] = ["colors", "typography", "layout", "borders", "effects", "animation"];

/** The keys only 0.1's token grammar has: a variant map, recipes, a responsive list, a generator's parameters, a derived value's modifiers. `modes` is one only as a list (0.2's is a map). */
export const OLD_KEYS: readonly string[] = ["variants", "recipes", "responsive", "transitions", "modifiers", "steps", "tones", "harmony", "values", "derive"];

export const domains: Pass = {
  name: "domains",
  run(ctx) {
    const find = (node: Dict, path: readonly string[], found: string[][]): void => {
      for (const [key, value] of Object.entries(node)) {
        const here = [...path, key];
        if (OLD_KEYS.includes(key) || (key === "modes" && Array.isArray(value))) found.push(here);
        else if (isObj(value)) find(value, here, found);
      }
    };
    for (const key of Object.keys(ctx.old)) {
      if (!TOKEN_DOMAINS.includes(key)) continue;
      const v = ctx.old[key];
      if (!isObj(v)) continue;
      ctx.set([key], clone(v));
      ctx.claim([key]);
      const found: string[][] = [];
      find(v, [key], found);
      for (const path of found) ctx.item({ kind: "unmigrated", path, what: WHAT, fix: FIX });
    }
  },
};
