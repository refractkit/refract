// The forced-colors fix (A0004.7, A0007.6; step 159 §4, ported from 0.1's `forcedColorsFix`; M1.T6.S4): derived from the composed part rules, off unless the instance sets `forcedColors: true`. For a rule that
// draws a focus ring with a `boxShadow` and no outline: a transparent outline as wide as the ring (forced colours drop shadows; the outline stays); for a rule that paints a background where the part has no
// border or outline: a transparent 1px edge. The fixes are rules of the `forced-colors` env: `layerOf` routes them to `refract.env.parts`. A part's own `forced-colors` entry replaces the derived
// declarations for the properties it sets (E13). Values are read at the mode defaults; anything unknown counts as painting, as 0.1's unresolved `var()` did.
import type { Condition, Core, EntryValue, Expr, Rule, StateInfo, ThemeModel } from "@theme-registry/refract/adapter";
import { CORE_STATE_MEMBERS } from "@theme-registry/refract/adapter";
import { selector } from "./selectors.js";
import type { PrintedSelector } from "./selectors.js";

/** A derived fix: its kind decides the print order (edges first, rings last) and which fixes share a selector list; `rule` is the entry's own rule with the `forced-colors` env added and the derived declarations. */
export interface Fix {
  readonly kind: "edge" | "ring";
  readonly rule: Rule;
  readonly selectors: readonly PrintedSelector[];
}

const EMPTY = new Set(["none", "0", "0px", "transparent", "initial", "unset", "inherit", "revert", "revert-layer"]);
const FOCUS = new Set(["focus", "focusVisible", "focusWithin"]);
const FORCED = "forced-colors";
const lit = (text: string): Expr => ({ kind: "literal", value: { kind: "string", value: text } });
const camel = (p: string): string => p.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
/** A condition without its `env` and the disabled negation: two entries of one situation read alike. */
const situation = (c: Condition): string => JSON.stringify({ ...c, env: undefined, state: c.state === undefined ? undefined : { all: c.state.all, any: c.state.any } });

type Value = EntryValue | undefined;

/** The CSS text of a plain value (a keyword, a length, a number), else undefined. */
function textOf(v: Value): string | undefined {
  if (v === undefined) return undefined;
  const x = v as { kind: string; value?: unknown; unit?: string; text?: string };
  if (x.kind === "css") return x.text;
  if (x.kind === "length") return `${x.value as number}${x.unit ?? "px"}`;
  if (x.kind === "number") return String(x.value);
  if (typeof x.value === "string") return x.value;
  return undefined;
}

/** Whether a value at the defaults draws something (E2): an unknown one does; a colour of alpha 0 does not (0.2 deviation: 0.1 compared the word). */
function paints(v: Value): boolean {
  if (v === undefined) return true;
  const x = v as { kind: string; value?: unknown };
  if (x.kind === "color" && typeof x.value === "object" && x.value !== null) return (x.value as { alpha: number }).alpha > 0;
  if (x.kind === "length" || x.kind === "number") return x.value !== 0;
  const t = textOf(v);
  return t === undefined || !EMPTY.has(t.trim().toLowerCase());
}

/** What a property holds in one rule: its value at the mode defaults (`UNSET`: a varying declaration nothing covers there), every value it can take (a varying declaration's cells, M2/Q945), and its expression. */
const UNSET = Symbol("unset");
interface Prop {
  readonly at: Value | typeof UNSET;
  readonly all: readonly Value[];
  readonly expr?: Expr;
}
const paintsAt = (v: Value | typeof UNSET): boolean => v !== UNSET && paints(v);
const LENGTH = /^(-?\d*\.?\d+)(px|rem|em)?$/;

/**
 * The fixes (E1-E13, step 159 §4.3) of the composed part rules, in `composed` order, each with its selectors. A fix is a `Rule` of the part's owner whose condition is the entry's plus `env: ["forced-colors"]`
 * and whose declarations are the derived ones, so `layerOf` routes it to `refract.env.parts` and `selector` prints it. `rootSize` converts a `rem` spread for the comparison (D14).
 *
 * D13 and the `selected` core state: `selected` is `[aria-selected="true"]` and `option:checked`; only a member that is a plain pseudo-class (`:hover`, `:required`) makes the state print as one, so a `selected` entry
 * keeps its edge (0.1's `[aria-selected]` case; §6 names it). A headless library's own elements (`guard`, `native: "outside"`) follow T5.S12.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export function forcedColorsFixes(model: ThemeModel, core: Core, composed: readonly Rule[], opts: { prefix: string; rootSize?: number }): Fix[] {
  const rootSize = opts.rootSize ?? 16;
  const states = new Map<string, StateInfo>(model.context.vocabulary.states.map((s) => [s.name, s]));
  const defaults = (modes: readonly string[]): Record<string, string | boolean> => Object.fromEntries(modes.map((m) => [m, (() => { const i = model.context.modes[m]; return i?.kind === "values" ? i.default : false; })()]));

  /** A value at the mode defaults; undefined when it is not known without the cascade. */
  const valueOf = (e: Expr): Value => {
    switch (e.kind) {
      case "literal":
        return e.value as EntryValue;
      case "ref":
        return core.valueAt(model, e.path);
      case "struct":
        return { kind: e.valueKind, value: e.layers.map((l) => Object.fromEntries(Object.entries(l).map(([k, f]) => [k, valueOf(f)]))) } as unknown as EntryValue;
      default:
        return undefined;
    }
  };
  const entries = new Map(core.values(model).map((e) => [e.path, e]));
  /** Every value an expression can take: a token's value at the defaults and in each of its mode and breakpoint cells (M2, Q945); anything else its one value. */
  const allOf = (e: Expr): Value[] => {
    const t = e.kind === "ref" ? entries.get(e.path) : undefined;
    return t === undefined ? [valueOf(e)] : [valueOf(e), ...t.modes.map((m) => m.value), ...t.when.map((w) => w.value)];
  };
  /** A rule's properties: a plain declaration, or a varying one read at the defaults and over every cell. */
  const props = (r: Rule): Map<string, Prop> => {
    const m = new Map<string, Prop>();
    for (const d of r.declarations) {
      const v = valueOf(d.value);
      m.set(camel(d.property), { at: v, all: allOf(d.value), expr: d.value });
    }
    for (const v of r.varying ?? []) {
      const leaf = core.varyingAt(v, defaults(v.modes));
      const cells = [...v.cells.map((c) => c.value), ...(v.base !== undefined ? [v.base] : [])].flatMap(allOf);
      m.set(camel(v.property), { at: leaf.kind === "value" ? valueOf(leaf.value) : UNSET, all: cells, ...(leaf.kind === "value" && { expr: leaf.value }) });
    }
    return m;
  };
  const meets = (names: readonly string[]) => (p: string): boolean => names.some((n) => p === n || core.overlaps(p, n));
  const isOutline = meets(["outlineStyle", "outlineWidth"]);
  const isBackground = meets(["backgroundColor", "backgroundImage"]);
  const setsAt = (m: Map<string, Prop>, test: (p: string) => boolean): boolean => [...m].some(([p, x]) => test(p) && paintsAt(x.at));
  const setsAny = (m: Map<string, Prop>, test: (p: string) => boolean): boolean => [...m].some(([p, x]) => test(p) && x.all.some(paints));

  const focusState = (name: string, seen: readonly string[] = []): boolean => {
    if (FOCUS.has(name)) return true;
    const info = states.get(name);
    if (info === undefined || seen.includes(name)) return false;
    return (info.as !== undefined && FOCUS.has(info.as)) || (info.members ?? []).some((m) => m.state !== undefined && focusState(m.state, [...seen, name]));
  };
  /** A state that prints as a pseudo-class (D13): a core state with a native `:` member, or an alias with such a member; aria, data and class members print as attributes. */
  const pseudoState = (name: string, seen: readonly string[] = []): boolean => {
    const info = states.get(name);
    if (info === undefined || seen.includes(name)) return false;
    return (info.core && (CORE_STATE_MEMBERS[name] ?? []).some((s) => s.startsWith(":"))) || (info.members ?? []).some((m) => m.state !== undefined && pseudoState(m.state, [...seen, name]));
  };
  type Names = { all?: readonly string[]; any?: readonly string[] } | undefined;
  const anyOf = (s: Names, f: (n: string) => boolean): boolean => [...(s?.all ?? []), ...(s?.any ?? [])].some((n) => f(n));
  const isFocus = (c: Condition): boolean => [c.state, c.has?.state, c.within?.state, c.within?.has?.state].some((s) => anyOf(s, (n) => focusState(n)));
  const pseudoClass = (c: Condition): boolean => [c.state, c.within?.state].some((s) => anyOf(s, (n) => pseudoState(n))) || c.has !== undefined || c.within?.has !== undefined;

  /** E7: the widest positive spread over the layers of every value (a varying declaration's cells too), as written (`rem` compares by the root size, `em` by 16); none: 2px. A spread is a number (px), a length, or a length written as a string. */
  const ringWidth = (values: readonly Value[]): string => {
    let best = 0;
    let text = "2px";
    for (const v of values) {
      const x = v as { kind?: string; value?: unknown } | undefined;
      if (x?.kind !== "shadow" || !Array.isArray(x.value)) continue;
      for (const l of x.value as Record<string, Value>[]) {
        const s = l["spread"] as { kind?: string; value?: unknown; unit?: string } | undefined;
        let n: number;
        let unit: string;
        if (typeof s?.value === "number") {
          n = s.value;
          unit = s.kind === "length" ? (s.unit ?? "px") : "px";
        }
        else if (typeof s?.value === "string" && LENGTH.test(s.value.trim())) {
          const m = LENGTH.exec(s.value.trim())!;
          n = Number(m[1]);
          unit = m[2] ?? "px";
        } else continue;
        const px = unit === "rem" ? n * rootSize : unit === "em" ? n * 16 : unit === "px" ? n : undefined;
        if (px !== undefined && px > best) {
          best = px;
          text = `${n}${unit}`;
        }
      }
    }
    return text;
  };

  const key = (r: Rule): string => `${r.owner.path}/${r.part ?? "root"}`;
  const byPart = new Map<string, Rule[]>();
  for (const r of composed) if (r.owner.kind === "part") byPart.set(key(r), [...(byPart.get(key(r)) ?? []), r]);
  const mapIn = (x: unknown, y: unknown): boolean => Object.entries((x ?? {}) as Record<string, unknown>).every(([k, v]) => y !== undefined && JSON.stringify((y as Record<string, unknown>)[k]) === JSON.stringify(v));
  /** Every key of `c` holds in `of` (D19): maps by name, the state list as a set, the rest equal. */
  const subset = (c: Condition, of: Condition): boolean => {
    for (const k of Object.keys(c) as (keyof Condition)[]) {
      if (k === "state") continue;
      if (k === "axis" || k === "mode" || k === "aria" || k === "data") {
        if (!mapIn(c[k], of[k])) return false;
      } else if (JSON.stringify(c[k]) !== JSON.stringify(of[k])) return false;
    }
    if (c.state?.any !== undefined) return false;
    const all = new Set(of.state?.all ?? []);
    return (c.state?.all ?? []).every((s) => all.has(s));
  };
  const bare = (c: Condition): Condition => {
    if (c.state?.not === undefined) return c;
    const { not: _n, ...state } = c.state;
    const { state: _s, ...rest } = c;
    return (Object.keys(state).length > 0 ? { ...rest, state } : rest) as Condition;
  };
  // D19, M4: the border and outline width/style longhands, folded over the entries that apply together in cascade order: a later value that paints sets one, a later one that does not (`border: none`) clears it
  const edgeLonghands = new Set(["borderWidth", "borderStyle", "borderBlockWidth", "borderBlockStyle", "borderInlineWidth", "borderInlineStyle", "outlineStyle", "outlineWidth"].flatMap((p) => [...core.longhandsOf(p)]));
  const cascade = (a: Rule, b: Rule): number => {
    const ka = core.cascadeKey(model, a);
    const kb = core.cascadeKey(model, b);
    for (let i = 0; i < Math.max(ka.length, kb.length); i++) if ((ka[i] ?? 0) !== (kb[i] ?? 0)) return (ka[i] ?? 0) - (kb[i] ?? 0);
    return a.order - b.order;
  };
  const hasEdge = (entries: readonly Rule[], only: (longhand: string) => boolean = () => true): boolean => {
    const state = new Map<string, boolean>();
    for (const x of [...entries].sort(cascade)) for (const [p, v] of props(x)) for (const l of core.longhandsOf(p)) if (edgeLonghands.has(l) && only(l)) state.set(l, paintsAt(v.at));
    return [...state.values()].some(Boolean);
  };
  /** E13, Q946: an own forced-colors property takes the place of a derived one it covers: the same property, or a shorthand over all its longhands (`outline` over `outlineOffset` too: it resets the outline whole). */
  const covers = (own: string, derived: string): boolean => own === derived || (own === "outline" && derived === "outlineOffset") || ([...core.longhandsOf(derived)].length > 0 && [...core.longhandsOf(derived)].every((l) => core.longhandsOf(own).has(l)));
  /** An own `outlineOffset` (or none: 0) as the expression the fix prints: a bare number is px, a reference stays `var()`. */
  const offsetOf = (p: Prop | undefined): Expr => {
    const e = p?.expr;
    if (e === undefined) return lit("0");
    if (e.kind === "literal" && e.value.kind === "number") return e.value.value === 0 ? lit("0") : { kind: "literal", value: { kind: "length", value: e.value.value as number, unit: "px" } };
    return e;
  };

  const out: Fix[] = [];
  for (const r of composed) {
    if (r.owner.kind !== "part") continue; // E1, D15
    const c = r.condition;
    if (c.at !== undefined || c.container !== undefined || c.env !== undefined) continue; // E1
    const own = props(r);
    if (setsAt(own, isOutline)) continue; // E3
    let kind: Fix["kind"];
    let decls: readonly (readonly [string, Expr])[];
    if (isFocus(c)) {
      // E4-E7
      const shadow = own.get("boxShadow");
      if (shadow === undefined || !shadow.all.some(paints)) continue;
      kind = "ring";
      decls = [["outline", lit(`${ringWidth(shadow.all)} solid transparent`)], ["outlineOffset", offsetOf(own.get("outlineOffset"))]];
    } else {
      if (pseudoClass(c)) continue; // E8
      if (!setsAny(own, isBackground)) continue; // E9
      const together = (byPart.get(key(r)) ?? []).filter((x) => x === r || (x.condition.env === undefined && subset(bare(x.condition), bare(c))));
      if (hasEdge(together)) continue; // D19
      kind = "edge";
      decls = [["outline", lit("1px solid transparent")], ["outlineOffset", lit("-1px")]];
    }
    // E13: the part's own forced-colors entry for this situation takes the place of the derived declarations it covers; an own border or outline serves an edge's whole purpose
    const forcedRules = (byPart.get(key(r)) ?? []).filter((x) => JSON.stringify(x.condition.env) === JSON.stringify([FORCED]) && situation(x.condition) === situation(c));
    const ownProps = forcedRules.flatMap((x) => [...props(x).keys()]);
    // an own border or outline serves an edge's purpose only when it draws: folded with the entries that apply together, per longhand at the defaults, a style that paints (a width alone draws nothing)
    const serves = kind === "edge" && forcedRules.length > 0 && hasEdge([...(byPart.get(key(r)) ?? []).filter((x) => x === r || (x.condition.env === undefined && subset(bare(x.condition), bare(c)))), ...forcedRules], (l) => /style$/i.test(l.replace(/-/g, "")));
    const kept = serves ? [] : decls.filter(([p]) => !ownProps.some((o) => covers(o, p)));
    if (kept.length === 0) continue;
    const { use: _use, varying: _varying, ...head } = r;
    const fix: Rule = { ...head, condition: { ...c, env: [FORCED] }, order: -1, declarations: kept.map(([property, value]) => ({ property, value, source: r.source })) };
    const selectors = selector(fix, model, core, { prefix: opts.prefix });
    if (selectors !== undefined) out.push({ kind, rule: fix, selectors });
  }
  return out;
}
