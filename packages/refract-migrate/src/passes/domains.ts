// The `domains` pass (step 215a, Q1197; 216a): the token domains of 0.1 (its subsystems that hold tokens: colors, typography, layout, borders, effects, animation), each token a pass did not take copied as it
// is, so a theme of plain literal tokens migrates to a 0.2 theme that builds. What is 0.1-only inside what it copies (`variants`, `recipes`, `responsive`, ...) is listed, one `unmigrated` item each, so a
// check error under it reads as "not built yet", not as a decision. `values` runs first and takes the tokens it can rewrite. `components` and `globals` are subsystems too, but not token domains.
import { clone, isObj } from "../path.js";
import { FIX, WHAT } from "./carry.js";
import { globalsReset } from "./globals.js";
import type { Dict, Pass } from "../types.js";

// 0.1's token domains: migrate names them, since it reads 0.1's shape (core's no-domain-branch test, `grammar-slices`, leaves this package out).
export const TOKEN_DOMAINS: readonly string[] = ["colors", "typography", "layout", "borders", "effects", "animation"];

/** The keys only 0.1's token grammar has: a variant map, recipes, a responsive list, a generator's parameters, a derived value's modifiers. `modes` is one only as a list (0.2's is a map). */
export const OLD_KEYS: readonly string[] = ["variants", "recipes", "responsive", "transitions", "modifiers", "steps", "tones", "harmony", "values", "derive"];

/** Names 0.2 reserves at a token's child position (and the transition's own fields): a variant with one is not moved (it stays listed), since 0.2 would refuse the name. */
const RESERVED = ["base", "default", "DEFAULT", "modes", "when", "scale", "ladder", "at", "px", "fluid", "harmony", "palette", "live", "unit", "steps", "tones", "property", "duration", "timingFunction", "delay"];
const PLAIN = ["property", "duration", "timingFunction", "delay"];
const plainTransition = (v: unknown): v is Dict => isObj(v) && "duration" in v && Object.keys(v).every((k) => PLAIN.includes(k));
/** 0.1's `effects.transitions` as 0.2's `animation.transitions` (the base transition under `base`, then one key per variant), or undefined where it is not a plain transition with plain variants (it then stays as it is, under "Not built yet"). */
function movedTransitions(old: Dict): Dict | undefined {
  const effects = old["effects"];
  const t = isObj(effects) ? effects["transitions"] : undefined;
  if (!isObj(t) || (isObj(old["animation"]) && "transitions" in old["animation"])) return undefined;
  const { variants, ...base } = t;
  if (!plainTransition(base)) return undefined;
  if (variants !== undefined && (!isObj(variants) || !Object.values(variants).every(plainTransition) || Object.keys(variants).some((k) => RESERVED.includes(k)))) return undefined;
  const out: Dict = { base: clone(base) };
  for (const [k, x] of Object.entries(variants ?? {})) out[k] = clone(x);
  return out;
}

export const domains: Pass = {
  name: "domains",
  run(ctx) {
    // the 0.1-only keys inside a copied token, and a token that is one (a domain's `recipes`)
    const find = (key: string, value: unknown, path: readonly string[], found: string[][]): void => {
      if (OLD_KEYS.includes(key) || (key === "modes" && Array.isArray(value))) found.push([...path]);
      else if (isObj(value)) for (const [k, x] of Object.entries(value)) find(k, x, [...path, k], found);
    };
    globalsReset(ctx);
    // 0.1's `effects.transitions` is `animation.transitions` (ADR 0009 decision 5): a base transition and its variants become the named transitions `base` and the variants' names
    const moved = movedTransitions(ctx.old);
    for (const key of Object.keys(ctx.old)) {
      if (!TOKEN_DOMAINS.includes(key)) continue;
      const v = ctx.old[key];
      if (!isObj(v)) continue;
      // a pass may have written some of the domain's tokens: the rest is copied token by token, and the 0.1-only keys listed inside what is copied
      if (Object.keys(v).length === 0) {
        if (key === "animation" && moved !== undefined) {
          ctx.claim([key]);
          continue;
        }
        ctx.set([key], {});
        ctx.claim([key]);
        continue;
      }
      for (const [name, token] of Object.entries(v)) {
        // a domain's recipes are no token: the components pass makes them mixins (without it, carry copies them)
        if (ctx.claimed([key, name]) || name === "recipes") continue;
        if (key === "effects" && name === "transitions" && moved !== undefined) {
          ctx.set(["animation", "transitions"], moved, ["effects", "transitions"]);
          ctx.claim([key, name]);
          ctx.rewrite("transitions");
          continue;
        }
        ctx.set([key, name], clone(token), [key, name]);
        ctx.claim([key, name]);
        const found: string[][] = [];
        find(name, token, [key, name], found);
        for (const path of found) ctx.item({ kind: "unmigrated", path, what: WHAT, fix: FIX });
      }
    }
  },
};
