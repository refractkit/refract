// Responsive axes (ADR 0004 decision 1 "Responsive axis", Q399, Q426, Q530–Q540; plan M1.T5.S13, spec docs/steps/155-m1-t5-s13-axis-forms.md).
// `size: { $responsive: true, … }` also reads `data-<prefix>-<component>-size-<bp>` from that breakpoint up. Each breakpoint attribute is a
// generated axis `size-<bp>` marked `responsive: { axis, breakpoint }` in `context.axes` (Q918; same values, an on/off axis's are "true"/"false",
// Q919; no default), so `resolve()` and the printers need nothing new: its rules are ordinary entries conditioned on the generated axis and
// `at: { min: <bp> }`, ordered after the plain-attribute rules by the order pass (`responsiveOrder`).
// For each property any value of the axis sets (under any state, in `vars`, through a mixin, on any carrying part) every value's breakpoint rule
// declares it: the value's own; else the base's whole entry set for it at that state (its plain value and each `at`/container entry, restated
// under the breakpoint, Q539), every base declaration whose longhands meet the property's (Q540); `revert-layer` first for the longhands no base
// declaration covers (Q530, Q534). Declarations print in the properties' order, a shorthand before a longhand it overlaps.
import { CODES } from "../messages/codes.js";
import type { Message } from "../messages/index.js";
import { isPlain } from "../schema/builder.js";
import { formatPath } from "../schema/path.js";
import { horizontalOf, isLeaf, overlapsHorizontal } from "./longhands.js";
import { canonicalize, conditionKey } from "./condition.js";
import type { Entry } from "./components.js";
import { boundPx } from "./bound-px.js";
import type { AxisInfo, Condition, Context, Declaration, Range } from "./types.js";

type Dict = Record<string, unknown>;
const sub = (base: string, ...keys: (string | number)[]): string => base + formatPath(["_", ...keys]).slice(1);
const q = (s: string): string => JSON.stringify(s);

export interface Responsive {
  /** The breakpoint rules, as entries (appended after the lowered entries: entry order never decides a winner). */
  readonly entries: readonly Entry[];
  readonly messages: readonly Message[];
  /** The generated axes per owner path (`components.button` → `size-md`). */
  readonly axes: Readonly<Record<string, Record<string, AxisInfo>>>;
}

interface Axis { name: string; values: string[]; bps: string[]; path: string }

/** The responsive axes of a component as written: `$responsive` (`responsive` in the long form) `true` or a breakpoint list (Q426). */
function responsiveAxes(c: Dict, base: string, breakpoints: readonly string[]): Axis[] {
  if (!isPlain(c["axes"])) return [];
  const out: Axis[] = [];
  for (const [name, raw] of Object.entries(c["axes"] as Dict)) {
    if (!isPlain(raw)) continue;
    const long = "values" in raw;
    const r = raw[long ? "responsive" : "$responsive"];
    if (r === undefined || r === false) continue;
    const path = sub(base, "axes", name, long ? "responsive" : "$responsive");
    // an unknown name in a list is the breakpoint check's (`build.breakpoint-unknown`); it is skipped here
    const bps = r === true ? [...breakpoints] : Array.isArray(r) ? breakpoints.filter((b) => r.map(String).includes(b)) : [];
    if (bps.length === 0) continue;
    const values = (long ? (Array.isArray(raw["values"]) ? (raw["values"] as unknown[]) : []) : Object.keys(raw).filter((k) => !k.startsWith("$"))).map(String);
    out.push({ name, values: values.length === 1 && values[0] === "true" ? ["true", "false"] : values, bps, path });
  }
  return out;
}

/** The condition without `axis[a]` (directly or in a `within` on the carrier). */
function withoutAxis(c: Condition, a: string): Condition {
  const r: Dict = { ...c };
  if (c.axis && a in c.axis) {
    const { [a]: _, ...rest } = c.axis as Record<string, unknown>;
    if (Object.keys(rest).length > 0) r["axis"] = rest; else delete r["axis"];
  }
  if (c.within?.axis && a in c.within.axis) {
    const { [a]: _, ...rest } = c.within.axis as Record<string, unknown>;
    const w: Dict = { ...c.within };
    if (Object.keys(rest).length > 0) w["axis"] = rest; else delete w["axis"];
    if (Object.keys(w).length === 1 && "part" in w) delete r["within"]; else r["within"] = w;
  }
  return r as Condition;
}
const axisValue = (c: Condition, a: string): string | undefined => {
  const v = c.axis && a in c.axis ? (c.axis as Dict)[a] : c.within?.axis && a in c.within.axis ? (c.within.axis as Dict)[a] : undefined;
  return v === undefined ? undefined : String(v);
};
const stripped = (c: Condition): Condition => { const { at: _a, container: _c, ...rest } = c as Dict; return rest as Condition; };

/** `r ∩ [bp, ∞)` by px (a bound is a breakpoint name or a literal width); undefined when empty. */
function intersect(r: (Range & { only?: string }) | undefined, bp: string, context: Pick<Context, "breakpoints">): Range | undefined {
  const at = boundPx(bp, context) ?? 0;
  const px = (n: string): number => boundPx(n, context) ?? 0;
  if (r === undefined) return { min: bp };
  if (r.only !== undefined) return px(r.only) >= at ? r : undefined;
  const min = r.min !== undefined && px(r.min) > at ? r.min : bp;
  if (r.max !== undefined && px(r.max) <= px(min)) return undefined;
  return { ...r, min };
}

const revert: Declaration["value"] = { kind: "literal", value: { kind: "css", text: "revert-layer" } } as Declaration["value"];

/** A part's entries with each `use` folded in (the mixin's declarations first, under the AND of both conditions), so a mixin's property counts (S13). */
function withMixins(own: readonly Entry[], all: readonly Entry[]): Entry[] {
  const mixin = (path: string, depth: number): Entry[] => (depth > 8 ? [] : all.filter((m) => m.owner.kind === "mixin" && m.owner.path === path).flatMap((m) => [...(m.use ?? []).flatMap((u) => mixin(u, depth + 1)), m]));
  const and = (a: Condition, b: Condition): Condition | undefined => (Object.keys(b).some((k) => k in a) ? undefined : ({ ...a, ...b } as Condition));
  return own.flatMap((e) => {
    const folded = (e.use ?? []).flatMap((u) => mixin(u, 0)).flatMap((m) => {
      const c = Object.keys(m.condition).length === 0 ? e.condition : and(e.condition, m.condition);
      return c === undefined ? [] : [{ ...e, condition: c, declarations: m.declarations, use: undefined }];
    });
    return [...folded, { ...e, use: undefined }];
  });
}

/**
 * The breakpoint rules of every responsive axis (S13), the generated axes, and the clash error (`size-md` beside a responsive `size`). `entries`
 * are the lowered entries (S1), mixins included; the breakpoints are the context's, in width order.
 */
export function responsive(raw: Dict, entries: readonly Entry[], context: Pick<Context, "breakpoints">): Responsive {
  const order = context.breakpoints.map((b) => b.name);
  const messages: Message[] = [];
  const out: Entry[] = [];
  const axes: Record<string, Record<string, AxisInfo>> = {};
  const comps = isPlain(raw["components"]) ? (raw["components"] as Dict) : {};
  for (const [name, c] of Object.entries(comps)) {
    if (name === "mixins" || !isPlain(c)) continue;
    const base = sub("components", name);
    const list = responsiveAxes(c, base, order);
    if (list.length === 0) continue;
    const written = Object.keys(isPlain(c["axes"]) ? (c["axes"] as Dict) : {});
    const own = withMixins(entries.filter((e) => e.owner.kind === "part" && e.owner.path === base), entries);
    let next = written.length;
    for (const ax of list) {
      const generated = ax.bps.map((bp) => `${ax.name}-${bp}`);
      const clash = written.filter((w) => generated.includes(w));
      for (const w of clash)
        messages.push({ code: "name.clash", level: CODES["name.clash"].level, path: sub(base, "axes", w), problem: `the axis ${q(w)} and the responsive axis ${q(ax.name)} would both write the attribute data-…-${name}-${w}`, fix: `rename ${q(w)}, or limit ${q(ax.name)}'s $responsive to the other breakpoints` });
      if (clash.length > 0) continue;
      const reg = (axes[base] ??= {});
      ax.bps.forEach((bp, i) => { reg[generated[i]!] = { values: ax.values, order: next++, responsive: { axis: ax.name, breakpoint: bp } }; });
      // the slots: (part, the condition without the axis and without `at`/container) → every property any value sets there
      const valued = own.filter((e) => axisValue(e.condition, ax.name) !== undefined);
      const slots = new Map<string, { part: string; rest: Condition; props: string[]; within?: string }>();
      for (const e of valued) {
        const rest = stripped(withoutAxis(e.condition, ax.name));
        const key = `${e.part}\u0000${conditionKey(rest)}`;
        const s = slots.get(key) ?? { part: e.part!, rest, props: [], ...(e.condition.within?.axis && ax.name in e.condition.within.axis && { within: e.condition.within.part }) };
        for (const d of e.declarations) if (!s.props.includes(d.property)) s.props.push(d.property);
        slots.set(key, s);
      }
      for (const [bi, bp] of ax.bps.entries()) {
        const g = generated[bi]!;
        for (const v of ax.values) {
          // target (part × condition) → declarations by property: rank 0 revert, 1 base, 2 own; `weight` keeps the narrower base `at` when two collapse
          type Put = { d: Declaration; rank: number; weight: number };
          const targets = new Map<string, { part: string; cond: Condition; decls: Map<string, Put>; props: string[] }>();
          for (const [, s] of slots) {
            const put = (cond: Condition | undefined, d: Declaration, rank: number, weight = 0): void => {
              if (cond === undefined) return;
              const cc = canonicalize(cond, { component: name });
              const k = `${s.part}\u0000${conditionKey(cc)}`;
              const t = targets.get(k) ?? { part: s.part, cond: cc, decls: new Map<string, Put>(), props: s.props };
              const had = t.decls.get(d.property);
              if (had === undefined || had.rank < rank || (had.rank === rank && had.weight <= weight)) t.decls.set(d.property, { d, rank, weight });
              targets.set(k, t);
            };
            // the generated axis read: on the part itself when it carries the axis, else through a `within` on the carrier
            const read = (cc: Condition): Condition | undefined => {
              const at = intersect(cc.at as Range | undefined, bp, context);
              if (at === undefined) return undefined;
              const r: Dict = { ...cc, at };
              if (s.within === undefined) r["axis"] = { ...(cc.axis ?? {}), [g]: v };
              else if (cc.within === undefined || cc.within.part === s.within) r["within"] = { ...(cc.within ?? { part: s.within }), axis: { ...(cc.within?.axis ?? {}), [g]: v } };
              else return undefined;
              return r as Condition;
            };
            const atWeight = (cc: Condition): number => (cc.at?.min !== undefined ? (boundPx(cc.at.min, context) ?? 0) + 1 : (cc.at as { only?: string } | undefined)?.only !== undefined ? (boundPx((cc.at as { only: string }).only, context) ?? 0) + 1 : 0);
            const key = conditionKey(s.rest);
            const mine = valued.filter((e) => e.part === s.part && axisValue(e.condition, ax.name) === v && conditionKey(stripped(withoutAxis(e.condition, ax.name))) === key);
            const baseSet = own.filter((e) => e.part === s.part && axisValue(e.condition, ax.name) === undefined && conditionKey(stripped(e.condition)) === key);
            for (const p of s.props) {
              const plainOwn = mine.some((e) => e.condition.at === undefined && e.condition.container === undefined && e.declarations.some((d) => d.property === p));
              const plain = (e: Entry): boolean => e.condition.at === undefined && e.condition.container === undefined;
              // the base's entry set meeting p's longhands (horizontal-tb, Q941), in order (Q539, Q540)
              const bdecls = baseSet.flatMap((e) => e.declarations.filter((d) => overlapsHorizontal(d.property, p)).map((d) => [e, d] as const));
              if (!plainOwn) {
                // revert-layer first for any longhand none of it covers; `all` is covered only by a base `all` (M3)
                const covered = new Set(bdecls.filter(([e]) => plain(e)).flatMap(([, d]) => [...horizontalOf(d.property)]));
                const uncovered = !covered.has("all") && (p === "all" || [...horizontalOf(p)].some((l) => isLeaf(l) && !covered.has(l)));
                if (uncovered) put(read(s.rest), { property: p, value: revert, source: ax.path }, 0);
                for (const [e, d] of bdecls) put(read(e.condition), d, 1, atWeight(e.condition));
              } else {
                // the value's own longhand under a base shorthand that covers it: the shorthand is restated first (Q540, open 2)
                const leaves = [...horizontalOf(p)].filter(isLeaf);
                const covers = (q: string): boolean => q === "all" || (p !== "all" && leaves.length > 0 && leaves.every((l) => horizontalOf(q).has(l)));
                for (const [e, d] of bdecls)
                  if (d.property !== p && covers(d.property)) {
                    put(read(e.condition), d, 1, atWeight(e.condition));
                    // under a base `at` the value's own longhand is restated after it too, so it still wins there
                    if (!plain(e)) for (const m of mine) if (plain(m)) for (const o of m.declarations) if (o.property === p) put(read(e.condition), o, 2, atWeight(e.condition));
                  }
              }
              for (const e of mine) for (const d of e.declarations) if (d.property === p) put(read(withoutAxis(e.condition, ax.name)), d, 2, atWeight(e.condition));
            }
          }
          for (const [, t] of targets) {
            // the properties' order; a declaration sits after every property it overlaps, so a shorthand's revert comes before a longhand of it
            // `all` first: it resets every other declaration of the rule (M3)
            const idx = (d: Declaration): number => (d.property === "all" ? -2 : Math.max(-1, ...t.props.map((p, i) => (p !== "all" && overlapsHorizontal(p, d.property) ? i : -1))));
            const decls = [...t.decls.values()].map((x) => ({ ...x, i: idx(x.d) })).sort((a, b) => a.i - b.i || a.rank - b.rank).map((x) => x.d);
            out.push({ owner: { kind: "part", path: base }, part: t.part, condition: t.cond, declarations: decls, source: ax.path });
          }
        }
      }
    }
  }
  return { entries: out, messages, axes };
}
