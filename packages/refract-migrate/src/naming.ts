// The names the migrated theme prints that 0.1 printed another way (step 221, Q1267, Minor 6): a mode's attribute and a container's anchor class and name. They depend on the prefix (the config's, else the
// package's) and on 0.1's own `prefix`, `classPrefix` and `modePrefix`, so the CLI lists them once both are known, as `rename` items. A plain theme with no config has them too: 0.1 printed `data-theme`.
import { isObj } from "./path.js";
import type { Dict, ReportItem } from "./types.js";

/** What 0.1 printed, and what 0.2 prints. */
export interface Naming {
  /** 0.1's adapter `prefix` (its default is `dt`), the default of `classPrefix`. */
  was: string;
  /** 0.1's `classPrefix`, when a target set one. */
  classPrefix?: string;
  /** 0.1's `modePrefix`: `data-<modePrefix>-<mode>`; none printed `data-<mode>`. */
  modePrefix?: string;
  /** 0.2's prefix, the config's (or the package's). */
  now: string;
}

const kebab = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2").toLowerCase();
const join = (...parts: (string | undefined)[]): string => parts.filter((p) => p !== undefined && p !== "").join("-");

/** The modes a written theme names: a token's `modes` table, a `mode` condition, a `sets` pair, and the registry's own `modes`. */
export function usedModes(tree: Dict): string[] {
  const out = new Set<string>();
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!isObj(node)) return;
    for (const [k, v] of Object.entries(node)) {
      if ((k === "modes" || k === "mode" || k === "sets") && isObj(v)) for (const m of Object.keys(v)) if (/^[A-Za-z][\w-]*$/.test(m)) out.add(m);
      walk(v);
    }
  };
  walk(tree);
  // the theme mode first, then the others by name
  return [...out].sort((a, b) => (a === "theme" ? -1 : b === "theme" ? 1 : a < b ? -1 : a > b ? 1 : 0));
}

/** The `rename` items of the attributes and the container names, from the written theme. */
export function namingItems(tree: Dict, n: Naming, file: string): ReportItem[] {
  const items: ReportItem[] = [];
  const add = (path: string, what: string, fix: string, entries: string[] = []): void => void items.push({ kind: "rename", path, source: { file }, what, fix, entries });
  for (const mode of usedModes(tree)) {
    const was = `data-${join(n.modePrefix, mode)}`;
    const now = `data-${join(n.now, kebab(mode))}`;
    if (was === now) continue;
    add(`modes.${mode}`, `the attribute that sets the ${mode} mode was ${was} in 0.1 and is ${now} in 0.2: 0.2's mode attributes carry the prefix ${JSON.stringify(n.now)}`, `change the markup, and any script or toggle, that sets ${was} to ${now}`, [`[${was}="<value>"] → [${now}="<value>"]`]);
  }
  const containers = isObj(tree["containers"]) ? Object.keys(tree["containers"]) : [];
  const classWas = n.classPrefix ?? n.was;
  const moved: string[] = [];
  const names: string[] = [];
  for (const c of containers) {
    const was = join(classWas, "cq", c.toLowerCase());
    const now = join(n.now, "cq", kebab(c));
    if (was !== now) moved.push(`.${was} → .${now}`);
    names.push(`${c} → ${join(n.now, kebab(c))}`);
  }
  if (moved.length > 0) add("containers", `the anchor class of a container changed: 0.1 printed <classPrefix>-cq-<name> with the name lower-cased, 0.2 prints <prefix>-cq-<name> with the name kebab-cased${classWas !== n.now ? ` (0.1's classPrefix was ${JSON.stringify(classWas)}, 0.2's prefix is ${JSON.stringify(n.now)})` : ""}`, "change the class where the markup sets it", moved);
  if (names.length > 0)
    add("containers", "the container's name (container-name) was the container's own name in 0.1 and carries the prefix in 0.2: a hand-written @container <name> (...) rule no longer matches", "write @container <the new name> (...) in hand-written CSS", names);
  return items;
}
