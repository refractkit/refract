// Component and part names 0.2 keeps for the SCSS and styled-components outputs (core `reservedComponentName`: a component named `mode`, a part that makes `media-up`, a name that exports as `GlobalStyle`). The
// written 0.2 theme gets them renamed (a component `<name>-ui`, a part `<name>-part`, `-ui2` / `-part2` when that is taken, compared in kebab form), with one report line each; every reference the 0.2 grammar
// has to a component or part follows (`part:` in a `within` or `has` read, an axis's `part` and `$part`, an `instance:`), and a string that still names the old name is listed, never dropped.
// (An axis named like a reserved word, `unlayered`, `forwardedAs` or `css`, is drafted with `-variant` added by the axes pass: `RESERVED` in axes.ts. A token cannot print a reserved SCSS variable
// name under any slot the grammar has, so no token is renamed.)
import { kebab } from "@refractkit/core/adapter";
import { reservedComponentName } from "@refractkit/core/query";
import { isObj } from "./path.js";
import type { AxisClass, Dict, ReportItem, WinnerPlan } from "./types.js";

const FOLLOWED = new Set(["part", "$part", "instance"]);

/** What was renamed, by the OLD component name: the new component names and each component's new part names. Empty: nothing was reserved. */
export interface Renames {
  comp: ReadonlyMap<string, string>;
  part: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** A 0.2 path (`components.mode`, `components.media.parts.up`, anything below) with the old names replaced by the new ones; other paths unchanged. */
  path(p: string): string;
}
const NONE: Renames = { comp: new Map(), part: new Map(), path: (p) => p };

/** The renames applied to what the passes recorded with the old names: the call-site classes, the winner plans and the report items (the written theme and the report lines are `renameReservedComponents`' own). */
export function followRenames(r: Renames, out: { axisClasses: AxisClass[]; winners: WinnerPlan[]; items: ReportItem[] }): void {
  if (r.comp.size === 0 && r.part.size === 0) return;
  const c = (n: string): string => r.comp.get(n) ?? n;
  const p = (owner: string, n: string): string => r.part.get(owner)?.get(n) ?? n;
  for (const g of out.axisClasses) {
    const to = c(g.component);
    const part = p(g.component, g.part);
    if (to !== g.component) g.was = { component: g.component, recipe: g.recipe };
    g.component = to;
    g.part = part;
  }
  for (const w of out.winners) {
    const old = w.component;
    w.component = c(old);
    w.parts = w.parts.map((x) => p(old, x));
    for (const rule of w.rules) rule.part = p(old, rule.part);
    if (w.instances !== undefined) w.instances = Object.fromEntries(Object.entries(w.instances).map(([part, child]) => [p(old, part), c(child)]));
  }
  for (const i of out.items) i.path = r.path(i.path);
}

/** The 0.2 theme with its reserved component and part names renamed (in place on a copy of `components`), and the report lines; what was renamed. */
export function renameReservedComponents(theme: Dict, add: (i: ReportItem) => void, classes: ReadonlySet<string> = new Set()): Renames {
  const comps = theme["components"];
  if (!isObj(comps)) return NONE;
  const compNames = Object.keys(comps).filter((k) => k !== "mixins" && isObj(comps[k]));
  const taken = new Set(compNames.map(kebab));
  const free = (name: string, suffix: string, used: Set<string>): string => {
    let to = `${name}-${suffix}`;
    for (let i = 2; used.has(kebab(to)); i++) to = `${name}-${suffix}${i}`;
    used.add(kebab(to));
    return to;
  };
  // 1. which names are reserved: a component is judged by its own name, a part by the (new) component name beside it
  const compMap = new Map<string, string>();
  const partMaps = new Map<string, Map<string, string>>(); // by the OLD component name
  // a component or a part whose class is also a utility class (`classes`) is renamed too: core refuses two things with one class name
  for (const c of compNames) if (reservedComponentName(c).length > 0 || classes.has(kebab(c))) compMap.set(c, free(c, "ui", taken));
  for (const c of compNames) {
    const node = comps[c] as Dict;
    const parts = isObj(node["parts"]) ? Object.keys(node["parts"] as Dict).filter((k) => k !== "root") : [];
    const used = new Set(Object.keys(isObj(node["parts"]) ? (node["parts"] as Dict) : {}).map(kebab));
    for (const p of parts)
      if (reservedComponentName(compMap.get(c) ?? c, p).length > 0 || classes.has(`${kebab(compMap.get(c) ?? c)}-${kebab(p)}`)) (partMaps.get(c) ?? partMaps.set(c, new Map()).get(c)!).set(p, free(p, "part", used));
  }
  if (compMap.size === 0 && partMaps.size === 0) return NONE;
  // 2. the rewrite: keys of `components` and of each `parts`, and the strings that name them
  const part = (owner: string, p: string): string => partMaps.get(owner)?.get(p) ?? p;
  const ref = (v: string, owner: string, key: string): string => {
    const dot = v.indexOf(".");
    if (dot > 0) {
      const c = v.slice(0, dot);
      return `${compMap.get(c) ?? c}.${part(c, v.slice(dot + 1))}`;
    }
    return key === "instance" ? (compMap.get(v) ?? v) : part(owner, v);
  };
  const walk = (n: unknown, owner: string): unknown => {
    if (Array.isArray(n)) return n.map((x) => walk(x, owner));
    if (!isObj(n)) return n;
    const out: Dict = {};
    for (const [k, v] of Object.entries(n)) {
      const val = FOLLOWED.has(k) && typeof v === "string" ? ref(v, owner, k) : walk(v, owner);
      Object.defineProperty(out, k, { value: val, enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  const written: Dict = {};
  for (const [c, node] of Object.entries(comps)) {
    if (c === "mixins" || !isObj(node)) {
      Object.defineProperty(written, c, { value: node, enumerable: true, writable: true, configurable: true });
      continue;
    }
    const body = walk(node, c) as Dict;
    if (isObj(body["parts"]) && partMaps.has(c)) {
      const renamedParts: Dict = {};
      for (const [k, v] of Object.entries(body["parts"] as Dict)) Object.defineProperty(renamedParts, part(c, k), { value: v, enumerable: true, writable: true, configurable: true });
      Object.defineProperty(body, "parts", { value: renamedParts, enumerable: true, writable: true, configurable: true });
    }
    Object.defineProperty(written, compMap.get(c) ?? c, { value: body, enumerable: true, writable: true, configurable: true });
  }
  theme["components"] = written;
  // 3. the report: one line for each rename, and what could not be followed (a string anywhere in the theme that still names an old component)
  const leftovers = (names: Set<string>, partRefs: Set<string>, partNames: Set<string>): string[] => {
    const found: string[] = [];
    const scan = (n: unknown, path: string): void => {
      if (typeof n === "string") {
        // a component name anywhere, a `<component>.<part>` reference anywhere, a bare part name where a key names a part; none inside `components` (those are followed)
        if (!path.startsWith("components.") && (names.has(n) || partRefs.has(n) || (partNames.has(n) && /(^|\.)\$?part$/.test(path)))) found.push(path);
      } else if (Array.isArray(n)) n.forEach((x, i) => scan(x, `${path}[${i}]`));
      else if (isObj(n)) for (const [k, v] of Object.entries(n)) scan(v, path === "" ? k : `${path}.${k}`);
    };
    scan(theme, "");
    return found;
  };
  const left = leftovers(new Set(compMap.keys()), new Set([...partMaps].flatMap(([o, m]) => [...m.keys()].map((x) => `${o}.${x}`))), new Set([...partMaps.values()].flatMap((m) => [...m.keys()])));
  const why = "the SCSS and styled-components outputs spell names of their own, so 0.2 refuses the ones they would meet in every build";
  const reason = (names: ReadonlyArray<readonly [string, string]>, cls: string): string => (names.length > 0 ? `${why}: ${names.map(([, s]) => s).join(", ")}` : `the utility class ${cls} of the theme has that name, and 0.2 refuses two things with one class`);
  for (const [from, to] of compMap)
    add({ kind: "check", path: `components.${to}`, source: {}, what: `the component ${JSON.stringify(from)} is renamed ${JSON.stringify(to)}, and the part references that name it follow (${reason(reservedComponentName(from), kebab(from))})`, fix: `keep ${JSON.stringify(to)}, or rename it to a name of your own; the class and the attributes change with it, so markup and call sites that spell ${JSON.stringify(from)} are not in the theme`, entries: left });
  for (const [owner, m] of partMaps)
    for (const [from, to] of m) {
      const c = compMap.get(owner) ?? owner;
      add({ kind: "check", path: `components.${c}.parts.${to}`, source: {}, what: `the part ${JSON.stringify(from)} of ${JSON.stringify(owner)} is renamed ${JSON.stringify(to)}, and the part references that name it follow (${reason(reservedComponentName(c, from), `${kebab(c)}-${kebab(from)}`)})`, fix: `keep ${JSON.stringify(to)}, or rename it to a name of your own; markup that spells the old class is not in the theme`, entries: left });
    }
  const path = (p: string): string => {
    const m = /^components\.([A-Za-z0-9_-]+)(?:\.parts\.([A-Za-z0-9_-]+))?/.exec(p);
    if (m === null) return p;
    const rest = p.slice(m[0].length);
    const owner = m[1]!;
    return `components.${compMap.get(owner) ?? owner}${m[2] === undefined ? "" : `.parts.${part(owner, m[2])}`}${rest}`;
  };
  return { comp: compMap, part: partMaps, path };
}
