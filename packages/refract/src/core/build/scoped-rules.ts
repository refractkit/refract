// What an island prints of its components and global elements, as data (ADR 0001 decision 9, ADR 0010 decision 8; plan M2.4.T2.S1, step 213). An island's rules sit in a layer above all of their band, so a changed declaration alone would
// also beat the unchanged rules of that band which beat it in the theme: an axis value, a breakpoint, an instance part's rule. The island therefore repeats, for each property it changes in a part and a band, every rule of its own in that
// band that sets it, in the band's order. Later bands are above the layer already.
import { isA11yEnv } from "../model/a11y-env.js";
import { canonicalize, conditionKey } from "../model/condition.js";
import { BRAND_MODE } from "../model/brand-name.js";
import { overlaps } from "../model/longhands.js";
import { cmpTuple, keyTuple } from "../model/order.js";
import { canBothMatch } from "../model/overlap.js";
import { bare } from "../model/paint.js";
import type { Placed, PlacedPart } from "../model/places.js";
import { BANDS } from "../model/types.js";
import type { Condition, Context, Expr, Rule, Varying } from "../model/types.js";
import { cellAt } from "../model/varying-at.js";

/** A change a scoped child can't make: a declaration it removes (an island: any; a brand: where no one value stands in for it), a condition its parent's part doesn't have, the mode a part fixes, an accessibility entry. */
export interface RuleProblem {
  kind: "removed" | "condition" | "env" | "sets";
  owner: string;
  property?: string;
  condition: Condition;
  source: string;
}
export interface ScopedRulesInput {
  /** The composed rules (`compose`: mixins folded in) of the theme, its brand-mode cells included, and of the island. */
  parent: readonly Rule[];
  island: readonly Rule[];
  /** Instance part (`rail.item`) to the component whose root it sits on. */
  instances?: Readonly<Record<string, string>>;
  /** What the islands this one extends change (`ScopedRules.changed`): inside them their rules win over the theme's, so this one says its own. */
  ancestors?: readonly Changed[];
}
/** Per part or element (`button.root`, `globals.elements.a`) and band: the properties an island says. */
export type Changed = ReadonlyMap<string, ReadonlySet<string>>;
export interface ScopedRules {
  rules: Rule[];
  changed: Changed;
  problems: RuleProblem[];
}

const nameOf = (r: Rule): string => (r.owner.kind === "part" ? `${r.owner.path.slice("components.".length)}.${r.part ?? "root"}` : r.owner.path);
const placeOf = (name: string, r: Rule): string => `${name}\u0000${r.owner.kind === "global" ? "globals" : r.band}`;
const styled = (r: Rule): boolean => r.owner.kind === "part" || r.owner.kind === "global";
const isBrandOnly = (v: Varying): boolean => v.modes.includes(BRAND_MODE) && v.base === undefined && v.fallback === undefined && v.cells.every((c) => c.mode[BRAND_MODE] !== undefined);

/** What a rule says of each property it sets, as text: equal text prints the same. */
function said(r: Rule | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const d of r?.declarations ?? []) out.set(d.property, JSON.stringify(d.value));
  for (const v of r?.varying ?? []) out.set(v.property, JSON.stringify([v.modes, v.cells.map((c) => [c.mode, c.value]), v.base, v.fallback, v.unlisted]));
  return out;
}

/** The rule with only the declarations `keep` takes; undefined when none is left. */
function only(r: Rule, keep: (property: string) => boolean): Rule | undefined {
  const kept = r.declarations.map((d) => keep(d.property));
  const declarations = r.declarations.filter((_, i) => kept[i]);
  const varying = (r.varying ?? []).filter((v) => keep(v.property)).map((v) => ({ ...v, at: kept.slice(0, v.at).filter(Boolean).length }));
  if (declarations.length === 0 && varying.length === 0) return undefined;
  const { varying: _v, sets: _s, ...head } = r;
  return { ...head, declarations, ...(varying.length > 0 && { varying }) };
}

export function scopedRules({ parent, island, instances = {}, ancestors = [] }: ScopedRulesInput): ScopedRules {
  const key = (r: Rule): string => `${nameOf(r)}\u0000${conditionKey(bare(r.condition))}`;
  const theirs = new Map(parent.filter(styled).map((r) => [key(r), r] as const));
  const mine = island.filter(styled);
  const own = new Map(mine.map((r) => [key(r), r] as const));
  const problems: RuleProblem[] = [];
  const changed = new Map<string, Set<string>>();
  const change = (place: string, property: string): void => void changed.set(place, (changed.get(place) ?? new Set()).add(property));
  const resets: Rule[] = [];
  const both = [...mine.map((r) => [r, theirs.get(key(r))] as const), ...[...theirs].filter(([k]) => !own.has(k)).map(([, p]) => [undefined, p] as const)];
  for (const [r, p] of both) {
    const at = (r ?? p)!;
    const [now, was] = [said(r), said(p)];
    const problem = (kind: RuleProblem["kind"], property?: string): unknown => problems.push({ kind, owner: nameOf(at), ...(property !== undefined && { property }), condition: bare(at.condition), source: (kind === "removed" ? p?.declarations.find((d) => d.property === property)?.source : undefined) ?? at.source });
    const differs = [...now].filter(([property, text]) => was.get(property) !== text).map(([property]) => property);
    const gone = [...was.keys()].filter((property) => !now.has(property));
    // what only a brand of the brand mode sets: the island declares the brand's variable empty, so a page brand does not reach in
    const ofBrand = (p?.varying ?? []).filter((v) => gone.includes(v.property) && isBrandOnly(v));
    const removed = gone.filter((property) => !ofBrand.some((v) => v.property === property));
    if (differs.length + removed.length > 0 && isA11yEnv(at.condition)) problem("env");
    else if (p === undefined && differs.length > 0 && Object.keys(bare(at.condition)).length > 0) problem("condition");
    else {
      for (const property of removed) problem("removed", property);
      for (const property of differs) change(placeOf(nameOf(at), at), property);
    }
    if (ofBrand.length > 0) {
      const { varying: _v, sets: _s, ...head } = p!;
      resets.push({ ...head, declarations: [], varying: ofBrand.map((v) => ({ ...v, modes: [], cells: [], unlisted: true as const, at: 0 })) });
    }
  }
  for (const a of ancestors) for (const [place, properties] of a) for (const property of properties) change(place, property);

  // a printed rule is printed for its own properties, and one of them can meet others (a base `padding` printed for `paddingLeft` sets `paddingTop` too): until nothing is added
  const on = (r: Rule): string[] => {
    const name = nameOf(r);
    const places = [placeOf(name, r)];
    // an instance part's element has the component's class too: what the component's root changes, the instance part's rule must still win
    for (let c = instances[name], seen = new Set<string>(); c !== undefined && !seen.has(c); c = instances[`${c}.root`]) {
      places.push(placeOf(`${c}.root`, r));
      seen.add(c);
    }
    return places;
  };
  const printable = mine.filter((r) => !isA11yEnv(r.condition));
  const meets = (r: Rule, property: string): boolean => on(r).some((place) => [...(changed.get(place) ?? [])].some((x) => overlaps(x, property)));
  for (let grew = true; grew; ) {
    grew = false;
    for (const r of printable)
      for (const property of said(r).keys())
        if (meets(r, property) && !changed.get(placeOf(nameOf(r), r))?.has(property)) {
          change(placeOf(nameOf(r), r), property);
          grew = true;
        }
  }
  const rules = printable.flatMap((r) => only(r, (property) => changed.get(placeOf(nameOf(r), r))?.has(property) === true) ?? []);
  return { rules: [...rules, ...resets], changed, problems };
}

// ---- brand mode: the change is a cell of the generated `brand` mode in the part's own rule

type Cell = { readonly mode: Readonly<Record<string, string | true>>; readonly value: Expr; readonly source: string };
type ModeCond = Cell["mode"];
/** Per carrier (an entry's condition without its modes) and property, the value of each mode combination an entry writes (`{}`: the plain entry). */
type Carriers = Map<string, { condition: Condition; entry: Placed; cells: Map<string, Cell[]> }>;
const unmoded = ({ mode: _m, ...c }: Condition): Condition => canonicalize(c);
function carriersOf(p: PlacedPart | undefined): Carriers {
  const out: Carriers = new Map();
  for (const e of p?.entries ?? []) {
    const condition = unmoded(bare(e.condition));
    const k = conditionKey(condition);
    const at = out.get(k) ?? { condition, entry: e, cells: new Map<string, Cell[]>() };
    out.set(k, at);
    for (const d of e.declarations) at.cells.set(d.property, [...(at.cells.get(d.property) ?? []), { mode: e.condition.mode ?? {}, value: d.value, source: d.source }]);
  }
  return out;
}
const pick = (cells: readonly Cell[] | undefined, mode: ModeCond): Cell | undefined => {
  const c = cellAt(cells ?? [], mode);
  return c === "gap" ? undefined : c;
};
const UNSET: Expr = { kind: "literal", value: { kind: "string", value: "revert-layer" } };

/**
 * The entries that give the theme's parts and elements what a brand of the brand mode changes, as the theme's own `if: { mode: { brand } }` entries would: `varyingRules` folds them. Both sides are composed lists (mixins folded in), so a
 * changed mixin is a change of each part that uses it. Where either side varies by a mode, the brand says its value under each combination, one mode more than any entry of the theme, so it wins there.
 */
export function brandRules(parent: readonly PlacedPart[], child: readonly PlacedPart[], brand: string, context: Context): { rules: Rule[]; problems: RuleProblem[] } {
  const rules: Rule[] = [];
  const problems: RuleProblem[] = [];
  const id = (p: PlacedPart): string => `${p.owner.path}\u0000${p.part ?? ""}`;
  const theirs = new Map(parent.map((p) => [id(p), p] as const));
  const byId = new Map(child.map((p) => [id(p), p] as const));
  const nameOfPart = (p: PlacedPart): string => (p.owner.kind === "part" ? `${p.owner.path.slice("components.".length)}.${p.part}` : p.owner.path);
  /** Whether `a` holds wherever `b` does, as far as their own states and axes say. */
  const implied = (a: Condition, b: Condition): boolean =>
    Object.entries(a).every(([k, v]) => (k === "state" ? Object.keys(v as object).every((x) => x === "all") && (a.state!.all ?? []).every((x) => b.state?.all?.includes(x)) : k === "axis" && Object.entries(a.axis!).every(([x, y]) => b.axis?.[x] === y)));
  /**
   * What the child says of a property below an entry, in the entry's own cascade layer, highest first. Where a brand removes the entry's value the variable has to give what those rules would: `revert-layer` goes past all of them, to the
   * bands below (an instance part's base rule, say).
   */
  const below = (p: PlacedPart, entry: Placed, k: string, property: string): { condition: Condition; cells: readonly Cell[]; same: boolean }[] => {
    const part = p.owner.kind === "part";
    const key = keyTuple(entry);
    const tag = (x: PlacedPart): string | undefined => /^globals\.elements\.([a-z][a-z0-9]*)$/.exec(x.owner.path)?.[1];
    const others: PlacedPart[] = part ? [] : child.filter((x) => x !== p && (tag(x) === undefined || tag(p) === undefined));
    // an instance part's rules have a layer of their own above the component's, which it shares with the component only where that is an instance itself
    if (part)
      for (let c = context.instances?.[nameOfPart(p)], seen = new Set<string>(); c !== undefined && !seen.has(c); c = context.instances?.[`${c}.root`]) {
        const root = byId.get(`components.${c}\u0000root`);
        if (root !== undefined && context.instances?.[`${c}.root`] !== undefined) others.push(root);
        seen.add(c);
      }
    return [p, ...others]
      .flatMap((x) => [...carriersOf(x)].flatMap(([key2, c]) => {
        if (c.entry.place.layer !== entry.place.layer || (part && c.entry.place.band !== entry.place.band)) return [];
        const order = x === p ? cmpTuple(keyTuple(c.entry), key) : part ? -1 : 0;
        if (order > 0 || (x === p && !canBothMatch(c.condition, unmoded(bare(entry.condition)), context, p.owner.kind === "part" ? p.owner.path.slice("components.".length) : undefined))) return [];
        return [...c.cells].filter(([y]) => overlaps(y, property) && !(x === p && key2 === k && y === property)).map(([y, cells]) => ({ condition: c.condition, cells, same: y === property, order: x === p ? keyTuple(c.entry) : [-1] }));
      }))
      .sort((a, b) => cmpTuple(b.order, a.order));
  };
  // a part or an element the child leaves nothing of is compared too
  for (const p of [...child, ...parent.filter((x) => !byId.has(id(x))).map((x): PlacedPart => ({ ...x, entries: [] }))]) {
    const [was, now] = [carriersOf(theirs.get(id(p))), carriersOf(p)];
    for (const k of new Set([...was.keys(), ...now.keys()])) {
      const [old, mine] = [was.get(k), now.get(k)];
      const { condition, entry } = (mine ?? old)!;
      const text = (c: readonly Cell[] | undefined): string => JSON.stringify((c ?? []).map((x) => [x.mode, x.value]));
      const properties = [...new Set([...(mine?.cells.keys() ?? []), ...(old?.cells.keys() ?? [])])].filter((x) => text(mine?.cells.get(x)) !== text(old?.cells.get(x)));
      if (properties.length === 0) continue;
      const refused = isA11yEnv(condition) ? "env" : old === undefined && Object.keys(condition).length > 0 ? "condition" : undefined;
      if (refused !== undefined) {
        problems.push({ kind: refused, owner: nameOfPart(p), condition, source: entry.source });
        continue;
      }
      const byMode = new Map<string, { mode: ModeCond; declarations: Rule["declarations"][number][] }>();
      for (const property of properties) {
        const [a, b] = [old?.cells.get(property), mine?.cells.get(property)];
        const sets = new Map<string, ModeCond>([["[]", {}]]);
        const add = (m: ModeCond): unknown => sets.set(JSON.stringify(Object.entries(m).sort()), m);
        for (const c of [...(a ?? []), ...(b ?? [])]) add(c.mode);
        const lower = below(p, entry, k, property);
        const gone = (m: ModeCond): boolean => pick(b, m) === undefined && pick(a, m) !== undefined;
        if ([...sets.values()].some(gone)) for (const x of lower) for (const c of x.cells) add(c.mode);
        // a Map visits what is added on the way: what two sets make together is a set too
        for (const x of sets.values()) for (const y of [...sets.values()]) if (Object.entries(y).every(([m, v]) => (x[m] ?? v) === v)) add({ ...x, ...y });
        for (const [key, mode] of sets) {
          const own = pick(b, mode);
          if (own === undefined && pick(a, mode) === undefined) continue;
          const next = own === undefined ? lower.find((x) => pick(x.cells, mode) !== undefined) : undefined;
          if (next !== undefined && !(next.same && implied(next.condition, condition))) {
            if (!problems.some((x) => x.kind === "removed" && x.source === (a?.[0]?.source ?? entry.source) && x.property === property)) problems.push({ kind: "removed", owner: nameOfPart(p), property, condition, source: a?.[0]?.source ?? entry.source });
            continue;
          }
          const value = own?.value ?? (next === undefined ? UNSET : pick(next.cells, mode)!.value);
          const at = byMode.get(key) ?? { mode, declarations: [] };
          byMode.set(key, at);
          at.declarations.push({ property, value, source: `brands.${brand}.${own?.source ?? entry.source}` });
        }
      }
      for (const { mode, declarations } of byMode.values())
        rules.push({
          owner: p.owner,
          ...(p.owner.kind === "part" && { part: p.part }),
          condition: canonicalize({ ...(old?.entry.condition ?? entry.condition), mode: { ...mode, [BRAND_MODE]: brand } }),
          band: BANDS[entry.place.band]!,
          order: -1,
          tier: 0,
          declarations,
          ...(entry.negatesDisabled && { negatesDisabled: true as const }),
          source: `brands.${brand}.${entry.source}`,
        });
    }
  }
  return { rules, problems };
}

/** The parts whose `sets` a scoped child changes: the modes' blocks list them for every scope. */
export function setsChanges(parent: readonly PlacedPart[], child: readonly PlacedPart[]): RuleProblem[] {
  const read = (list: readonly PlacedPart[]) => new Map(list.flatMap((p) => p.entries.filter((e) => e.sets !== undefined).map((e) => [`${p.owner.path}\u0000${p.part}\u0000${e.identity}`, { p, e }] as const)));
  const [was, now] = [read(parent), read(child)];
  const text = (x: { e: Placed } | undefined): string => JSON.stringify(Object.entries(x?.e.sets ?? {}).sort());
  return [...new Set([...was.keys(), ...now.keys()])].flatMap((k) => {
    if (text(was.get(k)) === text(now.get(k))) return [];
    const { p, e } = (now.get(k) ?? was.get(k))!;
    return [{ kind: "sets" as const, owner: `${p.owner.path.slice("components.".length)}.${p.part}`, condition: bare(e.condition), source: e.source }];
  });
}
