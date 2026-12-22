// The combination entries of flipped winners (step 220a, Q1254, Q1258, Q1260, Q1261). 0.1 sorted its states in one fixed order (`STATE_SELECTORS`, data states last, a later written entry winning at one place). Migrate
// writes the aliases as a chain in that order, so two aliases keep 0.1's winner, but 0.2's four bands put some core states on the other side of an alias from where 0.1 had them, and two recipes may author data
// states in different orders. For the states one part (and the mixins it uses) sets one property under, this works out 0.1's winner for every set of states that can hold together and 0.2's by core's own rules (the
// later tier wins; inside a tier the entry holding more states; two entries neither holding the other tie, which is `cascade.overlap` unless the entry for both exists), and writes the entry for every set where they
// differ: the closure core's own fix text names. Entries that differ by `has`, `within` or `at` and that this does not close are listed, never left silent. Exported on its own: 223a reuses it.
import { ARIA_ATTRIBUTE_STATE } from "@theme-registry/refract/build";
import { coreRank } from "./conditions.js";
import type { AliasBook } from "./conditions.js";
import { canon, mergeIdentical } from "./emit.js";
import type { Content } from "./emit.js";
import { isObj } from "../path.js";
import type { Dict } from "../types.js";

export interface Combination {
  entry: Content;
  /** The states as a reader names them (`loading`, `aria-current=page`), and the one 0.1 sorted last on the first property. */
  names: string[];
  winner: string;
  props: string[];
}
/** A pair this does not close (a `has`, `within` or `at` that differs): 0.1's winner and the entries, for a `check` line. */
export interface Uncovered {
  from: (string | number)[];
  text: string;
  props: string[];
  winner: string;
}

interface Ref {
  /** The state as a reader names it. */
  text: string;
  state?: string;
  /** A raw `aria` condition core places at its state. */
  aria?: { name: string; value?: string };
  /** 0.1's sort key (slot), then the position it was authored. */
  order: number;
  idx: number;
  rank: number;
  attr?: string;
  value?: string;
  /** The core state it maps to, when two refs of one core state can never differ. */
  core?: string;
}
interface Ent {
  c: Content;
  idx: number;
  ref?: Ref;
  /** The condition around the state: the holder with its state and aria left out. */
  rest: string;
  /** The same without the `at`: what an `at` entry shares with the plain ones. */
  fam: string;
  /** What differs from a plain entry: a `has`, a `within` subject. */
  sig: string;
}

const holderOf = (cond: Dict): Dict => (isObj(cond["within"]) ? (cond["within"] as Dict) : cond);
const ariaOf = (a: unknown): { name: string; value?: string } | undefined => {
  if (typeof a === "string") return { name: a };
  if (isObj(a)) {
    const e = Object.entries(a);
    if (e.length === 1) return { name: e[0]![0], value: String(e[0]![1]) };
  }
  return undefined;
};
const without = (o: Dict, ...keys: string[]): Dict => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const textOfAria = (a: { name: string; value?: string }): string => `aria-${a.name}${a.value === undefined ? "" : `=${a.value}`}`;

function entOf(c: Content, idx: number, book: AliasBook): Ent {
  const holder = holderOf(c.cond);
  const inWithin = holder !== c.cond;
  const rest = canon([c.pseudo ?? "", inWithin ? { ...without(c.cond, "within"), within: without(holder, "state", "aria") } : without(c.cond, "state", "aria")]);
  const fam = canon([c.pseudo ?? "", inWithin ? { ...without(c.cond, "within", "at"), within: without(holder, "state", "aria") } : without(c.cond, "state", "aria", "at")]);
  const sig = canon([c.cond["has"] ?? null, inWithin ? without(holder, "state", "aria") : null]);
  const base: Ent = { c, idx, rest, fam, sig };
  const { state, aria } = holder;
  if (c.order === undefined) return base;
  if (typeof state === "string" && aria === undefined) {
    const m = book.meta(state);
    if (m !== undefined) return { ...base, ref: { text: state, state, order: m.order, idx, rank: coreRank(m.root) + (m.chain + 1) / 1000, attr: m.attr, ...(m.value !== undefined && { value: m.value }) } };
    const r = coreRank(state);
    return r < 0 ? base : { ...base, ref: { text: state, state, order: c.order, idx, rank: r, core: state } };
  }
  const a = state === undefined ? ariaOf(aria) : undefined;
  if (a !== undefined) {
    const core = ARIA_ATTRIBUTE_STATE[a.name];
    if (core !== undefined) return { ...base, ref: { text: textOfAria(a), aria: a, order: c.order, idx, rank: coreRank(core), attr: `aria:${a.name}`, ...(a.value !== undefined && { value: a.value }) } };
  }
  return base;
}

/** Two aria conditions (and any core-state name) as one condition core accepts: names alone for "true", attribute → value for a value, and a bare name beside a valued one is the core state it stands for (`condition.one-spelling`). */
const holdOf = (refs: readonly Ref[]): Dict => {
  const states = refs.filter((r) => r.state !== undefined).map((r) => r.state!);
  const aria = refs.filter((r) => r.aria !== undefined).map((r) => r.aria!);
  const valued = aria.filter((a) => a.value !== undefined);
  const bare = aria.filter((a) => a.value === undefined);
  const out: Dict = {};
  if (valued.length > 0) {
    out["aria"] = Object.fromEntries(valued.map((a) => [a.name, a.value]));
    states.push(...bare.map((a) => ARIA_ATTRIBUTE_STATE[a.name]!));
  } else if (bare.length === 1) out["aria"] = bare[0]!.name;
  else if (bare.length > 1) out["aria"] = bare.map((a) => a.name);
  if (states.length > 0) out["state"] = states.length === 1 ? states[0] : [...states].sort();
  return out;
};

const exclusive = (a: Ref, b: Ref): boolean => a.text === b.text || (a.core !== undefined && a.core === b.core) || (a.attr !== undefined && a.attr === b.attr && a.value !== b.value);
const MAX = 6;

/** A written entry and the states it holds. */
interface Written {
  comb: Combination;
  set: Ref[];
}
/** One entry that sets a property: the states it holds, its value, and its level (an `at` entry sorts after a plain one). */
interface Rule {
  set: Ref[];
  value: unknown;
  level: number;
}

function closeFamily(ents: Ent[], at: unknown, pool: Map<string, Written>): void {
  const refs = new Map<string, Ref>();
  for (const e of ents) if (e.ref) refs.set(e.ref.text, e.ref);
  if (refs.size < 2) return;
  const level = (e: Ent): number => (e.c.cond["at"] !== undefined ? 1 : 0);
  for (const slot of ["css", "vars"] as const) {
    const props = new Set(ents.filter((e) => e.ref).flatMap((e) => Object.keys(e.c[slot])));
    for (const prop of props) {
      const singles = ents.filter((e) => e.ref && prop in e.c[slot]);
      const list = singles.map((e) => ({ ref: e.ref!, val: e.c[slot][prop], lvl: level(e), ent: e }));
      // one entry per state (merged identical entries); a state read twice keeps the later
      const byText = new Map(list.map((x) => [x.ref.text, x] as const));
      const u = [...byText.values()];
      if (u.length < 2 || new Set(u.map((x) => canon(x.val))).size < 2) continue;
      const universe = u.map((x) => x.ref).slice(0, MAX + 4);
      const subsets: Ref[][] = [];
      const grow = (from: number, cur: Ref[]): void => {
        if (cur.length >= 2) subsets.push([...cur]);
        if (cur.length >= MAX) return;
        for (let i = from; i < universe.length; i++) if (cur.every((r) => !exclusive(r, universe[i]!))) grow(i + 1, [...cur, universe[i]!]);
      };
      grow(0, []);
      subsets.sort((a, b) => a.length - b.length);
      const rules: Rule[] = u.map((x) => ({ set: [x.ref], value: x.val, level: x.lvl }));
      const fam = ents[0]!.fam;
      const mine = (key: string): boolean => key.startsWith(`${fam}|`);
      for (const [key, w] of pool) if (mine(key) && prop in w.comb.entry[slot] && (w.comb.entry.cond["at"] === undefined || canon(w.comb.entry.cond["at"]) === canon(at))) rules.push({ set: w.set, value: w.comb.entry[slot][prop], level: w.comb.entry.cond["at"] === undefined ? 0 : 1 });
      for (const S of subsets) {
        const names = S.map((r) => r.text);
        const lvlOf = (r: Ref): number => byText.get(r.text)?.lvl ?? 0;
        if (at !== undefined && S.every((r) => lvlOf(r) === 0)) continue;
        // 0.1's winner: the latest slot, a later authored entry at one slot
        const w = S.map((r) => byText.get(r.text)).filter((x): x is NonNullable<typeof x> => x !== undefined).reduce((a, b) => (b.ref.order > a.ref.order || (b.ref.order === a.ref.order && b.ref.idx > a.ref.idx) ? b : a));
        // 0.2's: among the rules inside S, the highest level, then tier (the latest member's rank), then the one holding the others
        const inside = rules.filter((r) => r.set.every((x) => names.includes(x.text)));
        const top = inside.reduce((m, r) => Math.max(m, r.level * 1e6 + Math.max(...r.set.map((x) => x.rank))), -1);
        const tier = inside.filter((r) => r.level * 1e6 + Math.max(...r.set.map((x) => x.rank)) === top);
        const maximal = tier.filter((r) => !tier.some((o) => o !== r && o.set.length > r.set.length && r.set.every((x) => o.set.some((y) => y.text === x.text))));
        const same = maximal.every((m) => canon(m.value) === canon(maximal[0]!.value));
        if (same && canon(maximal[0]!.value) === canon(w.val)) continue;
        const key = `${fam}|${canon([at ?? null, [...names].sort()])}`;
        const found = pool.get(key);
        const c0 = ents[0]!.c;
        const holder = holderOf(c0.cond);
        const inWithin = holder !== c0.cond;
        const hold = holdOf(S);
        const cond = inWithin ? { ...without(c0.cond, "within", "at"), ...(at !== undefined && { at }), within: { ...without(holder, "state", "aria"), ...hold } } : { ...without(c0.cond, "state", "aria", "at"), ...(at !== undefined && { at }), ...hold };
        const comb: Combination = found?.comb ?? { entry: { cond, ...(c0.pseudo !== undefined && { pseudo: c0.pseudo }), css: {}, vars: {}, use: [], from: w.ent.c.from }, names, winner: w.ref.text, props: [] };
        (comb.entry[slot] as Dict)[prop] = w.val;
        comb.props.push(`${slot === "vars" ? "--" : ""}${prop}`);
        pool.set(key, found ?? { comb, set: S });
      }
    }
  }
}

/**
 * The combination entries a part's (or mixin's) entries need, and the pairs left to the reader. `more` are the entries of the mixins the part uses (printed first by 0.1). Candidates are the entries whose only
 * state is one lone `state` or a raw `aria` core places at its state (inside a `within` subject too), grouped by the condition around them; an `at` entry is closed together with the plain ones.
 */
export function combinationEntries(list: readonly Content[], book: AliasBook, more: readonly Content[] = []): { combos: Combination[]; uncovered: Uncovered[] } {
  const merged = mergeIdentical(list).list;
  const all = [...more, ...merged];
  const ents = all.map((c, i) => entOf(c, i, book));
  const pool = new Map<string, Written>();
  // the families: one condition around the state (the `at` left out): a plain run first, then each `at` closed together with the plain entries
  const fams = new Map<string, Ent[]>();
  for (const e of ents) if (e.ref) fams.set(`${e.fam}|${e.sig}`, [...(fams.get(`${e.fam}|${e.sig}`) ?? []), e]);
  for (const fam of fams.values()) {
    const ats = new Map<string, unknown>();
    for (const e of fam) if (e.c.cond["at"] !== undefined) ats.set(canon(e.c.cond["at"]), e.c.cond["at"]);
    const plain = fam.filter((e) => e.c.cond["at"] === undefined);
    closeFamily(plain, undefined, pool);
    for (const [k, a] of ats) closeFamily([...plain, ...fam.filter((e) => e.c.cond["at"] !== undefined && canon(e.c.cond["at"]) === k)], a, pool);
  }
  const combos = [...pool.values()].map((w) => w.comb);
  // the pairs this does not close: a `has` or `within` that differs, or two `at` entries; the one with more of them wins in 0.2, 0.1 sorted by slot
  const level = (e: Ent): number => (e.c.cond["has"] !== undefined ? 1 : 0) + (isObj(e.c.cond["within"]) ? 1 : 0) + (e.c.cond["at"] !== undefined ? 1 : 0);
  const base = (e: Ent): string => canon([e.c.pseudo ?? "", without(e.c.cond, "at", "has", "within", "state", "aria")]);
  const uncovered: Uncovered[] = [];
  const done = new Set(combos.map((c) => canon([c.entry.pseudo ?? "", c.entry.cond])));
  const seen = new Set<string>();
  for (let i = 0; i < ents.length; i++)
    for (let j = i + 1; j < ents.length; j++) {
      const a = ents[i]!;
      const b = ents[j]!;
      if (a.c.order === undefined || b.c.order === undefined || base(a) !== base(b) || level(a) === level(b)) continue;
      // pairs the closure covers: equal subject, one of them with an `at` and the other plain
      if (a.sig === b.sig && (a.c.cond["at"] === undefined || b.c.cond["at"] === undefined) && a.ref && b.ref) continue;
      const props = ["css", "vars"].flatMap((slot) => Object.keys((a.c as unknown as Record<string, Dict>)[slot]!).filter((p) => p in (b.c as unknown as Record<string, Dict>)[slot]! && canon((a.c as unknown as Record<string, Dict>)[slot]![p]) !== canon((b.c as unknown as Record<string, Dict>)[slot]![p])).map((p) => (slot === "vars" ? `--${p}` : p)));
      if (props.length === 0) continue;
      const hi = level(a) > level(b) ? a : b;
      const lo = hi === a ? b : a;
      const w1 = a.c.order! !== b.c.order! ? (a.c.order! > b.c.order! ? a : b) : b;
      if (w1 === hi) continue;
      const key = canon([a.c.from, b.c.from]);
      if (seen.has(key) || done.has(key)) continue;
      seen.add(key);
      const name = (e: Ent): string => `${e.c.pseudo !== undefined ? `${e.c.pseudo}: ` : ""}if ${canon(e.c.cond)}`;
      uncovered.push({ from: lo.c.from, text: `${name(a)} and ${name(b)} both set ${props.join(", ")} and can hold together: 0.1 sorted ${name(w1)} last, 0.2 sorts ${name(hi)} last`, props, winner: name(w1) });
    }
  return { combos, uncovered };
}
