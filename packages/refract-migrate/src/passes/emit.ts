// Writing condition entries as 0.2 content (step 217): what has no condition is the part's (or mixin's) own `css`/`vars`/`use`, a lone core state goes in the `states` group, anything else is a `when`
// entry, and a pseudo-element's entries go in its `pseudo` block (ADR 0004 decisions 2, 4). Entries with the same condition are one 0.2 entry (0.2's identity, ADR 0004 decision 6): their declarations
// merge, a later one winning a property both set, and each merge is counted.
import { isObj } from "../path.js";
import type { Dict } from "../types.js";

export interface Content {
  cond: Dict;
  pseudo?: string;
  css: Dict;
  vars: Dict;
  use: string[];
  sets?: Dict;
  /** Where 0.1 sorted the entry's lone state (for the order checks). */
  order?: number;
  /** Where 0.1 sorted the entry's `has` (after its state). */
  order2?: number;
  from: (string | number)[];
}

/** Canonical JSON (keys sorted): a condition's identity. */
export const canon = (v: unknown): string => JSON.stringify(v, (_k, x: unknown) => (isObj(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x));

export interface Merge {
  /** The 0.1 paths merged into one entry. */
  from: (string | number)[][];
  /** Properties two of them set to different values (the later kept). */
  clash: string[];
}

/** Entries with one identity (pseudo + condition) merged, in first-seen order. */
export function mergeIdentical(list: readonly Content[]): { list: Content[]; merges: Merge[] } {
  const by = new Map<string, { c: Content; from: (string | number)[][]; clash: Set<string> }>();
  for (const e of list) {
    const k = canon([e.pseudo ?? "", e.cond]);
    const prev = by.get(k);
    if (prev === undefined) {
      by.set(k, { c: { ...e, css: { ...e.css }, vars: { ...e.vars }, use: [...e.use], ...(e.sets && { sets: { ...e.sets } }) }, from: [e.from], clash: new Set() });
      continue;
    }
    for (const [p, v] of Object.entries(e.css)) if (p in prev.c.css && canon(prev.c.css[p]) !== canon(v)) prev.clash.add(p);
    for (const [p, v] of Object.entries(e.vars)) if (p in prev.c.vars && canon(prev.c.vars[p]) !== canon(v)) prev.clash.add(`--${p}`);
    Object.assign(prev.c.css, e.css);
    Object.assign(prev.c.vars, e.vars);
    for (const u of e.use) if (!prev.c.use.includes(u)) prev.c.use.push(u);
    if (e.sets) prev.c.sets = { ...(prev.c.sets ?? {}), ...e.sets };
    prev.from.push(e.from);
  }
  const merges: Merge[] = [];
  for (const v of by.values()) if (v.from.length > 1) merges.push({ from: v.from, clash: [...v.clash] });
  return { list: [...by.values()].map((v) => v.c), merges };
}

const body = (c: Content, pseudo: boolean): Dict => {
  const out: Dict = {};
  if (!pseudo && c.use.length > 0) out["use"] = c.use;
  if (Object.keys(c.css).length > 0) out["css"] = c.css;
  if (!pseudo && Object.keys(c.vars).length > 0) out["vars"] = c.vars;
  if (!pseudo && c.sets !== undefined && Object.keys(c.sets).length > 0) out["sets"] = c.sets;
  return out;
};
const isEmpty = (c: Content): boolean => c.use.length === 0 && Object.keys(c.css).length === 0 && Object.keys(c.vars).length === 0 && (c.sets === undefined || Object.keys(c.sets).length === 0);
const loneState = (cond: Dict): string | undefined => (Object.keys(cond).length === 1 && typeof cond["state"] === "string" ? cond["state"] : undefined);

/** One part's (or mixin's) content from its entries, merged first. A pseudo entry's `vars` or `use` is returned in `lost` (a pseudo block takes `css` only). */
export function emit(list: readonly Content[], home?: (axis: string) => boolean): { out: Dict; merges: Merge[]; lost: Content[]; values: Record<string, Record<string, Dict>> } {
  const { list: merged, merges } = mergeIdentical(list);
  const out: Dict = {};
  const lost: Content[] = [];
  const states: Dict = {};
  const when: Dict[] = [];
  const pseudo: Record<string, { css?: Dict; when: Dict[] }> = {};
  // an entry that reads one axis value (`size: sm`) is that value's content (ADR 0004 decision 1, components/05): its own condition beside the axis is a state of the value, or a `when` in it
  const values: Record<string, Record<string, Dict>> = {};
  for (const c of merged) {
    if (isEmpty(c)) continue;
    if (c.pseudo !== undefined) {
      if (c.use.length > 0 || Object.keys(c.vars).length > 0) lost.push(c);
      const block = (pseudo[c.pseudo] ??= { when: [] });
      if (Object.keys(c.cond).length === 0) block.css = { ...(block.css ?? {}), ...c.css };
      else if (Object.keys(c.css).length > 0) block.when.push({ if: c.cond, css: c.css });
      continue;
    }
    if (Object.keys(c.cond).length === 0) {
      Object.assign(out, body(c, false));
      continue;
    }
    const ax = c.cond["axis"];
    if (home !== undefined && isObj(ax) && Object.keys(ax).length === 1 && c.sets === undefined && home(Object.keys(ax)[0]!)) {
      const a = Object.keys(ax)[0]!;
      const target: Dict = ((values[a] ??= {})[String(ax[a])] ??= {});
      const { axis: _a, ...inner } = c.cond;
      const ls = loneState(inner);
      if (Object.keys(inner).length === 0) Object.assign(target, body(c, false));
      else if (ls !== undefined) ((target["states"] ??= {}) as Dict)[ls] = body(c, false);
      else ((target["when"] ??= []) as Dict[]).push({ if: inner, ...body(c, false) });
      continue;
    }
    const s = loneState(c.cond);
    if (s !== undefined && c.sets === undefined) states[s] = body(c, false);
    else when.push({ if: c.cond, ...body(c, false) });
  }
  if (Object.keys(states).length > 0) out["states"] = states;
  if (when.length > 0) out["when"] = when;
  const ps = Object.entries(pseudo).filter(([, b]) => b.css !== undefined || b.when.length > 0);
  if (ps.length > 0) out["pseudo"] = Object.fromEntries(ps.map(([p, b]) => [p, { ...(b.css && { css: b.css }), ...(b.when.length > 0 && { when: b.when }) }]));
  return { out, merges, lost, values };
}
