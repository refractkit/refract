// The generated `brand` mode (ADR 0003 decision 7, "Brand mode (same page)"; plan M1.T4.S7). The brands whose route is `mode` (every `brands:` entry by default, Q458) become the values of one generated mode of the main model:
// `default` (the theme itself) and then each brand in written order. The mode is user-flipped, unbound and never padded (Q794), and `brand` is a reserved mode name (`name.reserved`).
//
// Membership is the union: a token any brand changes gets, on the mode, one entry per brand holding that brand's value (`default` is the theme's own entry). The entries are overrides whose condition names `brand` beside the
// modes of the tables the token already has, so the one evaluator, `vary`, `dep` and the cells of the values stage (`values.ts`) do the rest: a token that only reads a changed one varies by `brand` through the graph, and a
// derivation a brand changed folds per brand value. Nothing here evaluates a value.
import { canonicalize } from "../model/condition.js";

import { BRAND_MODE } from "../model/brand-name.js";
import { rangePx } from "../model/range-px.js";
import type { Context, ModeInfo, Override, Range, Token } from "../model/types.js";
import { pickOverride } from "../model/pick-override.js";

/** One brand-mode brand's full form: the theme's tokens with the brand's values merged over them (`BrandRun.tokens`). */
export interface BrandTokens {
  name: string;
  tokens: readonly Token[];
}

/** The `brand` mode of a theme with brand-mode brands: `default` first, then the brands in written order; `selectors` is each brand's configured selector. */
export function brandMode(context: Context, names: readonly string[], selectors: Readonly<Record<string, string>> = {}): ModeInfo {
  const order = Object.values(context.modes).reduce((n, m) => Math.max(n, m.order + 1), 0);
  return { kind: "values", values: ["default", ...names], default: "default", order, pad: false, generated: true, ...(Object.keys(selectors).length > 0 && { selectors }) };
}

/** The context with the generated `brand` mode added (the theme's own modes keep their order; `brand` follows them). */
export const withBrandMode = (context: Context, names: readonly string[], selectors?: Readonly<Record<string, string>>): Context => ({ ...context, modes: { ...context.modes, [BRAND_MODE]: brandMode(context, names, selectors) } });

type ModeCond = Readonly<Record<string, string | true>>;
const sameness = (t: Token): string => JSON.stringify([t.value, t.overrides.map((o) => [o.condition, o.value])]);

export interface BrandChanges {
  /** The theme's tokens; the values stage adds the brands' entries (`withBrandEntries`), which need the widths of the context. */
  tokens: Token[];
  /** Per brand, the tokens whose own value or tables differ from the theme's (their dependents are found by the graph, after the values stage). */
  changed: Record<string, string[]>;
  /** A token a brand holds that the theme lacks: a shared page can't print it. */
  added: { brand: string; path: string; kind: string }[];
}

/** What each brand writes that differs from the theme. */
export function brandChanges(tokens: readonly Token[], brands: readonly BrandTokens[]): BrandChanges {
  const own = new Map(tokens.map((t) => [t.path, t] as const));
  const added = brands.flatMap((b) => b.tokens.filter((t) => !own.has(t.path)).map((t) => ({ brand: b.name, path: t.path, kind: t.kind })));
  const changed = Object.fromEntries(brands.map((b) => [b.name, b.tokens.filter((t) => own.has(t.path) && sameness(own.get(t.path)!) !== sameness(t)).map((t) => t.path)]));
  return { tokens: [...tokens], changed, added };
}

/**
 * The entries that give a token the brand's own value wherever the brand is: for each set of modes that an entry of either side names (and what two of them make together), the brand's pick there, and its pick at each width where that
 * is another. Of those that hold, the set with every mode another names is the largest, so its entry has one mode more (`brand`) than any entry of the theme and wins by the one rule (`pickOverride`).
 */
function entriesOf(t: Token, bt: Token, brand: string, context: Context): Override[] {
  const sets = new Map<string, ModeCond>();
  const add = (c: ModeCond): unknown => sets.set(JSON.stringify(Object.entries(c).sort()), c);
  add({});
  for (const { condition: c } of [...t.overrides, ...bt.overrides]) if (c.container === undefined) add(c.mode ?? {});
  // a Map visits what is added on the way
  for (const a of sets.values()) for (const b of [...sets.values()]) if (Object.entries(b).every(([m, v]) => (a[m] ?? v) === v)) add({ ...a, ...b });
  const range = (r: Range) => rangePx(r, context);
  const edges = [...new Set([0, ...bt.overrides.flatMap(({ condition: c }) => (c.at && range(c.at)) ?? [])])].filter((x) => x < Infinity).sort((a, b) => a - b);
  const name = (px: number): string => context.breakpoints.find((b) => b.px === px)?.name ?? `${px}px`;
  const entry = ({ condition, value, source }: Override, mode: ModeCond = {}): Override => ({ condition: canonicalize({ ...condition, mode: { ...mode, [BRAND_MODE]: brand } }), value, source: `brands.${brand}.${source}` });
  return [
    ...[...sets.values()].flatMap((mode) => {
      const said = (px?: number) => {
        const { value, source } = pickOverride(bt, (m) => mode[m], px === undefined ? undefined : { px, range }).override ?? { value: bt.value, source: bt.source ?? bt.path };
        return { value, source, text: JSON.stringify(value) };
      };
      const base = said();
      const row = edges.map(said);
      // a run of ranges with one value is one entry, to the next with the base's value (a later one starts later and wins); the first ends where its value does, for an entry of every width is the base
      const wide = row.flatMap((v, i) => {
        if (v.text === base.text || (i > 0 && row[i - 1]!.text === v.text && !(i === 1 && row.every((x) => x.text === v.text)))) return [];
        const end = i > 0 ? row.findIndex((x, j) => j > i && x.text === base.text) : Math.max(1, row.findIndex((x) => x.text !== v.text));
        return [{ ...v, condition: { at: { ...(i > 0 && { min: name(edges[i]!) }), ...(end > 0 && { max: name(edges[end]!) }) } } }];
      });
      return [{ ...base, condition: {} }, ...wide].map((o) => entry(o, mode));
    }),
    // a container is no place of the evaluator's: kept as written
    ...bt.overrides.filter((o) => o.condition.container !== undefined).map((o) => ({ ...o, ...entry(o, o.condition.mode) })),
  ];
}

/** The layers of the values stage with each brand's entries in the theme's tokens, where the context has the generated `brand` mode (an island's run has none). */
export function withBrandEntries<L extends { scope: string; tokens: readonly Token[]; context: Context }>(layers: readonly L[]): readonly L[] {
  const [main, ...brands] = layers;
  if (main?.context.modes[BRAND_MODE]?.generated !== true) return layers;
  const of = brands.map((b) => ({ name: b.scope.slice("brands.".length), tokens: new Map(b.tokens.map((t) => [t.path, t] as const)) }));
  const tokens = main.tokens.map((t): Token => {
    const more = of.flatMap((b) => {
      const bt = b.tokens.get(t.path);
      return bt === undefined || sameness(t) === sameness(bt) ? [] : entriesOf(t, bt, b.name, main.context);
    });
    return more.length === 0 ? t : { ...t, overrides: [...t.overrides, ...more] };
  });
  return [{ ...main, tokens }, ...brands];
}
