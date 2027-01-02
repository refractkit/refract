// The helpers an adapter gets as `core` (docs/output-interface-0.2.md, tier 1), and the checks core runs before `print` (Q727). Core builds one `Core` per print call, so an adapter never
// reaches a second copy of core (ESM beside CJS, Q725): everything here reads the model the build made and throws on any other.
import { contexts, entries, mergeEntries, resolve, uncovered } from "../query/resolve.js";
import { checks } from "../query/checks.js";
import { parts, tokenInfo } from "../query/library.js";
import { varyingAt } from "../model/varying.js";
import { compose } from "../model/compose.js";
import { keyTuple, ruleText } from "../model/order.js";
import { bare } from "../model/paint.js";
import { placeOf } from "../model/places.js";
import { longhandsOf, overlaps, twinsOf } from "../model/longhands.js";
import { surfaceSubjects } from "./surface.js";
import { formatHex, formatOklch, formatRgb } from "../colour/spell.js";
import type { ColourValue } from "../colour/convert.js";
import { isColourValue } from "../colour/normalize.js";
import { anchorName, attributeName, camel, className, componentVarName, containerAnchorName, identifier, kebab, keyframesName, mixinVarName, modeAttributeName, partVarName, pxSeedName, segments, toggleName, variableName } from "../names/index.js";
import { padName } from "../names/pad.js";
import { prefixNamespace } from "../names/prefixes.js";
import type { PrefixAttributes, PrefixNamespace, UtilityConditions } from "../names/prefixes.js";
import { atomIsSole, utilityClass, utilityName } from "../names/utility.js";
import type { CatalogueData } from "../catalogue-data.js";
import { widthOf } from "../model/tokens.js";
import { MODEL_CONDITION_KEYS } from "../model/condition.js";
import type { Computed, Condition, Container, Context, Declaration, Expr, Override, Range, Rule, ThemeModel, Token } from "../model/types.js";
import type { Capabilities, ColourForm, ConditionDescriptor, Core, EntryValue, ModeValue, ValueEntry, Visitor, WhenValue } from "../output/adapter.js";
import { exprsOf, pickOverride, readerOf, refsOf } from "./values.js";

type Combo = Readonly<Record<string, string | boolean>>;

/** Visits an expression and everything in it as data, parents first. */
export function walkExpr(e: Expr, visit: Visitor): void {
  if (visit(e) === false) return;
  if (e.kind === "derive") e.args.forEach((a) => walkExpr(a, visit));
  else if (e.kind === "struct") e.layers.forEach((l) => Object.values(l).forEach((x) => walkExpr(x, visit)));
  else if (e.kind === "fluid") [e.small, e.large].forEach((x) => walkExpr(x, visit));
  else if (e.kind === "var" && e.fallback) walkExpr(e.fallback, visit);
}

/** CSS text anywhere in a computed value, but under a node holding both a `selector` and `declarations` (a block of frames: data an adapter carries as written, the corpus animation/05). */
const hasCss = (v: unknown): boolean => {
  if (v === null || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  if ("selector" in o && "declarations" in o) return false;
  return o["kind"] === "css" || Object.values(o).some(hasCss);
};
const EASING = /^(?:ease|ease-in|ease-out|ease-in-out|linear|step-start|step-end|(?:cubic-bezier|steps|linear)\(.*\))$/;
const round4 = (n: number): number => Math.round(n * 1e4) / 1e4 || n;

/**
 * What an adapter is given as a token's value: the computed value with its unit (a length in its slot's unit, a time in ms), an easing the easing kind parses as an
 * easing; a `css` literal only when the adapter prints CSS text (`css`), else undefined (it is unknowable to a token adapter).
 */
function shaped(t: Token, c: Computed | undefined, css: boolean, rootSize: number): EntryValue | undefined {
  if (c === undefined) return undefined;
  const v = c as { kind: string; value?: unknown; unit?: string; text?: string; fluid?: { max: number } };
  if (v.kind === "length" && t.unit === "rem" && v.unit === "px" && (v as { from?: string }).from !== "literal") return { kind: "length", value: round4((v.value as number) / rootSize), unit: "rem", ...(v.fluid && { fluid: { ...v.fluid, max: round4(v.fluid.max / rootSize) } }) } as EntryValue;
  if (v.kind === "number" && t.kind === "time") return { kind: "time", value: v.value as number, unit: "ms" } as EntryValue;
  if (t.kind === "easing" && (v.kind === "css" || v.kind === "string") && EASING.test(String(v.text ?? v.value).trim())) return { kind: "easing", value: String(v.text ?? v.value).trim() } as EntryValue;
  if (css) return c as EntryValue;
  // a layer's timing function is an easing there too: a curve is no text the adapter can't know, and a keyword has the easing token's kind
  const eased = (l: { timingFunction?: { value?: unknown; text?: string } } | string | number | null): unknown => {
    const f = typeof l === "object" ? l?.timingFunction : undefined;
    const text = String(f?.text ?? f?.value).trim();
    return f !== undefined && EASING.test(text) ? { ...(l as object), timingFunction: { kind: "easing", value: text } } : l;
  };
  const layers = Array.isArray(v.value) ? { ...c, value: v.value.map(eased) } : c;
  return hasCss(layers) ? undefined : (layers as EntryValue);
}

const valuesOfMode = (context: Context, m: string): readonly (string | boolean)[] => {
  const info = context.modes[m];
  return info === undefined ? [] : info.kind === "values" ? info.values : [false, true];
};
/** The product of the modes' values, the last mode varying fastest: one combination when there is no mode. */
const combosOf = (context: Context, modes: readonly string[]): Combo[] =>
  modes.reduce<Combo[]>((acc, m) => acc.flatMap((c) => valuesOfMode(context, m).map((v) => ({ ...c, [m]: v }))), [{}]);

const px = (t: { value: number; unit: string }, rootSize: number): number | undefined => (t.unit === "px" ? t.value : t.unit === "rem" || t.unit === "em" ? t.value * rootSize : undefined);

/** A token's width or container condition as a neutral descriptor (no CSS text); undefined when a name is not in the context. */
function descriptorOf(o: Override, context: Context): ConditionDescriptor | undefined {
  const at = o.condition.at;
  if (at !== undefined) {
    const w = widthOf(at as Range, context);
    if (w === undefined) return undefined;
    return { kind: "at", ...(w[0] > 0 && { min: w[0] }), ...(w[1] < Infinity && { max: w[1] }), unit: "px" };
  }
  const [name, range] = Object.entries(o.condition.container ?? {})[0] ?? [];
  const box: Container | undefined = context.containers.find((c) => c.name === name);
  if (name === undefined || range === undefined || box === undefined) return undefined;
  const size = (n: string | undefined): number | undefined => (n === undefined || box.sizes[n] === undefined ? undefined : px(box.sizes[n]!, context.rootSize));
  const min = size(range.min ?? range.only);
  const max = size(range.max);
  return { kind: "container", name, ...(min !== undefined && { min }), ...(max !== undefined && { max }), unit: "px" };
}

/** An expression the entry carries as `derivation`: anything but a literal, and a colour keyword (`currentColor`) that has no value to hold, so a printer reads the keyword from it. */
const carried = (e: Expr, v: EntryValue | undefined): boolean => e.kind !== "literal" || (v === undefined && e.value.kind === "color");

type Wide = { combo: Combo; lo: number; hi: number; via: string };
const merged = (a: Combo, b: Combo | undefined): Combo | undefined => (Object.entries(b ?? {}).some(([k, v]) => a[k] !== undefined && a[k] !== v) ? undefined : { ...a, ...b });
/** How many token walks `widthsOf` made (a test reads it: the walk is once per token, not once per path). */
export const walks = { n: 0 };
const WIDTHS = new WeakMap<object, Map<string, readonly Wide[]>>();
/**
 * The widths a token varies at (ADR 0002 decision 13 through its references), memoised per token: each `at` entry of its own and of every token it reads, at any depth, under the modes of the entries on
 * the way and clipped to the width of the entry it is read from. A mode-only entry of a token read inside a width comes out clipped to that width (the token's value there depends on the mode); one read
 * from the base stays `[0, Infinity]` (the `modes` list has it). `via` is the token that has the entry.
 */
function widthsOf(model: ThemeModel, path: string, byPath: ReadonlyMap<string, Token>, wide: (path: string) => boolean, context: Context): readonly Wide[] {
  let memo = WIDTHS.get(model);
  if (memo === undefined) WIDTHS.set(model, (memo = new Map()));
  const known = memo.get(path);
  if (known !== undefined) return known;
  const t = byPath.get(path);
  memo.set(path, []); // a cycle reads as none (an error of its own)
  if (t === undefined || !wide(path)) return [];
  walks.n++;
  const out = new Map<string, Wide>();
  const add = (w: Wide): void => {
    const key = `${w.lo}|${w.hi}|${comboKey(w.combo)}`;
    if (!out.has(key)) out.set(key, w);
  };
  const reads = (e: Expr, combo: Combo, lo: number, hi: number): void => {
    for (const s of refsOf(e).flatMap((p) => widthsOf(model, p, byPath, wide, context))) {
      const m = merged(combo, s.combo);
      const [a, b] = [Math.max(lo, s.lo), Math.min(hi, s.hi)];
      if (m !== undefined && a < b) add({ combo: m, lo: a, hi: b, via: s.via });
    }
  };
  reads(t.value, {}, 0, Infinity);
  for (const o of t.overrides) {
    if (o.condition.container !== undefined) continue;
    const w = o.condition.at === undefined ? ([0, Infinity] as const) : widthOf(o.condition.at as Range, context);
    if (w === undefined) continue;
    const combo = (o.condition.mode ?? {}) as Combo;
    add({ combo, lo: w[0], hi: w[1], via: path });
    reads(o.value, combo, w[0], w[1]);
  }
  const list = [...out.values()];
  memo.set(path, list);
  return list;
}
/** Whether a token has a width entry or reads one, memoised per model. */
const WIDE = new WeakMap<object, (path: string) => boolean>();
function wideOf(model: ThemeModel, byPath: ReadonlyMap<string, Token>): (path: string) => boolean {
  const known = WIDE.get(model);
  if (known !== undefined) return known;
  const memo = new Map<string, boolean>();
  const f = (path: string): boolean => {
    const t = byPath.get(path);
    if (t === undefined || memo.has(path)) return memo.get(path) ?? false;
    memo.set(path, false); // a cycle reads as false (an error of its own)
    const r = t.overrides.some((o) => o.condition.at !== undefined) || exprsOf(t).some((e) => refsOf(e).some(f));
    memo.set(path, r);
    return r;
  };
  WIDE.set(model, f);
  return f;
}
const comboKey = (c: Combo | undefined): string => JSON.stringify(Object.entries(c ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)));

function entryOf(model: ThemeModel, t: Token, css: boolean, byPath: ReadonlyMap<string, Token>): ValueEntry {
  const read = readerOf(model);
  const root = model.context.rootSize;
  const modes: ModeValue[] = (t.vary ?? []).length === 0 ? [] : combosOf(model.context, t.vary!).map((combo) => ({ combo, ...valueProp(shaped(t, read(t.path, combo), css, root)) }));
  const range = (x: Range) => widthOf(x, model.context);
  const window = (lo: number, hi: number): ConditionDescriptor => ({ kind: "at", ...(lo > 0 && { min: lo }), ...(hi < Infinity && { max: hi }), unit: "px" });
  /** A value as an entry of `when` says it: with the expression and its form when it is not a literal. */
  const says = (computed: Computed | undefined, o?: Override) => {
    const [value, expr, form] = [shaped(t, computed, css, root), o?.value ?? t.value, o?.form ?? t.form];
    return { ...valueProp(value), ...(carried(expr, value) && { derivation: expr, print: form?.css ?? "resolved", ...(form?.fields !== undefined && { fields: form.fields }) }) };
  };
  /** The entry of its own that applies under a full combination at a width, and the value there. */
  const there = (combo: Combo, px: number) => {
    const { override } = pickOverride(t, (k) => combo[k], { px, range });
    return { override, combo, says: says(read(t.path, combo, px), override) };
  };
  const text = (v: Pick<WhenValue, "value" | "derivation">): string => JSON.stringify([v.value, v.derivation]);
  /** The full combinations of the modes the token varies by that hold a partial one. */
  const fullsOf = (combo: Combo): Combo[] => combosOf(model.context, (t.vary ?? []).filter((m) => combo[m] === undefined)).map((c) => ({ ...c, ...combo }));
  const when: WhenValue[] = t.overrides.flatMap((o): WhenValue[] => {
    const condition = o.condition.at !== undefined || o.condition.container !== undefined ? descriptorOf(o, model.context) : undefined;
    if (condition === undefined) return [];
    const combo = { ...o.condition.mode } as Combo;
    // a width entry that reads something carries its value under every combination of the modes it depends on when they differ (its value at the defaults alone would be wrong under the others)
    let first: ReturnType<typeof there> | undefined;
    if (o.condition.at !== undefined && refsOf(o.value).length > 0) {
      const made = fullsOf(combo).map((c) => there({ ...combo, ...c }, range(o.condition.at as Range)?.[0] ?? 0)).filter((m) => m.override === o);
      if (made.some((m) => text(m.says) !== text(made[0]!.says))) return made.map((m) => ({ condition, combo: m.combo, ...m.says }));
      // the same wherever it applies, which can be under none of the defaults: its value there, not at the defaults
      first = made[0];
    }
    return [{ condition, ...(Object.keys(combo).length > 0 && { combo }), ...(first?.says ?? says(o.computed, o)) }];
  });
  // the widths of what it reads that it has no entry of its own for: its value there, read at the width (the entry of its own that applies there gives the expression and form)
  const wide = wideOf(model, byPath);
  if (wide(t.path)) {
    const seen = new Set(when.map((w) => `${w.condition.kind}|${w.condition.min ?? 0}|${w.condition.max ?? Infinity}|${comboKey(w.combo)}`));
    const own = t.overrides.flatMap((o) => (o.condition.at === undefined ? [] : [{ combo: (o.condition.mode ?? {}) as Combo, w: range(o.condition.at as Range) }]));
    const ranges = widthsOf(model, t.path, byPath, wide, model.context).filter((r) => r.lo > 0 || r.hi < Infinity);
    for (const r of ranges) {
      if (r.via === t.path) continue;
      // clipped against its own entries that hold wherever this one does: they win there (their entries are in `when`)
      let pieces: [number, number][] = [[r.lo, r.hi]];
      for (const e of own) {
        if (e.w === undefined || !Object.entries(e.combo).every(([k, v]) => r.combo[k] === v)) continue;
        pieces = pieces.flatMap(([a, b]): [number, number][] => (e.w![1] <= a || e.w![0] >= b ? [[a, b]] : [...(a < e.w![0] ? [[a, e.w![0]] as [number, number]] : []), ...(e.w![1] < b ? [[e.w![1], b] as [number, number]] : [])]));
      }
      for (const [lo, hi] of pieces) {
        const made = fullsOf(r.combo).map((combo) => there(combo, lo));
        const same = made.every((m) => m.override === made[0]!.override && text(m.says) === text(made[0]!.says));
        for (const m of same ? made.slice(0, 1) : made) {
          const combo = same ? r.combo : m.combo;
          const key = `at|${lo}|${hi}|${comboKey(combo)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          when.push({ condition: window(lo, hi), ...(Object.keys(combo).length > 0 && { combo }), ...m.says, via: r.via });
        }
      }
    }
    // wide to narrow, later wins (as the sorted media blocks of CSS): the `at` entries in place, the others where they were
    const slots = when.flatMap((w, i) => (w.condition.kind === "at" ? [i] : []));
    const sorted = slots.map((i) => when[i]!).sort((x, y) => (x.condition.min ?? 0) - (y.condition.min ?? 0) || (y.condition.max ?? Infinity) - (x.condition.max ?? Infinity));
    slots.forEach((i, k) => (when[i] = sorted[k]!));
    // Of the entries that hold, the one with more modes wins: an entry said for fewer (the others have the same value there) loses to a wider one said for all of them, and an own entry that a mode's value beats still clips what
    // that value reads. Where the entries read by that rule give another value than the token has, each combination says its value at each width where one starts or ends instead.
    const holds = (c: Combo = {}, combo: Combo): number => (Object.entries(c).every(([k, v]) => combo[k] === v) ? Object.keys(c).length : -1);
    const edges = [...new Set(ranges.flatMap((r) => [r.lo, r.hi]))].filter((x) => x < Infinity).sort((x, y) => x - y);
    const fulls = fullsOf({});
    const lost = (combo: Combo, px: number): boolean => {
      const { override } = pickOverride(t, (k) => combo[k]);
      let most = holds(override?.condition.mode as Combo, combo);
      let best: Parameters<typeof text>[0] = says(read(t.path, combo), override);
      for (const w of sorted) if ((w.condition.min ?? 0) <= px && px < (w.condition.max ?? Infinity) && holds(w.combo, combo) >= most) [best, most] = [w, holds(w.combo, combo)];
      return text(best) !== text(there(combo, px).says);
    };
    if (edges.some((px) => fulls.some((c) => lost(c, px)))) {
      const via = ranges.find((r) => r.via !== t.path)?.via ?? t.path;
      const at = edges.flatMap((px, i) =>
        fulls.map((combo): WhenValue => {
          const { override, says } = there(combo, px);
          return { condition: window(px, px > 0 && own.length === 0 ? Infinity : (edges[i + 1] ?? Infinity)), ...(fulls.length > 1 && { combo }), ...says, ...(override?.condition.at === undefined && { via }) };
        }),
      );
      when.splice(0, when.length, ...when.filter((w) => w.condition.kind !== "at"), ...at);
    }
    // How a reader takes a value from `modes` and `when`: any entry that holds beats the mode's value, the one with more modes first, then the later. A mode's value that beats a width entry would be lost that way: it is said
    // at the width too, `via` the token itself (an output whose cascade ranks modes over widths leaves these out).
    const base = when.filter((w) => w.condition.kind === "at");
    const extra = edges.flatMap((px, i) =>
      fulls.flatMap((combo): WhenValue[] => {
        let most = -1;
        let best: WhenValue | undefined;
        for (const w of base) if ((w.condition.min ?? 0) <= px && px < (w.condition.max ?? Infinity) && holds(w.combo, combo) >= Math.max(most, 0)) [best, most] = [w, holds(w.combo, combo)];
        const { says } = there(combo, px);
        return best === undefined || text(best) === text(says) ? [] : [{ condition: window(px, edges[i + 1] ?? Infinity), combo, ...says, via: t.path }];
      }),
    );
    if (extra.length > 0) {
      const all = [...base, ...extra].sort((x, y) => (x.condition.min ?? 0) - (y.condition.min ?? 0) || (y.condition.max ?? Infinity) - (x.condition.max ?? Infinity));
      when.splice(0, when.length, ...when.filter((w) => w.condition.kind !== "at"), ...all);
    }
  }
  // what holds at the defaults, as `entryAt`: the value, and the expression it comes from
  return entryWith(t, shaped(t, t.computed, css, root), modes, when, pickOverride(t, (k) => defaultOf(model.context, k)).override);
}
/** A token's entry with its value, or the value of an entry of its own under modes (`o`). */
function entryWith(t: Token, value: EntryValue | undefined, modes: readonly ModeValue[], when: readonly WhenValue[], o?: Override): ValueEntry {
  const expr = o?.value ?? t.value;
  const form = o?.form ?? t.form;
  return {
    path: t.path,
    kind: t.kind,
    ...valueProp(value),
    modes,
    ...(t.dep !== undefined && { dep: t.dep }),
    when,
    ...(expr.kind === "ref" && { alias: expr.path }),
    ...(carried(expr, value) && { derivation: expr }),
    print: form?.css ?? "resolved",
    ...(form?.fields !== undefined && { fields: form.fields }),
    source: t.source ?? t.path,
    ...(t.description !== undefined && { description: t.description }),
    ...(t.extensions !== undefined && { extensions: t.extensions }),
  };
}
const valueProp = (v: EntryValue | undefined): { value?: EntryValue } => (v === undefined ? {} : { value: v });

/** The default value of a mode: a value mode's default, an on/off mode's off. */
const defaultOf = (context: Context, m: string): string | boolean | undefined => {
  const info = context.modes[m];
  return info === undefined ? undefined : info.kind === "values" ? info.default : false;
};

const ENTRIES = new WeakMap<object, Map<string, ValueEntry>>();

const ATOM_KEYS: ReadonlySet<string> = new Set(["state", "aria", "data", "at", "container", "env"]);
/** The catalogue's class word for a property's keyword value (`flex` for `display: flex`, `full` for `width: 100%`), from the row a name is read by: the first short, else the property's own. */
const keywordName = (catalogue: CatalogueData, property: string, css: string): string | undefined => {
  const e = catalogue.properties[property];
  return e && Object.entries(e.shorts[0]?.keywords ?? e.keywords).find(([, v]) => v === css)?.[0];
};
const ATOM_MODELS = new WeakMap<ThemeModel, { tokens: ReadonlySet<string>; namespace: PrefixNamespace }>();
/** `Core.atomName` (ADR 0007 decisions 3 and 4): a declaration's shared class, or undefined when it stays on the part's anchor. */
function atomName(model: ThemeModel, catalogue: CatalogueData, d: Pick<Declaration, "property" | "value">, c: Condition, prefix?: string): { name: string; selector: string } | undefined {
  const v = d.value;
  // the shorthand is no utility and has no short: an atom of it takes its CSS name (`background-brand`, decision 4), read by the colour's row
  const ground = d.property === "background";
  const property = ground ? "backgroundColor" : d.property;
  const keyword = v.kind === "literal" && v.value.kind === "string" ? keywordName(catalogue, property, String((v.value as { value: unknown }).value)) : undefined;
  if (v.kind !== "ref" && keyword === undefined) return undefined;
  const { state, aria, data, at, container, env = [] } = c;
  // a list of states and the disabled negation have no prefix: one name is one selector set
  if (state?.any || state?.not || Object.keys(c).some((k) => !ATOM_KEYS.has(k)) || env.length > 1) return undefined;
  let m = ATOM_MODELS.get(model);
  if (m === undefined) ATOM_MODELS.set(model, (m = { tokens: new Set(model.tokens.map((t) => t.path)), namespace: prefixNamespace(model.context) }));
  const bare = (x: Readonly<Record<string, string>> | undefined, on: string): PrefixAttributes | undefined => x && Object.fromEntries(Object.entries(x).map(([k, y]) => [k, y === on ? true : y]));
  const e = typeof env[0] === "object" ? env[0].dir : env[0];
  const conditions: UtilityConditions = { ...(at && { at }), ...(container && { container }), ...(data && { data: bare(data, "")! }), ...(aria && { aria: bare(aria, "true")! }), ...(state?.all && { state: state.all }), ...(e === "print" ? { print: true as const } : e === "rtl" || e === "ltr" ? { dir: e } : e !== undefined ? { env: [e] } : {}) };
  const n = utilityName({ property, ...(v.kind === "ref" ? { token: v.path } : { keyword: keyword! }) }, catalogue, m.tokens, { ...(prefix && { prefix }), atom: true, conditions, namespace: m.namespace });
  if ("error" in n || (ground && n.form === 3)) return undefined;
  const plain = (x: string): string => (ground ? x.replace(/^bg(?=-)/, "background") : x);
  const pre = n.conditions === undefined ? 0 : n.conditions.length + 1;
  if (!atomIsSole(plain(n.value.slice(pre)), { property: d.property, ...(v.kind === "ref" && { token: v.path }) }, catalogue, m.tokens)) return undefined;
  const own = ground ? utilityClass(n.value.replace(/(?<=^|:)bg(?=-[^:]*$)/, "background"), "", { ...(prefix && { prefix }), atom: true }) : n;
  return { name: own.name, selector: own.selector! };
}

/** `skip` lists kinds the instance accepts as gaps: their tokens are left out of `values()`. */
export function createCore(skip: ReadonlySet<string> = new Set(), cascade: Capabilities["cascade"] = "tokens", namespaces: Readonly<Record<string, string>> = {}, missed?: Error[], catalogue?: () => CatalogueData): Core {
  // an adapter that prints CSS text (`layers`, `resolve`) is given a `css` literal as written; a token adapter never sees one (it is reported, not printed)
  const css = cascade !== "tokens";
  const spell = (value: ColourValue | EntryValue, form: ColourForm): string => {
    const c = "kind" in value ? (value.kind === "color" ? value.value : undefined) : value;
    if (!isColourValue(c)) throw new Error("spell: a colour with a numeric value is needed (a keyword colour such as currentColor has none: core reported it)");
    return form === "hex" ? formatHex(c) : form === "rgb" ? formatRgb(c) : formatOklch(c);
  };
  /** Throws on a mode the model does not have, or a value the mode does not have (`""` is none of its values: what the token says without the mode; a brand's own model has no brand mode, but its tokens still list it: it changes nothing there); noted, so the build fails an instance whose adapter caught it. */
  const known = ({ context, tokens }: ThemeModel, modes: Combo): void => {
    for (const [m, v] of Object.entries(modes)) {
      const values = Object.keys(context.modes).includes(m) ? valuesOfMode(context, m) : undefined;
      if (values === undefined ? tokens.some((t) => t.vary?.includes(m)) : v === "" || values.includes(v)) continue;
      const list = (x: readonly unknown[]): string => x.map((y) => JSON.stringify(y)).join(", ") || "none";
      const error = Object.assign(new Error(values === undefined ? `the theme has no mode ${JSON.stringify(m)}` : `the mode ${JSON.stringify(m)} has no value ${JSON.stringify(v)}`), { fix: `use one of: ${list(values ?? Object.keys(context.modes))}` });
      missed?.push(error);
      throw error;
    }
  };
  /** The model the build made, or a throw. */
  const own = (model: ThemeModel): ThemeModel => (readerOf(model), model);
  let named: CatalogueData | undefined; // made once: a build names thousands of declarations
  return {
    values: (model) => {
      const byPath = new Map(own(model).tokens.map((t) => [t.path, t] as const));
      return model.tokens.filter((t) => !skip.has(t.kind)).map((t) => entryOf(model, t, css, byPath));
    },
    valueAt: (model, path, modes = {}, o) => {
      const m = own(model);
      const t = m.tokens.find((x) => x.path === path);
      known(m, modes);
      return t === undefined ? undefined : shaped(t, readerOf(m)(path, modes, o?.width), css, m.context.rootSize);
    },
    varyingAt,
    surfaceSubjects: (model) => surfaceSubjects(own(model)),
    // the queries (step 150): each reads the model the build made (`own`) and throws on any other
    entries: (model, part) => entries(own(model), part),
    resolve: (model, part, context) => resolve(own(model), part, context),
    contexts: (model, part) => contexts(own(model), part),
    mergeEntries: (model, part, list, context) => mergeEntries(own(model), part, list, context),
    uncovered: (model, part) => uncovered(own(model), part),
    compose: (model) => compose(own(model)),
    conditionOf: (model, rule) => {
      const condition = bare(rule.condition);
      return { key: ruleText({ ...rule, condition }, own(model).context), condition, negatesDisabled: rule.negatesDisabled === true || rule.condition.state?.not !== undefined };
    },
    cascadeKey: (model, rule) => keyTuple({ condition: rule.condition, place: placeOf(bare(rule.condition), own(model).context) }),
    longhandsOf,
    overlaps,
    // noted as well as thrown, so the build fails an instance whose adapter caught the error
    unknown: (member) => {
      const m = member as { kind?: unknown } | null | undefined;
      const quoted = (x: unknown): string => JSON.stringify(String(x).slice(0, 80));
      const what = typeof m?.kind === "string" ? quoted(m.kind) : typeof member === "string" ? quoted(member) : typeof m === "object" && m !== null ? `with the keys ${quoted(Object.keys(m).join(", ")).slice(1, -1)}` : String(m).slice(0, 80);
      const error = Object.assign(new Error(`the adapter does not know the model member ${what}`), { fix: "update the adapter" });
      missed?.push(error);
      throw error;
    },
    twinsOf,
    checks: (model) => checks(own(model)),
    tokenInfo: (model, path) => tokenInfo(own(model), path),
    parts: (model) => parts(own(model)),
    entryAt: (model, path, modes = {}) => {
      const m = own(model);
      known(m, modes);
      const t = m.tokens.find((x) => x.path === path);
      if (t === undefined || skip.has(t.kind)) return undefined;
      const key = `${path}|${Object.entries(modes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${String(v)}`).join(",")}`;
      const memo = ENTRIES.get(m) ?? new Map<string, ValueEntry>();
      ENTRIES.set(m, memo);
      const hit = memo.get(key);
      if (hit !== undefined) return hit;
      const { override } = pickOverride(t, (k) => modes[k] ?? defaultOf(m.context, k));
      const entry = entryWith(t, shaped(t, readerOf(m)(path, modes), css, m.context.rootSize), [], [], override);
      memo.set(key, entry);
      return entry;
    },
    combos: (model, modes) => {
      const m = own(model);
      known(m, Object.fromEntries(modes.map((x) => [x, ""])));
      // a mode only the tokens list (a brand's own model) has no values here: it changes nothing
      return combosOf(m.context, [...new Set(modes)].filter((x) => x in m.context.modes));
    },
    spell,
    segments,
    kebab,
    camel,
    identifier,
    variableName: (path, o) => variableName(path, { ...o, namespaces: o?.namespaces ?? namespaces }),
    toggleName,
    padName,
    pxSeedName: (path, o) => pxSeedName(path, { ...o, namespaces: o?.namespaces ?? namespaces }),
    componentVarName,
    mixinVarName,
    partVarName,
    className,
    atomName: (model, d, c, o) => catalogue && atomName(own(model), (named ??= catalogue()), d, c, o?.prefix),
    anchorName,
    attributeName,
    modeAttributeName,
    keyframesName,
    containerAnchorName,
    walk: walkExpr,
  };
}

// ---- the checks before print

/** The condition kinds an adapter lists in `capabilities.conditions`: the model's condition keys but `pseudo` (a feature of its own, `pseudoElements`). */
export const CONDITION_KINDS = MODEL_CONDITION_KEYS.filter((k) => k !== "pseudo") as readonly Exclude<(typeof MODEL_CONDITION_KEYS)[number], "pseudo">[];
/** Whether `skip` leaves a rule out: `rules` leaves out all, a condition kind the rules that use it, `pseudoElements` the pseudo-element rules, `utilities` the utility rules. */
export const ruleSkipped = ({ condition: c, owner }: Pick<Rule, "condition" | "owner">, skip: ReadonlySet<string>): boolean =>
  skip.has("rules") || CONDITION_KINDS.some((k) => c[k] !== undefined && skip.has(k)) || (c.pseudo !== undefined && skip.has("pseudoElements")) || (owner.kind === "utility" && skip.has("utilities"));

export interface Gap {
  kind: "capability" | "unknowable";
  /** The token's raw-theme path. */
  path: string;
  problem: string;
  fix: string;
}

const hasOpenValue = (t: Token): boolean => {
  const open = (c: Computed | undefined): boolean => shaped(t, c, false, 16) === undefined;
  return open(t.computed) || t.overrides.some((o) => open(o.computed)) || (t.cells ?? []).some((c) => open(c.computed));
};

/** Why a token's value can't be known, in the theme author's words. */
function whyOpen(t: Token): string {
  const found: string[] = [];
  for (const e of [t.value, ...t.overrides.map((o) => o.value)])
    walkExpr(e, (x) => {
      if (x.kind === "external") found.push("{ external }");
      else if (x.kind === "var") found.push("{ var }");
      else if (x.kind === "literal" && x.value.kind === "css") found.push("a css literal");
      else if (x.kind === "literal" && x.value.kind === "color" && t.computed === undefined) found.push("a keyword colour");
    });
  return found[0] ?? "a source the build can't know";
}

/** What keeps a token's value from being known: the colour keyword `currentColor` (here or in a token it reads: CSS reads it, so it is no gap), or something else (`{ var }`, `{ external }`, a `css` literal). */
function openBy(t: Token, byPath: ReadonlyMap<string, Token>, seen = new Set<string>()): { keyword: boolean; other: boolean } {
  const found = { keyword: false, other: false };
  if (seen.has(t.path)) return found;
  seen.add(t.path);
  for (const e of [t.value, ...t.overrides.map((o) => o.value)])
    walkExpr(e, (x) => {
      if (x.kind === "external" || x.kind === "var" || (x.kind === "literal" && x.value.kind === "css")) found.other = true;
      else if (x.kind === "literal" && x.value.kind === "color" && /^currentcolor$/i.test(String(x.value.value))) found.keyword = true;
      else if (x.kind === "ref" && byPath.has(x.path)) {
        const r = openBy(byPath.get(x.path)!, byPath, seen);
        found.keyword ||= r.keyword;
        found.other ||= r.other;
      }
    });
  return found;
}

/** What the instance can't print from this model: tokens of a kind outside `kinds` (none when listed in `skip`), and, for `cascade: "tokens"`, tokens whose value can't be known (once per token). */
export function gapsOf(model: ThemeModel, caps: Capabilities, skip: ReadonlySet<string>, at: (path: string) => string = (p) => p): Gap[] {
  const out: Gap[] = [];
  const byPath = new Map(model.tokens.map((t) => [t.path, t] as const));
  for (const t of model.tokens) {
    if (skip.has(t.kind)) continue;
    const path = at(t.source ?? t.path);
    if (!caps.kinds.includes(t.kind))
      out.push({ kind: "capability", path, problem: `${t.path} is a ${t.kind} token, and the adapter prints ${caps.kinds.join(", ") || "no kinds"}`, fix: `list ${t.kind} in the instance's skip to leave these tokens out, or use an adapter that prints ${t.kind}` });
    else if (caps.cascade === "tokens" && hasOpenValue(t) && (() => { const by = openBy(t, byPath); return by.other || !by.keyword; })())
      out.push({ kind: "unknowable", path, problem: `${t.path} has a value the build can't know (${whyOpen(t)}), so a token adapter leaves its value out`, fix: "write a literal, a reference or a derivation of known values, or list the kind in skip" });
  }
  // the rules (a token adapter prints none). The condition kinds are the model's keys (`MODEL_CONDITION_KEYS` but `pseudo`): authored `print` and `dir` are `env` entries, `has` and `within` and `container` keep their names.
  // A rule that `skip` leaves out is not the adapter's to print and raises nothing. One message per rule and missing kind; `rules: false` gives one per owner; a pseudo-element, one per pseudo part.
  if (caps.cascade !== "tokens") {
    const seen = new Set<string>();
    const gap = (path: string, feature: string, problem: string, fix: string): void => {
      if (seen.has(`${path}|${feature}`)) return;
      seen.add(`${path}|${feature}`);
      out.push({ kind: "capability", path: at(path), problem, fix });
    };
    for (const r of model.rules) {
      if (ruleSkipped(r, skip)) continue;
      if (caps.rules === false) {
        gap(r.owner.path, "rules", `${r.owner.path} has rules, which the adapter does not print`, `list rules in the instance's skip to leave the rules out, or use an adapter that prints rules`);
        continue;
      }
      const c = r.condition;
      for (const k of CONDITION_KINDS)
        if (c[k] !== undefined && caps.conditions !== undefined && !caps.conditions.includes(k))
          gap(r.source, k, `${r.source} uses a ${k} condition, which the adapter does not print (it prints ${caps.conditions.join(", ") || "no conditions"})`, `list ${k} in the instance's skip to leave these rules out, or use an adapter that prints ${k}`);
      if (c.pseudo !== undefined && caps.pseudoElements === false) {
        const part = /^(.*?\.pseudo\.[^.[]+)/.exec(r.source)?.[1] ?? r.source;
        gap(part, "pseudoElements", `${part} is a pseudo-element, which the adapter does not print`, "list pseudoElements in the instance's skip to leave these rules out, or use an adapter that prints pseudo-elements");
      }
    }
  }
  return out;
}
