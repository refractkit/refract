// The overlap error (ADR 0004 d7; plan M1.T5.S3; spec docs/steps/139-m1-t5-s0-components-spec.md §4.3; step 142b): two entries of one tier
// that no refinement orders (tied), that can both match one element, and that set one property to different values, are `cascade.overlap`,
// unless the exact combination entry (a ∧ b) sets that property (P10). `canBothMatch` is conservative: it says "never" only by S0's rules
// 1–5, so an error is never missed for a pair that could meet.
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { cutCondition } from "./components.js";
import { conditionKey, conditionText, type TextOptions } from "./condition.js";
import { authored, breakpointEdges, containerEdges, rangeInterval, refine } from "./order.js";
import type { OrderContext, Ordered, Sortable } from "./order.js";
import { textOptions } from "./places.js";
import type { Placed } from "./places.js";
import type { Condition, Context, StateInfo, StateMember, StateSet, Subject, Within } from "./types.js";

type Map1 = Readonly<Record<string, string | true>> | undefined;
/** Rule 1: one attribute with two values (a bare `data` name, `""`, is "present": it meets any value). */
function mapsExclusive(a: Map1, b: Map1, data: boolean): boolean {
  for (const [k, v] of Object.entries(a ?? {})) {
    const w = b?.[k];
    if (w === undefined || w === v) continue;
    if (data && (v === "" || w === "")) continue;
    return true;
  }
  return false;
}

/** A state's members for rule 2: a core state keeps its native member (never exclusive, but `odd`/`even`); an alias expands its `state` members. */
type Member = { readonly native?: string } & StateMember;
function membersOf(name: string, states: readonly StateInfo[], seen: string[] = []): Member[] {
  const s = states.find((x) => x.name === name);
  if (!s || seen.includes(name)) return [{ native: name }];
  const own = (s.members ?? []).flatMap((m): Member[] => (m.state !== undefined ? membersOf(m.state, states, [...seen, name]) : [m]));
  return s.core ? [{ native: name }, ...own] : own;
}
const asMap = (x: StateMember["aria"]): Map1 =>
  x === undefined ? undefined : typeof x === "string" ? { [x]: "true" } : Array.isArray(x) ? Object.fromEntries((x as readonly string[]).map((k) => [k, "true"])) : (Object.fromEntries(Object.entries(x as Record<string, string | undefined>).map(([k, v]) => [k, v ?? "true"])) as Map1);
const asData = (x: StateMember["data"]): Map1 =>
  x === undefined ? undefined : typeof x === "string" ? { [x]: "" } : Array.isArray(x) ? Object.fromEntries((x as readonly string[]).map((k) => [k, ""])) : (Object.fromEntries(Object.entries(x as Record<string, string | undefined>).map(([k, v]) => [k, v ?? ""])) as Map1);
/** The core structural pairs that never hold together (P9, Q883): a first or only child is always an odd one. */
const NATIVE_EXCLUSIVE = new Set(["even,odd", "even,first", "even,only"]);
function membersExclusive(x: Member, y: Member, oddEven: boolean): boolean {
  if (x.native !== undefined || y.native !== undefined)
    return oddEven && x.native !== undefined && y.native !== undefined && NATIVE_EXCLUSIVE.has([x.native, y.native].sort().join());
  return mapsExclusive(asMap(x.aria), asMap(y.aria), false) || mapsExclusive(asData(x.data), asData(y.data), true);
}
/** Two states never hold together: every member pair is exclusive (rule 1, or a core structural pair, `odd`/`even`, `first`/`even`, `only`/`even`, while the theme extends none of them, P9, Q883). */
function statesExclusive(x: string, y: string, states: readonly StateInfo[]): boolean {
  if (x === y) return false;
  const extended = (n: string) => (states.find((s) => s.name === n)?.members?.length ?? 0) > 0;
  const oddEven = !["odd", "even", "first", "only"].some(extended);
  const mx = membersOf(x, states);
  const my = membersOf(y, states);
  if (mx.length === 0 || my.length === 0) return false;
  return mx.every((a) => my.every((b) => membersExclusive(a, b, oddEven)));
}
/** A state whose every member is exclusive with the other side's own `aria`/`data` maps (an alias against the raw attribute it stands for). */
function stateVsAttributes(x: string, aria: Map1, data: Map1, states: readonly StateInfo[]): boolean {
  if (!aria && !data) return false;
  const mx = membersOf(x, states);
  return mx.length > 0 && mx.every((m) => m.native === undefined && (mapsExclusive(asMap(m.aria), aria, false) || mapsExclusive(asData(m.data), data, true)));
}
function stateSetsExclusive(a: StateSet | undefined, b: StateSet | undefined, states: readonly StateInfo[]): boolean {
  const aAll = a?.all ?? [];
  const bAll = b?.all ?? [];
  if (aAll.some((s) => b?.not?.includes(s)) || bAll.some((s) => a?.not?.includes(s))) return true;
  if (aAll.some((x) => bAll.some((y) => statesExclusive(x, y, states)))) return true;
  // an `any`: every listed state exclusive with the other side
  const anyVs = (any: readonly string[] | undefined, other: readonly string[]) => !!any && other.length > 0 && any.every((x) => other.some((y) => statesExclusive(x, y, states)));
  return anyVs(a?.any, bAll) || anyVs(b?.any, aAll);
}
/** Rule 5 inside one subject: rules 1–2 on its own keys (a `has` inside it is never exclusive: different descendants can satisfy each). */
function subjectsExclusive(a: Subject, b: Subject, states: readonly StateInfo[]): boolean {
  return mapsExclusive(a.aria as Map1, b.aria as Map1, false) || mapsExclusive(a.axis as Map1, b.axis as Map1, false) || stateSetsExclusive(a.state, b.state, states);
}
/** A `within` read that prints as the child chain to the nearest instance (S0 §6): a part of the owner's own component, not a plain `disabled` read. */
const chained = (w: Within, component: string | undefined): boolean =>
  component !== undefined && w.part.startsWith(`${component}.`) && !(JSON.stringify(w.state) === JSON.stringify({ all: ["disabled"] }));

/** S0 §4.3: false when the two conditions never match one element together (rules 1–5); true otherwise (conservative). */
export function canBothMatch(a: Condition, b: Condition, context: Context, component?: string): boolean {
  const states = context.vocabulary.states;
  for (const k of ["axis", "mode", "aria"] as const) if (mapsExclusive(a[k] as Map1, b[k] as Map1, false)) return false;
  if (mapsExclusive(a.data as Map1, b.data as Map1, true)) return false;
  if (stateSetsExclusive(a.state, b.state, states)) return false;
  if ((a.state?.all ?? []).some((x) => stateVsAttributes(x, b.aria as Map1, b.data as Map1, states)) || (b.state?.all ?? []).some((x) => stateVsAttributes(x, a.aria as Map1, a.data as Map1, states))) return false;
  if (a.at && b.at) {
    const ia = rangeInterval(a.at, breakpointEdges(context));
    const ib = rangeInterval(b.at, breakpointEdges(context));
    if (ia && ib && Math.max(ia[0], ib[0]) >= Math.min(ia[1], ib[1])) return false;
  }
  for (const n of Object.keys(a.container ?? {})) {
    const rb = b.container?.[n];
    if (!rb) continue;
    const edges = containerEdges(context, n);
    const ia = rangeInterval(a.container![n]!, edges);
    const ib = rangeInterval(rb, edges);
    if (ia && ib && Math.max(ia[0], ib[0]) >= Math.min(ia[1], ib[1])) return false;
  }
  const env = new Set([...(a.env ?? [])].map((e) => (typeof e === "string" ? e : e.dir)));
  for (const e of b.env ?? []) {
    const k = typeof e === "string" ? e : e.dir;
    const other = { rtl: "ltr", ltr: "rtl", "reduced-motion": "motion-safe", "motion-safe": "reduced-motion" }[k];
    if (other && env.has(other)) return false;
  }
  // rule 5 (Q880): two `within` of one part read through the chain to the nearest instance hold one value each; `has` is never exclusive
  // (two descendants can satisfy two `has`), nor a plain read (an element can sit under two instances)
  const wa = a.within;
  const wb = b.within;
  if (wa && wb && wa.part === wb.part && chained(wa, component) && chained(wb, component) && subjectsExclusive(wa, wb, states)) return false;
  return true;
}

const sameValue = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);

/**
 * The overlap errors of one owner's sorted list (S0 §4.3): each tied pair that can both match, per property they set differently, once,
 * at the later entry, unless the a ∧ b entry sets it. `skip` leaves out a pair already reported elsewhere (two contributions of one mixin:
 * reported at the mixin).
 */
export interface OverlapOptions<E> {
  /** a pair left out (reported elsewhere, or someone else's to order) */
  readonly skip?: (a: E, b: E) => boolean;
  /** called for each reported pair */
  readonly reported?: (a: E, b: E) => void;
  /** a key that reports a pair once across owners (with `seen`), per property */
  readonly dedupe?: (a: E, b: E) => string | undefined;
  readonly seen?: Set<string>;
}
export function findOverlaps<E extends Sortable & { readonly declarations: Placed["declarations"]; readonly source: string; readonly identity: string }>(
  ordered: readonly Ordered<E>[],
  owner: string,
  part: string | undefined,
  o: OrderContext,
  options: OverlapOptions<E> = {},
): Message[] {
  const out: Message[] = [];
  const component = owner.startsWith("components.") ? owner.slice("components.".length) : undefined;
  const texts = textOptions(o.context, component);
  const byIdentity = new Map(ordered.map((x) => [x.entry.identity, x.entry] as const));
  const tiers = new Map<number, Ordered<E>[]>();
  for (const x of ordered) tiers.set(x.tier, [...(tiers.get(x.tier) ?? []), x]);
  for (const tier of tiers.values())
    for (let i = 0; i < tier.length; i++)
      for (let j = i + 1; j < tier.length; j++) {
        const [first, later] = [tier[i]!.entry, tier[j]!.entry];
        if ((first.condition.pseudo ?? "") !== (later.condition.pseudo ?? "")) continue;
        if (refine(first.condition, later.condition, owner, o).result !== 0) continue;
        if (options.skip?.(first, later) || !canBothMatch(first.condition, later.condition, o.context, component)) continue;
        const props = later.declarations.filter((d) => first.declarations.some((x) => x.property === d.property && !sameValue(x.value, d.value))).map((d) => d.property);
        if (props.length === 0) continue;
        const cut = cutCondition(authored(first.condition), authored(later.condition), o.context, component);
        const combo = typeof cut === "object" && !("clash" in cut) ? cut : undefined;
        // the a ∧ b entry clears only when it is a third entry: when b is a ∧ b itself (b narrower than a), b is one side of the tie (P10)
        const comboId = combo ? conditionKey(combo) : undefined;
        const comboEntry = comboId !== undefined && comboId !== first.identity && comboId !== later.identity ? byIdentity.get(comboId) : undefined;
        const ta = conditionText(authored(first.condition), texts);
        const tb = conditionText(authored(later.condition), texts);
        const dk = options.dedupe?.(first, later);
        let any = false;
        for (const p of props) {
          if (comboEntry?.declarations.some((d) => d.property === p)) continue;
          if (dk !== undefined && options.seen) {
            if (options.seen.has(`${dk}\u0000${p}`)) continue;
            options.seen.add(`${dk}\u0000${p}`);
          }
          any = true;
          // two aliases placed after one state tie; naming one in the other's `as` orders them (Q1261)
          const lone = (c: Condition) => {
            const all = (c.state as { all?: readonly string[] } | undefined)?.all;
            return all?.length === 1 ? o.context.vocabulary.states.find((s) => s.name === all[0] && !s.core && s.as !== undefined) : undefined;
          };
          const [sa, sb] = [lone(first.condition), lone(later.condition)];
          const chain = sa && sb && sa.as === sb.as ? `, or order the two states: give ${sb.name} as: "${sa.name}"` : "";
          const fix = combo
            ? `add the entry ${conditionWriteForm(combo, texts)} setting ${p}, or set ${p} in only one of them${chain}`
            : typeof cut === "object" && "clash" in cut && first.condition.within && later.condition.within && first.condition.within.part !== later.condition.within.part
              ? `set ${p} in only one of them, or read one of the two subjects through a state alias, so one entry can hold both`
              : `set ${p} in only one of them`;
          out.push({
            code: "cascade.overlap",
            level: CODES["cascade.overlap"].level,
            path: later.source,
            problem: `${tb} and ${ta} (${first.source}) both set ${p} on ${component ?? owner}${part !== undefined ? `.${part}` : ""} to different values, and neither sorts after the other`,
            fix,
            sources: [{ path: first.source }],
          });
        }
        if (any) options.reported?.(first, later);
      }
  return out;
}

/** The form to write for a condition made of states alone (`state: ["first", "odd"]`, states in state order); the short string for any other. */
function conditionWriteForm(c: Condition, o: TextOptions = {}): string {
  const st = c.state;
  const stateOnly = st?.all !== undefined && st.all.length > 1 && !st.any && !st.not?.length && c.pseudo === undefined && conditionText(c) === conditionText({ state: st } as Condition);
  if (!stateOnly) return conditionText(c, o);
  const names = [...st.all!].sort((a, b) => (o.rank ? o.rank(a) - o.rank(b) : 0) || (a < b ? -1 : a > b ? 1 : 0));
  return `state: [${names.map((n) => JSON.stringify(n)).join(", ")}]`;
}
