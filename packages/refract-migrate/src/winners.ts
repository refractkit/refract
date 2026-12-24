// The changed winners of the migrated theme (step 223a, Q1235, Q1280): where 0.2's cascade picks another value than 0.1's did, for a state the element can be in. The bar is "convert or list": the
// combination entries of `passes/states.ts` convert what they can; this reads what is left and lists every pair that still differs, with both entries and both values, so nothing differs silently.
//
// 0.1 side: a model of 0.1's CSS adapter over the rules `components` read (a `WinnerPlan`: one rule per entry, before hoisting and merging). 0.1 printed one class per recipe and per variant, each variant's class holding the recipe's
// rules again; every class' base rules first (in the order of the recipes), then the state rules (a class at a time, in 0.1's state order, `core/states.ts` `sortKey`), then the `within` rules. The winner of a
// property is the highest specificity (`.class`, each state or `has`, a `within`'s ancestor and its state), then the latest rule. Shorthands and longhands are merged by core's own `mergeEntries`, fed in that order.
// 0.2 side: core's `entries` of the built model, merged by `mergeEntries` (what `resolve` does, without the inherited values), the entries split by declaration so the winner names its declaration.
// What each side holds (step 236c): an axis not given has its default (0.1 printed the default's class). A read of the component's own root at an axis value (`within root, axis`) holds by the configuration's axes on both sides (the root
// has the value the configuration gives, or its default), and the root ancestor of a part's context carries every axis of the configuration (an axis value 0.1 put on the part's own class is on the root's carrier in 0.2); a read of an axis
// the plan does not hold, or at a value it does not list, stays an atom of the set. A `within` of another part holds only when the ancestor is there (an atom of its presence). An ancestor's `has` is its own subject, `<part>§has`:
// 0.1's `within … has` rules are atoms on it and 0.2's has-only entries read it (core's context has no descendants of an ancestor and ignores `within.has`); a combined `within { state, has }` holds only when both the ancestor's state and
// the descendant's hold; a `has` that names a descendant part or an axis is not compared, and a check line per part counts it. 0.2's cascade is the layer, then the entry order: every condition prints inside `:where()`, so no entry has more
// specificity than another.
// An instance part (the parent's layer on a nested component's root) against the nested component's own base is read apart, in `instance-winners.ts` (step 241).
// What is compared: states, axes, `has` and `within`; entries under `at`, `mode`, `env`, `container` or `data` and pseudo-elements are not (0.1 printed them after these, outside the state order).
import { entries, mergeEntries, parts as modelParts } from "@theme-registry/refract/query";
import type { PartContext, PartEntry } from "@theme-registry/refract/query";
import { ARIA_ATTRIBUTE_STATE, STATE_ARIA } from "@theme-registry/refract/build";
import { canon } from "./passes/emit.js";
import { instanceWinners } from "./instance-winners.js";
import { formatPath, isObj } from "./path.js";
import type { Dict, ItemKind, PlanRule, WinnerPlan } from "./types.js";

/** A report item the comparison found (the CLI adds it as any other). */
export interface WinnerItem {
  kind: ItemKind;
  path: string;
  /** The 0.1 path the source line is taken from. */
  from?: (string | number)[];
  what: string;
  fix: string;
  entries: string[];
  /** Every state set (axis values and states) the item holds for, as the text names them. */
  sets?: string[];
  /** The longhands it is about. */
  longhands?: string[];
}

/** Evaluations of one part beyond which the state sets are cut (largest sets first), and the report says so. */
export const CAP = 100000;
/** The cuts, for a test that cannot afford the real ones. */
export interface Limits {
  cap?: number;
  axisFull?: number;
}
const SIZE = 3;
const SUPPORTED = new Set(["state", "aria", "has", "within", "axis"]);

// ---------------------------------------------------------------------------------------------- atoms
/** One thing that holds on the element, its `has` descendant, or an ancestor part: a state, an aria value, an ancestor's axis value. */
interface Atom {
  id: string;
  kind: "self" | "has" | "parent" | "parentAxis";
  /** The qualified ancestor part (parent, parentAxis). */
  part?: string;
  state?: string;
  aria?: [string, string];
  axis?: [string, string];
  /** What it is an attribute value of, so two values of it exclude each other. */
  attr?: string;
  value?: string;
  /** The ancestor part is there, whatever holds on it (a `within` read that names no state, aria or axis). */
  presence?: true;
  /** A read of the component's own root at an axis value: it holds by the configuration's axes, not by the set (every axis value is a configuration). */
  own?: true;
  text: string;
}
/** The suffix of the synthetic subject that stands for an ancestor's descendant (`within { part, has }`): the descendant is its own subject, held or not independently of the ancestor. */
const HAS = "§has";
const list = (v: unknown): unknown[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
/** The states and aria values a subject (a condition, a `has`, a `within`) names. */
function subjectAtoms(s: Dict, kind: "self" | "has" | "parent", part: string | undefined, attrOf: (state: string) => { attr: string; value: string } | undefined): Atom[] {
  const out: Atom[] = [];
  const pre = kind === "self" ? "s" : kind === "has" ? "h" : `p|${part}`;
  const short = (q: string): string => q.split(".").slice(1).join(".") || "root";
  // the ancestor's descendant (`<part>§has`) is named "root has disabled"
  const shown = (t: string): string => (kind === "self" ? t : kind === "has" ? `has ${t}` : part!.endsWith(HAS) ? `${short(part!.slice(0, -HAS.length))} has ${t}` : `${short(part!)}: ${t}`);
  for (const st of list(s["state"])) {
    if (typeof st !== "string") continue;
    const a = attrOf(st);
    out.push({ id: `${pre}|s|${st}`, kind, ...(part !== undefined && { part }), state: st, ...(a !== undefined && a), text: shown(st) });
  }
  for (const a of list(s["aria"])) {
    const pairs: [string, string][] = typeof a === "string" ? [[a, "true"]] : isObj(a) ? Object.entries(a).map(([k, v]) => [k, String(v)] as [string, string]) : [];
    for (const [n, v] of pairs) out.push({ id: `${pre}|a|${n}=${v}`, kind, ...(part !== undefined && { part }), aria: [n, v], attr: `a:${n}`, value: v, text: shown(`aria-${n}${v === "true" ? "" : `=${v}`}`) });
  }
  return out;
}
const qualify = (comp: string, p: string): string => (p.includes(".") ? p : `${comp}.${p}`);

/** A `has` inside a `within` that reads a state or aria of the descendant (a read of a named descendant part or of its axis is not compared). */
const withinHasKnown = (h: unknown): boolean => h === undefined || (isObj(h) && Object.keys(h).every((k) => k === "state" || k === "aria"));

/** The atoms a rule needs (undefined: a condition this does not compare). */
function atomsOf(comp: string, cond: Dict, attrOf: (state: string) => { attr: string; value: string } | undefined): { need: Atom[]; axis: [string, unknown][] } | undefined {
  if (Object.keys(cond).some((k) => !SUPPORTED.has(k))) return undefined;
  const need: Atom[] = [];
  const within = isObj(cond["within"]) ? cond["within"] : undefined;
  if (within !== undefined) {
    const unsupported = Object.keys(within).some((k) => !["part", "axis", "state", "aria", "has"].includes(k));
    if (unsupported || typeof within["part"] !== "string" || !withinHasKnown(within["has"])) return undefined;
    const q = qualify(comp, within["part"]);
    need.push(...subjectAtoms(within, "parent", q, attrOf));
    if (isObj(within["has"])) need.push(...subjectAtoms(within["has"], "parent", `${q}${HAS}`, attrOf));
    for (const [a, v] of Object.entries(isObj(within["axis"]) ? within["axis"] : {})) need.push({ id: `pa|${q}|${a}=${String(v)}`, kind: "parentAxis", part: q, axis: [a, String(v)], attr: `pa:${q}:${a}`, value: String(v), ...(q === `${comp}.root` && { own: true as const }), text: `${q.split(".").slice(1).join(".") || "root"}: ${a}=${String(v)}` });
    // a read that names nothing of the ancestor still needs the ancestor: of another part than the component's own root (that one is always there)
    if (need.length === 0 && q !== `${comp}.root`) need.push({ id: `pp|${q}`, kind: "parent", part: q, presence: true, text: `in ${q.split(".").slice(1).join(".") || "root"}` });
  } else need.push(...subjectAtoms(cond, "self", undefined, attrOf));
  if (isObj(cond["has"]) && within === undefined) need.push(...subjectAtoms(cond["has"], "has", undefined, attrOf));
  return { need, axis: Object.entries(isObj(cond["axis"]) ? cond["axis"] : {}) };
}

// ---------------------------------------------------------------------------------------------- the 0.1 rule model
interface Rule01 {
  rule: PlanRule;
  need: Atom[];
  axis: [string, unknown][];
  spec: number;
  group: number;
}
const countOf = (need: Atom[], kinds: Atom["kind"][]): number => need.filter((a) => kinds.includes(a.kind) && a.presence === undefined).length;
function ruleOf(plan: WinnerPlan, rule: PlanRule, attrOf: (state: string) => { attr: string; value: string } | undefined): Rule01 | undefined {
  const a = atomsOf(plan.component, rule.cond, attrOf);
  if (a === undefined) return undefined;
  // a read of the own root at an axis the plan does not hold, or at a value it does not list, cannot be read from the configuration's axes: it stays an atom of the set
  for (const x of a.need) if (x.own !== undefined && !(plan.axes[x.axis![0]]?.values ?? []).some((v) => String(v) === x.axis![1])) delete x.own;
  const within = isObj(rule.cond["within"]);
  const hasOwn = within ? false : isObj(rule.cond["has"]);
  // `.class` 10, each state 10, a `has` the specificity of its argument (10); a `within`: the ancestor's class, its states and axis values
  const spec = 10 + 10 * countOf(a.need, ["self"]) + (hasOwn ? 10 : 0) + (within ? 10 + 10 * countOf(a.need, ["parent"]) : 0);
  const stateless = a.need.length === 0;
  return { rule, need: a.need, axis: a.axis, spec, group: stateless ? 0 : within ? 2 : 1 };
}

// ---------------------------------------------------------------------------------------------- configurations
interface Config {
  /** Axis name → value (an on/off axis is `true` or absent). */
  axes: Record<string, string | true>;
  atoms: Atom[];
}
const exclusive = (a: Atom, b: Atom): boolean => a.id === b.id || (a.attr !== undefined && a.attr === b.attr && a.value !== b.value) || (a.kind === b.kind && a.kind === "self" && a.state !== undefined && a.state === b.state);
const POINTER = new Set(["hover", "active"]);
/** A pointer state beside disabled on one subject: 0.2 never paints the pointer state on a disabled part (the general line says so), so such a set is not compared. */
function pointerOnDisabled(atoms: readonly Atom[]): boolean {
  const by = new Map<string, Atom[]>();
  for (const a of atoms) if (a.kind !== "parentAxis") by.set(`${a.kind}|${a.part ?? ""}`, [...(by.get(`${a.kind}|${a.part ?? ""}`) ?? []), a]);
  for (const g of by.values()) if (g.some((a) => a.state === "disabled") && g.some((a) => a.state !== undefined && POINTER.has(a.state))) return true;
  return false;
}
/** The most state sets listed before the count is only given (a part with more atoms than this is cut, and the report says by how much). */
const ENUM_LIMIT = 200000;
/** Every set of up to `size` atoms that can hold together, smaller sets first; `truncated` when the listing stopped at the limit. */
function subsetsOf(universe: readonly Atom[], size: number): { sets: Atom[][]; truncated: boolean } {
  const out: Atom[][] = [[]];
  let truncated = false;
  const grow = (from: number, cur: Atom[]): void => {
    if (cur.length >= size || truncated) return;
    for (let i = from; i < universe.length; i++) {
      if (cur.some((x) => exclusive(x, universe[i]!))) continue;
      if (out.length >= ENUM_LIMIT) {
        truncated = true;
        return;
      }
      const next = [...cur, universe[i]!];
      out.push(next);
      grow(i + 1, next);
    }
  };
  grow(0, []);
  return { sets: out.filter((s) => !pointerOnDisabled(s)), truncated };
}
/** The union of the atoms of every two rules: the smallest set in which both hold, so a pair of rules of 2 atoms each (4) is compared. */
function unionsOf(rules: readonly Rule01[], have: ReadonlySet<string>): Atom[][] {
  const out = new Map<string, Atom[]>();
  const sets = rules.map((r) => r.need.filter((a) => a.own === undefined)).filter((n) => n.length > 0);
  for (let i = 0; i < sets.length; i++)
    for (let j = i + 1; j < sets.length; j++) {
      const u = new Map<string, Atom>();
      for (const a of [...sets[i]!, ...sets[j]!]) u.set(a.id, a);
      const list = [...u.values()];
      const key = list.map((a) => a.id).sort().join("\n");
      if (have.has(key) || out.has(key)) continue;
      if (list.some((x, k) => list.some((y, m) => k < m && exclusive(x, y))) || pointerOnDisabled(list)) continue;
      out.set(key, list);
    }
  return [...out.values()];
}
const setKey = (s: readonly Atom[]): string => s.map((a) => a.id).sort().join("\n");
/** Past this many axis configurations the full product is cut to the defaults and each other value alone. */
const AXIS_FULL = 64;
const AXIS_CAP = 200;
/** The axis values to try: all defaults, each other value alone, and (when few) every combination; `all` is the true number of combinations. */
function axisConfigs(plan: WinnerPlan, full = AXIS_FULL): { configs: Record<string, string | true>[]; all: number } {
  const names = Object.keys(plan.axes);
  const options = names.map((a) => {
    const d = plan.axes[a]!;
    const vals = d.values;
    return d.default === undefined ? [undefined, ...vals] : vals.map((v) => v);
  });
  const all = options.reduce((n, o) => n * o.length, 1);
  const make = (pick: (string | true | undefined)[]): Record<string, string | true> => Object.fromEntries(names.flatMap((a, i) => (pick[i] === undefined || pick[i] === plan.axes[a]!.default ? [] : [[a, pick[i]!]])));
  const base = names.map((a) => plan.axes[a]!.default ?? undefined);
  if (all <= full) {
    let acc: (string | true | undefined)[][] = [[]];
    options.forEach((o) => (acc = acc.flatMap((p) => o.map((v) => [...p, v]))));
    return { configs: acc.map(make), all };
  }
  const out = [make(base)];
  names.forEach((_a, i) => options[i]!.forEach((v) => v !== base[i] && out.push(make(base.map((b, j) => (j === i ? v : b))))));
  return { configs: out.slice(0, AXIS_CAP), all };
}

// ---------------------------------------------------------------------------------------------- raw lookups
function segments(path: string): (string | number)[] {
  const out: (string | number)[] = [];
  for (const m of path.matchAll(/([^.[\]]+)|\[(\d+)\]/g)) out.push(m[2] !== undefined ? Number(m[2]) : m[1]!);
  return out;
}
const normalize = (k: string): string => k.replace(/[-_]/g, "").toLowerCase();
/** The written value of a declaration of a 0.2 entry (by its source path), or undefined when it is not there (a mixin's declaration). */
function rawValue(raw: Dict, source: string, prop: string): { found: true; value: unknown } | undefined {
  let at: unknown = raw;
  for (const s of segments(source)) {
    if (at === null || typeof at !== "object") return undefined;
    at = (at as Record<string | number, unknown>)[s];
  }
  if (!isObj(at)) return undefined;
  const vars = prop.startsWith("--");
  const block = at[vars ? "vars" : "css"];
  if (!isObj(block)) return undefined;
  const key = vars
    ? Object.keys(block).find((k) => `--${k}` === prop || prop.endsWith(`.${k}`))
    : (Object.keys(block).find((k) => k === prop) ?? Object.keys(block).find((k) => normalize(k) === normalize(prop)));
  return key === undefined ? undefined : { found: true, value: block[key] };
}

// ---------------------------------------------------------------------------------------------- the comparison
const lit = (v: unknown): unknown => (typeof v === "string" ? { kind: "literal", value: { kind: "string", value: v } } : { kind: "ref", path: "" });
const fake = (source: string, property: string, value: unknown): PartEntry => ({ when: {}, style: {}, declarations: [{ property, value: lit(value) }], band: "base", order: 0, tier: 0, source }) as unknown as PartEntry;
const OUT_OF_SCOPE = ["at", "mode", "env", "container", "data", "pseudo"];

/**
 * A 0.2 entry that reads `within { part, has }`, as the comparison evaluates it. Core's context lists no descendants of an ancestor and its `holdsIn` ignores `within.has`, so the entry would hold in every context.
 * The ancestor's descendant is its own subject `<part>§has` (the 0.1 rules of the same read are atoms on it): a read of only the descendant becomes `within { part: <part>§has, ... }`; a read of both holds only when the
 * ancestor holds its state and the descendant its (`both` is the descendant's read, tried in each context). A `has` this cannot read (a descendant part, an axis) is `undecided`: the entry is left out and counted.
 */
export function readWithinHas<T extends { when: unknown }>(e: T): { entry: T; both?: T; undecided?: true } {
  const w = (e.when as { within?: Record<string, unknown> }).within;
  const has = w?.["has"];
  if (w === undefined || has === undefined) return { entry: e };
  if (!withinHasKnown(has)) return { entry: e, undecided: true };
  const { has: _h, ...rest } = w;
  void _h;
  const h = has as Dict;
  const descendant = { part: `${String(w["part"])}${HAS}`, ...(h["state"] !== undefined && { state: h["state"] }), ...(h["aria"] !== undefined && { aria: h["aria"] }) };
  const make = (within: object): T => ({ ...e, when: { ...(e.when as object), within } });
  const own = w["state"] !== undefined || w["aria"] !== undefined || w["axis"] !== undefined;
  return own ? { entry: make(rest), both: make(descendant) } : { entry: make(descendant) };
}

/** What an alias is an attribute value of (its first member): two values of one attribute never hold together. */
function aliasAttrs(raw: Dict): (state: string) => { attr: string; value: string } | undefined {
  const states = isObj(raw["states"]) ? raw["states"] : {};
  return (name) => {
    const s = states[name];
    const members = isObj(s) && Array.isArray(s["members"]) ? s["members"] : Array.isArray(s) ? s : [];
    const m = members.find((x) => isObj(x) && (x["aria"] !== undefined || x["data"] !== undefined));
    if (!isObj(m)) return undefined;
    const x = m["aria"] ?? m["data"];
    const kind = m["aria"] !== undefined ? "a" : "d";
    if (typeof x === "string") return { attr: `${kind}:${x}`, value: "true" };
    if (isObj(x)) {
      const [k, v] = Object.entries(x)[0] ?? [];
      return k === undefined ? undefined : { attr: `${kind}:${k}`, value: String(v) };
    }
    return undefined;
  };
}

const condText = (cond: Dict): string => {
  const bits: string[] = [];
  for (const [a, v] of Object.entries(isObj(cond["axis"]) ? cond["axis"] : {})) bits.push(v === true || v === "true" ? a : `${a}=${String(v)}`);
  const sub = (s: Dict): string[] => [
    ...list(s["state"]).map(String),
    ...list(s["aria"]).flatMap((a) => (typeof a === "string" ? [`aria-${a}`] : isObj(a) ? Object.entries(a).map(([k, v]) => `aria-${k}=${String(v)}`) : [])),
  ];
  if (isObj(cond["within"])) {
    const w = cond["within"];
    const inner = [...sub(w), ...(isObj(w["has"]) ? [`has ${sub(w["has"]).join(" + ")}`] : [])];
    bits.push(`within ${String(w["part"])}${inner.length > 0 ? `: ${inner.join(" + ")}` : ""}`);
  }
  else if (sub(cond).length > 0) bits.push(sub(cond).join(" + "));
  if (isObj(cond["has"])) bits.push(`has ${sub(cond["has"]).join(" + ")}`);
  return bits.length === 0 ? "the base" : bits.join(", ");
};
/** Whether a longhand is (a longhand of) a property as written (`borderTopColor` of `borderColor`, `backgroundColor` of `background`). */
export const likeProp = (longhand: string, prop: string): boolean => {
  const [l, p] = [normalize(longhand), normalize(prop)];
  if (l === p) return true;
  const m = /(color|width|style)$/.exec(p);
  const head = m === null ? p : p.slice(0, -m[1]!.length);
  return l.startsWith(head) && (m === null || l.endsWith(m[1]!));
};
export const showValue = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));
const partName = (plan: WinnerPlan, p: string): string => (p === "root" ? plan.component : `${plan.component}.${p}`);
const partPath = (plan: WinnerPlan, p: string): string => (plan.single ? `components.${plan.component}` : `components.${plan.component}.parts.${p}`);

/** The context core resolves a configuration in. */
function contextOf(plan: WinnerPlan, c: Config, onRoot = false): PartContext {
  const states: string[] = [];
  const aria: Record<string, string> = {};
  const hasStates: string[] = [];
  const hasAria: Record<string, string> = {};
  const anc = new Map<string, { part: string; states: string[]; aria: Record<string, string>; axes: Record<string, string> }>();
  const ancestor = (p: string): { part: string; states: string[]; aria: Record<string, string>; axes: Record<string, string> } => {
    let x = anc.get(p);
    if (x === undefined) anc.set(p, (x = { part: p, states: [], aria: {}, axes: {} }));
    return x;
  };
  // a state and the aria value core reads as the same state hold together: both facts are set, so an entry written either way matches
  const setState = (list: string[], map: Record<string, string>, a: Atom): void => {
    const put = (state: string | undefined, name?: string, value?: string): void => {
      if (state !== undefined && !list.includes(state)) list.push(state);
      if (name !== undefined) map[name] = value!;
    };
    if (a.state !== undefined) {
      const form = Object.entries(STATE_ARIA).find(([, st]) => st === a.state)?.[0];
      const [n, v] = form === undefined ? [undefined, undefined] : form.split("=");
      put(a.state, n, v);
      const attr = Object.entries(ARIA_ATTRIBUTE_STATE).find(([, st]) => st === a.state)?.[0];
      if (attr !== undefined) put(undefined, attr, "true");
    } else {
      const [n, v] = a.aria!;
      const st = STATE_ARIA[`${n}=${v}`] ?? (v !== "false" ? ARIA_ATTRIBUTE_STATE[n] : undefined);
      put(st, n, v);
    }
  };
  for (const a of c.atoms) {
    if (a.kind === "self") setState(states, aria, a);
    else if (a.kind === "has") setState(hasStates, hasAria, a);
    else if (a.kind === "parent") {
      const anc1 = ancestor(a.part!);
      if (a.presence === undefined) setState(anc1.states, anc1.aria, a);
    }
    else ancestor(a.part!).axes[a.axis![0]] = a.axis![1];
  }
  // the component's axis values are on its root (the carrier): a part's entry that reads them (an axis value 0.1 put on the part's own class, or a read of the own root at an axis) reads `within root, axis`
  if (onRoot) for (const [a, v] of Object.entries(c.axes)) ancestor(`${plan.component}.root`).axes[a] ??= String(v);
  return {
    axes: c.axes,
    states,
    aria,
    ...(anc.size > 0 && { ancestors: [...anc.values()] }),
    ...(hasStates.length + Object.keys(hasAria).length > 0 && { has: [{ part: `${plan.component}.root`, states: hasStates, aria: hasAria }] }),
  } as PartContext;
}

interface Found {
  /** The 0.1 winner: its rule, the declared property and value. */
  r1?: { rule: PlanRule; prop: string; value: unknown };
  /** The 0.2 winner: its entry, the declared property and value. */
  r2?: { source: string; prop: string; value: unknown };
  longhands: Set<string>;
  bySpec: boolean;
  config: string;
  sets: number;
  setsOf: Set<string>;
}

interface Walked {
  compared: number;
  total: number;
  out: Record<string, number>;
  setsFull: number;
  setsUsed: number;
  pairsOnly: boolean;
  axesAll: number;
  axesUsed: number;
  twoClass: number;
  hasSkipped: { rules: number; entries: number };
  truncated: boolean;
}
/** Evaluates one part over its configurations; `each` gets both winner maps. */
function walkPart(plan: WinnerPlan, part: string, raw: Dict, model: unknown, each: (c: Config, w1: Map<string, { source: string }>, w2: Map<string, { source: string }>, rules: Rule01[], sorted: Rule01[]) => void, lim: Limits = {}): Walked | undefined {
  const cap = lim.cap ?? CAP;
  const attrOf = aliasAttrs(raw);
  const q = partName(plan, part);
  let all: PartEntry[];
  try {
    all = entries(model as never, q);
  } catch {
    return undefined;
  }
  const rules = plan.rules.filter((r) => r.part === part).flatMap((r) => ruleOf(plan, r, attrOf) ?? []);
  // the rules that read a descendant of an ancestor this does not read (a part, an axis of it), and the entries of 0.2 that do: not compared, and counted
  const hasSkipped = { rules: plan.rules.filter((r) => r.part === part && isObj(r.cond["within"]) && (r.cond["within"] as Dict)["has"] !== undefined && ruleOf(plan, r, attrOf) === undefined).length, entries: 0 };
  const e2 = all.filter((e) => !Object.entries(e.when as Record<string, unknown>).some(([k, v]) => OUT_OF_SCOPE.includes(k) && v !== undefined && !(Array.isArray(v) && v.length === 0)));
  // the atoms the part reads, and what the entries written for 0.2 read
  const universe = new Map<string, Atom>();
  for (const r of rules) for (const a of r.need) if (a.own === undefined) universe.set(a.id, a);
  const { configs: axes, all: axesAll } = axisConfigs(plan, lim.axisFull);
  const atoms = [...universe.values()];
  const triples = subsetsOf(atoms, SIZE);
  const seen = new Set(triples.sets.map(setKey));
  const unions = unionsOf(rules, seen);
  const full = [...triples.sets, ...unions].sort((a, b) => a.length - b.length);
  // the true number of evaluations, before any cut
  const total = full.length * axesAll;
  let sets = full;
  let pairsOnly = false;
  if (full.length * axes.length > cap) {
    const pairs = subsetsOf(atoms, 2).sets;
    const ps = new Set(pairs.map(setKey));
    sets = [...pairs, ...unions.filter((u) => u.length <= 2 && !ps.has(setKey(u))), ...unions.filter((u) => u.length > 2)].sort((a, b) => a.length - b.length);
    pairsOnly = true;
  }
  let n = 0;
  let twoClass = 0;
  const one = (e: PartEntry): PartEntry[] => e.declarations.filter((d) => "value" in d).map((d) => ({ ...e, declarations: [d], source: `${e.source}#${d.property}` }) as PartEntry);
  const read = e2.map((e) => ({ e, r: readWithinHas(e) }));
  hasSkipped.entries = read.filter((x) => x.r.undecided === true).length;
  const split = read.filter((x) => x.r.undecided !== true).flatMap((x) => one(x.r.entry).map((entry, i) => ({ entry, ...(x.r.both !== undefined && { both: one(x.r.both)[i]! }) })));
  outer: for (const set of sets)
    for (const ax of axes) {
      if (n >= cap) break outer;
      n++;
      const config: Config = { axes: ax, atoms: set };
      const ids = new Set(set.map((a) => a.id));
      // the value an axis has on the part: the one given, else its default (0.1 printed the default's class when none was given), else off
      const at = (a: string): string | true => ax[a] ?? plan.axes[a]?.default ?? "false";
      // an atom holds when it is in the set; a read of the component's own root at an axis value holds by the configuration's axes (the root has the value the configuration gives, or its default)
      const holdsAtom = (a: Atom): boolean => (a.own !== undefined ? String(at(a.axis![0])) === a.axis![1] : ids.has(a.id));
      // 0.1: which rules hold, which class each is in, in 0.1's order
      const rank = new Map<number, number>();
      let bad = false;
      for (const r of rules) {
        if (!r.axis.every(([a, v]) => String(at(a)) === String(v)) || !r.need.every(holdsAtom)) continue;
        const v = plan.variants[r.rule.recipe];
        if (v !== undefined && !rank.has(r.rule.recipe)) {
          const picked = Object.entries(v).flatMap(([axis, vals]) => (at(axis) !== "false" && String(at(axis)) in vals ? [vals[String(at(axis))]!] : []));
          if (picked.length > 1) bad = true;
          rank.set(r.rule.recipe, picked.length === 1 ? picked[0]! : -1);
        }
      }
      if (bad) {
        twoClass++;
        n--;
        continue;
      }
      const holding = rules.filter((r) => r.axis.every(([a, v]) => String(at(a)) === String(v)) && r.need.every(holdsAtom));
      const key = (r: Rule01): number[] => {
        const c = r.rule.cond;
        const sub = isObj(c["within"]) ? c["within"] : c;
        const hasState = list(sub["state"]).length + list(sub["aria"]).length > 0;
        const stateless = r.need.length === 0;
        return [r.spec, r.group, r.rule.recipe * 1000 + (rank.get(r.rule.recipe) ?? -1) + 1, stateless ? -1 : (r.rule.order ?? 0), hasState ? 0 : 1, r.rule.order2 ?? -1, r.rule.idx];
      };
      const sorted = holding.map((r) => ({ r, k: key(r) })).sort((a, b) => {
        for (let i = 0; i < a.k.length; i++) if (a.k[i] !== b.k[i]) return a.k[i]! - b.k[i]!;
        return 0;
      });
      // a variant's class repeats the recipe's rules, merged by selector: a key the variant sets that the recipe's rule of the same selector has is replaced where it stands (a later longhand still wins over it)
      const decls = new Map<Rule01, [string, unknown, number][]>();
      for (const { r } of sorted) decls.set(r, [...Object.entries(r.rule.css), ...Object.entries(r.rule.vars).map(([k, v]) => [`--${k}`, v] as [string, unknown])].map(([p, v]) => [p, v, r.rule.idx] as [string, unknown, number]));
      const sigOf = (r: Rule01): string => JSON.stringify([r.rule.recipe, { ...r.rule.cond, axis: undefined }]);
      for (const { r } of sorted) {
        if (r.rule.cond["axis"] === undefined || (rank.get(r.rule.recipe) ?? -1) < 0) continue;
        const mine = decls.get(r)!;
        const base = sorted.find(({ r: b }) => b.rule.cond["axis"] === undefined && b.rule.recipe === r.rule.recipe && sigOf(b) === sigOf(r));
        if (base === undefined) continue;
        const into = decls.get(base.r)!;
        decls.set(r, mine.filter(([p, v]) => {
          const at = into.findIndex(([q]) => q === p);
          if (at < 0) return true;
          into[at] = [p, v, r.rule.idx];
          return false;
        }));
      }
      const list1 = sorted.flatMap(({ r }) => decls.get(r)!.map(([p, v, idx]) => fake(`${idx}|${p}`, p, v)));
      const ctx = contextOf(plan, config, part !== "root");
      let w1: Map<string, { source: string }>;
      let w2: Map<string, { source: string }>;
      try {
        w1 = mergeEntries(model as never, q, list1, {});
        // an entry that reads both an ancestor's state and its descendant's holds when the descendant's read holds too
        const live = split.filter((x) => x.both === undefined || mergeEntries(model as never, q, [x.both], ctx).size > 0).map((x) => x.entry);
        w2 = mergeEntries(model as never, q, live, ctx);
      } catch {
        continue;
      }
      // 0.2 names a component's variable `--components.<name>.<var>`, where 0.1 wrote `--<var>`: one property for both
      for (const k of [...w1.keys()])
        if (k.startsWith("--") && !w2.has(k)) {
          const k2 = [...w2.keys()].find((x) => x.startsWith("--") && x.endsWith(`.${k.slice(2)}`));
          if (k2 !== undefined) {
            w1.set(k2, w1.get(k)!);
            w1.delete(k);
          }
        }
      each(config, w1, w2, holding, sorted.map(({ r }) => r));
    }
  const out: Record<string, number> = {};
  for (const e of all) for (const [k, v] of Object.entries(e.when as Record<string, unknown>)) if (OUT_OF_SCOPE.includes(k) && v !== undefined && !(Array.isArray(v) && v.length === 0)) out[k === "pseudo" ? "::pseudo-element" : k] = (out[k === "pseudo" ? "::pseudo-element" : k] ?? 0) + 1;
  return { compared: n, total, out, setsFull: full.length, setsUsed: sets.length, pairsOnly, axesAll, axesUsed: axes.length, twoClass, hasSkipped, truncated: triples.truncated };
}

const configText = (c: Config, plan: WinnerPlan): string => {
  const bits = [...Object.entries(c.axes).map(([a, v]) => (v === true ? a : `${a}=${v}`)), ...c.atoms.map((a) => a.text)];
  void plan;
  return bits.length === 0 ? "nothing holds" : bits.join(" + ");
};

/** The mixins a part `use`s that have states or conditions of their own, with those (the model has no entry of them to compare: 0.1 printed them in the mixin's own class). */
function mixinStates(raw: Dict, comp: string, part: string): string[] {
  const c = isObj(raw["components"]) ? (raw["components"] as Dict)[comp] : undefined;
  if (!isObj(c)) return [];
  const node = isObj(c["parts"]) && isObj((c["parts"] as Dict)[part]) ? ((c["parts"] as Dict)[part] as Dict) : part === "root" ? c : undefined;
  if (node === undefined) return [];
  const used = new Set<string>();
  const walk = (v: unknown, top: boolean): void => {
    if (Array.isArray(v)) v.forEach((x) => walk(x, false));
    else if (isObj(v))
      for (const [k, x] of Object.entries(v)) {
        if (top && k === "parts") continue;
        if (k === "use") list(x).forEach((u) => typeof u === "string" && used.add(u));
        else walk(x, false);
      }
  };
  walk(node, true);
  const out: string[] = [];
  for (const u of used) {
    let at: unknown = raw;
    for (const seg of u.split(".")) at = isObj(at) ? at[seg] : undefined;
    if (!isObj(at)) continue;
    const names = [...(isObj(at["states"]) ? Object.keys(at["states"]) : []), ...(Array.isArray(at["when"]) ? at["when"].flatMap((w) => (isObj(w) && isObj(w["if"]) ? [condText(w["if"])] : [])) : [])];
    if (names.length > 0) out.push(`${u}: ${names.join("; ")}`);
  }
  return out;
}

/** Every changed winner of the migrated theme, as report items (`raw` is the written theme, `model` the core model of its build). */
/** `skip` holds `<component>.<part>|<property>` for each pair of entries that tie (the overlap item says so); only that part skips that property. */
export function compareWinners(plans: readonly WinnerPlan[], raw: Dict, model: unknown, skip: ReadonlySet<string> = new Set(), lim: Limits = {}): WinnerItem[] {
  const items: WinnerItem[] = [];
  if (model === undefined || model === null) return items;
  let known: Set<string>;
  try {
    known = new Set(modelParts(model as never));
  } catch {
    return items;
  }
  for (const plan of plans) {
    if (plan.skipped !== undefined) {
      items.push({ kind: "check", path: `components.${plan.component}`, from: ["components", "recipes", plan.component], what: `the winners of ${plan.component} were not compared with 0.1's: ${plan.skipped}`, fix: "check the states of the merged component by hand, or migrate the parent and the child together", entries: [] });
      continue;
    }
    for (const part of plan.parts) {
      const q = partName(plan, part);
      if (!known.has(q) && !known.has(`${q}.root`)) continue;
      const found = new Map<string, Found>();
      const mixinLonghands = new Set<string>();
      const unset = new Map<string, string>();
      const walked = walkPart(plan, part, raw, model, (config, w1, w2, _holding, sorted) => {
        for (const l of new Set([...w1.keys(), ...w2.keys()])) {
          if ([...skip].some((k) => k.startsWith(`${plan.component}.${part}|`) && likeProp(l, k.slice(k.indexOf("|") + 1)))) continue;
          const a = w1.get(l);
          const b = w2.get(l);
          let r1: Found["r1"];
          if (a !== undefined) {
            const [idx, ...rest] = a.source.split("|");
            const rule = plan.rules.find((x) => x.idx === Number(idx))!;
            const prop = rest.join("|");
            const block = prop.startsWith("--") ? rule.vars[prop.slice(2)] : rule.css[prop];
            r1 = { rule, prop, value: block };
          }
          let r2: Found["r2"];
          let unlocatable = false;
          if (b !== undefined) {
            const hash = b.source.lastIndexOf("#");
            const source = b.source.slice(0, hash);
            const prop = b.source.slice(hash + 1);
            const v = rawValue(raw, source, prop);
            if (v === undefined) unlocatable = true;
            else r2 = { source, prop, value: v.value };
          }
          if (unlocatable) {
            mixinLonghands.add(l);
            continue;
          }
          if (r1 !== undefined && r2 !== undefined && canon(r1.value) === canon(r2.value)) continue;
          if (r1 === undefined && r2 === undefined) continue;
          if (r1 === undefined) {
            unset.set(l, `${l} is ${showValue(r2!.value)} from ${r2!.source}, when ${configText(config, plan)}`);
            continue;
          }
          // 0.1 won on specificity when a rule written after the winner's, setting the same property, has less of it
          const pos = sorted.findIndex((x) => x.rule.idx === r1!.rule.idx);
          const bySpec = sorted.some((x) => x.rule.idx > r1!.rule.idx && x.spec < sorted[pos]!.spec && [...Object.keys(x.rule.css), ...Object.keys(x.rule.vars).map((k) => `--${k}`)].some((q) => likeProp(l, q) || likeProp(q, l)));
          const id = `${r1.rule.idx}|${r1.prop}|${r2?.source ?? ""}|${r2?.prop ?? ""}|${bySpec}`;
          const f = found.get(id) ?? { r1, bySpec, ...(r2 !== undefined && { r2 }), longhands: new Set<string>(), config: configText(config, plan), sets: 0, setsOf: new Set<string>() };
          f.longhands.add(l);
          const text = configText(config, plan);
          if (!f.setsOf.has(text)) {
            f.setsOf.add(text);
            f.sets++;
          }
          found.set(id, f);
        }
      }, lim);
      if (walked !== undefined) {
        const kinds = Object.entries(walked.out).map(([k, n]) => `${n} ${k}`);
        const total = Object.values(walked.out).reduce((a, b) => a + b, 0);
        const mix = mixinStates(raw, plan.component, part);
        const bits = [
          ...(total > 0 ? [`${total} entr${total === 1 ? "y" : "ies"} not compared (${kinds.join(", ")})`] : []),
          ...(mix.length > 0 ? [`the conditioned entries of ${mix.length === 1 ? "a mixin" : "mixins"} it uses are not compared (${mix.join(" | ")}): 0.1 printed them in the mixin's own class`] : []),
          ...(walked.twoClass > 0 ? [`${walked.twoClass} configuration${walked.twoClass === 1 ? "" : "s"} where two variant classes of one recipe both apply are not compared`] : []),
          ...(mixinLonghands.size > 0 ? [`${mixinLonghands.size} longhand${mixinLonghands.size === 1 ? "" : "s"} won by a mixin's declaration (${[...mixinLonghands].join(", ")})`] : []),
          ...(unset.size > 0 ? [`${unset.size} longhand${unset.size === 1 ? "" : "s"} 0.1 left unset that 0.2 sets (${[...unset.values()].slice(0, 6).join("; ")}${unset.size > 6 ? `; and ${unset.size - 6} more` : ""})`] : []),
        ];
        const hs = walked.hasSkipped;
        if (hs.rules + hs.entries > 0)
          items.push({ kind: "check", path: partPath(plan, part), from: ["components", "recipes", plan.component], what: `${q}: ${hs.rules} rule${hs.rules === 1 ? "" : "s"} of 0.1 and ${hs.entries} entr${hs.entries === 1 ? "y" : "ies"} of 0.2 that read a descendant part or an axis of an ancestor (within, has) are not compared; the winners of this part are compared without them`, fix: "check these by hand: which one wins where the ancestor has such a descendant", entries: [] });
        if (bits.length > 0) items.push({ kind: "check", path: partPath(plan, part), from: ["components", "recipes", plan.component], what: `${q}: ${bits.join("; ")}: 0.1's order of these is not compared`, fix: "check these by hand: which one wins where they hold with a state", entries: [] });
        const cuts: string[] = [];
        if (walked.truncated) cuts.push(`the sets of up to 3 atoms were listed only up to ${ENUM_LIMIT}`);
        if (walked.pairsOnly) cuts.push(`only sets of up to 2 atoms (and the union of every two rules) were compared, not the sets of 3: ${walked.setsUsed} of ${walked.setsFull} state sets`);
        if (walked.axesUsed < walked.axesAll) cuts.push(`${walked.axesUsed} of ${walked.axesAll} axis combinations were compared (the defaults, and each other value alone)`);
        if (walked.compared + walked.twoClass < walked.setsUsed * walked.axesUsed) cuts.push(`the first ${walked.compared} of ${walked.setsUsed * walked.axesUsed} evaluations were run (the cap is ${lim.cap ?? CAP}; the largest sets are left out)`);
        if (cuts.length > 0)
          items.push({ kind: "check", path: partPath(plan, part), from: ["components", "recipes", plan.component], what: `${q}: ${walked.compared} of ${walked.total} evaluations (state sets x axis combinations) were compared with 0.1's cascade: ${cuts.join("; ")}; the rest are not checked`, fix: "split the part's states, or check the larger combinations by hand", entries: [] });
      }
      for (const f of found.values()) {
        const r1 = f.r1!;
        const props = [...f.longhands].join(", ");
        const t1 = `${condText(r1.rule.cond)} (${formatPath(r1.rule.from.map(String))})`;
        const v1 = showValue(r1.value);
        const t2 = f.r2 === undefined ? "no entry" : `${f.r2.source}`;
        const v2 = f.r2 === undefined ? "nothing" : showValue(f.r2.value);
        const rest = [...f.setsOf].slice(1);
        const more = f.sets > 1 ? ` (also when ${rest.slice(0, 3).join("; ")}${rest.length > 3 ? `; and ${rest.length - 3} more state set${rest.length > 4 ? "s" : ""}` : ""})` : "";
        items.push({
          kind: "changed-winner",
          path: partPath(plan, part),
          from: r1.rule.from,
          what: `${props} when ${f.config}${more}: 0.1 showed ${v1}, from ${t1}, ${f.bySpec ? "which won on specificity there" : "which sorted last there"}; ${f.r2 === undefined ? "0.2 sets nothing: no entry sets it there" : `0.2 shows ${v2}, from ${t2}, which its order puts last`}`,
          fix: `add a combination entry for ${f.config} setting ${props} as ${v1} to keep 0.1's look, or keep 0.2's`,
          sets: [...f.setsOf],
          longhands: [...f.longhands],
          entries: [`0.1 wins: ${t1}: ${r1.prop}: ${v1}`, `0.2 wins: ${t2}${f.r2 === undefined ? "" : `: ${f.r2.prop}: ${v2}`}`],
        });
      }
    }
  }
  items.push(...instanceWinners(plans, raw));
  return items;
}

/**
 * What 0.1 and 0.2 show for one property in the first state set where every given 0.2 entry (by its source path) holds, and `need` (the caller's own test of the set) holds: 0.1's winning declaration, and the
 * value 0.2's winner has. For the `overlap` item (the value 0.1 kept) and the disabled-paint line (whether 0.1 showed the same).
 */
export function firstWhere(plans: readonly WinnerPlan[], raw: Dict, model: unknown, sources: readonly string[], property: string, need: (c: Config) => boolean = () => true): { rule: PlanRule; prop: string; v1: unknown; v2: unknown; config: string } | undefined {
  for (const plan of plans) {
    if (plan.skipped !== undefined || !sources.every((a) => a.startsWith(`components.${plan.component}`))) continue;
    for (const part of plan.parts) {
      let hit: { rule: PlanRule; prop: string; v1: unknown; v2: unknown; config: string } | undefined;
      const q = partName(plan, part);
      walkPart(plan, part, raw, model, (config, w1, w2) => {
        if (hit !== undefined || !need(config)) return;
        const w = [...w1].find(([l]) => likeProp(l, property));
        if (w === undefined) return;
        const ctx = contextOf(plan, config);
        const holds = (source: string): boolean => {
          try {
            const mine = entries(model as never, q).filter((e) => e.source === source);
            return mine.length > 0 && [...mergeEntries(model as never, q, mine, ctx)].length > 0;
          } catch {
            return false;
          }
        };
        if (!sources.every(holds)) return;
        const [idx, ...rest] = w[1].source.split("|");
        const rule = plan.rules.find((x) => x.idx === Number(idx))!;
        const prop = rest.join("|");
        const b = [...w2].find(([l]) => likeProp(l, property))?.[1];
        const v2 = b === undefined ? undefined : (() => { const h = b.source.lastIndexOf("#"); return rawValue(raw, b.source.slice(0, h), b.source.slice(h + 1))?.value; })();
        hit = { rule, prop, v1: prop.startsWith("--") ? rule.vars[prop.slice(2)] : rule.css[prop], v2, config: configText(config, plan) };
      });
      if (hit !== undefined) return hit;
    }
  }
  return undefined;
}
export { rawValue };

/** Sets a declaration of one 0.2 entry (by source path) to the value of another's: the copy of the theme core can build while two entries tie (core builds no model on an error, so the comparison reads this one; the tie itself is listed as an `overlap` item). */
export function equalise(raw: Dict, later: string, first: string, prop: string): boolean {
  const a = rawValue(raw, first, prop);
  const target = (path: string): Dict | undefined => {
    let at: unknown = raw;
    for (const s of segments(path)) at = at !== null && typeof at === "object" ? (at as Record<string | number, unknown>)[s] : undefined;
    return isObj(at) && isObj(at["css"]) ? at["css"] : undefined;
  };
  const css = target(later);
  if (a === undefined || css === undefined) return false;
  const key = Object.keys(css).find((k) => k === prop) ?? Object.keys(css).find((k) => normalize(k) === normalize(prop));
  if (key === undefined) return false;
  css[key] = JSON.parse(JSON.stringify(a.value));
  return true;
}
export type { Config };

/** The states the written components read (a `states` key, an `if` condition's state), for the general lines. */
export function usedStates(raw: Dict): Set<string> {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (isObj(v)) {
      for (const [k, x] of Object.entries(v)) {
        if (k === "states" && isObj(x)) Object.keys(x).forEach((n) => out.add(n));
        if (k === "if" && isObj(x)) {
          for (const sub of [x, isObj(x["within"]) ? x["within"] : {}, isObj(x["has"]) ? x["has"] : {}] as Dict[]) for (const st of list(sub["state"])) if (typeof st === "string") out.add(st);
        }
        walk(x);
      }
    }
  };
  walk(raw["components"]);
  return out;
}

/** The three lines about what 0.2 prints for a state that 0.1 printed another way, once each, for the states the theme reads (Q1282). */
export function generalLines(raw: Dict): WinnerItem[] {
  const used = usedStates(raw);
  const out: WinnerItem[] = [];
  const pointer = ["hover", "active"].filter((s) => used.has(s));
  if (pointer.length > 0)
    out.push({
      kind: "changed-winner",
      path: "components",
      from: ["components", "recipes"],
      what: `${pointer.join(" and ")} no longer paint${pointer.length === 1 ? "s" : ""} a disabled part: 0.2 prints it as :${pointer[0]}:not(:disabled, [disabled], [aria-disabled="true"]), where 0.1 printed it on a disabled element too (a within read of ${pointer[0]} is the same)`,
      fix: "keep 0.2's rule; a disabled control that should still show it needs no entry, its disabled look wins",
      entries: [],
    });
  const twins = ["disabled", "checked"].filter((s) => used.has(s));
  if (twins.length > 0)
    out.push({
      kind: "check",
      path: "components",
      from: ["components", "recipes"],
      what: `${twins.map((s) => `${s} also matches [aria-${s}="true"]`).join(", and ")} in 0.2 (0.1: ${twins.map((s) => (s === "disabled" ? ":disabled and [disabled]" : ":checked")).join(", ")} only)`,
      fix: "nothing to do unless an element carries the aria attribute without the state; then its look changes",
      entries: [],
    });
  if (used.has("hover"))
    out.push({
      kind: "check",
      path: "components",
      from: ["components", "recipes"],
      what: "hover is printed inside @media (hover: hover) in 0.2: a touch device that cannot hover never shows it (0.1 printed it plain, so a tap left it on)",
      fix: "keep 0.2's rule, or set the look on active as well if a tap should show it",
      entries: [],
    });
  return out;
}
