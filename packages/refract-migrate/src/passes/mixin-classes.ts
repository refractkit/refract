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
function componentClasses(raw: Dict): Set<string> {
  const out = new Set<string>();
  for (const [c, node] of Object.entries(isObj(raw["components"]) ? (raw["components"] as Dict) : {})) {
    if (c === "mixins" || !isObj(node)) continue;
    out.add(kebab(c));
    for (const p of Object.keys(isObj(node["parts"]) ? (node["parts"] as Dict) : {})) if (p !== "root") out.add(`${kebab(c)}-${kebab(p)}`);
  }
  return out;
}

/** 0.1's class of each mixin the written theme lists, to 0.2's, both without the theme prefix (`typography-text-label`). 0.1 lower-cased the names, and left a layout group out where the recipe's name says it (`layout-stack-row`). */
export function mixinMoves(raw: Dict): Map<string, string> {
  const out = new Map<string, string>();
  const listed = isObj(raw["utilities"]) && Array.isArray((raw["utilities"] as Dict)["mixins"]) ? ((raw["utilities"] as Dict)["mixins"] as string[]) : [];
  const old = (s: string): string => s.replace(/[^a-zA-Z0-9_-]/g, "-").toLowerCase();
  for (const path of listed) {
    const [domain, , group, name] = path.split(".") as [string, string, string, string | undefined];
    const mixins = isObj(raw[domain]) ? (raw[domain] as Dict)["mixins"] : undefined;
    const items = isObj(mixins) && isObj((mixins as Dict)[group]) ? ((mixins as Dict)[group] as Dict) : {};
    for (const n of name === undefined ? Object.keys(items).filter((k) => isObj(items[k])) : [name]) {
      const one = old(group).replace(/s$/, "");
      const said = domain === "layout" && (old(n) === one || old(n).startsWith(`${one}-`));
      out.set([domain, ...(said ? [] : [old(group)]), old(n)].join("-"), mixinClass(domain, group, n));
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
