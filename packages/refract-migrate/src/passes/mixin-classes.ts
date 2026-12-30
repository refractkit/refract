// 0.1 printed a class for every subsystem recipe (`<prefix>-typography-text-label`); 0.2 prints a mixin as a class when `utilities.mixins` lists it, with the same name (the mixin's path without `mixins`).
// So every mixin written from a recipe is listed: a whole group by its path, and one by one where a name is also a utility class or a component's (that mixin is left out, and the classes map says it has none).
import { kebab } from "@refractkit/core/adapter";
import { isObj } from "../path.js";
import type { Dict } from "../types.js";

/** The domains whose recipes became mixins, in the order 0.2 prints them. */
const DOMAINS = ["colors", "typography", "layout", "borders", "effects", "animation"];

/** The class of a mixin, without the theme prefix. */
export const mixinClass = (domain: string, group: string, name: string): string => [domain, group, name].map(kebab).join("-");

/** The classes the components and their parts take. */
export function componentClasses(raw: Dict): Set<string> {
  const out = new Set<string>();
  for (const [c, node] of Object.entries(isObj(raw["components"]) ? (raw["components"] as Dict) : {})) {
    if (c === "mixins" || !isObj(node)) continue;
    out.add(kebab(c));
    for (const p of Object.keys(isObj(node["parts"]) ? (node["parts"] as Dict) : {})) if (p !== "root") out.add(`${kebab(c)}-${kebab(p)}`);
  }
  return out;
}

const old = (s: string): string => s.replace(/[^a-zA-Z0-9_-]/g, "-").toLowerCase();

/** 0.1's class of a recipe: it left a layout group out where the recipe's name says it (`layout-stack-row`). */
function oldClass(domain: string, group: string, name: string): string {
  const one = old(group).replace(/s$/, "");
  const said = domain === "layout" && (old(name) === one || old(name).startsWith(`${one}-`));
  return [domain, ...(said ? [] : [old(group)]), old(name)].join("-");
}

/** 0.1's class of each mixin the written theme lists, to 0.2's, both without the theme prefix (`typography-text-label`). 0.1 lower-cased the names, and left a layout group out where the recipe's name says it (`layout-stack-row`). */
export function mixinMoves(raw: Dict): Map<string, string> {
  const out = new Map<string, string>();
  const listed = isObj(raw["utilities"]) && Array.isArray((raw["utilities"] as Dict)["mixins"]) ? ((raw["utilities"] as Dict)["mixins"] as string[]) : [];
  for (const path of listed) {
    const [domain, , group, name] = path.split(".") as [string, string, string, string | undefined];
    const mixins = isObj(raw[domain]) ? (raw[domain] as Dict)["mixins"] : undefined;
    const items = isObj(mixins) && isObj((mixins as Dict)[group]) ? ((mixins as Dict)[group] as Dict) : {};
    for (const n of name === undefined ? Object.keys(items).filter((k) => isObj(items[k])) : [name]) {
      out.set(oldClass(domain, group, n), mixinClass(domain, group, n));
    }
  }
  return out;
}

/** Writes `utilities.mixins` for the mixins of the written theme. `classes` are the utility classes its families make. */
export function listMixins(raw: Dict, classes: ReadonlySet<string>): void {
  const taken = new Set([...classes, ...componentClasses(raw)]);
  const list: string[] = [];
  for (const domain of DOMAINS) {
    const mixins = isObj(raw[domain]) ? (raw[domain] as Dict)["mixins"] : undefined;
    if (!isObj(mixins)) continue;
    for (const [group, items] of Object.entries(mixins)) {
      if (!isObj(items)) continue;
      const all = Object.entries(items).filter(([, v]) => isObj(v)).map(([n]) => n);
      const free = all.filter((n) => !taken.has(mixinClass(domain, group, n)));
      if (free.length === all.length && all.length > 0) list.push(`${domain}.mixins.${group}`);
      else list.push(...free.map((n) => `${domain}.mixins.${group}.${n}`));
      for (const n of free) taken.add(mixinClass(domain, group, n));
    }
  }
  if (list.length === 0) return;
  raw["utilities"] = { ...(isObj(raw["utilities"]) ? (raw["utilities"] as Dict) : {}), mixins: list };
}

/** Every class 0.1 printed for a subsystem recipe of its theme (a variant has its own), with the 0.2 class the written theme lists for it, or why there is none. */
export function recipeClasses(theme: Dict, raw: Dict, classes: ReadonlySet<string>): { was: string; now?: string; why?: string }[] {
  const moves = mixinMoves(raw);
  const taken = componentClasses(raw);
  const out: { was: string; now?: string; why?: string }[] = [];
  for (const domain of DOMAINS) {
    const recipes = isObj(theme[domain]) ? (theme[domain] as Dict)["recipes"] : undefined;
    if (!isObj(recipes)) continue;
    for (const [group, items] of Object.entries(recipes)) {
      if (!isObj(items)) continue;
      for (const [name, body] of Object.entries(items)) {
        if (!isObj(body)) continue;
        for (const n of [name, ...Object.keys(isObj(body["variants"]) ? (body["variants"] as Dict) : {}).map((v) => `${name}-${v}`)]) {
          const was = oldClass(domain, group, n);
          const now = moves.get(was);
          const cls = mixinClass(domain, group, n);
          if (now !== undefined) out.push({ was, now });
          else out.push({ was, why: classes.has(cls) || taken.has(cls) ? `its class ${cls} is also a utility class or a component's, so the mixin is not listed in utilities.mixins: rename one of them` : `the written theme has no mixin for it (see the report's items on ${domain}.recipes)` });
        }
      }
    }
  }
  return out;
}
