// The rules of theme.css (ADR 0010 decision 2, ADR 0007 decisions 1 and 6; M1.T6.S5): every rule the strategy result and the model's global rules give, written as `@layer <leaf> { … }` blocks in the layer
// statement's order. A rule's selector, wrappers and layer come from `selector` and `layerOf`; its declarations from `partDeclarations` (references as `var(--…)`, a varying declaration as its generated variable).
// Written against the output interface only. `rulePieces` gives the rules as data and `printRulePieces` writes them (the SCSS adapter prints the same pieces in partials and mixins); `ruleBlocks` is the two together. The utility classes print last, each layer's in the model's order. An island's file prints its token side and the page colour of its scope element (`themeSurface`), no part rules: they have no carrier yet (step 162 Open 2).
// A rule that cannot be written (a selector over a state the context lacks, a value with no CSS form) is reported and left out; the tokens and the other rules still print (Q949).
import { rootOf } from "./sheet.js";
import type { SheetCore } from "./sheet.js";
import { className } from "@refractkit/core/adapter";
import type { Condition, Context, Core, PrintContext, ReadForm, Rule, ScopeInfo, ThemeModel } from "@refractkit/core/adapter";
import { layerNames } from "./layers.js";
import { declarationsOf } from "./parts.js";
import { containerRules } from "./selectors.js";
import { printPartOn, printStructuralRule, selector } from "./selectors.js";
import type { PrintedSelector } from "./selectors.js";
import { selectorItems } from "./specificity.js";
import { layerText, nameFormOf, scopeBlock } from "./tokens.js";
import type { ScopeFile } from "./tokens.js";
import { checkLayers, layerOf, printOrder, sharedRules, strategySplit } from "./strategy.js";
import { NoForm } from "./expression.js";
import type { Names } from "./expression.js";
import { declarationLine, emitFor, printedDeclaration } from "./emit.js";
import type { DeclarationRewrite, Emit, PrintedDeclaration } from "./emit.js";

type Print = Pick<PrintContext, "prefix" | "rootSize" | "options" | "report"> & Partial<Pick<PrintContext, "root" | "strategy">>;

/** What a rule is: the reset's, a global element's (or `themeSurface`'s, the motion floor's), a layout structure's, a container's anchor class, a component part's, a utility class. */
export type RuleKind = "reset" | "global" | "structure" | "container" | "part" | "utility";

/** The component part a rule styles, with what a mixin needs to write the rule on a selector of the app's. */
export interface RulePart {
  component: string;
  part: string;
  /** The part's own class, without the dot: the anchor its selectors name (`df-button-icon`). */
  className: string;
  /** The rule's condition as the model names it: axis values, state, `at`, `container`, `env`, `aria`, `data`, `has`, `within`, `pseudo`. */
  condition: Condition;
  /** With `condition`, what `selector()` needs to write the rule's selector again under a changed condition (an axis taken out): the model rule's own fields. */
  read?: ReadForm;
  negatesDisabled?: true;
  /** The other parts (`button.root`) whose class the selectors name too, through `within` or `has`; empty when the rule needs its own part's class only. */
  otherParts: readonly string[];
}

/** One rule as data: one selector list under one chain of at-rules. A rule with a hover half is two of these. The list is in print order. */
export interface RulePiece {
  kind: RuleKind;
  /** The leaf cascade layer (`refract.base.parts`). */
  layer: string;
  /** The items of the selector list. */
  selectors: readonly string[];
  /** The list is written on one line. */
  oneLine?: true;
  /** The at-rules around the rule, outermost first (`@media (hover: hover)`, `@container df-x (width >= 480px)`). */
  wrappers: readonly string[];
  declarations: readonly PrintedDeclaration[];
  /** The place in the theme the rule comes from. */
  source: string;
  /** Whose rule it is: the component, the structure's path, `utilities`, the container, the global's path. Neighbouring structure, part and utility rules of one owner share at-rule blocks. */
  owner: string;
  /** On `kind: "part"` only. */
  part?: RulePart;
  /** A forced-colors fix the printer derived; it can hold the selectors of several parts, see `sharedBy`. */
  derived?: "edge" | "ring";
  /** On a derived fix: each part in it with its own items of `selectors`. `part` is the first of them. */
  sharedBy?: readonly { part: RulePart; selectors: readonly string[] }[];
  /** On a utility class under a mode: the mode condition. Neighbours with the same one print their attribute copies together, then their media copies. */
  utilityMode?: string;
}

export interface RulePieces {
  pieces: readonly RulePiece[];
  /** What was left out, each with a reason: a rule with no CSS form or no carrier. */
  skipped: { rule: Rule; why: string }[];
  /** With `split`: the components that get a file of their own (one with no rule too), in the order of `core.parts`; the `part` pieces are theirs, every other piece is the theme's. */
  components: readonly string[];
}

/** How the text of a piece is rewritten on its way out; grouping is decided on the pieces as they are. */
export interface PrintRewrite extends DeclarationRewrite {
  selector?: (selector: string) => string;
  atRule?: (atRule: string) => string;
}

/** The blocks of rules that share their wrappers: the wrappers nested outermost first, then each rule's selector list (one item to a line unless it is `oneLine`) and lines. */
function blocksOf(wrappers: readonly string[], rules: readonly RulePiece[], depth: number, out: Emit, rewrite: PrintRewrite): string[] {
  const [wrapper, ...rest] = wrappers;
  if (wrapper !== undefined) return [out.at(rewrite.atRule?.(wrapper) ?? wrapper, blocksOf(rest, rules, depth + 1, out, rewrite), depth)];
  return rules.map((r) =>
    out.rule(
      rewrite.selector === undefined ? r.selectors : r.selectors.map(rewrite.selector),
      r.declarations.map((d) => declarationLine(d, rewrite)),
      depth,
      r.oneLine === true,
    ),
  );
}

/**
 * The pieces of a layer in print order: their own, except that neighbouring utility classes of one mode condition print every attribute copy and then every media copy, so the media
 * copies share one block. No winner changes: the copies of two such classes differ only in the class, so wherever the earlier one's media copy matches, the later one's does too and still comes after it.
 */
function ordered(list: readonly RulePiece[]): RulePiece[] {
  const out: RulePiece[] = [];
  for (let i = 0; i < list.length; ) {
    const mode = list[i]!.utilityMode;
    let j = i + 1;
    while (mode !== undefined && list[j]?.utilityMode === mode) j++;
    const run = list.slice(i, j);
    const first = [...new Set(run.map((g) => g.wrappers.join("\0")))];
    if (mode !== undefined) run.sort((a, b) => first.indexOf(a.wrappers.join("\0")) - first.indexOf(b.wrappers.join("\0")));
    for (const g of run) out.push(g);
    i = j;
  }
  return out;
}

const SHARES: ReadonlySet<RuleKind> = new Set<RuleKind>(["structure", "part", "utility"]);

/** The text of a layer's pieces. Consecutive rules of one component that sit under the same wrapper chain print in one block of it (the hand-traced goldens' `reduced-motion`, an axis's width rules; two components' rules never share a block, the strategy's order across parts is 's); under `@media (hover: hover)` each part rule keeps its own block (as every hand-traced golden has it), utility classes share it. */
function layerBlocks(list: readonly RulePiece[], depth: number, out: Emit, rewrite: PrintRewrite): string[] {
  const runs: { first: RulePiece; rules: RulePiece[] }[] = [];
  for (const g of ordered(list)) {
    const last = runs[runs.length - 1];
    if (last !== undefined && SHARES.has(g.kind) && SHARES.has(last.first.kind) && last.first.owner === g.owner && g.wrappers.length > 0 && (g.kind === "utility" || !g.wrappers.includes("@media (hover: hover)")) && last.first.wrappers.join("\0") === g.wrappers.join("\0")) last.rules.push(g);
    else runs.push({ first: g, rules: [g] });
  }
  return runs.flatMap((r) => blocksOf(r.first.wrappers, r.rules, depth, out, rewrite));
}

/**
 * The pieces as `@layer` blocks in the layer statement's order, with the grouping `theme.css` has. `layers` holds each layer's blocks (one level inside the layer), `text` the whole (`""` for no piece).
 * `deepest` is the deepest island's depth, as in the layer statement.
 */
export function printRulePieces(pieces: readonly RulePiece[], options: { deepest?: number; min?: boolean; rewrite?: PrintRewrite; out?: Emit } = {}): { layers: { layer: string; blocks: string[] }[]; text: string } {
  const out: Emit = options.out ?? emitFor(options.min === true);
  const layers = layerNames(options.deepest ?? 1).flatMap((layer) => {
    const mine = pieces.filter((p) => p.layer === layer);
    return mine.length === 0 ? [] : [{ layer, blocks: layerBlocks(mine, 1, out, options.rewrite ?? {}) }];
  });
  return { layers, text: layers.map((l) => layerText(out, l.layer, l.blocks)).join(out.min ? "" : "\n") };
}

/** A printed rule's pieces: the selectors that share their at-rules (and their one-line form) are one list; a different wrapper is a piece of its own (the hover half). */
function piecesOf(selectors: readonly PrintedSelector[], rest: Omit<RulePiece, "selectors" | "wrappers" | "oneLine">): RulePiece[] {
  const lists = new Map<string, { items: string[]; wrappers: readonly string[]; oneLine: boolean }>();
  for (const s of selectors) {
    const key = `${s.oneLine === true ? "1" : "0"}${s.wrappers.join("\0")}`;
    const g = lists.get(key) ?? { items: [], wrappers: s.wrappers, oneLine: s.oneLine === true };
    for (const i of selectorItems(s.selector)) if (!g.items.includes(i)) g.items.push(i);
    lists.set(key, g);
  }
  return [...lists.values()].map((g) => ({ ...rest, selectors: g.items, wrappers: g.wrappers, ...(g.oneLine && { oneLine: true as const }) }));
}

function rulePart(name: string, { condition, read, negatesDisabled }: Pick<Rule, "condition" | "read" | "negatesDisabled">, prefix: string): RulePart {
  const component = name.slice(0, name.indexOf("."));
  const part = name.slice(name.indexOf(".") + 1);
  const of = (p: string, c: string): string => (p.includes(".") ? p : `${c}.${p}`);
  const others = new Set<string>();
  if (condition.has?.part !== undefined) others.add(of(condition.has.part, component));
  if (condition.within !== undefined) {
    const subject = of(condition.within.part, component);
    others.add(subject);
    if (condition.within.has?.part !== undefined) others.add(of(condition.within.has.part, subject.slice(0, subject.indexOf("."))));
  }
  others.delete(name);
  return { component, part, className: className(component, { prefix, part }), condition, ...(read !== undefined && { read }), ...(negatesDisabled !== undefined && { negatesDisabled }), otherParts: [...others] };
}

/** A rule's declarations; a value with no CSS form leaves the rule out, reported by the caller (a bug of the printer is thrown, not reported). */
function declared(make: () => PrintedDeclaration[], rule: Rule, skipped: { rule: Rule; why: string }[]): PrintedDeclaration[] | undefined {
  try {
    return make();
  } catch (e) {
    if (!(e instanceof NoForm)) throw e;
    skipped.push({ rule, why: e.message });
    return undefined;
  }
}

export interface RuleSections {
  /** Per leaf layer in statement order: the blocks of its rules. */
  layers: { layer: string; blocks: string[] }[];
  /** What was left out, each with a reason: a rule with no CSS form or no carrier. */
  skipped: { rule: Rule; why: string }[];
  /** With `split`: the text of each component's `@layer` blocks (a component with no rule has none), by component name, in the order of `core.parts`. */
  components: Map<string, string>;
}

/** The text of the `@layer` blocks of every rule the model has, in the statement's order (`""` when it has none). */
export function ruleBlocks(model: ThemeModel, core: Core, ctx: Print, deepest: number, min = false, split = false, readable = false): RuleSections & { text: string } {
  const all = rulePieces(model, core, ctx, { deepest, split, readable: readable && !min });
  const main = printRulePieces(split ? all.pieces.filter((p) => p.part === undefined) : all.pieces, { deepest, min });
  const components = new Map(all.components.map((c) => [c, printRulePieces(all.pieces.filter((p) => p.part?.component === c), { deepest, min }).text] as const));
  return { layers: main.layers, skipped: all.skipped, text: main.text, components };
}

/**
 * Every rule the model has, as data, in print order; what is left out is reported through `ctx`. `split`: as for `files: "components"` (what the printer derives stays within one component).
 * `readable`: the declarations carry their comments.
 */
export function rulePieces(model: ThemeModel, core: Core, ctx: Print, options: { deepest?: number; split?: boolean; readable?: boolean } = {}): RulePieces {
  const { split = false, readable = false, deepest = 1 } = options;
  const prefix = ctx.prefix;
  const n: Names = { core, prefix, rootSize: ctx.rootSize, nameForm: nameFormOf(core.values(model)), ...(readable && { readable: true }), ...(model.context.external !== undefined && { externalPrefix: model.context.external.prefix }) };
  const skipped: RuleSections["skipped"] = [];
  const pieces: RulePiece[] = [];
  // a `container:` declaration as data (`containerRules` gives it as `container: <name> / <type>`)
  const containerOf = (text: string): PrintedDeclaration => printedDeclaration("container", text.slice("container: ".length));

  // the components' part rules, in the strategy's print order (forced-colors fixes behind the option)
  // split: each component's rules come from the strategy over its own rules alone (composed once, partitioned by owner), so what is derived (a forced-colors fix, grouped by one body) never joins two components' selectors (step 159 E12)
  const strategies = strategySplit(model, core, ctx, ctx.strategy ?? "composed", split, model.context.containers.flatMap((c) => (c.establishedBy ?? []).map((e) => e.component)));
  const established = new Map<string, PrintedDeclaration>(); // part class -> its container declaration, written on the part's first base rule
  const anchors: RulePiece[] = [];
  // every free anchor class (`.cq-<name>`) stays in theme.css (Q953, ADR 0007 d1: a component file holds only its own part rules); only a part's own `container:` declaration travels with the part. theme.css loads before
  // the component files: the anchor and the establishing part tie in refract.base.parts, and the part, later, wins (a follow-up for the manifest and the docs, L3)
  // Structural rules print in the pass below, in a pass with `component === undefined`, so they stay in theme.css (L7).
  // declared containers' anchors first, then those a component's `container: true` named after itself, in component order (the extras golden's P15)
  const named = (c: { name: string; establishedBy?: readonly { component: string }[] }): boolean => (c.establishedBy ?? []).length > 0 && (c.establishedBy ?? []).every((e) => e.component === c.name);
  for (const c of [...model.context.containers].sort((a, b) => Number(named(a)) - Number(named(b)))) {
    for (const r of containerRules(c, prefix)) {
      const own = (c.establishedBy ?? []).find((e) => `.${className(e.component, { prefix, part: e.part })}` === r.selector);
      if (own !== undefined) established.set(`${own.component}.${own.part}`, containerOf(r.declaration));
      else anchors.push({ kind: "container", layer: "refract.base.parts", selectors: [r.selector], wrappers: [], declarations: [containerOf(r.declaration)], source: `containers.${c.name}`, owner: `containers.${c.name}` });
    }
  }
  pieces.push(...anchors);
  // the layout structures (ADR 0002 decision 13): the model's owners in order (row, col, grids, stacks, container), always theme.css, in the sub-layer under the parts, so a component part wins over a structure in any file and load order;
  // a skipped base rule leaves its `when` rules printing (the warning says the rule is left out); `owner` is the path, so an owner's rules of one width share one block
  for (const rule of model.rules) {
    if (rule.owner.kind !== "structural") continue;
    let printed: PrintedSelector[];
    try {
      printed = printStructuralRule(rule, model.context, prefix);
    } catch (e) {
      skipped.push({ rule, why: e instanceof Error ? e.message : String(e) });
      continue;
    }
    const declarations = declared(() => declarationsOf(rule, model, core, n), rule, skipped);
    if (declarations === undefined || declarations.length === 0) continue;
    pieces.push(...piecesOf(printed, { kind: "structure", layer: layerOf(rule, model), declarations, source: rule.source, owner: rule.owner.path }));
  }

  for (const { result } of strategies) skipped.push(...result.skipped);
  for (const r of strategies.flatMap((x) => x.result.rules)) {
    if (r.atom !== undefined) {
      const declarations = declared(() => declarationsOf(r.rule, model, core, n), r.rule, skipped);
      if (declarations !== undefined) pieces.push(...piecesOf(r.selectors, { kind: "utility", layer: r.layer, declarations, source: r.rule.source, owner: "atoms" }));
      continue;
    }
    const mine = established.get(r.part);
    const base = mine !== undefined && r.layer === "refract.base.parts" && Object.keys(r.rule.condition).length === 0;
    const declarations = declared(() => declarationsOf(r.rule, model, core, n), r.rule, skipped);
    if (declarations === undefined || (declarations.length === 0 && !base)) continue;
    if (base) established.delete(r.part);
    const part = rulePart(r.part, r.rule, prefix);
    const shared = sharedRules.get(r);
    for (const piece of piecesOf(r.selectors, { kind: "part", layer: r.layer, declarations: base ? [mine, ...declarations] : declarations, source: r.rule.source, owner: part.component, part, ...(r.derived !== undefined && { derived: r.derived }) })) {
      const sharedBy = (shared ?? []).flatMap((x) => {
        const theirs = x.selectors.flatMap((s) => selectorItems(s.selector)).filter((i) => piece.selectors.includes(i));
        return theirs.length === 0 ? [] : [{ part: rulePart(x.part, x.rule, prefix), selectors: theirs }];
      });
      pieces.push(shared === undefined ? piece : { ...piece, sharedBy });
    }
  }
  // a part that establishes a container and has no base rule: its own rule, so the container still exists
  for (const [name, declaration] of established) {
    const part = rulePart(name, { condition: {} }, prefix);
    pieces.push({ kind: "part", layer: "refract.base.parts", selectors: [`.${part.className}`], wrappers: [], declarations: [declaration], source: `containers.${name}`, owner: part.component, part });
  }

  // the globals: the reset, the elements, themeSurface, the accessibility entries and the reduced-motion floor (model order); an element's `use` is folded in as a part's is (`compose`, ADR 0002 decision 13: its mixins' declarations, its own winning)
  for (const rule of core.compose(model)) {
    if (rule.owner.kind !== "global") continue;
    let printed: PrintedSelector[] | undefined;
    try {
      printed = selector(rule, model, core, { prefix, ...(ctx.root !== undefined && { root: ctx.root }) });
    } catch (e) {
      skipped.push({ rule, why: e instanceof Error ? e.message : String(e) });
      continue;
    }
    if (printed === undefined) {
      skipped.push({ rule, why: "it prints through variables" });
      continue;
    }
    const declarations = declared(() => declarationsOf(rule, model, core, n), rule, skipped);
    if (declarations === undefined || declarations.length === 0) continue;
    pieces.push(...piecesOf(printed, { kind: rule.owner.path.startsWith("globals.reset.") ? "reset" : "global", layer: layerOf(rule, model), declarations, source: rule.source, owner: rule.owner.path }));
  }
  // the utility classes (ADR 0007 decision 6), in the model's order (it is load-bearing: in `p-md px-lg` the later `px-lg` keeps its inline padding); they belong to no component, so they stay in theme.css
  for (const rule of model.rules) {
    if (rule.owner.kind !== "utility") continue;
    let printed: PrintedSelector[];
    try {
      printed = selector(rule, model, core, { prefix })!;
    } catch (e) {
      skipped.push({ rule, why: e instanceof Error ? e.message : String(e) });
      continue;
    }
    const declarations = declared(() => declarationsOf(rule, model, core, n), rule, skipped);
    if (declarations === undefined || declarations.length === 0) continue;
    // one owner for all of them: neighbours under one at-rule share its block, as a component's rules do
    pieces.push(...piecesOf(printed, { kind: "utility", layer: layerOf(rule, model), declarations, source: rule.source, owner: "utilities", ...(rule.condition.mode !== undefined && { utilityMode: JSON.stringify(rule.condition.mode) }) }));
  }
  for (const { rule, why } of skipped)
    ctx.report({ code: "css.not-yet", path: rule.source, problem: `the css adapter does not print the rule ${rule.source}: ${why}`, fix: "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this" });
  checkLayers(pieces.map((p) => ({ layer: p.layer, rule: { source: p.source } })), deepest);
  return { pieces, skipped, components: split ? strategies.flatMap((x) => (x.component === undefined ? [] : [x.component])) : [] };
}

/**
 * The body of each island's file, for the islands that change something (core said build.scope-empty of the others): its token side, then its rules (`scope.rules`) after the page's colours on its scope element (`globals.themeSurface`). `opts.pruned` is what the theme's own blocks leave out (`tokenBlock`): an island's file says it again where its changes reach.
 */
export function islandBlocks(model: ThemeModel, core: Core, prefix: string, rootSize: number, opts: NonNullable<Parameters<typeof scopeBlock>[4]> = {}): { name: string; deepest: number; file: ScopeFile }[] {
  return (model.scopes ?? []).flatMap((s) => {
    const island = s.model;
    if (island === undefined || island.scope === undefined || !printsIsland(s)) return [];
    const names: Names = { core, prefix, rootSize, ...(opts.readable === true && opts.min !== true && { readable: true }), ...(island.context.external !== undefined && { externalPrefix: island.context.external.prefix }) };
    const file = scopeBlock(island, core, prefix, rootSize, { ...opts, ...(model.context.tokens !== undefined && { tokens: model.context.tokens }) });
    const rules = printRulePieces(islandPieces(island, s, core, names), { deepest: s.deepest, min: opts.min === true, ...(opts.out !== undefined && { out: opts.out }) }).text;
    return [{ name: s.name, deepest: s.deepest, file: { ...file, text: [s.changed.length > 0 ? file.text : "", rules].filter((x) => x !== "").join(opts.min === true ? "" : "\n") } }];
  });
}

/** Whether an island prints a file: it changes a token or a rule. */
export const printsIsland = (s: ScopeInfo): boolean => s.changed.length > 0 || (s.rules ?? []).length > 0;

/** A selector's item inside the island whose attribute is `scope`: the element itself or what is under it, with no weight; before a pseudo-element, which ends a selector. */
const inScope = (item: string, scope: string): string => {
  const at = item.search(/::[\w-]+(\([^()]*\))?(:[\w-]+)*$/);
  const end = at < 0 ? item.length : at;
  return `${item.slice(0, end)}:where(${scope} *, ${scope})${item.slice(end)}`;
};
/** `globals.themeSurface` as an island's scope element has it: the page colours the root and the theme mode's attribute carry in the main sheet. In the globals' layer, so a part that is the scope element keeps its own. */
function islandSurface(island: ThemeModel, s: ScopeInfo): Rule | undefined {
  const theirs = s.themeSurface === true ? island.rules.find((r) => r.owner.path === "globals.themeSurface") : undefined;
  const own = s.rules?.find((r) => r.owner.path === "globals.themeSurface");
  // the theme's rule varies by the brand where a brand of the page changes the surface: an island has the theme's value of it
  const said = new Set(own?.declarations.map((d) => d.property));
  const plain = (theirs?.varying ?? []).map((v) => ({ ...v, modes: v.modes.filter((m) => m !== "brand"), cells: v.cells.filter((c) => c.mode["brand"] === undefined) })).filter((v) => !said.has(v.property));
  return theirs && {
    ...theirs,
    varying: plain.filter((v) => v.cells.length > 0),
    declarations: [...theirs.declarations.filter((d) => !said.has(d.property)), ...plain.flatMap((v) => (v.cells.length > 0 || v.base === undefined ? [] : [{ property: v.property, value: v.base, source: theirs.source }])), ...(own?.declarations ?? [])],
  };
}
/** An island's rules (ADR 0010 decision 8): each as the main sheet prints it, in its band's scope layer, instance parts after the parts. */
function islandPieces(island: ThemeModel, s: ScopeInfo, core: Core, n: Names): RulePiece[] {
  const { prefix } = n;
  const scope = `[${core.modeAttributeName("brand", { prefix })}="${core.kebab(s.name)}"]`;
  const rules = s.rules ?? [];
  const inside = (selectors: readonly PrintedSelector[]): PrintedSelector[] => selectors.map((x) => ({ ...x, selector: selectorItems(x.selector).map((i) => inScope(i, scope)).join(", ") }));
  const body = (rule: Rule) => ({ declarations: declarationsOf(rule, island, core, n), source: rule.source });
  const surface = islandSurface(island, s);
  return [
    ...(surface === undefined ? [] : [{ kind: "global" as const, layer: `refract.globals.scopes.d${s.depth}`, selectors: [scope], wrappers: [], ...body(surface), owner: surface.owner.path }]),
    ...rules.flatMap((rule) => {
      const printed = rule.owner.kind === "global" ? selector(rule, island, rootOf(core) === ":host" ? { ...core, root: "none" } as SheetCore : core, { prefix }) : undefined;
      return printed === undefined ? [] : piecesOf(inside(printed), { kind: "global", layer: `refract.globals.scopes.d${s.depth}`, ...body(rule), owner: rule.owner.path });
    }),
    ...printOrder(island, core, rules, prefix).flatMap((r) => {
      const part = rulePart(r.part, r.rule, prefix);
      return piecesOf(inside(r.selectors), { kind: "part", layer: `refract.${r.rule.band}.scopes.d${s.depth}`, ...body(r.rule), owner: part.component, part });
    }),
  ];
}

/** Stands for the styled element in a selector on its way to `&`; no theme text can hold it. */
const HERE = "\u0001";
/** `HERE` as the rule around. After another element (`.p:hover HERE`) the relation goes behind the rule, `&:where(.p:hover *)`: the same elements and the same specificity, and right for any selector (`.nav a`, a list). */
function onRule(item: string): string {
  const at = item.indexOf(HERE);
  const [before, after] = [item.slice(0, at), item.slice(at + 1).split(HERE).join("*")];
  return before === "" ? `&${after}` : `&:where(${before}*)${after}`;
}
/**
 * A part piece's selector list for a rule nested in another (the SCSS part mixins, styled-components' blocks): each item starts with `&`, the only one in it. `fixed` names the axes taken out of its condition;
 * `part` is the piece's own, or one of `sharedBy`. Undefined when the part has no selector under the piece's at-rules (a printer's bug).
 */
export function selectorOnRule(piece: RulePiece, part: RulePart, fixed: readonly string[], context: Context, prefix: string): string[] | undefined {
  const left = Object.entries(part.condition.axis ?? {}).filter(([a]) => !fixed.includes(a));
  const { axis: _, ...others } = part.condition;
  const condition = left.length === 0 ? others : { ...others, axis: Object.fromEntries(left) };
  const same = printPartOn(HERE, { ...part, condition }, context, prefix).filter((s) => s.wrappers.join("\0") === piece.wrappers.join("\0"));
  return same.length === 0 ? undefined : [...new Set(same.flatMap((s) => selectorItems(s.selector)).map(onRule))];
}
/** What a part's rule asks of its own component's axes, as [axis, value]: on the part itself, or on the component's root through `within` (a child part's rule for the root's `kind`). */
export function axesAsked(part: RulePart): (readonly [axis: string, value: string])[] {
  const { axis, within } = part.condition;
  const all = [...Object.entries(axis ?? {}), ...(within?.part === `${part.component}.root` ? Object.entries(within.axis ?? {}) : [])].map(([a, v]) => [a, String(v)] as const);
  return all.filter(([a, v], i) => all.findIndex(([b, w]) => a === b && v === w) === i);
}
/** The part with the `fixed` axes taken out of what it asks of its component's root. A relation that then asks nothing more goes too: the rule holds wherever the part stands. */
export function withoutRootAxes(part: RulePart, fixed: readonly string[]): RulePart {
  const { within, ...condition } = part.condition;
  if (within?.axis === undefined || within.part !== `${part.component}.root` || !Object.keys(within.axis).some((a) => fixed.includes(a))) return part;
  const { axis, ...others } = within;
  const left = Object.entries(axis).filter(([a]) => !fixed.includes(a));
  const rest = left.length === 0 ? others : { ...others, axis: Object.fromEntries(left) };
  return { ...part, condition: Object.keys(rest).some((k) => k !== "part" && k !== "depth") ? { ...condition, within: rest } : condition };
}
/** The pieces that style a part, each with that part's own fields: a derived fix can hold several parts, each with its own selectors. */
export const piecesOfPart = (pieces: readonly RulePiece[], component: string, part: string): { piece: RulePiece; part: RulePart }[] =>
  pieces.flatMap((piece) => (piece.sharedBy?.map((x) => x.part) ?? (piece.part === undefined ? [] : [piece.part])).filter((p) => p.component === component && p.part === part).map((p) => ({ piece, part: p })));
