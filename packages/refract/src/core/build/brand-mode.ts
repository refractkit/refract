// The generated `brand` mode (ADR 0003 decision 7, "Brand mode (same page)"; plan M1.T4.S7). The brands whose route is `mode` (every `brands:` entry by default, Q458) become the values of one generated mode of the main model:
// `default` (the theme itself) and then each brand in written order. The mode is user-flipped, unbound and never padded (Q794), and `brand` is a reserved mode name (`name.reserved`).
//
// Membership is the union: a token any brand changes gets, on the mode, one entry per brand holding that brand's value (`default` is the theme's own entry). The entries are overrides whose condition names `brand` beside the
// modes of the tables the token already has, so the one evaluator, `vary`, `dep` and the cells of the values stage (`values.ts`) do the rest: a token that only reads a changed one varies by `brand` through the graph, and a
// derivation a brand changed folds per brand value. Nothing here evaluates a value.
import { canonicalize } from "../model/condition.js";

import { BRAND_MODE } from "../model/brand-name.js";
import type { Condition, Context, ModeInfo, Override, Token } from "../model/types.js";
import { pickOverride } from "./values.js";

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
/** A condition of modes alone: a table cell, not a width or a container. */
const modesOnly = (c: Condition): c is Condition & { mode: ModeCond } => c.mode !== undefined && Object.keys(c).every((k) => k === "mode");

export interface BrandChanges {
  /** The theme's tokens with each changed token's brand entries added. */
  tokens: Token[];
  /** Per brand, the tokens whose own value or tables differ from the theme's (their dependents are found by the graph, after the values stage). */
  changed: Record<string, string[]>;
  /** A token a brand holds that the theme lacks: a shared page can't print it. */
  added: { brand: string; path: string; kind: string }[];
}

/** Each brand-mode brand's difference from the theme, as entries on the `brand` mode (rules in the file's head). */
export function brandChanges(tokens: readonly Token[], brands: readonly BrandTokens[]): BrandChanges {
  const added: BrandChanges["added"] = [];
  const changed: Record<string, string[]> = {};
  const extra = new Map<string, Override[]>();
  const own = new Map(tokens.map((t) => [t.path, t] as const));
  for (const b of brands) {
    changed[b.name] = [];
    for (const bt of b.tokens) {
      const t = own.get(bt.path);
      if (t === undefined) {
        added.push({ brand: b.name, path: bt.path, kind: bt.kind });
        continue;
      }
      if (sameness(t) === sameness(bt)) continue;
      changed[b.name]!.push(bt.path);
      const source = (s: string): string => `brands.${b.name}.${s}`;
      const entries: Override[] = [];
      // every combination of the tables either side writes: the brand's value under it is the brand's own pick, so the brand's tables replace the theme's whole (a table the brand lacks falls back to its base)
      const cells = new Map<string, ModeCond>([["{}", {}]]);
      for (const o of [...t.overrides, ...bt.overrides]) if (modesOnly(o.condition)) cells.set(JSON.stringify(Object.entries(o.condition.mode).sort()), o.condition.mode);
      for (const cell of cells.values()) {
        const { override } = pickOverride(bt, (m) => cell[m]);
        entries.push({ condition: canonicalize({ mode: { ...cell, [BRAND_MODE]: b.name } }), value: override?.value ?? bt.value, source: source(override?.source ?? bt.source ?? bt.path) });
      }
      // a width or a container table of the brand keeps its own condition, for the brand's value only
      for (const o of bt.overrides) if (!modesOnly(o.condition)) entries.push({ ...o, condition: canonicalize({ ...o.condition, mode: { ...o.condition.mode, [BRAND_MODE]: b.name } }), source: source(o.source) });
      extra.set(bt.path, [...(extra.get(bt.path) ?? []), ...entries]);
    }
  }
  return { tokens: tokens.map((t) => (extra.has(t.path) ? { ...t, overrides: [...t.overrides, ...extra.get(t.path)!] } : t)), changed, added };
}
