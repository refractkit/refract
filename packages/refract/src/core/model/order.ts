// The order pass (ADR 0004 d7; plan M1.T5.S3; spec docs/steps/139-m1-t5-s0-components-spec.md §4.2; step 142a): each part's placed composed
// list is sorted by the key tuple (layer and band, position, kind, count, relation), entries with equal tuples form a tier, and inside a
// tier three refinements order some pairs (narrower last, the later axis, container order); the rest sorts by identity. The sort is a
// topological one over the refinements with the smallest identity first, so the order never depends on how the theme was written.
// The result becomes `Rule`s: a part's own entries (with `use` as data), ordered by their identity's place in the composed list, and each
// mixin's own entries ordered among themselves (S0 §2, P6). The overlap error on tied pairs is step 142b's.
import { PSEUDOS } from "../grammar/component.js";
import { CODES } from "../messages/codes.js";
import type { Code } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import type { ComposedPart, Entry } from "./components.js";
import { canonicalize, conditionKey, conditionText } from "./condition.js";
import { cutCondition } from "./components.js";
import { canBothMatch, findOverlaps } from "./overlap.js";
import { holds, placeOf, placeParts, POINTER, pseudoContent, textOptions } from "./places.js";
import type { Placed, PlacedPart } from "./places.js";
import { BANDS } from "./types.js";
import { widthPx } from "../grammar/width.js";
import type { Condition, Context, Declaration, Range, ReadForm, Rule, Subject, Within } from "./types.js";

type Dict = Record<string, unknown>;
const msg = (code: Code, path: string, problem: string, fix: string): Message => ({ code, level: CODES[code].level, path, problem, fix });

/** The key tuple of S0 §4.2: layer (env after band 4), band, position, kind, count, relation. Lower sorts first. */
export function keyTuple(e: Pick<Placed, "condition" | "place">): readonly number[] {
  const c = e.condition;
  const env = c.env ?? [];
  const kind = c.has || c.within ? 4 : c.axis || c.mode ? 3 : c.container ? 2 : c.at || env.some((x) => typeof x !== "string" || x === "print") ? 1 : 0;
  const relation = c.within ? (c.within.has ? 3 : 2) : c.has ? 1 : 0;
  return [e.place.layer, e.place.band, e.place.position, kind, countOf(c), relation];
}
/** S0 §4.2 key 4: each state of `all` and `any`, each map entry, each env item, `at`, `pseudo`; inside a subject also `part` and `within.disabled`; never `depth`. */
function countOf(c: Condition): number {
  const subject = (s: Subject | undefined): number =>
    !s ? 0 : (s.part !== undefined ? 1 : 0) + (s.state?.all?.length ?? 0) + (s.state?.any?.length ?? 0) + Object.keys(s.aria ?? {}).length + Object.keys(s.axis ?? {}).length + ((s as Within).disabled ? 1 : 0) + subject((s as Within).has);
  return (
    (c.state?.all?.length ?? 0) + (c.state?.any?.length ?? 0) +
    (["aria", "data", "axis", "mode", "container"] as const).reduce((n, k) => n + Object.keys(c[k] ?? {}).length, 0) +
    (c.env?.length ?? 0) + (c.at ? 1 : 0) + (c.pseudo !== undefined ? 1 : 0) + subject(c.has) + subject(c.within)
  );
}
const cmpTuple = (a: readonly number[], b: readonly number[]): number => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
};

// ---- the in-tier refinements

/** What a refinement needs: the px edges of breakpoints and containers, a part's axis order, the containers' order. */
export interface OrderContext {
  readonly context: Context;
  /** A container's rank: declared containers in `containers` order, then `container: true` ones by component name (Q433, P12). */
  readonly containerRank: (name: string) => number;
  /** The components marked `nests: true` (ADR 0004 decision 1, Q255). */
  readonly nests: ReadonlySet<string>;
}
export function orderContext(context: Context, raw: Dict): OrderContext {
  return orderContextOf({ ...context, ...orderFacts(context, raw) });
}
/** What the order pass and the read form need of the raw theme, kept on the model's context (Q939): the containers' rank order, the `nests: true` components and the instance parts. */
export function orderFacts(context: Context, raw: Dict): Pick<Context, "containerOrder" | "nests" | "instances"> {
  const declared = Object.keys((raw["containers"] as Dict | undefined) ?? {}).filter((k) => !k.startsWith("$"));
  const known = context.containers.map((c) => c.name);
  const own = known.filter((n) => !declared.includes(n)).sort();
  const components = Object.entries((raw["components"] as Dict | undefined) ?? {}).filter(([k, c]) => !k.startsWith("$") && k !== "mixins" && c !== null && typeof c === "object") as [string, Dict][];
  const instances: Record<string, string> = {};
  for (const [k, c] of components) for (const [p, v] of Object.entries((c["parts"] as Dict | undefined) ?? {})) if (typeof (v as Dict | undefined)?.["instance"] === "string") instances[`${k}.${p}`] = (v as Dict)["instance"] as string;
  const nests = components.filter(([, c]) => c["nests"] === true).map(([k]) => k);
  return { ...(known.length > 0 && { containerOrder: [...declared.filter((n) => known.includes(n)), ...own] }), ...(nests.length > 0 && { nests }), ...(Object.keys(instances).length > 0 && { instances }) };
}
/** The order context from a model's context alone (`orderFacts` on it). */
export function orderContextOf(context: Context): OrderContext {
  const ranks = context.containerOrder ?? [];
  return { context, containerRank: (n) => (ranks.includes(n) ? ranks.indexOf(n) : ranks.length), nests: new Set(context.nests ?? []) };
}

function interval(r: Range, edges: readonly [string, number][]): [number, number] | undefined {
  const px = (n: string) => widthPx(n) ?? edges.find((x) => x[0] === n)?.[1];
  let lo = 0;
  let hi = Infinity;
  if (r.only !== undefined) {
    const i = edges.findIndex((x) => x[0] === r.only);
    if (i < 0) return undefined;
    lo = edges[i]![1];
    hi = edges[i + 1]?.[1] ?? Infinity;
  }
  if (r.min !== undefined) lo = px(r.min) ?? NaN;
  if (r.max !== undefined) hi = px(r.max) ?? NaN;
  return Number.isNaN(lo) || Number.isNaN(hi) ? undefined : [lo, hi];
}
export const breakpointEdges = (context: Context): [string, number][] => context.breakpoints.map((b) => [b.name, b.px]);
export const containerEdges = (context: Context, name: string): [string, number][] =>
  Object.entries(context.containers.find((c) => c.name === name)?.sizes ?? {})
    .map(([k, l]): [string, number] => [k, l.unit === "px" ? l.value : l.value * context.rootSize])
    .sort((x, y) => x[1] - y[1]);
export { interval as rangeInterval };

const without = (c: Condition, drop: (k: string) => boolean): string => conditionKey(Object.fromEntries(Object.entries(c).filter(([k]) => !drop(k))) as Condition);

/** Narrower last (S0 §4.2): equal apart from one `at` range, or one container's range, one containing the other: +1 when `a` is narrower (a after b). */
function narrower(a: Condition, b: Condition, o: OrderContext): number {
  const contains = (x: [number, number], y: [number, number]) => x[0] <= y[0] && y[1] <= x[1];
  const decide = (ra: Range, rb: Range, edges: [string, number][]): number => {
    const ia = interval(ra, edges);
    const ib = interval(rb, edges);
    if (!ia || !ib || (ia[0] === ib[0] && ia[1] === ib[1])) return 0;
    return contains(ib, ia) ? 1 : contains(ia, ib) ? -1 : 0;
  };
  if (a.at && b.at && without(a, (k) => k === "at") === without(b, (k) => k === "at")) return decide(a.at, b.at, breakpointEdges(o.context));
  if (a.container && b.container) {
    const names = Object.keys(a.container);
    const diff = names.filter((n) => JSON.stringify(a.container![n]) !== JSON.stringify(b.container![n]));
    if (names.length === Object.keys(b.container).length && names.every((n) => n in b.container!) && diff.length === 1 && without(a, (k) => k === "container") === without(b, (k) => k === "container"))
      return decide(a.container[diff[0]!]!, b.container[diff[0]!]!, containerEdges(o.context, diff[0]!));
  }
  return 0;
}

/** A condition's axis reads (own `axis`, and a `within` of a part of `component` reading only `part` + `axis`), and the condition without them. */
function axisReads(c: Condition, component: string): { axes: Record<string, string>; rest: string } {
  const axes: Record<string, string> = { ...(c.axis as Record<string, string> | undefined) };
  let drop: (k: string) => boolean = (k) => k === "axis";
  const w = c.within;
  // a within read of the same axis as an own read is two attributes, not one: left as it is
  if (w && w.part.startsWith(`${component}.`) && Object.keys(w).every((k) => k === "part" || k === "axis" || k === "depth") && !Object.keys(w.axis ?? {}).some((k) => k in axes)) {
    Object.assign(axes, w.axis);
    drop = (k: string) => k === "axis" || k === "within";
  }
  return { axes, rest: without(c, drop) };
}
/** The later axis (Q288): equal without their axis reads, the reads differ: of the axes not both read, each side's latest in `axes`; later wins. */
function laterAxis(a: Condition, b: Condition, owner: string, o: OrderContext): { result: number; pair?: [string, string] } {
  const component = owner.slice("components.".length);
  const ra = axisReads(a, component);
  const rb = axisReads(b, component);
  if (ra.rest !== rb.rest || JSON.stringify(ra.axes) === JSON.stringify(rb.axes)) return { result: 0 };
  // an axis both read with different values: they never match together, so nothing to order
  if (Object.keys(ra.axes).some((k) => k in rb.axes && rb.axes[k] !== ra.axes[k])) return { result: 0 };
  const info = o.context.axes[owner] ?? {};
  const latest = (mine: Record<string, string>, theirs: Record<string, string>) =>
    Object.keys(mine).filter((x) => !(x in theirs)).reduce<string | undefined>((best, x) => (best === undefined || (info[x]?.order ?? -1) > (info[best]?.order ?? -1) ? x : best), undefined);
  const la = latest(ra.axes, rb.axes);
  const lb = latest(rb.axes, ra.axes);
  if (la === undefined || lb === undefined) return { result: 0 };
  const d = (info[la]?.order ?? -1) - (info[lb]?.order ?? -1);
  return d === 0 ? { result: 0 } : { result: d > 0 ? 1 : -1, pair: d > 0 ? [la, lb] : [lb, la] };
}
/** Container order (Q433): equal apart from naming two different containers (one each): the later in the containers' order wins. */
function containerOrder(a: Condition, b: Condition, o: OrderContext): { result: number; pair?: [string, string] } {
  const na = Object.keys(a.container ?? {});
  const nb = Object.keys(b.container ?? {});
  if (na.length !== 1 || nb.length !== 1 || na[0] === nb[0]) return { result: 0 };
  if (without(a, (k) => k === "container") !== without(b, (k) => k === "container")) return { result: 0 };
  const d = o.containerRank(na[0]!) - o.containerRank(nb[0]!);
  return d === 0 ? { result: 0 } : { result: d > 0 ? 1 : -1, pair: d > 0 ? [na[0]!, nb[0]!] : [nb[0]!, na[0]!] };
}

/**
 * Responsive axes (S13, Q530): a breakpoint attribute (a generated axis, `AxisInfo.responsive`, Q918) sorts after the plain attribute and after a
 * smaller breakpoint's, when the two are equal apart from those reads, `at` and container; two responsive axes' breakpoint rules: the larger
 * breakpoint, then the later axis.
 */
function responsiveOrder(a: Condition, b: Condition, owner: string, o: OrderContext): number {
  const info = o.context.axes[owner];
  if (!info || !Object.values(info).some((x) => x.responsive)) return 0;
  const component = owner.slice("components.".length);
  const bps = o.context.breakpoints.map((x) => x.name);
  const ra = axisReads(a, component).axes;
  const rb = axisReads(b, component).axes;
  // per responsive axis: -1 not read, 0 the plain attribute, 1 + breakpoint index for a breakpoint attribute
  const rank = (axes: Record<string, string>, base: string): number => {
    for (const k of Object.keys(axes)) { const r = info[k]?.responsive; if (r?.axis === base) return bps.indexOf(r.breakpoint) + 1; }
    return base in axes ? 0 : -1;
  };
  const rest = (c: Condition, axes: Record<string, string>, drop: (k: string) => boolean): string => {
    const kept = Object.fromEntries(Object.entries(axes).filter(([k]) => !drop(k)));
    const others = Object.fromEntries(Object.entries(c).filter(([k]) => k !== "at" && k !== "container" && k !== "axis" && k !== "within"));
    const w = c.within && !(c.within.part.startsWith(`${component}.`) && Object.keys(c.within).every((k) => k === "part" || k === "axis" || k === "depth")) ? { within: c.within } : {};
    return conditionKey({ ...others, ...w, ...(Object.keys(kept).length > 0 && { axis: kept }) } as Condition);
  };
  const bases = [...new Set(Object.values(info).flatMap((x) => (x.responsive ? [x.responsive.axis] : [])))];
  for (const base of bases) {
    const ka = rank(ra, base), kb = rank(rb, base);
    if (ka < 0 || kb < 0 || ka === kb) continue;
    const drop = (k: string) => k === base || info[k]?.responsive?.axis === base;
    if (rest(a, ra, drop) === rest(b, rb, drop)) return ka > kb ? 1 : -1;
  }
  // two responsive axes, each side reading another's breakpoint attribute: the larger breakpoint, then the later axis
  const gen = (axes: Record<string, string>) => Object.keys(axes).filter((k) => info[k]?.responsive);
  const ga = gen(ra), gb = gen(rb);
  if (ga.length > 0 && gb.length > 0) {
    const drop = (k: string) => info[k]?.responsive !== undefined;
    if (rest(a, ra, drop) === rest(b, rb, drop)) {
      const top = (ks: string[]) => Math.max(...ks.map((k) => bps.indexOf(info[k]!.responsive!.breakpoint)));
      const d = top(ga) - top(gb);
      if (d !== 0) return d > 0 ? 1 : -1;
      const later = (ks: string[]) => Math.max(...ks.map((k) => info[info[k]!.responsive!.axis]?.order ?? -1));
      const e = later(ga) - later(gb);
      if (e !== 0) return e > 0 ? 1 : -1;
    }
  }
  return 0;
}

/** >0 when `a` must come after `b` inside a tier, <0 before, 0 when no refinement orders them (tied). A note's pair is [winner, loser]. */
export function refine(a: Condition, b: Condition, owner: string, o: OrderContext): { result: number; note?: { code: Code; pair: [string, string] } } {
  const n = narrower(a, b, o);
  if (n !== 0) return { result: n };
  const rs = responsiveOrder(a, b, owner, o);
  if (rs !== 0) return { result: rs };
  const ax = laterAxis(a, b, owner, o);
  if (ax.result !== 0) return { result: ax.result, note: { code: "cascade.axis-tie", pair: ax.pair! } };
  const co = containerOrder(a, b, o);
  if (co.result !== 0) return { result: co.result, note: { code: "cascade.container-order", pair: co.pair! } };
  return { result: contained(a, b, owner, o) };
}

/** Without `not` (S2's addition): the condition as written, for the cut and the texts. */
export const authored = (c: Condition): Condition => {
  if (!c.state?.not) return c;
  const { not: _drop, ...rest } = c.state;
  void _drop;
  return { ...c, state: Object.keys(rest).length > 0 ? rest : undefined } as Condition;
};

/**
 * The fourth refinement (Q881): when a ∧ b is one of the two (it matches only where the other matches too, as `data: { state: "open" }` inside
 * `data: "state"`, or `state: [checked, pressed]` inside `any: [checked, pressed]`), the narrower sorts last, as a contained range does (C18).
 */
function contained(a: Condition, b: Condition, owner: string, o: OrderContext): number {
  const component = owner.startsWith("components.") ? owner.slice("components.".length) : undefined;
  const cut = cutCondition(authored(a), authored(b), o.context, component);
  if (typeof cut !== "object" || "clash" in cut) return 0;
  const k = conditionKey(cut);
  const ka = conditionKey(authored(a));
  const kb = conditionKey(authored(b));
  return k === ka && k !== kb ? 1 : k === kb && k !== ka ? -1 : 0;
}

// ---- the sort

export interface Ordered<E> {
  readonly entry: E;
  readonly order: number;
  readonly tier: number;
}
export type Sortable = { readonly condition: Condition; readonly place: Placed["place"]; readonly identity: string; readonly declarations: readonly Declaration[]; readonly source: string };

/**
 * Sorts one owner's entries (S0 §4.2): per box (the part, then each pseudo-element in the closed list's order, P8), by tuple; inside a tier
 * the refinements first (a topological sort taking the smallest identity whenever several are free), identity second. Returns the order and
 * tier of each entry, and the notes where a refinement decided a property the two entries set differently.
 */
export function orderEntries<E extends Sortable>(entries: readonly E[], owner: string, part: string | undefined, o: OrderContext): { ordered: Ordered<E>[]; messages: Message[] } {
  const messages: Message[] = [];
  const noted = new Set<string>();
  const boxRank = (e: E) => (e.condition.pseudo === undefined ? -1 : (PSEUDOS as readonly string[]).indexOf(e.condition.pseudo));
  const groups = new Map<number, E[]>();
  for (const e of entries) groups.set(boxRank(e), [...(groups.get(boxRank(e)) ?? []), e]);
  const ordered: Ordered<E>[] = [];
  let tierIndex = 0;
  for (const box of [...groups.keys()].sort((x, y) => x - y)) {
    const tuples = new Map(groups.get(box)!.map((e) => [e, keyTuple(e)] as const));
    const tiers = new Map<string, E[]>();
    for (const e of groups.get(box)!) {
      const k = tuples.get(e)!.join(",");
      tiers.set(k, [...(tiers.get(k) ?? []), e]);
    }
    for (const tier of [...tiers.values()].sort((x, y) => cmpTuple(tuples.get(x[0]!)!, tuples.get(y[0]!)!))) {
      // edges: before[b] holds the entries that must come before b
      const before = new Map<E, Set<E>>(tier.map((e) => [e, new Set<E>()]));
      for (let i = 0; i < tier.length; i++)
        for (let j = i + 1; j < tier.length; j++) {
          const [a, b] = [tier[i]!, tier[j]!];
          const r = refine(a.condition, b.condition, owner, o);
          if (r.result === 0) continue;
          const [first, later] = r.result > 0 ? [b, a] : [a, b];
          before.get(later)!.add(first);
          if (r.note) note(r.note.code, r.note.pair, first, later);
        }
      const left = [...tier].sort((x, y) => (x.identity < y.identity ? -1 : x.identity > y.identity ? 1 : 0));
      while (left.length > 0) {
        // the smallest identity whose predecessors are placed; each refinement orders one coordinate with the rest equal, so no cycle can form
        const i = left.findIndex((e) => [...before.get(e)!].every((x) => !left.includes(x)));
        if (i < 0) throw new Error(`internal: the in-tier refinements of ${owner} form a cycle (${left.map((e) => e.source).join(", ")})`);
        ordered.push({ entry: left[i]!, order: ordered.length, tier: tierIndex });
        left.splice(i, 1);
      }
      tierIndex++;
    }
  }
  return { ordered, messages };

  function note(code: Code, pair: [string, string], first: E, later: E): void {
    // the combined entry (a ∧ b) settles it, as it clears the overlap error (P10)
    const fw = first.condition.within;
    const lw = later.condition.within;
    const both = canonicalize({
      ...first.condition,
      ...later.condition,
      ...((first.condition.axis || later.condition.axis) && { axis: { ...first.condition.axis, ...later.condition.axis } }),
      ...((first.condition.container || later.condition.container) && { container: { ...first.condition.container, ...later.condition.container } }),
      ...(fw && lw && fw.part === lw.part && { within: { ...fw, ...lw, axis: { ...fw.axis, ...lw.axis } } }),
    } as Condition);
    const id = conditionKey(both);
    const combined = id !== conditionKey(first.condition) && id !== conditionKey(later.condition) ? entries.find((e) => conditionKey(e.condition) === id) : undefined;
    const props = later.declarations
      .filter((d) => first.declarations.some((x) => x.property === d.property && JSON.stringify(x.value) !== JSON.stringify(d.value)))
      .map((d) => d.property)
      .filter((p) => !combined?.declarations.some((d) => d.property === p));
    const comp = (owner.startsWith("globals.") ? owner : owner.slice(owner.indexOf(".") + 1)) + (part !== undefined ? `.${part}` : "");
    const texts = textOptions(o.context, owner.startsWith("components.") ? owner.slice("components.".length) : undefined);
    for (const p of props) {
      const k = `${code}\u0000${[...pair].sort().join(",")}\u0000${p}`;
      if (noted.has(k)) continue;
      noted.add(k);
      const what = code === "cascade.axis-tie" ? `the axis ${pair[0]} is later in axes than ${pair[1]}` : `the container ${pair[0]} is later in containers than ${pair[1]}`;
      messages.push(
        msg(
          code,
          later.source,
          `${conditionText(later.condition, texts)} and ${conditionText(first.condition, texts)} (${first.source}) both set ${p} on ${comp}; ${what}, so ${conditionText(later.condition, texts)} wins`,
          `set ${p} in only one of them, or add the entry ${conditionText(both, texts)} setting it${code === "cascade.axis-tie" ? ", or reorder axes" : ", or reorder containers"}`,
        ),
      );
    }
  }
}

// ---- the Rules

/**
 * The `Rule`s of the components and mixins (S0 §2, P6): a part's own entries with `use` as data, each at its identity's order and tier in the
 * part's sorted composed list (its condition with the `not` S2 added); each mixin's own entries, ordered among that mixin's entries.
 */
/** The comparator's order of two use sites' own conditions (S0 §2: contributions fold by use site in this order), for `composeEntries`. */
export function siteOrder(context: Context) {
  return (a: Condition, b: Condition): number => {
    const ka = keyTuple({ condition: a, place: placeOf(a, context) });
    const kb = keyTuple({ condition: b, place: placeOf(b, context) });
    const ia = conditionKey(a);
    const ib = conditionKey(b);
    return cmpTuple(ka, kb) || (ia < ib ? -1 : ia > ib ? 1 : 0);
  };
}

export function componentRules(parts: readonly PlacedPart[], entries: readonly Entry[], o: OrderContext): { rules: Rule[]; messages: Message[] } {
  const rules: Rule[] = [];
  const messages: Message[] = [];
  const mixinOwner = new Map(entries.filter((e) => e.owner.kind === "mixin").map((e) => [e.source, e.owner.path] as const));
  const bandOf = (p: Placed["place"]): Rule["band"] => BANDS[p.band]!;
  const reported = new Set<string>();
  const seen = new Set<string>();
  const pairKey = (x: string, y: string) => [x, y].sort().join("\u0000");
  const mixins = new Map<string, Entry[]>();
  for (const e of entries) if (e.owner.kind === "mixin") mixins.set(e.owner.path, [...(mixins.get(e.owner.path) ?? []), e]);
  for (const [path, list] of mixins) {
    const placed = list.map((e) => ({ ...e, place: placeOf(e.condition, o.context), identity: conditionKey(e.condition) }));
    const { ordered } = orderEntries(placed, path, undefined, o);
    // a pair whose axis reads differ is the using component's to order (its axes decide, Q288), so it is left to the parts
    const axesDiffer = (x: Placed["condition"], y: Placed["condition"]) => !!x.axis && !!y.axis && JSON.stringify(Object.keys(x.axis).sort()) !== JSON.stringify(Object.keys(y.axis).sort());
    const found = findOverlaps(ordered, path, undefined, o, { skip: (x, y) => axesDiffer(x.condition, y.condition), reported: (x, y) => reported.add(pairKey(x.source, y.source)) });
    messages.push(...found);
    for (const x of ordered)
      rules.push({ owner: x.entry.owner, ...(x.entry.use && { use: x.entry.use }), condition: x.entry.condition, band: bandOf(x.entry.place), order: x.order, tier: x.tier, declarations: x.entry.declarations, ...(x.entry.sets && { sets: x.entry.sets }), source: x.entry.source });
  }
  for (const p of parts) {
    // an own entry with `use` that nothing landed on (dropped from the composed list) still holds `use` as data: it is ordered with no declarations
    const ids = new Set(p.entries.map((e) => e.identity));
    const useOnly = entries
      .filter((e) => e.owner.kind === "part" && e.owner.path === p.owner.path && e.part === p.part && e.use && !ids.has(conditionKey(e.condition)))
      .map((e): Placed => ({ condition: e.condition, declarations: [], source: e.source, own: true, from: [], place: placeOf(e.condition, o.context), identity: conditionKey(e.condition) }));
    const { ordered, messages: m } = orderEntries([...p.entries, ...useOnly], p.owner.path, p.part, o);
    messages.push(...m);
    // two contribution-only entries from one mixin: an overlap the mixin's own list reported is skipped here; one that needs the component
    // (the use sites' conditions make it) is reported once per (mixin, component), at the first part that shows it
    const mixinOf = (e: Placed): string | undefined => {
      if (e.own || e.from.length === 0) return undefined;
      const owners = new Set(e.from.map((src) => mixinOwner.get(src)));
      return owners.size === 1 ? [...owners][0] : undefined;
    };
    const fromMixin = (x: Placed, y: Placed) => mixinOf(x) !== undefined && mixinOf(x) === mixinOf(y);
    messages.push(
      ...findOverlaps(ordered, p.owner.path, p.part, o, {
        skip: (x, y) => fromMixin(x, y) && x.from.some((fx) => y.from.some((fy) => reported.has(pairKey(fx, fy)))),
        dedupe: (x, y) => (fromMixin(x, y) ? `${mixinOf(x)}\u0000${p.owner.path}\u0000${pairKey(x.from.join(), y.from.join())}` : undefined),
        seen,
      }),
    );
    const byId = new Map(ordered.map((x) => [x.entry.identity, x] as const));
    for (const e of entries) {
      if (e.owner.kind !== "part" || e.owner.path !== p.owner.path || e.part !== p.part) continue;
      const at = byId.get(conditionKey(e.condition));
      if (!at) continue;
      rules.push({
        owner: e.owner,
        part: e.part!,
        ...(e.use && { use: e.use }),
        condition: at.entry.condition,
        band: bandOf(at.entry.place),
        order: at.order,
        tier: at.tier,
        declarations: e.declarations,
        ...(e.sets && { sets: e.sets }),
        ...(at.entry.negatesDisabled && { negatesDisabled: true as const }),
        ...(at.entry.condition.within && { read: readForm(at.entry.condition.within, p.owner.path, parts, o) }),
        source: e.source,
      });
    }
  }
  messages.push(...setsConflicts(rules, o.context), ...containerChecks(rules, o.context));
  return { rules, messages };
}

/**
 * The `Rule`s of the global elements (A0004.9, Q894; step 149): an element works as a part does, so its entries are placed like a part's (`placeParts`: the disabled negation, the band), ordered like a mixin's
 * (band, position, key tuple, the in-tier refinements) and checked for overlaps and for a `before` / `after` without `content`, all within one element (never across keys: two elements reaching one
 * element are decided by CSS specificity and order, example 13). An entry holding `mode` stays: `varyingRules` folds it into its carrier (T5.S15). Rules come out in key order.
 */
export function globalRules(entries: readonly Entry[], o: OrderContext): { rules: Rule[]; messages: Message[] } {
  const rules: Rule[] = [];
  const messages: Message[] = [];
  const by = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.owner.kind !== "global") continue;
    by.set(e.owner.path, [...(by.get(e.owner.path) ?? []), e]);
  }
  for (const [path, list] of by) {
    const owner = list[0]!.owner;
    const composed: ComposedPart = { owner, part: "root", entries: list.map((e) => ({ condition: e.condition, declarations: e.declarations, source: e.source, own: true, from: [] })) };
    messages.push(...pseudoContent([composed]));
    const placed = placeParts([composed], o.context)[0]!;
    const { ordered, messages: m } = orderEntries(placed.entries, path, undefined, o);
    messages.push(...m, ...findOverlaps(ordered, path, undefined, o));
    const byIdentity = new Map(placed.entries.map((x) => [x.source, x] as const));
    for (const x of ordered) {
      const e = list.find((y) => y.source === x.entry.source)!;
      rules.push({
        owner,
        ...(e.use && { use: e.use }),
        condition: x.entry.condition,
        band: BANDS[x.entry.place.band]!,
        order: x.order,
        tier: x.tier,
        declarations: e.declarations,
        ...(byIdentity.get(e.source)!.negatesDisabled && { negatesDisabled: true as const }),
        source: e.source,
      });
    }
  }
  return { rules, messages };
}

/** A value that sizes nothing: the keyword `auto`. */
const isAuto = (d: Declaration): boolean => d.value.kind === "literal" && ["css", "string"].includes(d.value.value.kind) && String((d.value.value as { text?: string; value?: unknown }).text ?? (d.value.value as { value?: unknown }).value).trim() === "auto";
/** The properties that give a part a height (or one from its content size or its aspect), and the ones written as a pair. */
const HEIGHT = new Set(["height", "blockSize", "minHeight", "minBlockSize", "aspectRatio", "containIntrinsicSize", "containIntrinsicBlockSize", "containIntrinsicHeight", "inset", "insetBlock"]);
const BUILD_WRITES = new Set(["container", "containerType", "containerName"]);

/** The mixin rules a part rule reaches through `use`, transitively (a mixin's own `use` too). */
function viaUse(rule: Rule, rules: readonly Rule[]): Rule[] {
  const out: Rule[] = [];
  const seen = new Set<string>();
  const visit = (r: Rule): void => {
    for (const u of r.use ?? []) {
      if (seen.has(u)) continue;
      seen.add(u);
      for (const m of rules) if (m.owner.kind === "mixin" && m.owner.path === u) { out.push(m); visit(m); }
    }
  };
  visit(rule);
  return out;
}

/**
 * The container checks (ADR 0004 decision 4, ADR 0002 decision 13; Q432, Q921, Q923), over the establishing part's own rules and the mixin rules they use; a rule on a
 * pseudo-element is left out (a `::before` may query its originating element's container, and its height is not the part's).
 * - a part that queries a container it establishes reads the nearest outer one, since an element never matches its own container (`cascade.own-container`, warning);
 * - a `size` container whose establishing part gives no height (`cascade.container-height`, warning; `auto` gives none);
 * - a `container`, `containerType` or `containerName` in `css` of an establishing part: the build writes them (`name.clash`, error).
 */
function containerChecks(rules: readonly Rule[], context: Context): Message[] {
  const out: Message[] = [];
  for (const c of context.containers)
    for (const e of c.establishedBy ?? []) {
      const own = rules.filter((r) => r.owner.kind === "part" && r.owner.path === `components.${e.component}` && r.part === e.part && r.condition.pseudo === undefined);
      const all = [...own, ...own.flatMap((r) => viaUse(r, rules)).filter((m) => m.condition.pseudo === undefined)];
      for (const r of all)
        if (r.condition.container && c.name in r.condition.container) {
          const shorthand = e.source === `components.${e.component}.container`;
          out.push(msg("cascade.own-container", r.source, `${e.component}.${e.part} establishes the container ${c.name} and queries it: an element never matches its own container, so the query reads the nearest outer ${c.name}`, shorthand ? `add parts and query it from an inner part, or establish the container on an outer component` : `query it from a part inside ${e.part}, or establish it on an outer part`));
        }
      for (const r of all)
        for (const d of r.declarations)
          if (BUILD_WRITES.has(d.property)) out.push(msg("name.clash", r.source, `${e.component}.${e.part} establishes the container ${c.name}, and the build writes container, containerType and containerName for it: ${d.property} is written twice`, `drop ${d.property} from css`));
      if (c.type === "size") {
        const given = new Set(all.flatMap((r) => r.declarations.filter((d) => !isAuto(d)).map((d) => d.property)));
        if (![...HEIGHT].some((p) => given.has(p)) && !(given.has("top") && given.has("bottom")))
          out.push(msg("cascade.container-height", e.source, `${e.component}.${e.part} establishes the size container ${c.name} (it contains height) and gives it no height: it may collapse to no height unless its parent sizes it (flex, grid stretch)`, `set a height on ${e.part}, use the inline-size type, or silence ${"cascade.container-height"} in the config`));
      }
    }
  return out;
}

/**
 * Two conditioned `sets` of one part that fix one mode to different values and can both hold (Q889): the printer puts a mode's conditioned `sets` rules after the
 * unconditioned ones, one rule per value, so between two conditioned ones nothing decides. A base `sets` with a conditioned one is fine: the condition wins.
 */
function setsConflicts(rules: readonly Rule[], context: Context): Message[] {
  const out: Message[] = [];
  const setting = rules.filter((r) => r.owner.kind === "part" && r.sets !== undefined && Object.keys(r.condition).length > 0);
  for (let i = 0; i < setting.length; i++)
    for (let j = i + 1; j < setting.length; j++) {
      const a = setting[i]!;
      const b = setting[j]!;
      if (a.owner.path !== b.owner.path || a.part !== b.part) continue;
      const modes = Object.keys(a.sets!).filter((m) => b.sets![m] !== undefined && String(b.sets![m]) !== String(a.sets![m]));
      if (modes.length === 0 || !canBothMatch(a.condition, b.condition, context, a.owner.path.slice("components.".length))) continue;
      const m = modes[0]!;
      out.push(
        msg(
          "cascade.sets-conflict",
          b.source,
          `${a.owner.path}.${a.part} fixes ${m} to ${String(a.sets![m])} under ${ruleText(a, context)} and to ${String(b.sets![m])} under ${ruleText(b, context)}, and both can hold: nothing orders two conditioned sets`,
          `make the conditions exclusive (two values of one axis), or fix ${m} in one of them only`,
        ),
      );
    }
  return out;
}

/**
 * The read descriptor of a `within` subject (S0 §6, Q886). A plain `disabled` read: the subject's `state` is exactly `all: [disabled]` (an alias of
 * `disabled` is not: it reads the chain under `nests`). The exclusion (question 208, Q887, Q888): a subject reading a pointer state (`hover`, `active`, or
 * an alias holding one), on a part, of any component, whose composed list has an entry naming `disabled` in its `state.all` (a used mixin's included; an
 * entry on a pseudo-element box counts too, since the element is disabled), unless `within.disabled: true`; a subject reading `disabled` itself, or an
 * alias of it, is never excluded (Q862). Decided through the vocabulary, as Q238's own-entry mark is.
 */
export function readForm(w: Within, ownerPath: string, parts: readonly PlacedPart[], o: OrderContext): ReadForm {
  const component = ownerPath.slice("components.".length);
  const [subjectComponent, subjectPart] = w.part.split(".") as [string, string];
  const same = subjectComponent === component;
  const vocabulary = o.context.vocabulary.states;
  const held = [...(w.state?.all ?? []), ...(w.state?.any ?? [])].flatMap((s) => holds(s, vocabulary));
  const plainDisabled = JSON.stringify(w.state) === JSON.stringify({ all: ["disabled"] });
  const subjectHasDisabled = parts.some((p) => p.owner.path === `components.${subjectComponent}` && p.part === subjectPart && p.entries.some((e) => e.condition.state?.all?.includes("disabled") === true));
  const excludeDisabled = held.some((s) => POINTER.includes(s)) && !held.includes("disabled") && w.disabled !== true && subjectHasDisabled;
  return same && o.nests.has(component) && !plainDisabled ? { form: "chain", depth: w.depth ?? 2, excludeDisabled } : { form: "plain", excludeDisabled };
}

/** A rule's short condition string, for messages (C13). */
export const ruleText = (r: Rule, context: Context): string => conditionText(r.condition, textOptions(context, r.owner.kind === "part" ? r.owner.path.slice("components.".length) : undefined));
