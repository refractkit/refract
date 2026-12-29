// Breakpoint names 0.2 keeps (core `BREAKPOINT_NAMES`: the styled-components output writes each breakpoint as `media.<name>`, beside its own `media.up`, `media.down`, ...). A 0.1 theme that
// names one gets it renamed `<name>-bp` (`-bp2`, `-bp3` when that name is taken too, compared in kebab form), in `breakpoints`, in every `breakpoint:` entry and in a container's `maxWidth`,
// with one report line per rename. (An axis named `unlayered` is drafted as `unlayered-variant` by the axes pass: `RESERVED` in axes.ts.)
import { kebab } from "@refractkit/core/adapter";
import { BREAKPOINT_NAMES } from "@refractkit/core/query";
import { isObj } from "./path.js";
import type { Dict } from "./types.js";

const hit = (n: string): boolean => (BREAKPOINT_NAMES as readonly string[]).includes(kebab(n));

export interface Renamed {
  /** old (0.1) name -> new name. */
  renamed: Map<string, string>;
  /** The old names the theme's `breakpoints` key declares (the others are only referenced). */
  declared: Set<string>;
}

/** The theme with its reserved breakpoint names renamed, and what was renamed; the theme itself when none is reserved. */
export function renameReservedBreakpoints(old: Dict): { theme: Dict } & Renamed {
  const renamed = new Map<string, string>();
  const own = isObj(old["breakpoints"]) ? Object.keys(old["breakpoints"] as Dict) : [];
  const declared = new Set<string>();
  const names = new Set<string>(own);
  const container = isObj(old["layout"]) && isObj((old["layout"] as Dict)["container"]) ? ((old["layout"] as Dict)["container"] as Dict) : undefined;
  const scan = (n: unknown, inContainer: boolean): void => {
    if (Array.isArray(n)) n.forEach((x) => scan(x, inContainer));
    else if (isObj(n))
      for (const [k, v] of Object.entries(n)) {
        if (k === "breakpoint" && typeof v === "string") names.add(v);
        else if (inContainer && k === "maxWidth" && typeof v === "string" && hit(v)) names.add(v);
        else scan(v, inContainer);
      }
  };
  scan(old, false);
  if (container !== undefined) scan(container, true);
  const taken = new Set([...names].map(kebab));
  for (const n of names) {
    if (!hit(n)) continue;
    let to = `${n}-bp`;
    for (let i = 2; taken.has(kebab(to)); i++) to = `${n}-bp${i}`;
    taken.add(kebab(to));
    renamed.set(n, to);
    if (own.includes(n)) declared.add(n);
  }
  if (renamed.size === 0) return { theme: old, renamed, declared };
  return { theme: rewriteTheme(old, renamed), renamed, declared };
}

/** The rewrite, with the places named: top-level `breakpoints` keys, `layout.container` (maxWidth anywhere below it), and every `breakpoint:` string. */
function rewriteTheme(old: Dict, renamed: Map<string, string>): Dict {
  const go = (n: unknown, path: readonly string[]): unknown => {
    if (Array.isArray(n)) return n.map((x) => go(x, path));
    if (!isObj(n)) return n;
    const out: Dict = {};
    const inBps = path.length === 1 && path[0] === "breakpoints";
    const inContainer = path[0] === "layout" && path[1] === "container";
    for (const [k, v] of Object.entries(n)) {
      const key = inBps && renamed.has(k) ? renamed.get(k)! : k;
      const swap = typeof v === "string" && renamed.has(v) && (k === "breakpoint" || (inContainer && k === "maxWidth"));
      Object.defineProperty(out, key, { value: swap ? renamed.get(v as string) : go(v, [...path, k]), enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  return go(old, []) as Dict;
}
