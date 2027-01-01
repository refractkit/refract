// The strategy result (ADR 0007 decision 1, ADR 0001 §5 "Strategies"; plan M1.T6.S2; Q257): `(model, core, ctx) → { rules, classMap }`, mirroring `print`, computed from core's `compose` (the
// helper comes through `core`, Q725) and printed by the CSS (and later SCSS) printers. `composed`: one class per part, every declaration its mixins and own entries give folded in, its axis values,
// states and breakpoints as `:where()` attribute and state rules on that class (`selector`). `atomic` is M4.1.
//
// `rules` is in print order (Q940, the golden's): by layer (each band's `parts`, then its `instances`, then `refract.env`'s), then by `core.cascadeKey` (the condition's key tuple, one order
// for every part, ADR 0007 decision 6); ties across parts by the `at` range's edges, then part order (P4); inside one part two rules with one key reading the same axes with different
// values (never on one element together) follow the `at` edges, then the values as written; else the part's `Rule.order`. A rule's hover-media selector comes before its plain one.
// Inside a rule the component variables print first (`--…`, the golden's), then the declarations in composed order; `compose` itself keeps the authored order.
import { boundPx, className, isA11yEnv } from "@refractkit/core/adapter";
import type { Core, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { forcedColorsFixes } from "./forced-colors.js";
import { layerNames } from "./layers.js";
import { selector } from "./selectors.js";
import type { PrintedSelector } from "./selectors.js";

/** One rule to print: its layer, the part it styles (`button.root`), its selectors with their at-rules, and the composed rule (its declarations and varyings, `partDeclarations`). */
export interface StrategyRule {
  readonly layer: string;
  readonly part: string;
  readonly selectors: readonly PrintedSelector[];
  readonly rule: Rule;
  /** Set on a derived forced-colors fix: an `edge` (a transparent outline where a background has no border) or a focus `ring`; absent on the theme's own rules. */
  readonly derived?: "edge" | "ring";
}
/** For a derived fix that several rules of the strategy share (one body, one selector list): each of those rules with its own selectors. */
export const sharedRules = new WeakMap<StrategyRule, StrategyRule[]>();

export interface StrategyResult {
  readonly rules: readonly StrategyRule[];
  /** Each part (`button.root`, as `core.parts` lists them) → the class string its element carries; axis values never change it (they are attributes). */
  readonly classMap: Readonly<Record<string, string>>;
  /** The rules left out because their selector cannot be written yet (a state the context's vocabulary lacks), each with why: the printer reports them and prints the rest. */
  readonly skipped: readonly { readonly rule: Rule; readonly why: string }[];
}

const STRUCTURES = "refract.base.parts.structures";

/**
 * The one leaf layer of a rule, for every rule kind a CSS printer writes:
 * - a component part: `parts`, or `instances` for an instance part (`context.instances`), of `refract.env` for an accessibility env (`dir` and `print` sort in their band), else of its band;
 * - a structure (owner kind `structural`): `refract.base.parts.structures`, under the parts (its conditions are axes and breakpoints, so it has no other band);
 * - a global: the reset in `refract.reset`, the reduced-motion floor in `refract.env.floor`, an element's (or `themeSurface`'s) accessibility entry in `refract.env.globals`, the rest in `refract.globals.rules`.
 * - a utility: `refract.env.utilities` for an accessibility env, else its band's `utilities`;
 * A mixin's rule has none: it prints folded into the parts that use it (`compose`). Scoped islands' rules (`<band>.scopes.dN`) are printed by the islands' own file.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export function layerOf(r: Rule, model: ThemeModel): string {
  const kind = r.owner.kind;
  if (kind === "global") {
    if (r.owner.path.startsWith("globals.reset.")) return "refract.reset";
    if (r.owner.path === "globals.reducedMotion" || r.owner.path.startsWith("globals.reducedMotion.")) return "refract.env.floor";
    return isA11yEnv(r.condition) ? "refract.env.globals" : "refract.globals.rules";
  }
  if (kind === "utility") return isA11yEnv(r.condition) ? "refract.env.utilities" : `refract.${r.band}.utilities`;
  if (kind === "mixin") throw new Error(`the rule ${r.source} is a mixin's: it prints folded into the parts that use it (core.compose), never in a layer of its own`);
  if (kind === "structural") return STRUCTURES;
  const part = `${r.owner.path.slice("components.".length)}.${r.part ?? "root"}`;
  return `refract.${isA11yEnv(r.condition) ? "env" : r.band}.${model.context.instances?.[part] !== undefined ? "instances" : "parts"}`;
}

/**
 * The build-time check: every printed rule sits in a leaf layer of the statement, never in one that has sub-layers (a layer's own rules beat its sub-layers whatever the
 * statement says; `refract.base.parts` may, over the layout structures: there it is what is wanted) and never in a name the statement lacks. Throws on the first rule that does, naming it and the layer.
 * @experimental Until M2.1; a change ships in a 0.2.x patch with a changelog note
 */
export function checkLayers(rules: readonly { readonly layer: string; readonly rule: Pick<Rule, "source"> }[], depth = 1): void {
  const names = layerNames(depth);
  for (const { layer, rule } of rules) {
    if (names.some((n) => n !== STRUCTURES && n.startsWith(`${layer}.`)))
      throw new Error(`the rule ${rule.source} would print in ${layer}, a layer with sub-layers: its own rules would beat every sub-layer whatever the order statement says; a printer puts it in a leaf layer (layerOf)`);
    if (!names.includes(layer)) throw new Error(`the rule ${rule.source} would print in ${layer}, a layer the order statement does not name`);
  }
}

/** The component variables first, the rest in order; each varying keeps its place before the declaration it stood before. */
function varsFirst(r: Rule): Rule {
  const idx = r.declarations.map((_, i) => i);
  const order = [...idx.filter((i) => r.declarations[i]!.property.startsWith("--")), ...idx.filter((i) => !r.declarations[i]!.property.startsWith("--"))];
  if (order.every((x, i) => x === i)) return r;
  const at = (i: number): number => (i >= order.length ? order.length : order.indexOf(i));
  return { ...r, declarations: order.map((i) => r.declarations[i]!), ...(r.varying && { varying: r.varying.map((v) => ({ ...v, at: at(v.at) })) }) };
}

/** What `strategyResult` reads of the print context: the prefix, and for the forced-colors fix `options.forcedColors` and the root size (`rem` spreads). */
export type StrategyContext = Pick<PrintContext, "prefix"> & Partial<Pick<PrintContext, "rootSize" | "options">>;

/**
 * The derived forced-colors fixes in print order, all of them in `refract.env.parts` (an instance part's too, so a focus ring beats an edge whichever part has it): the rules are sorted with the entries of the theme (a fix before an own `forced-colors` entry of its situation,
 * so the own colour comes after), the edge fixes move before the first `forced-colors` rule, the rings keep their place, and fixes with one body and one wrapper share a selector list.
 */
function withForcedColors(model: ThemeModel, core: Core, composed: readonly Rule[], ctx: StrategyContext, skipped: { rule: Rule; why: string }[]): StrategyRule[] {
  const fixes = forcedColorsFixes(model, core, composed, { prefix: ctx.prefix, ...(ctx.rootSize !== undefined && { rootSize: ctx.rootSize }) });
  const rows = printOrder(model, core, [...composed, ...fixes.map((f) => f.rule)], ctx.prefix, new Map(fixes.map((f) => [f.rule, f.kind])), skipped);
  // one selector list for fixes with one body, one wrapper and one cascade key: a ring never moves across keys (Q948), so a per-component file orders alike
  const body = (r: StrategyRule): string => `${r.derived}|${core.cascadeKey(model, r.rule).join(".")}|${r.rule.declarations.map((d) => `${d.property}:${JSON.stringify(d.value)}`).join(";")}|${r.selectors.map((s) => s.wrappers.join(">")).join(",")}`;
  const groups = new Map<string, StrategyRule>();
  const rest: StrategyRule[] = [];
  const edges: StrategyRule[] = [];
  for (const row of rows) {
    if (row.derived === undefined) {
      rest.push(row);
      continue;
    }
    const first = groups.get(body(row));
    if (first !== undefined) {
      sharedRules.get(first)!.push(row);
      (first.selectors as PrintedSelector[]).push(...row.selectors.filter((s) => !first.selectors.some((x) => x.selector === s.selector)));
      continue;
    }
    const group: StrategyRule = { ...row, selectors: [...row.selectors] };
    groups.set(body(row), group);
    sharedRules.set(group, [row]);
    (row.derived === "edge" ? edges : rest).push(group);
  }
  const at = rest.findIndex((r) => r.layer === "refract.env.instances" || (r.rule.condition.env ?? []).includes("forced-colors"));
  const out = at < 0 ? [...rest, ...edges] : [...rest.slice(0, at), ...edges, ...rest.slice(at)];
  checkLayers(out);
  return out;
}

/** Each part (`button.root`) → the class string its element carries in a strategy: under `composed` the anchor alone. The manifest's `className`. */
export function classMapOf(model: ThemeModel, core: Core, prefix: string): Record<string, string> {
  return Object.fromEntries(core.parts(model).map((p) => [p, className(p.slice(0, p.indexOf(".")), { prefix, part: p.slice(p.indexOf(".") + 1) })]));
}

export function strategyResult(model: ThemeModel, core: Core, ctx: StrategyContext, strategy: "composed" | "atomic" = "composed"): StrategyResult {
  return strategySplit(model, core, ctx, strategy, false)[0]!.result;
}

/**
 * The strategy result for `files: "components"`: the rules composed once, then partitioned by owner path, each component's part rules run through the strategy alone, so what is derived from
 * them (a forced-colors fix) and grouped (one body, one selector list) stays within the component. One entry per component of `core.parts`, in its order; the `classMap` is shared.
 * With `split` false it is one entry (`component: undefined`) holding everything.
 */
export function strategySplit(model: ThemeModel, core: Core, ctx: StrategyContext, strategy: "composed" | "atomic" = "composed", split = true, extra: readonly string[] = []): { component: string | undefined; result: StrategyResult }[] {
  if (strategy !== "composed") throw new Error(`strategy ${JSON.stringify(strategy)} is not printed yet: atomic arrives in a later release (M4.1); use "composed"`);
  const prefix = ctx.prefix;
  const classMap = classMapOf(model, core, prefix);
  const skipped: { rule: Rule; why: string }[] = [];
  // a part rule whose selector cannot be written (a preset's state is not in the vocabulary yet, Q949) is left out before anything is derived from it, and reported by the caller
  const composed = core.compose(model).filter((r) => {
    if (r.owner.kind !== "part") return true;
    try {
      selector(r, model, core, { prefix });
      return true;
    } catch (e) {
      skipped.push({ rule: r, why: e instanceof Error ? e.message : String(e) });
      return false;
    }
  });
  const one = (list: readonly Rule[], own: { rule: Rule; why: string }[]): StrategyResult => ({ rules: ctx.options?.["forcedColors"] === true ? withForcedColors(model, core, list, ctx, own) : printOrder(model, core, list, prefix, undefined, own), classMap, skipped: own });
  if (!split) return [{ component: undefined, result: one(composed, skipped) }];
  // `extra`: components the rules do not list (one that only establishes a container has no rule of its own, but still has a file)
  const names = [...new Set([...core.parts(model).map((p) => p.slice(0, p.indexOf("."))), ...extra])];
  return names.map((c) => {
    const own = skipped.filter((x) => x.rule.owner.path === `components.${c}`);
    return { component: c, result: one(composed.filter((r) => r.owner.kind === "part" && r.owner.path === `components.${c}`), own) };
  });
}

const cmpText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The composed part rules as `StrategyRule`s in print order (the order `strategyResult` documents), whatever order `composed` comes in: rules the cascade keys leave tied print in identity
 * order (question 139: it fixes only the bytes): the part's place in `core.parts` (owner path, then part), then `Rule.order`, then the rule's source path. Each layer is checked
 * (`checkLayers`). Internal: `strategyResult` calls it; exported for the identity-order test.
 * @internal
 */
export function printOrder(model: ThemeModel, core: Core, composed: readonly Rule[], prefix: string, derived?: ReadonlyMap<Rule, "edge" | "ring">, skipped?: { rule: Rule; why: string }[]): StrategyRule[] {
  const parts = core.parts(model);
  const names = layerNames();
  type Row = StrategyRule & { at: number; key: readonly number[]; layerAt: number };
  const rows: Row[] = [];
  for (const rule of composed) {
    if (rule.owner.kind !== "part") continue;
    const part = `${rule.owner.path.slice("components.".length)}.${rule.part ?? "root"}`;
    // a rule whose selector cannot be written (a preset's state is not in the vocabulary yet, Q949) is left out and reported by the caller, not thrown
    let selectors: PrintedSelector[] | undefined;
    try {
      selectors = selector(rule, model, core, { prefix });
    } catch (e) {
      if (skipped === undefined) throw e;
      skipped.push({ rule, why: e instanceof Error ? e.message : String(e) });
      continue;
    }
    // a derived fix stays under every entry a theme writes, an instance part's too: over the component's layer its edge would hide the component's focus ring
    const layer = derived?.has(rule) ? "refract.env.parts" : layerOf(rule, model);
    if (selectors !== undefined) rows.push({ layer, part, selectors, rule: varsFirst(rule), ...(derived?.has(rule) && { derived: derived.get(rule)! }), at: parts.indexOf(part), key: core.cascadeKey(model, rule), layerAt: names.indexOf(layer) });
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
    const px = (n: string | undefined, d: number): number => (n === undefined ? d : (boundPx(n, model.context) ?? d));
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
    return a.order - b.order || cmpText(a.source, b.source) || cmpText(JSON.stringify(a.condition), JSON.stringify(b.condition));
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
  const out = merged.map(({ at: _a, key: _k, layerAt: _l, ...r }) => r);
  checkLayers(out);
  return out;
}
