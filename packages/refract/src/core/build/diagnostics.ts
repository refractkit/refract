// `diagnostics.json` (ADR 0005 decision 2, plan M1.T6.S10): what the contract leaves out. Rule identities per owner and part, and the parts and axis values that have no rule. Core's own file beside `manifest.json`,
// worked out from the model and the manifest's component and element entries; a selector is an adapter's print, so it is not here. Every identity is an owner path (`components.button.root`).
import type { Rule, ThemeModel } from "../model/types.js";
import { bare } from "../model/paint.js";
import type { ClassStrings, SizeReport } from "./size.js";
import { listsOf, textOf } from "./manifest-components.js";

type Dict = Record<string, unknown>;
type Axes = Record<string, { values: (string | boolean)[]; default: string | boolean | null }>;
interface Identity {
  condition: string;
  source: string;
  /** The mixin the rule comes from, when the part reaches it through `use`. */
  via?: string;
}

/** The diagnostics of one theme, version 1 (`size` is an optional key, added by the size report; `classStrings` by `strategy: "atomic"`): `rules` by owner path (a part's ends in its part), each part with the rules of the mixins it uses; `noRules` the parts, the non-default axis values and the utilities no rule names. */
export function diagnosticsOf(model: ThemeModel, components: Dict, elements: Dict, size?: SizeReport, classStrings?: ClassStrings): Dict {
  const context = model.context;
  const lists = listsOf(model);
  const byOwner = new Map<string, Rule[]>();
  for (const r of model.rules) if (r.owner.kind !== "utility") byOwner.set(r.owner.path, [...(byOwner.get(r.owner.path) ?? []), r]);
  const rules: Record<string, { kind: string; rules: Identity[] }> = {};
  const used = new Set<string>();
  const mark = (owner: string, axes: Record<string, string> | undefined): void => {
    for (const [k, v] of Object.entries(axes ?? {})) used.add(`${owner}\u0000${context.axes[owner]?.[k]?.responsive?.axis ?? k}\u0000${String(v)}`);
  };
  /** The rules a rule pulls in through `use`, mixins of mixins included, each once. */
  const mixed = (r: Rule, seen: Set<string>): Rule[] =>
    (r.use ?? []).flatMap((m) => (seen.has(m) ? [] : (seen.add(m), (byOwner.get(m) ?? []).flatMap((x) => [x, ...mixed(x, seen)]))));
  for (const r of model.rules) {
    // a utility rule is one class, not an owner's rule identity: the utilities get their own listing with the content scan (follow-up), so they stay out of `rules`
    if (r.owner.kind === "utility") continue;
    const key = r.part === undefined ? r.owner.path : `${r.owner.path}.${r.part}`;
    const entry = (rules[key] ??= { kind: r.owner.kind, rules: [] });
    const own = (x: Rule, via?: string): Identity => ({ condition: textOf(bare(x.condition), r.owner.path, context), source: x.source, ...(via !== undefined && { via }) });
    entry.rules.push(own(r));
    if (r.owner.kind === "part") for (const m of mixed(r, new Set())) entry.rules.push(own(m, m.owner.path));
    for (const c of [r.condition, r.condition.within]) mark(r.owner.path, c?.axis);
  }
  // the composed lists hold what a part's `use` folded in: an axis value a mixin's rule names is used by the part
  for (const [k, items] of lists) for (const it of items) for (const c of [it.condition, it.condition.within]) mark(k.split("\u0000")[0]!, c?.axis);
  const parts: string[] = [];
  const axisValues: { owner: string; axis: string; value: string | boolean }[] = [];
  const axesOf = (owner: string, axes: Axes): void => {
    for (const [a, axis] of Object.entries(axes)) for (const v of axis.values) if (v !== axis.default && !used.has(`${owner}\u0000${a}\u0000${String(v)}`)) axisValues.push({ owner, axis: a, value: v });
  };
  for (const [name, c] of Object.entries(components) as [string, Dict][]) {
    for (const p of Object.keys(c["parts"] as Dict)) if ((lists.get(`components.${name}\u0000${p}`) ?? []).length === 0) parts.push(`components.${name}.${p}`);
    axesOf(`components.${name}`, c["axes"] as Axes);
  }
  for (const e of Object.values(elements) as Dict[]) axesOf(`globals.elements.${e["selector"] as string}`, e["axes"] as Axes);
  return { diagnostics: 1, rules, noRules: { parts, axisValues, utilities: [] }, ...(size !== undefined && { size }), ...(classStrings !== undefined && { classStrings }) };
}
