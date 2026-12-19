// M1.T5.S10 (step 150a): `entries()`, `resolve()` and `contexts()` over the finished model (ADR 0010 decisions 10 and 13, ADR 0001 decision 5; the P8 probe,
// `scratch/probes-0.2/p8-rn/resolve.mjs`, Q588–Q590). The order is the model's: `Rule.order` is the full rank among a part's rules (bands, the env layer
// after every band, keys, ties; Q897), so entries sort on it alone and nothing here re-derives the comparator. Q238 is the model's too (`not` on the
// condition, `negatesDisabled` on an `any`/alias rule, `read.excludeDisabled` on a `within` read). A `Varying` (T5.S8) writes its leaf under the context's
// modes where it sits among the rule's declarations (`at`): a value; a fallback reads the lower carrier's variable (its leaf, recursively); `unlisted` is
// `revert-layer`: every winner of the property from the same cascade layer goes (Q890). A non-root part sits in its component's root (Q900).
import { valueAt } from "../build/readers.js";
import { varyingAt } from "../model/varying-at.js";
import type { Band, Computed, Condition, Expr, Rule, Source, StateInfo, Subject, ThemeModel, Varying } from "../model/types.js";

type Mode = string | boolean;
type Facts = { readonly axes?: Readonly<Record<string, string | boolean>>; readonly states?: readonly string[]; readonly aria?: Readonly<Record<string, string>> };
/** An ancestor or descendant part (qualified, `menu.root`) with what holds on it. */
export type PartFacts = Facts & { readonly part: string };
/**
 * A rendering context of one part (ADR 0010 decision 10): what holds on the element and its ancestors. Absent fields take their defaults (axes and modes their
 * defaults, no states). States are state names (`hover`, an alias's members; an alias name given directly holds, but not on a disabled part, Q238); `aria`
 * matches only an entry's `aria` condition, not the core states or alias members spelled as aria (pass the state).
 */
export interface PartContext extends Facts {
  readonly modes?: Readonly<Record<string, Mode>>;
  readonly data?: Readonly<Record<string, string>>;
  /** Ancestor parts, outer to inner. A non-root part's own root is added (innermost) when absent (Q900). */
  readonly ancestors?: readonly PartFacts[];
  /** Descendants the part holds (`has`). */
  readonly has?: readonly PartFacts[];
  /** The viewport width in px (`at`); absent: no `at` entry holds. */
  readonly width?: number;
  /** Container widths in px by name (`container`). */
  readonly containers?: Readonly<Record<string, number>>;
  /** Env conditions in force (`reduced-motion`, `print`, …). */
  readonly env?: readonly string[];
  readonly dir?: "ltr" | "rtl";
  /** The pseudo-element box (`before`); absent: the element itself. */
  readonly pseudo?: string;
}
/** One declaration of an entry, in written order: a value, or a `Varying` whose leaf the context's modes pick. */
export type EntryDeclaration = { readonly property: string; readonly value: Expr } | { readonly property: string; readonly varying: Varying };
/**
 * One entry of a part (Q588; ADR 0010 decision 10): its condition (`when`), its plain declarations (`style`, longhands, mixins first) and the full written
 * order with varyings (`declarations`), its place in the order. A consumer merges them with `core.mergeEntries`; the flags are the model's Q238 forms.
 */
export interface PartEntry {
  readonly when: Condition;
  /** An `any`/alias entry whose pointer members do not hold on a disabled part (Q238, Q496). */
  readonly negatesDisabled?: true;
  /** The `within` read does not hold on a disabled subject (question 208, Q887). */
  readonly excludesDisabled?: true;
  readonly style: Readonly<Record<string, Expr>>;
  readonly declarations: readonly EntryDeclaration[];
  readonly band: Band;
  readonly order: number;
  readonly tier: number;
  readonly source: Source;
}
/** A winner of `resolve()`: the typed value (`unresolved` with the expression when core cannot give one: a derivation or join in a declaration, a structured value, an external), its source, `inherited` from an ancestor part. */
export interface Resolved {
  readonly property: string;
  readonly value: Computed | { readonly kind: "unresolved"; readonly expr: Expr };
  readonly source: Source;
  readonly inherited?: true;
}

// ------------------------------------------------------------------ shorthands
const SIDES = ["Top", "Right", "Bottom", "Left"];
const CORNERS = ["borderStartStartRadius", "borderStartEndRadius", "borderEndEndRadius", "borderEndStartRadius"];
/** Box shorthands: the longhands in CSS's 1–4 value order (top right bottom left; corners start-start, start-end, end-end, end-start). */
const BOX: Readonly<Record<string, readonly string[]>> = {
  padding: SIDES.map((s) => `padding${s}`), margin: SIDES.map((s) => `margin${s}`), inset: ["top", "right", "bottom", "left"],
  borderWidth: SIDES.map((s) => `border${s}Width`), borderColor: SIDES.map((s) => `border${s}Color`), borderStyle: SIDES.map((s) => `border${s}Style`),
  borderRadius: CORNERS,
};
const PAIR: Readonly<Record<string, readonly string[]>> = {
  paddingInline: ["paddingInlineStart", "paddingInlineEnd"], paddingBlock: ["paddingBlockStart", "paddingBlockEnd"],
  marginInline: ["marginInlineStart", "marginInlineEnd"], marginBlock: ["marginBlockStart", "marginBlockEnd"], gap: ["rowGap", "columnGap"],
};
const STROKES: Readonly<Record<string, readonly string[]>> = { border: SIDES, borderTop: ["Top"], borderRight: ["Right"], borderBottom: ["Bottom"], borderLeft: ["Left"] };
/** Shorthands kept whole: a later one removes the longhands it resets. */
const WHOLE: Readonly<Record<string, readonly string[]>> = {
  font: ["fontStyle", "fontVariant", "fontWeight", "fontStretch", "fontSize", "lineHeight", "fontFamily"],
  flex: ["flexGrow", "flexShrink", "flexBasis"],
  background: ["backgroundColor", "backgroundImage", "backgroundPosition", "backgroundSize", "backgroundRepeat", "backgroundAttachment", "backgroundOrigin", "backgroundClip"],
};
const STYLE_WORDS = new Set(["none", "hidden", "dotted", "dashed", "solid", "double", "groove", "ridge", "inset", "outset", "auto"]);
/** The other spelling of a longhand in a horizontal writing mode (logical ↔ physical), so a later one replaces an earlier one. */
function twins(p: string, rtl: boolean): string[] {
  const [s, e] = rtl ? ["Right", "Left"] : ["Left", "Right"];
  const map: [string, string][] = [["InlineStart", s], ["InlineEnd", e], ["BlockStart", "Top"], ["BlockEnd", "Bottom"]];
  const out: string[] = [];
  for (const [l, ph] of map) {
    for (const pre of ["padding", "margin"]) {
      if (p === `${pre}${l}`) out.push(`${pre}${ph}`);
      if (p === `${pre}${ph}`) out.push(`${pre}${l}`);
    }
    for (const suf of ["Width", "Style", "Color"]) {
      if (p === `border${l}${suf}`) out.push(`border${ph}${suf}`);
      if (p === `border${ph}${suf}`) out.push(`border${l}${suf}`);
    }
  }
  const corners: [string, string][] = [["StartStart", `Top${rtl ? "Right" : "Left"}`], ["StartEnd", `Top${rtl ? "Left" : "Right"}`], ["EndStart", `Bottom${rtl ? "Right" : "Left"}`], ["EndEnd", `Bottom${rtl ? "Left" : "Right"}`]];
  for (const [l, ph] of corners) {
    if (p === `border${l}Radius`) out.push(`border${ph}Radius`);
    if (p === `border${ph}Radius`) out.push(`border${l}Radius`);
  }
  return out;
}
const piece = (t: string): Expr => {
  const m = /^(-?\d*\.?\d+)([a-z%]+)?$/.exec(t);
  const value = m ? (m[2] ? { kind: "length", value: Number(m[1]), unit: m[2] } : { kind: "number", value: Number(m[1]) }) : { kind: "string", value: t };
  return { kind: "literal", value } as unknown as Expr;
};
/** A literal's top-level space-separated pieces; `[""]` for a literal that is not text (a length, a number); undefined when the value is not a literal. */
function pieces(e: Expr): string[] | undefined {
  if (e.kind !== "literal") return undefined;
  const v = e.value as { kind: string; value?: unknown; text?: unknown };
  const text = typeof v.value === "string" ? v.value : typeof v.text === "string" ? v.text : undefined;
  if (text === undefined) return [""];
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const ch of text.trim()) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === " " && depth === 0) { if (cur) out.push(cur); cur = ""; } else cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}
/** Every longhand a property sets or resets, through every shorthand level, with its logical/physical other spellings (ADR 0007's override sets). */
export function longhandsOf(property: string): Set<string> {
  const x = expand(property, { kind: "literal", value: { kind: "number", value: 0 } } as unknown as Expr);
  const out = new Set<string>([property]);
  for (const p of [...x.sets.map(([q]) => q), ...x.resets]) { out.add(p); for (const t of [...twins(p, false), ...twins(p, true)]) out.add(t); }
  return out;
}
/** A value core cannot split, kept as an expression `resolve` reports unresolved. */
const unsplit = (e: Expr): Expr => ({ kind: "split", expr: e }) as unknown as Expr;
/** One declaration → longhand declarations and the longhands it resets. */
export function expand(property: string, e: Expr): { sets: [string, Expr][]; resets: string[] } {
  const box = BOX[property] ?? PAIR[property];
  if (box !== undefined) {
    const ps = pieces(e);
    const n = box.length;
    if (ps === undefined || (ps.length === 1 && ps[0] === "") || ps.length === 1) return { sets: box.map((p) => [p, e]), resets: [] };
    if (ps.length > n) return { sets: box.map((p) => [p, unsplit(e)]), resets: [] };
    const idx = n === 4 ? [[0, 0, 0, 0], [0, 1, 0, 1], [0, 1, 2, 1], [0, 1, 2, 3]][ps.length - 1]! : [[0, 0], [0, 1]][ps.length - 1]!;
    return { sets: box.map((p, i) => [p, piece(ps[idx[i]!]!)]), resets: [] };
  }
  const sides = STROKES[property] ?? (property === "outline" ? [""] : undefined);
  if (sides !== undefined) {
    const pre = property === "outline" ? "outline" : "border";
    const longs = (suf: string) => sides.map((s) => `${pre}${s}${suf}`);
    const ps = pieces(e);
    if (ps === undefined || (ps.length === 1 && ps[0] === "")) return { sets: [[property, e]], resets: [...longs("Width"), ...longs("Style"), ...longs("Color")] };
    const width = ps.find((t) => /^-?\d|^(thin|medium|thick)$/.test(t)), style = ps.find((t) => STYLE_WORDS.has(t)), color = ps.find((t) => t !== width && t !== style);
    const at = (suf: string, v: string | undefined, dflt: string) => longs(suf).map((p) => [p, piece(v ?? dflt)] as [string, Expr]);
    return { sets: [...at("Width", width, "medium"), ...at("Style", style, "none"), ...at("Color", color, "currentcolor")], resets: [] };
  }
  const whole = WHOLE[property];
  if (whole !== undefined) {
    if (property === "background" && (pieces(e)?.length ?? 1) <= 1) return { sets: [["backgroundColor", e]], resets: whole.filter((p) => p !== "backgroundColor") };
    return { sets: [[property, e]], resets: [...whole] };
  }
  return { sets: [[property, e]], resets: [] };
}

// ------------------------------------------------------------------ model reads
const [componentOf, partOf] = [(q: string) => q.split(".")[0]!, (q: string) => q.split(".").slice(1).join(".") || "root"];
const qualify = (component: string, p: string) => (p.includes(".") ? p : `${component}.${p}`);
const POINTER = ["hover", "active"];
const BY_PART = new WeakMap<object, Map<string, Rule[]>>();
/** A part's rules in order (`Rule.order`, the full rank; Q897). Throws on a part the model does not hold. */
export function rulesOf(model: ThemeModel, part: string): Rule[] {
  let m = BY_PART.get(model);
  if (m === undefined) {
    m = new Map();
    for (const r of model.rules) {
      if (r.owner.kind !== "part") continue;
      const q = `${r.owner.path.slice("components.".length)}.${r.part ?? "root"}`;
      m.set(q, [...(m.get(q) ?? []), r]);
    }
    for (const rs of m.values()) rs.sort((a, b) => a.order - b.order);
    BY_PART.set(model, m);
  }
  const rs = m.get(part.includes(".") ? part : `${part}.root`);
  if (rs === undefined) throw new Error(`no part "${part}" in this model; name it qualified (\`button.root\`), as parts(model) lists them`);
  return rs;
}
const hasPart = (model: ThemeModel, q: string): boolean => { try { rulesOf(model, q); return true; } catch { return false; } };
const mixinRules = (model: ThemeModel, path: string) => model.rules.filter((m) => m.owner.kind === "mixin" && m.owner.path === path);
const isPlain = (c: Condition) => Object.keys(c).length === 0;

/** The states a name holds: itself and, for an alias, its members' states, recursively. */
function holds(name: string, states: readonly StateInfo[], seen: string[] = []): string[] {
  const s = states.find((x) => x.name === name);
  if (!s || s.core || seen.includes(name)) return [name];
  return [name, ...(s.members ?? []).flatMap((m) => (m.state !== undefined ? holds(m.state, states, [...seen, name]) : []))];
}
const isAlias = (name: string, states: readonly StateInfo[]) => states.some((x) => x.name === name && !x.core);
/** The core states (and unknown names) an alias stands for; a core state itself; an alias with a member that is not a state (`{ aria }`) also stands for itself. */
const leaves = (name: string, states: readonly StateInfo[]): string[] => holds(name, states).filter((y) => !isAlias(y, states) || (states.find((x) => x.name === y)?.members ?? []).some((m) => m.state === undefined));
interface Holder { axes: Readonly<Record<string, string | boolean>>; states: readonly string[]; aria: Readonly<Record<string, string>> }
const axesWithDefaults = (model: ThemeModel, component: string, given: Readonly<Record<string, string | boolean>> = {}): Record<string, string | boolean> => ({
  ...Object.fromEntries(Object.entries(model.context.axes[`components.${component}`] ?? {}).flatMap(([a, x]) => (x.default !== undefined ? [[a, x.default as string | boolean]] : []))),
  ...given,
});
function subjectHolds(model: ThemeModel, s: Subject, h: Holder, negateDisabled = false): boolean {
  const vocab = model.context.vocabulary.states;
  if (!Object.entries(s.axis ?? {}).every(([a, v]) => String(h.axes[a]) === String(v))) return false;
  if (!Object.entries(s.aria ?? {}).every(([a, v]) => h.aria[a] === v)) return false;
  const st = s.state;
  if (st === undefined) return true;
  const disabled = negateDisabled && holds("disabled", vocab).some((x) => h.states.includes(x));
  // Q238 on an `any`/alias entry: on a disabled part a name holds only through its non-pointer members (an alias given by name does not hold).
  const on = (name: string) => (disabled
    ? holds(name, vocab).filter((y) => !POINTER.includes(y) && !(y === name && isAlias(name, vocab))).some((y) => h.states.includes(y))
    : holds(name, vocab).some((y) => h.states.includes(y)));
  if (!(st.all ?? []).every(on)) return false;
  if (st.any !== undefined && st.any.length > 0 && !st.any.some(on)) return false;
  return !(st.not ?? []).some((x) => holds(x, vocab).some((y) => h.states.includes(y)));
}
const inRange = (r: { min?: string; max?: string; only?: string }, px: (n: string) => number, next: (n: string) => number | undefined, w: number): boolean => {
  if (r.only !== undefined) return w >= px(r.only) && w < (next(r.only) ?? Infinity);
  return (r.min === undefined || w >= px(r.min)) && (r.max === undefined || w < px(r.max));
};
const containerSizes = (model: ThemeModel, name: string): Record<string, number> | undefined => {
  const info = model.context.containers.find((c) => c.name === name);
  if (info === undefined) return undefined;
  return Object.fromEntries(Object.entries(info.sizes).map(([n, l]) => {
    const v = l as { value: number; unit?: string };
    return [n, v.unit === "rem" ? v.value * model.context.rootSize : v.value];
  }));
};

/** The context with the part's own root among its ancestors (Q900). */
export function withRoot(part: string, ctx: PartContext): PartContext {
  const root = `${componentOf(part)}.root`;
  const given = ctx.ancestors ?? [];
  return partOf(part) !== "root" && !given.some((a) => a.part === root) ? { ...ctx, ancestors: [...given, { part: root }] } : ctx;
}
/** An ancestor's own context: the page's facts (modes, width, containers, env, dir) and its own; never the descendant's data, aria, `has` or pseudo. */
const ancestorContext = (ctx: PartContext, a: PartFacts, outer: readonly PartFacts[]): PartContext => ({
  modes: ctx.modes, width: ctx.width, containers: ctx.containers, env: ctx.env, dir: ctx.dir, axes: a.axes, states: a.states, aria: a.aria, ancestors: outer,
});

/** Whether an entry's condition holds in the context (`modes`: the effective modes, `modesIn`). */
export function holdsIn(model: ThemeModel, part: string, when: Condition, ctx: PartContext, modes: Readonly<Record<string, Mode>>, flags: { negatesDisabled?: boolean; excludesDisabled?: boolean } = {}): boolean {
  const component = componentOf(part);
  const me: Holder = { axes: axesWithDefaults(model, component, ctx.axes), states: ctx.states ?? [], aria: ctx.aria ?? {} };
  if ((when.pseudo ?? undefined) !== (ctx.pseudo ?? undefined)) return false;
  if (!subjectHolds(model, { axis: when.axis, aria: when.aria, state: when.state } as Subject, me, flags.negatesDisabled === true)) return false;
  if (!Object.entries(when.data ?? {}).every(([k, v]) => ctx.data?.[k] === v)) return false;
  if (!Object.entries(when.mode ?? {}).every(([m, v]) => String(modes[m]) === String(v))) return false;
  for (const e of when.env ?? []) if (typeof e === "string" ? !(ctx.env ?? []).includes(e) : (ctx.dir ?? "ltr") !== e.dir) return false;
  if (when.at !== undefined) {
    if (ctx.width === undefined) return false;
    const bp = [...model.context.breakpoints].sort((a, b) => a.px - b.px);
    const px = (n: string) => bp.find((b) => b.name === n)?.px ?? Infinity;
    if (!inRange(when.at, px, (n) => bp.find((b) => b.px > px(n))?.px, ctx.width)) return false;
  }
  for (const [name, r] of Object.entries(when.container ?? {})) {
    const w = ctx.containers?.[name], sizes = containerSizes(model, name);
    if (w === undefined || sizes === undefined) return false;
    const size = (n: string) => sizes[n] ?? Infinity, sorted = Object.values(sizes).sort((a, b) => a - b);
    if (!inRange(r, size, (n) => sorted.find((v) => v > size(n)), w)) return false;
  }
  const vocab = model.context.vocabulary.states;
  if (when.within !== undefined) {
    const w = when.within, q = qualify(component, w.part);
    const hit = (ctx.ancestors ?? []).some((a) => a.part === q && subjectHolds(model, w, { axes: axesWithDefaults(model, componentOf(q), a.axes), states: a.states ?? [], aria: a.aria ?? {} })
      && !(flags.excludesDisabled === true && holds("disabled", vocab).some((x) => (a.states ?? []).includes(x))));
    if (!hit) return false;
  }
  if (when.has !== undefined) {
    const h = when.has, q = h.part === undefined ? `${component}.root` : qualify(component, h.part);
    if (!(ctx.has ?? []).some((d) => d.part === q && subjectHolds(model, h, { axes: axesWithDefaults(model, componentOf(q), d.axes), states: d.states ?? [], aria: d.aria ?? {} }))) return false;
  }
  return true;
}
const flagsOf = (r: { negatesDisabled?: true; read?: Rule["read"]; excludesDisabled?: true }) => ({ negatesDisabled: r.negatesDisabled === true, excludesDisabled: r.excludesDisabled === true || r.read?.excludeDisabled === true });

/** The modes in force on the part: the defaults, the context's, then the `sets` of the ancestors (outer to inner) and of the part's own holding rules. */
export function modesIn(model: ThemeModel, part: string, context: PartContext): Record<string, Mode> {
  const ctx = withRoot(part, context);
  const m: Record<string, Mode> = { ...Object.fromEntries(Object.entries(model.context.modes).map(([k, v]) => [k, v.kind === "values" ? v.default : false])), ...ctx.modes };
  const apply = (q: string, c: PartContext) => {
    if (!hasPart(model, q)) return;
    for (const r of rulesOf(model, q)) if (r.sets !== undefined && holdsIn(model, q, r.condition, c, m, flagsOf(r))) Object.assign(m, r.sets);
  };
  const anc = ctx.ancestors ?? [];
  for (const [i, a] of anc.entries()) apply(a.part, ancestorContext(ctx, a, anc.slice(0, i)));
  apply(part, ctx);
  return m;
}

// ------------------------------------------------------------------ entries and merge
/** The part's entries in order (Q588: `resolve ≡ merge(filter(entries))`). Data only: values are `Expr`s. Conditioned mixin entries are not here (`uncovered`). */
const ENTRIES = new WeakMap<object, Map<string, PartEntry[]>>();
export function entries(model: ThemeModel, part: string): PartEntry[] {
  const cache = ENTRIES.get(model) ?? ENTRIES.set(model, new Map()).get(model)!;
  const hit = cache.get(part);
  if (hit !== undefined) return [...hit];
  const list = rulesOf(model, part).map((r): PartEntry => {
    const own: EntryDeclaration[] = [];
    const vs = [...(r.varying ?? [])].sort((a, b) => a.at - b.at);
    r.declarations.forEach((d, i) => {
      for (const v of vs) if (v.at === i) own.push({ property: v.property, varying: v });
      own.push({ property: d.property, value: d.value });
    });
    for (const v of vs) if (v.at >= r.declarations.length) own.push({ property: v.property, varying: v });
    const mixins: EntryDeclaration[] = (r.use ?? []).flatMap((path) => mixinRules(model, path).filter((m) => isPlain(m.condition)).flatMap((m) => m.declarations.map((d) => ({ property: d.property, value: d.value }))));
    const declarations = [...mixins, ...own];
    const style: Record<string, Expr> = {};
    for (const d of declarations) {
      if (!("value" in d)) continue;
      const x = expand(d.property, d.value);
      for (const p of x.resets) delete style[p];
      for (const [p, e] of x.sets) { for (const t of twins(p, false)) delete style[t]; style[p] = e; }
    }
    return {
      when: r.condition, ...(r.negatesDisabled && { negatesDisabled: true as const }), ...(r.read?.excludeDisabled && { excludesDisabled: true as const }),
      style, declarations, band: r.band, order: r.order, tier: r.tier, source: r.source,
    };
  });
  cache.set(part, list);
  return [...list];
}
const layerOf = (e: PartEntry) => ((e.when.env ?? []).length > 0 ? "env" : e.band);
interface Win { expr: Expr; source: Source; layer: string }

/** Filter the entries by the context and merge in order (later wins): the winners as `Expr`s with their sources, before values. */
export function mergeEntries(model: ThemeModel, part: string, list: readonly PartEntry[], context: PartContext): Map<string, { expr: Expr; source: Source }> {
  const ctx = withRoot(part, context);
  const modes = modesIn(model, part, ctx);
  const rtl = ctx.dir === "rtl";
  const stacks = new Map<string, Win[]>();
  const put = (property: string, expr: Expr, source: Source, layer: string) => {
    const x = expand(property, expr);
    for (const p of x.resets) stacks.delete(p);
    for (const [p, e] of x.sets) {
      for (const t of twins(p, rtl)) stacks.delete(t);
      stacks.set(p, [...(stacks.get(p) ?? []), { expr: e, source, layer }]);
    }
  };
  const revert = (property: string, layer: string) => {
    const x = expand(property, { kind: "literal", value: { kind: "number", value: 0 } } as unknown as Expr);
    for (const p of new Set([...x.sets.map(([q]) => q), ...x.resets])) {
      const kept = (stacks.get(p) ?? []).filter((w) => w.layer !== layer);
      if (kept.length > 0) stacks.set(p, kept); else stacks.delete(p);
    }
  };
  const lower = (v: Varying, suffix: string): Varying | undefined => {
    for (const e of list) for (const d of e.declarations) if ("varying" in d && d.varying.property === v.property && d.varying.suffix === suffix) return d.varying;
    return undefined;
  };
  for (const e of list) {
    if (!holdsIn(model, part, e.when, ctx, modes, flagsOf(e))) continue;
    const layer = layerOf(e);
    for (const d of e.declarations) {
      if ("value" in d) {
        // a written `revert-layer` (a responsive axis's breakpoint rule, Q530) rolls the property back as an unlisted cell does
        const v = d.value as { kind: string; value?: { kind: string; text?: string } };
        if (v.kind === "literal" && v.value?.kind === "css" && v.value.text === "revert-layer") revert(d.property, layer);
        else put(d.property, d.value, e.source, layer);
        continue;
      }
      let v: Varying | undefined = d.varying;
      for (let hop = 0; v !== undefined && hop < 16; hop++) {
        const leaf = varyingAt(v, modes as Record<string, string | boolean>);
        if (leaf.kind === "value") { put(d.property, leaf.value, e.source, layer); break; }
        if (leaf.kind === "unlisted") { revert(d.property, layer); break; }
        v = lower(v, leaf.suffix);
        if (v === undefined) revert(d.property, layer); // a fallback whose variable the part does not hold reads `revert-layer` (Q890)
      }
    }
  }
  return new Map([...stacks].map(([p, ws]) => [p, { expr: ws[ws.length - 1]!.expr, source: ws[ws.length - 1]!.source }]));
}

// ------------------------------------------------------------------ resolve
const INHERITED = new Set(["color", "cursor", "direction", "fontFamily", "fontSize", "fontStyle", "fontVariant", "fontWeight", "fontStretch", "letterSpacing", "lineHeight", "listStyle", "listStyleType", "quotes", "textAlign", "textIndent", "textTransform", "visibility", "whiteSpace", "wordSpacing", "colorScheme", "accentColor", "caretColor"]);
const inherits = (p: string): boolean => p.startsWith("--") || INHERITED.has(p);
type Scoped = { expr: Expr; source: Source; modes: Readonly<Record<string, Mode>>; inherited?: true };
function valueOf(model: ThemeModel, w: Scoped, vars: (path: string) => Scoped | undefined, depth = 0): Resolved["value"] {
  const e = w.expr;
  if (depth > 16) return { kind: "unresolved", expr: e };
  if (e.kind === "literal") return e.value as Computed;
  if (e.kind === "ref") return valueAt(model, e.path, w.modes as Record<string, Mode>) ?? { kind: "unresolved", expr: e };
  if (e.kind === "local") {
    const x = vars(e.path);
    return x === undefined ? { kind: "unresolved", expr: e } : valueOf(model, x, vars, depth + 1);
  }
  return { kind: "unresolved", expr: e };
}

/**
 * The winners of a part in a context (ADR 0010 decision 10): typed values with sources. Inherited properties (and component variables) come from the
 * nearest ancestor part that sets them, evaluated under that ancestor's modes; a non-root part sits in its root (Q900).
 */
export function resolve(model: ThemeModel, part: string, context: PartContext = {}): Resolved[] {
  const ctx = withRoot(part, context);
  const modes = modesIn(model, part, ctx);
  const all = new Map<string, Scoped>([...mergeEntries(model, part, entries(model, part), ctx)].map(([p, w]) => [p, { ...w, modes }]));
  const anc = ctx.ancestors ?? [];
  for (let i = anc.length - 1; i >= 0; i--) {
    const a = anc[i]!;
    if (!hasPart(model, a.part)) continue;
    const actx = ancestorContext(ctx, a, anc.slice(0, i));
    const am = modesIn(model, a.part, actx);
    for (const [p, w] of mergeEntries(model, a.part, entries(model, a.part), actx)) if (inherits(p) && !all.has(p)) all.set(p, { ...w, modes: am, inherited: true });
  }
  const vars = (path: string) => all.get(`--${path}`);
  return [...all].map(([property, w]) => ({ property, value: valueOf(model, w, vars), source: w.source, ...(w.inherited && { inherited: true as const }) }));
}

// ------------------------------------------------------------------ contexts
const product = <T>(o: readonly (readonly [string, readonly T[]])[]): Record<string, T>[] => o.reduce<Record<string, T>[]>((acc, [k, vs]) => acc.flatMap((c) => vs.map((v) => ({ ...c, [k]: v }))), [{}]);
const subsets = (xs: readonly string[]): string[][] => xs.reduce<string[][]>((acc, s) => acc.concat(acc.map((x) => [...x, s])), [[]]).sort((a, b) => a.length - b.length);
/** What the rules read of one subject (the part itself, an ancestor, a descendant). */
class Reads {
  axes = new Map<string, Set<string>>();
  /** A generated breakpoint axis (`size-md`) → its responsive axis (`size`), from `AxisInfo.responsive` (S13, Q920). */
  generated = new Map<string, string>();
  states = new Set<string>();
  aria = new Map<string, Set<string>>();
  add(model: ThemeModel, s: Subject | undefined, component: string): void {
    if (s === undefined) return;
    const vocab = model.context.vocabulary.states;
    for (const a of Object.keys(s.axis ?? {})) {
      const info = model.context.axes[`components.${component}`]?.[a];
      if (!this.axes.has(a)) this.axes.set(a, new Set((info?.values ?? []).map(String)));
      if (info?.responsive) this.generated.set(a, info.responsive.axis);
    }
    for (const n of [...(s.state?.all ?? []), ...(s.state?.any ?? []), ...(s.state?.not ?? [])]) for (const l of leaves(n, vocab)) this.states.add(l);
    for (const [k, v] of Object.entries(s.aria ?? {})) this.aria.set(k, (this.aria.get(k) ?? new Set<string>()).add(v));
  }
  choices(): Facts[] {
    // a responsive axis's breakpoint attributes: none, or one of them with one value (Q920): the widest that applies decides, so the others add no look
    const plain = product([...this.axes].filter(([a]) => !this.generated.has(a)).map(([a, vs]) => [a, [...vs]] as const));
    const groups = [...new Set(this.generated.values())].map((base) => [{}, ...[...this.axes].filter(([a]) => this.generated.get(a) === base).flatMap(([a, vs]) => [...vs].map((v) => ({ [a]: v })))]);
    const axes = groups.reduce<Record<string, unknown>[]>((acc, opts) => acc.flatMap((x) => opts.map((o) => ({ ...x, ...o }))), plain);
    const aria = product([...this.aria].map(([k, vs]) => [k, [undefined, ...vs]] as const));
    const out: Facts[] = [];
    for (const ax of axes) for (const ar of aria) for (const st of subsets([...this.states])) {
      out.push({ axes: ax as Record<string, string>, states: st, aria: Object.fromEntries(Object.entries(ar).filter(([, v]) => v !== undefined)) as Record<string, string> });
    }
    return out;
  }
}

/**
 * Every context the part distinguishes (Q899; ADR 0010 decision 10). Each condition kind its rules read is enumerated: its own axes, states (an alias by
 * its members), aria and data values; each `within` subject's axes, states and aria (and its absence, but never the own root's, Q900) and each `has`
 * subject's; env on and off; both directions where a rule reads one; a width per breakpoint interval and a size per container interval; each pseudo-element.
 * Contexts that hold the same rules are one (modes aside), then each takes every combination of the modes the rules, the varyings and the tokens they read
 * vary by. Conditioned mixin entries are not read (`uncovered`).
 */
export function contexts(model: ThemeModel, part: string): PartContext[] {
  const rs = rulesOf(model, part);
  const component = componentOf(part);
  const own = new Reads();
  const within = new Map<string, Reads>(), has = new Map<string, Reads>();
  const data = new Map<string, Set<string>>(), env = new Set<string>(), pseudo = new Set<string>();
  let dir = false, at = false;
  const containers = new Set<string>(), modes = new Set<string>(), reads = new Set<string>();
  const walk = (e: Expr): void => {
    if (e.kind === "ref") reads.add(e.path);
    if (e.kind === "derive") e.args.forEach(walk);
    if (e.kind === "struct") e.layers.forEach((l) => Object.values(l).forEach(walk));
  };
  const reader = (map: Map<string, Reads>, q: string) => map.get(q) ?? map.set(q, new Reads()).get(q)!;
  for (const r of rs) {
    const c = r.condition;
    own.add(model, { axis: c.axis, aria: c.aria, state: c.state } as Subject, component);
    for (const [k, v] of Object.entries(c.data ?? {})) data.set(k, (data.get(k) ?? new Set<string>()).add(v));
    for (const e of c.env ?? []) if (typeof e === "string") env.add(e); else dir = true;
    if (c.at !== undefined) at = true;
    for (const n of Object.keys(c.container ?? {})) containers.add(n);
    if (c.pseudo !== undefined) pseudo.add(c.pseudo);
    for (const m of Object.keys(c.mode ?? {})) modes.add(m);
    for (const v of r.varying ?? []) v.modes.forEach((m) => modes.add(m));
    if (c.within) { const q = qualify(component, c.within.part); reader(within, q).add(model, c.within, componentOf(q)); }
    if (c.has) { const q = c.has.part === undefined ? `${component}.root` : qualify(component, c.has.part); reader(has, q).add(model, c.has, componentOf(q)); }
    for (const d of r.declarations) walk(d.value);
    for (const path of r.use ?? []) for (const m of mixinRules(model, path)) if (isPlain(m.condition)) m.declarations.forEach((d) => walk(d.value));
    for (const v of r.varying ?? []) for (const cell of v.cells) walk(cell.value);
  }
  for (const t of model.tokens) if (reads.has(t.path)) (t.vary ?? []).forEach((m) => modes.add(m));
  // a disabled entry beside own pointer entries: the disabled context tells them apart (Q238)
  if (rs.some((r) => (r.condition.state?.all ?? []).includes("disabled")) && [...own.states].some((s) => POINTER.includes(s))) own.states.add("disabled");
  const root = `${component}.root`;
  if (partOf(part) !== "root" && !within.has(root)) within.set(root, new Reads());
  const widths = at ? [0, ...[...model.context.breakpoints].map((b) => b.px)].sort((a, b) => a - b) : [undefined];
  const sizes = [...containers].map((n) => [n, [0, ...Object.values(containerSizes(model, n) ?? {})]] as const);
  const dims: (readonly [string, readonly unknown[]])[] = [
    ["own", own.choices()],
    ["data", product([...data].map(([k, vs]) => [k, [undefined, ...vs]] as const))],
    ["env", subsets([...env])],
    ["dir", dir ? ["ltr", "rtl"] : [undefined]] as const,
    ["width", widths],
    ["containers", product(sizes)],
    ["pseudo", [undefined, ...pseudo]],
    ...[...within].map(([q, r]) => [`a:${q}`, q === root ? r.choices() : [undefined, ...r.choices()]] as const),
    ...[...has].map(([q, r]) => [`h:${q}`, [undefined, ...r.choices()]] as const),
  ];
  const modeCombos = product<Mode>([...modes].sort().map((m): [string, readonly Mode[]] => {
    const info = model.context.modes[m]!;
    return [m, info.kind === "values" ? info.values : [true, false]];
  }));
  const out: PartContext[] = [];
  const seen = new Set<string>();
  const strip = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, string>;
  for (const pick of product(dims)) {
    const f = pick["own"] as Facts;
    const ancestors = Object.entries(pick).filter(([k, v]) => k.startsWith("a:") && v !== undefined).map(([k, v]) => ({ part: k.slice(2), ...(v as Facts) }));
    ancestors.sort((a, b) => Number(componentOf(a.part) === component) - Number(componentOf(b.part) === component) || Number(b.part === root) - Number(a.part === root));
    const descendants = Object.entries(pick).filter(([k, v]) => k.startsWith("h:") && v !== undefined).map(([k, v]) => ({ part: k.slice(2), ...(v as Facts) }));
    const dataPick = strip(pick["data"] as object), envPick = pick["env"] as string[], sizePick = pick["containers"] as Record<string, number>;
    const ctx: PartContext = {
      axes: f.axes, states: [...(f.states ?? [])].sort(), ...(Object.keys(f.aria ?? {}).length > 0 && { aria: f.aria }),
      ...(Object.keys(dataPick).length > 0 && { data: dataPick }),
      ...(envPick.length > 0 && { env: envPick }),
      ...(pick["dir"] !== undefined && { dir: pick["dir"] as "ltr" | "rtl" }),
      ...(pick["width"] !== undefined && { width: pick["width"] as number }),
      ...(Object.keys(sizePick).length > 0 && { containers: sizePick }),
      ...(pick["pseudo"] !== undefined && { pseudo: pick["pseudo"] as string }),
      ancestors, ...(descendants.length > 0 && { has: descendants }),
    };
    const m = modesIn(model, part, ctx);
    const sig = rs.map((r, i) => (holdsIn(model, part, { ...r.condition, mode: undefined } as Condition, ctx, m, flagsOf(r)) ? i : -1)).filter((i) => i >= 0).join(",") + `|${ctx.pseudo ?? ""}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    for (const mc of modeCombos) out.push({ ...ctx, modes: mc });
  }
  return out;
}

/** What the queries do not model for a part, so a tool can say so instead of guessing: conditioned mixin entries (Q898; the model ranks them in the composed list but holds no rule for them yet) and `within.has` reads. */
export function uncovered(model: ThemeModel, part: string): { source: Source; reason: string }[] {
  const out: { source: Source; reason: string }[] = [];
  for (const r of rulesOf(model, part)) {
    for (const path of r.use ?? []) for (const m of mixinRules(model, path)) if (!isPlain(m.condition)) out.push({ source: m.source, reason: `a conditioned entry of mixin ${path}: not in entries(), resolve() or contexts() yet (Q898)` });
    if (r.condition.within?.has !== undefined) out.push({ source: r.source, reason: "a within read with has: the ancestor's descendants are not in the context" });
  }
  return out.filter((x, i) => out.findIndex((y) => y.source === x.source && y.reason === x.reason) === i);
}
