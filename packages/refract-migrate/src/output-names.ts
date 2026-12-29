// Breakpoint names 0.2 keeps for the media helpers of the SCSS and styled-components outputs (core `RESERVED.breakpoint`). A 0.1 theme that names one
// gets it renamed `<name>-bp` (`-bp2`, `-bp3` when that name is taken too), in `breakpoints` and in every `breakpoint:` entry, with one report line per rename.
// (An axis named `unlayered` is drafted as `unlayered-variant` by the axes pass: `RESERVED` in axes.ts.)
import { isObj } from "./path.js";
import type { Dict } from "./types.js";

export const RESERVED_BREAKPOINTS = ["up", "down", "between", "only", "widths"] as const;
const hit = (n: string): boolean => (RESERVED_BREAKPOINTS as readonly string[]).includes(n.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase());

/** The theme with its reserved breakpoint names renamed, and what was renamed (old → new); the theme itself when none is reserved. */
export function renameReservedBreakpoints(old: Dict): { theme: Dict; renamed: Map<string, string> } {
  const renamed = new Map<string, string>();
  const own = isObj(old["breakpoints"]) ? Object.keys(old["breakpoints"] as Dict) : [];
  const used = new Set<string>(own);
  const names = new Set<string>(own);
  const scan = (n: unknown): void => {
    if (Array.isArray(n)) n.forEach(scan);
    else if (isObj(n)) for (const [k, v] of Object.entries(n)) {
        if (k === "breakpoint" && typeof v === "string") names.add(v);
        else scan(v);
      }
  };
  scan(old);
  for (const n of names) {
    if (!hit(n)) continue;
    let to = `${n}-bp`;
    for (let i = 2; used.has(to) || names.has(to); i++) to = `${n}-bp${i}`;
    used.add(to);
    renamed.set(n, to);
  }
  if (renamed.size === 0) return { theme: old, renamed };
  const rewrite = (n: unknown, inBreakpoints: boolean): unknown => {
    if (Array.isArray(n)) return n.map((x) => rewrite(x, false));
    if (!isObj(n)) return n;
    const out: Dict = {};
    for (const [k, v] of Object.entries(n)) {
      let key = k;
      let val: unknown;
      if (inBreakpoints && renamed.has(k)) key = renamed.get(k)!;
      if (k === "breakpoint" && typeof v === "string" && renamed.has(v)) val = renamed.get(v);
      else val = rewrite(v, k === "breakpoints" && n === old);
      Object.defineProperty(out, key, { value: val, enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  return { theme: rewrite(old, false) as Dict, renamed };
}
