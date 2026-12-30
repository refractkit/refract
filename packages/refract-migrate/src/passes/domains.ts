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
const plainPart = (v: unknown): v is Dict => isObj(v) && ("duration" in v || "property" in v) && Object.keys(v).every((k) => PLAIN.includes(k));
/** A transition's value as 0.1 takes it: one part, a list of parts, or "none". A part with no duration printed none, which CSS reads as 0. */
function transitionValue(v: unknown): unknown {
  const part = (p: Dict): Dict => ("duration" in p ? clone(p) : { ...clone(p), duration: 0 });
  if (v === "none") return v;
  if (plainPart(v)) return part(v);
  return Array.isArray(v) && v.length > 0 && v.every(plainPart) ? v.map(part) : undefined;
}
/**
 * 0.1's `effects.transitions` as 0.2's `animation.transitions` (the base transition under `base`, then one key per variant), or undefined where it is not one (it then stays as it is, under "Not built yet").
 * 0.1 took one token: a part written flat, or `{ base, variants }`; it read nothing else, and with no base it printed none (`gone` names what it never read).
 */
function movedTransitions(old: Dict): { out: Dict; gone: string[] } | undefined {
  const effects = old["effects"];
  const t = isObj(effects) ? effects["transitions"] : undefined;
  if (!isObj(t) || (isObj(old["animation"]) && "transitions" in old["animation"])) return undefined;
  const { variants, ...rest } = t;
  const flat = !("base" in rest) && ("duration" in rest || "property" in rest);
  const read = flat ? rest : "base" in rest ? rest["base"] : "none";
  const gone = flat ? [] : Object.keys(rest).filter((k) => k !== "base");
  // a key only 0.1's grammar has is not one to leave out here: the token stays listed
  if (gone.some((k) => OLD_KEYS.includes(k) || k === "modes")) return undefined;
  const base = transitionValue(read);
  if (base === undefined) return undefined;
  if (variants !== undefined && (!isObj(variants) || Object.keys(variants).some((k) => RESERVED.includes(k)) || Object.values(variants).some((v) => transitionValue(v) === undefined))) return undefined;
  const out: Dict = { base };
  for (const [k, x] of Object.entries(variants ?? {})) out[k] = transitionValue(x);
  return { out, gone };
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
        // (a pass may have written under an empty domain: `layout: {}` had the default container)
        if (ctx.claimedBelow([key]) || (key === "animation" && moved !== undefined)) {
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
          ctx.set(["animation", "transitions"], moved.out, ["effects", "transitions"]);
          if (moved.gone.length > 0) ctx.item({ kind: "dropped", path: [key, name], what: `0.1 read nothing from ${moved.gone.join(", ")} here (a transition is written under base and variants) and printed no transition for it`, fix: "write each as a variant: { <name>: { property, duration } } under animation.transitions" });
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
