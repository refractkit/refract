// What the `values` pass (step 216a) shares between a colour token and any other token: a collector (a token's counts, items and colour rows are kept only when the token is handled), the
// value forms of 0.1 (a tuple, a `{ ref }`, a colour function), a token's `modes` array as 0.2's table (ADR 0002 decision 5) and its `responsive` list as `when` entries.
import { clone, isObj } from "../path.js";
import { toHex } from "../colour.js";
import { isZeroBreakpoint, nextBreakpoint } from "./breakpoint-order.js";
import type { Ctx, Dict, Dropped, ItemKind, Segment } from "../types.js";

export type Ref = { ref: string };
export const isRef = (v: unknown): v is Ref => isObj(v) && typeof v["ref"] === "string" && Object.keys(v).every((k) => k === "ref");
export const isTuple = (v: unknown): v is [number, number, number] => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number");

/** What a token's rewrite says, kept apart until the token is known to be handled: a token that turns out not to be rewritable says nothing. */
export class Acc {
  readonly counts: Record<string, number> = {};
  readonly items: { kind: ItemKind; path: readonly Segment[]; what: string; fix: string; entries?: string[] }[] = [];
  readonly dropped: Dropped[] = [];
  count(kind: string, n = 1): void {
    if (n > 0) this.counts[kind] = (this.counts[kind] ?? 0) + n;
  }
  flush(ctx: Ctx): void {
    for (const [k, n] of Object.entries(this.counts)) ctx.rewrite(k, n);
    for (const i of this.items) ctx.item(i);
    for (const d of this.dropped) ctx.drop(d);
  }
}

/** A plain value: a number, a string or a reference (a tuple is a colour's, handled where the token is one). */
export function plainValue(v: unknown, own?: { domain: string; name: string }): unknown {
  if (typeof v === "number" || typeof v === "string") return v;
  return isRef(v) ? sameProperty(v, own) : undefined;
}

/** A reference with no path is the same property's variant in 0.1 (`{ ref: "hover" }`); 0.2 has no relative references, so it gets its path. */
function sameProperty(v: Ref, own: { domain: string; name: string } | undefined): Ref {
  return own === undefined || v.ref.includes(".") ? clone(v) : { ref: ownPath(own.domain, own.name, v.ref) };
}

const round4 = (n: number): number => Number(n.toFixed(4));

/**
 * 0.1's colour functions as 0.2's modifier list (ADR 0009 decision 5: "`darken`/`lighten`/`setL`/`rotateHue` → `shift`/`adjust`", "alpha 0–100 → 0–1"). `darken n` is `shift: -n`, `lighten n` `shift: n`,
 * `setL l` `adjust: { l }`, `rotateHue h` `adjust: { h }`, `adjust` and its dials stay, `alpha p` (a percent in 0.1) is `alpha: p / 100`. Undefined for a function 0.1 did not have.
 */
export function modifiers(list: unknown, acc: Acc): Dict[] | undefined {
  if (!Array.isArray(list) || list.length === 0) return undefined;
  const out: Dict[] = [];
  for (const m of list) {
    if (!isObj(m) || Object.keys(m).length !== 1) return undefined;
    const fn = Object.keys(m)[0]!;
    const arg = m[fn];
    if (fn === "adjust") {
      if (!isObj(arg)) return undefined;
      out.push({ adjust: clone(arg) });
      continue;
    }
    const n = Number(arg);
    if (typeof arg !== "number" || Number.isNaN(n)) return undefined;
    if (fn === "darken") out.push({ shift: -n });
    else if (fn === "lighten") out.push({ shift: n });
    else if (fn === "setL") out.push({ adjust: { l: n } });
    else if (fn === "rotateHue") out.push({ adjust: { h: n } });
    else if (fn === "alpha") {
      // 0.1 holds a percent to 0-100
      out.push({ alpha: round4(Math.min(100, Math.max(0, n)) / 100) });
      acc.count("alpha");
      continue;
    } else return undefined;
    acc.count("colour-function");
  }
  return out;
}

/** A colour value of 0.1 as 0.2's: a string stays (any CSS colour), a tuple is a hex string, a reference stays, a reference with functions gets its functions rewritten. Undefined when it is none of them. */
export function colourValue(v: unknown, acc: Acc, own?: { domain: string; name: string }): unknown {
  if (typeof v === "string") return v;
  if (isTuple(v)) {
    acc.count("tuple");
    return toHex(v);
  }
  if (isRef(v)) return sameProperty(v, own);
  if (isObj(v) && typeof v["ref"] === "string" && Object.keys(v).every((k) => k === "ref" || k === "modifiers")) {
    const mods = modifiers(v["modifiers"], acc);
    return mods === undefined ? undefined : { ref: own === undefined ? v["ref"] : ownPath(own.domain, own.name, v["ref"]), modifiers: mods };
  }
  return undefined;
}

/** `dark` is the theme mode's value `dark`; `tone.danger` is the mode `tone`'s value `danger` (0.1's "Modes"). */
export function modeOf(s: unknown): [string, string] | undefined {
  if (typeof s !== "string" || s === "") return undefined;
  const dot = s.indexOf(".");
  return dot < 0 ? ["theme", s] : [s.slice(0, dot), s.slice(dot + 1)];
}

/** A reference written without a path means the same property (0.1's "bare name = same property"): the path it has in 0.2. */
export const ownPath = (domain: string, name: string, ref: string | undefined): string => (ref === undefined || ref === "base" ? `${domain}.${name}` : ref.includes(".") ? ref : `${domain}.${name}.${ref}`);

export interface TableResult {
  /** The token's own `modes` table (mode → value → entry). */
  table: Dict;
  /** A mode entry with a `target` belongs to that child: its table by child name. */
  targeted: Map<string, Dict>;
}

/**
 * A token's `modes` array of 0.1 as 0.2's table (ADR 0002 decision 5: "A token's mode values have one spelling: its `modes` table"). An entry is its value (`base`, or a reference with its functions), or
 * `{ base?, <extra>: … }` when it carries extras (`text`). Undefined when an entry is not one this reads (the token keeps its `modes` list, and it is listed).
 */
export function modeTable(entries: unknown, valueOf: (v: unknown) => unknown, domain: string, name: string, acc: Acc, extraKeys: (k: string) => boolean): TableResult | undefined {
  if (!Array.isArray(entries) || entries.length === 0) return undefined;
  const table: Dict = {};
  const targeted = new Map<string, Dict>();
  for (const e of entries) {
    if (!isObj(e)) return undefined;
    const mv = modeOf(e["mode"]);
    if (mv === undefined) return undefined;
    let value: unknown;
    if (typeof e["ref"] === "string") {
      const mods = e["modifiers"];
      if (mods === undefined) value = { ref: ownPath(domain, name, e["ref"]) };
      else {
        const m = modifiers(mods, acc);
        if (m === undefined) return undefined;
        value = { ref: ownPath(domain, name, e["ref"]), modifiers: m };
      }
    } else if (e["base"] !== undefined) {
      value = valueOf(e["base"]);
      if (value === undefined) return undefined;
    }
    const extras: Dict = {};
    for (const [k, x] of Object.entries(e)) {
      if (["mode", "base", "ref", "modifiers", "target"].includes(k)) continue;
      if (!extraKeys(k)) return undefined;
      const xv = valueOf(x);
      if (xv === undefined) return undefined;
      extras[k] = xv;
    }
    const entry: unknown = Object.keys(extras).length === 0 ? value : { ...(value !== undefined && { base: value }), ...extras };
    if (entry === undefined) return undefined;
    const target = e["target"];
    if (target !== undefined && typeof target !== "string") return undefined;
    // a child in token form has no children of its own: an extra on an entry that targets one stays in the list
    if (target !== undefined && Object.keys(extras).length > 0) return undefined;
    const into = target === undefined ? table : (targeted.get(target) ?? targeted.set(target, {}).get(target)!);
    const [mode, val] = mv;
    const cells = (isObj(into[mode]) ? into[mode] : (into[mode] = {})) as Dict;
    cells[val] = entry;
  }
  acc.count("modes", entries.length);
  return { table, targeted };
}

export interface WhenResult {
  /** The token's own `when` list. */
  when: Dict[];
  /** An entry with a `target` is a breakpoint value of that child. */
  targeted: Map<string, Dict[]>;
}

/**
 * A token's `responsive` list as `when` entries (ADR 0009 decision 5: "`responsive` → `when` entries with `at`"). An entry with a `variant` reads that variant (its path), one with a `target` is that child's;
 * `query: "max"` is `{ max }`, `min` the breakpoint from up, and the default (exact) the breakpoint's own window, `{ only }` (Q1263). An entry with an `orientation`, a `mode`, a scale of its own, or a field this does not read leaves the list as it is (undefined).
 */
export function whenList(entries: unknown, valueOf: (v: unknown) => unknown, domain: string, name: string, acc: Acc): WhenResult | undefined {
  if (!Array.isArray(entries) || entries.length === 0) return undefined;
  const when: Dict[] = [];
  const targeted = new Map<string, Dict[]>();
  for (const e of entries) {
    if (!isObj(e) || typeof e["breakpoint"] !== "string") return undefined;
    if (e["query"] !== undefined && e["query"] !== "min" && e["query"] !== "max" && e["query"] !== "exact") return undefined;
    let value: unknown;
    if (typeof e["variant"] === "string") value = { ref: ownPath(domain, name, e["variant"]) };
    else if (e["base"] !== undefined) value = valueOf(e["base"]);
    if (value === undefined) return undefined;
    for (const k of Object.keys(e)) if (!["breakpoint", "query", "base", "variant", "target"].includes(k)) return undefined;
    const bp = e["breakpoint"];
    // 0.1 printed a token's breakpoint value in the breakpoint's own window (its default query is exact): `only`; min is from the breakpoint up, max up to it (Q1263)
    // the zero-width breakpoint is not written (Q1266): its own window is up to the next breakpoint; from it up or below it has no `when` form, so the list stays and is listed
    let at: unknown = e["query"] === "max" ? { max: bp } : e["query"] === "min" ? bp : { only: bp };
    if (isZeroBreakpoint(bp)) {
      const next = nextBreakpoint(bp);
      if (e["query"] === "min" || e["query"] === "max" || next === undefined) return undefined;
      at = { max: next };
    }
    const entry: Dict = { if: { at }, value };
    if (e["target"] === undefined) when.push(entry);
    else if (typeof e["target"] === "string") (targeted.get(e["target"]) ?? targeted.set(e["target"], []).get(e["target"])!).push(entry);
    else return undefined;
  }
  acc.count("responsive", entries.length);
  return { when, targeted };
}

/** A child of a token written in token form (`{ base, modes?, when? }`) from the value it had and the mode and breakpoint entries that target it. */
export function childForm(value: unknown, modes: Dict | undefined, when: Dict[] | undefined): unknown {
  if (modes === undefined && when === undefined) return value;
  const out: Dict = {};
  if (value !== undefined) out["base"] = value;
  if (modes !== undefined) out["modes"] = modes;
  if (when !== undefined) out["when"] = when;
  return out;
}
