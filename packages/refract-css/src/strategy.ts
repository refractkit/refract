// The strategy result (ADR 0007 decision 1, ADR 0001 §5 "Strategies"; plan M1.T6.S2; Q257): `(model, core, ctx) → { rules, classMap }`, mirroring `print`, computed from core's `compose` (the
// helper comes through `core`, Q725) and printed by the CSS (and later SCSS) printers. `composed`: one class per part, every declaration its mixins and own entries give folded in, its axis values,
// states and breakpoints as `:where()` attribute and state rules on that class (`printPartRule`). `atomic` is M4.1.
//
// `rules` is in print order (Q940, the golden's): by layer (each band's `parts`, then its `instances`, then `refract.env.parts`), then by `core.cascadeKey` (the condition's key tuple, one order
// for every part, ADR 0007 decision 6); ties across parts by the `at` range's edges, then part order (P4); inside one part two rules with one key reading the same axes with different
// values (never on one element together) follow the `at` edges, then the values as written; else the part's `Rule.order`. A rule's hover-media selector comes before its plain one.
// Inside a rule the component variables print first (`--…`, the golden's), then the declarations in composed order; `compose` itself keeps the authored order.
import { className } from "@theme-registry/refract/adapter";
import type { Core, PrintContext, Rule, ThemeModel } from "@theme-registry/refract/adapter";
import { printPartRule } from "./selectors.js";
import type { PrintedSelector } from "./selectors.js";

/** One rule to print: its layer, the part it styles (`button.root`), its selectors with their at-rules, and the composed rule (its declarations and varyings, `partDeclarations`). */
export interface StrategyRule {
  readonly layer: string;
  readonly part: string;
  readonly selectors: readonly PrintedSelector[];
  readonly rule: Rule;
}
export interface StrategyResult {
  readonly rules: readonly StrategyRule[];
  /** Each part (`button.root`, as `core.parts` lists them) → the class string its element carries; axis values never change it (they are attributes, ADR 0005). */
  readonly classMap: Readonly<Record<string, string>>;
}

const HOVER = "@media (hover: hover)";
const BANDS = ["base", "interactive", "selected", "invalid-disabled"];
const LAYERS = [...BANDS.flatMap((b) => [`refract.${b}.parts`, `refract.${b}.instances`]), "refract.env.parts"];
const A11Y = new Set(["reduced-motion", "motion-safe", "forced-colors", "more-contrast"]);
/** The layer of a part rule (ADR 0007 decision 6): `refract.env.parts` for an accessibility env, else its band's `instances` for an instance part (`context.instances`), else its band's `parts`. */
export function layerOf(r: Rule, model: ThemeModel): string {
  if ((r.condition.env ?? []).some((e) => typeof e === "string" && A11Y.has(e))) return "refract.env.parts";
  const part = `${r.owner.path.slice("components.".length)}.${r.part ?? "root"}`;
  return `refract.${r.band}.${model.context.instances?.[part] !== undefined ? "instances" : "parts"}`;
}

/** The component variables first, the rest in order; each varying keeps its place before the declaration it stood before. */
function varsFirst(r: Rule): Rule {
  const idx = r.declarations.map((_, i) => i);
  const order = [...idx.filter((i) => r.declarations[i]!.property.startsWith("--")), ...idx.filter((i) => !r.declarations[i]!.property.startsWith("--"))];
  if (order.every((x, i) => x === i)) return r;
  const at = (i: number): number => (i >= order.length ? order.length : order.indexOf(i));
  return { ...r, declarations: order.map((i) => r.declarations[i]!), ...(r.varying && { varying: r.varying.map((v) => ({ ...v, at: at(v.at) })) }) };
}

export function strategyResult(model: ThemeModel, core: Core, ctx: Pick<PrintContext, "prefix">, strategy: "composed" | "atomic" = "composed"): StrategyResult {
  if (strategy !== "composed") throw new Error(`strategy ${JSON.stringify(strategy)} is not printed yet: atomic arrives in a later release (M4.1); use "composed"`);
  const prefix = ctx.prefix;
  const parts = core.parts(model);
  const classMap: Record<string, string> = Object.fromEntries(parts.map((p) => [p, className(p.slice(0, p.indexOf(".")), { prefix, part: p.slice(p.indexOf(".") + 1) })]));
  type Row = StrategyRule & { at: number; key: readonly number[]; layerAt: number };
  const rows: Row[] = [];
  for (const rule of core.compose(model)) {
    if (rule.owner.kind !== "part") continue;
    const part = `${rule.owner.path.slice("components.".length)}.${rule.part ?? "root"}`;
    const selectors = printPartRule(rule, model.context, prefix);
    const layer = layerOf(rule, model);
    // the hover half first: it leads an `any` in canonical state order (the golden's, extras card header)
    if (selectors !== undefined) rows.push({ layer, part, selectors: [...selectors].sort((a, b) => Number(b.wrappers[0] === HOVER) - Number(a.wrappers[0] === HOVER)), rule: varsFirst(rule), at: parts.indexOf(part), key: core.cascadeKey(model, rule), layerAt: LAYERS.indexOf(layer) });
  }
  // the axes a rule reads (own, and a `within` of its own component) as [axis order, value index], in axis order
  const axesOf = (r: Rule): [number, number][] => {
    const info = model.context.axes[r.owner.path] ?? {};
    const read = { ...(r.condition.within?.part.startsWith(`${r.owner.path.slice("components.".length)}.`) ? r.condition.within.axis : {}), ...r.condition.axis };
    return Object.entries(read).map(([a, v]): [number, number] => [info[a]?.order ?? -1, (info[a]?.values ?? []).map(String).indexOf(String(v))]).sort((x, y) => x[0] - y[0]);
  };
  const cmpKey = (a: readonly number[], b: readonly number[]): number => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
    return 0;
  };
  // an `at` range's px edges: rules of different parts never meet on one element, so tied ones print by breakpoint (the golden's, extras 103-119)
  const bps = [...model.context.breakpoints].sort((a, b) => a.px - b.px);
  const edges = (r: Rule): [number, number] => {
    const at = r.condition.at;
    if (at === undefined) return [-1, -1];
    const px = (n: string | undefined, d: number): number => (n === undefined ? d : (bps.find((b) => b.name === n)?.px ?? d));
    const next = (n: string): number => bps[bps.findIndex((b) => b.name === n) + 1]?.px ?? Infinity;
    return at.only !== undefined ? [px(at.only, 0), next(at.only)] : [px(at.min, 0), px(at.max, Infinity)];
  };
  // two rules of one part reading the same axes with different values never match one element together: by the `at` edges, then the values as written; else `Rule.order`
  const tie = (a: Rule, b: Rule): number => {
    const xa = axesOf(a), xb = axesOf(b);
    if (xa.length > 0 && xa.length === xb.length && xa.every((x, i) => x[0] === xb[i]![0]) && xa.some((x, i) => x[1] !== xb[i]![1])) {
      const ea = edges(a), eb = edges(b);
      if (ea[0] !== eb[0] || ea[1] !== eb[1]) return ea[0] - eb[0] || ea[1] - eb[1];
      for (let i = 0; i < xa.length; i++) if (xa[i]![1] !== xb[i]![1]) return xa[i]![1] - xb[i]![1];
    }
    return a.order - b.order;
  };
  // each part in its own order (the key, then the axis values as written, then `Rule.order`); the parts merged by their next rule: layer, key, `at` edges, part order
  const byPart = new Map<number, Row[]>();
  for (const r of rows) byPart.set(r.at, [...(byPart.get(r.at) ?? []), r]);
  for (const list of byPart.values()) list.sort((a, b) => a.layerAt - b.layerAt || cmpKey(a.key, b.key) || tie(a.rule, b.rule));
  const head = (a: Row, b: Row): number => {
    const ea = edges(a.rule), eb = edges(b.rule);
    return a.layerAt - b.layerAt || cmpKey(a.key, b.key) || ea[0] - eb[0] || ea[1] - eb[1] || a.at - b.at;
  };
  const merged: Row[] = [];
  const queues = [...byPart.values()];
  while (queues.some((q) => q.length > 0)) {
    const q = queues.filter((x) => x.length > 0).reduce((best, x) => (head(x[0]!, best[0]!) < 0 ? x : best));
    merged.push(q.shift()!);
  }
  return { rules: merged.map(({ at: _a, key: _k, layerAt: _l, ...r }) => r), classMap };
}
