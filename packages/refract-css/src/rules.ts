// The rules of theme.css (ADR 0010 decision 2, ADR 0007 decisions 1 and 6; M1.T6.S5): every rule the strategy result and the model's global rules give, written as `@layer <leaf> { … }` blocks in the layer
// statement's order. A rule's selector, wrappers and layer come from `selector` and `layerOf`; its declarations from `partDeclarations` (references as `var(--…)`, a varying declaration as its generated variable).
// Written against the output interface only. The utility classes print last, each layer's in the model's order. An island's file prints its token side and the page colour of its scope element (`themeSurface`), no part rules: they have no carrier yet (step 162 Open 2).
// A rule that cannot be written (a selector over a state the context lacks, a value with no CSS form) is reported and left out; the tokens and the other rules still print (Q949).
import { className } from "@refractkit/core/adapter";
import type { Core, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { layerNames } from "./layers.js";
import { partDeclarations } from "./parts.js";
import { containerRules } from "./selectors.js";
import { printStructuralRule, selector } from "./selectors.js";
import type { PrintedSelector } from "./selectors.js";
import { selectorItems } from "./specificity.js";
import { layerText, nameFormOf } from "./tokens.js";
import { checkLayers, layerOf, strategySplit } from "./strategy.js";
import { NoForm } from "./expression.js";
import type { Names } from "./expression.js";
import { emitFor } from "./emit.js";
import type { Emit } from "./emit.js";

type Print = Pick<PrintContext, "prefix" | "rootSize" | "options" | "report"> & Partial<Pick<PrintContext, "root">>;

/** One rule ready to write: its layer, its selectors with their at-rules, and its declaration lines. */
interface Piece {
  layer: string;
  selectors: readonly PrintedSelector[];
  lines: readonly string[];
  source: string;
  /** The component a part rule belongs to (every part rule has one): rules merge into one at-rule block only within a component. */
  owner?: string;
  /** A utility class: its neighbours share the hover media block too. */
  utility?: true;
  /** The condition of a utility class under a mode: its neighbours of the same condition print their attribute copies together, then their media copies. */
  mode?: string;
  /** The component whose file holds it under `files: "components"`; absent: `theme.css`. */
  component?: string;
}

/** One rule of a group: its selector items, whether they print on one line, its lines. */
interface GroupRule {
  items: readonly string[];
  oneLine: boolean;
  lines: readonly string[];
}

/** The blocks of rules that share their wrappers: the wrappers nested outermost first, then each rule's selector list (one item to a line unless it is `oneLine`) and lines. */
function blocksOf(wrappers: readonly string[], rules: readonly GroupRule[], depth: number, out: Emit): string[] {
  const [wrapper, ...rest] = wrappers;
  return wrapper !== undefined ? [out.at(wrapper, blocksOf(rest, rules, depth + 1, out), depth)] : rules.map((r) => out.rule(r.items, r.lines, depth, r.oneLine));
}

/** A rule's groups: the selectors that share their at-rules (and their one-line form) are one list; a different wrapper is a group of its own (the hover half). */
type Group = GroupRule & { wrappers: readonly string[]; owner?: string; utility?: true };

function pieceGroups(p: Piece): Group[] {
  const groups = new Map<string, Group>();
  for (const s of p.selectors) {
    const key = `${s.oneLine === true ? "1" : "0"}${s.wrappers.join("\0")}`;
    const g = groups.get(key) ?? { wrappers: s.wrappers, items: [], oneLine: s.oneLine === true, lines: p.lines, ...(p.owner !== undefined && { owner: p.owner }), ...(p.utility && { utility: true as const }) };
    for (const i of selectorItems(s.selector)) if (!g.items.includes(i)) (g.items as string[]).push(i);
    groups.set(key, g);
  }
  return [...groups.values()];
}

/**
 * The groups of a layer in print order: the pieces' own, except that neighbouring utility classes of one mode condition print every attribute copy and then every media copy, so the media
 * copies share one block. No winner changes: the copies of two such classes differ only in the class, so wherever the earlier one's media copy matches, the later one's does too and still comes after it.
 */
function orderedGroups(list: readonly Piece[]): Group[] {
  const out: Group[] = [];
  for (let i = 0; i < list.length; ) {
    const mode = list[i]!.mode;
    let j = i + 1;
    while (mode !== undefined && list[j]?.mode === mode) j++;
    const run = list.slice(i, j).flatMap(pieceGroups);
    const first = [...new Set(run.map((g) => g.wrappers.join("\0")))];
    if (mode !== undefined) run.sort((a, b) => first.indexOf(a.wrappers.join("\0")) - first.indexOf(b.wrappers.join("\0")));
    for (const g of run) out.push(g);
    i = j;
  }
  return out;
}

/** The text of a layer's pieces. Consecutive rules of one component that sit under the same wrapper chain print in one block of it (the hand-traced goldens' `reduced-motion`, an axis's width rules; two components' rules never share a block, the strategy's order across parts is 's); under `@media (hover: hover)` each part rule keeps its own block (as every hand-traced golden has it), utility classes share it. */
function layerBlocks(list: readonly Piece[], depth: number, out: Emit): string[] {
  const runs: { wrappers: readonly string[]; owner: string | undefined; rules: GroupRule[] }[] = [];
  for (const g of orderedGroups(list)) {
    const last = runs[runs.length - 1];
    if (last !== undefined && g.owner !== undefined && last.owner === g.owner && g.wrappers.length > 0 && (g.utility === true || !g.wrappers.includes("@media (hover: hover)")) && last.wrappers.join("\0") === g.wrappers.join("\0")) last.rules.push(g);
    else runs.push({ wrappers: g.wrappers, owner: g.owner, rules: [g] });
  }
  return runs.flatMap((r) => blocksOf(r.wrappers, r.rules, depth, out));
}

/** A rule's declaration lines; a value with no CSS form leaves the rule out, reported by the caller (a bug of the printer is thrown, not reported). */
function lineText(make: () => string[], rule: Rule, skipped: { rule: Rule; why: string }[]): string[] | undefined {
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
  const prefix = ctx.prefix;
  const out: Emit = emitFor(min);
  const n: Names = { core, prefix, rootSize: ctx.rootSize, nameForm: nameFormOf(core.values(model)), ...(readable && !min && { readable: true }), ...(model.context.external !== undefined && { externalPrefix: model.context.external.prefix }) };
  const skipped: RuleSections["skipped"] = [];
  const pieces: Piece[] = [];

  // the components' part rules, in the strategy's print order (forced-colors fixes behind the option)
  const partComponent = (part: string): string => part.slice(0, part.indexOf("."));
  // split: each component's rules come from the strategy over its own rules alone (composed once, partitioned by owner), so what is derived (a forced-colors fix, grouped by one body) never joins two components' selectors (step 159 E12)
  const strategies = strategySplit(model, core, ctx, "composed", split, model.context.containers.flatMap((c) => (c.establishedBy ?? []).map((e) => e.component)));
  const established = new Map<string, string>(); // part class -> its container declaration, written on the part's first base rule
  const anchors: Piece[] = [];
  // every free anchor class (`.cq-<name>`) stays in theme.css (Q953, ADR 0007 d1: a component file holds only its own part rules); only a part's own `container:` declaration travels with the part. theme.css loads before
  // the component files: the anchor and the establishing part tie in refract.base.parts, and the part, later, wins (a follow-up for the manifest and the docs, L3)
  // Structural rules print in the pass below (before the part rules, Q1347), in a pass with `component === undefined`, so they stay in theme.css (L7).
  // declared containers' anchors first, then those a component's `container: true` named after itself, in component order (the extras golden's P15)
  const named = (c: { name: string; establishedBy?: readonly { component: string }[] }): boolean => (c.establishedBy ?? []).length > 0 && (c.establishedBy ?? []).every((e) => e.component === c.name);
  for (const c of [...model.context.containers].sort((a, b) => Number(named(a)) - Number(named(b)))) {
    for (const r of containerRules(c, prefix)) {
      const decl = `${r.declaration};`;
      const own = (c.establishedBy ?? []).find((e) => `.${className(e.component, { prefix, part: e.part })}` === r.selector);
      if (own !== undefined) established.set(`${own.component}.${own.part}`, decl);
      else anchors.push({ layer: "refract.base.parts", selectors: [{ selector: r.selector, wrappers: [] }], lines: [decl], source: `containers.${c.name}` });
    }
  }
  pieces.push(...anchors);
  // the layout structures (ADR 0002 decision 13): the model's owners in order (row, col, grids, stacks, container), always theme.css, pushed before the part rules so a component part wins a tie with a structure in both file layouts (Q1347);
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
    const lines = lineText(() => partDeclarations(rule, model, core, n), rule, skipped);
    if (lines === undefined || lines.length === 0) continue;
    pieces.push({ layer: layerOf(rule, model), selectors: printed, lines, source: rule.source, owner: rule.owner.path });
  }

  for (const { result } of strategies) skipped.push(...result.skipped);
  for (const r of strategies.flatMap((x) => x.result.rules)) {
    const mine = established.get(r.part);
    const base = mine !== undefined && r.layer === "refract.base.parts" && Object.keys(r.rule.condition).length === 0;
    const lines = lineText(() => partDeclarations(r.rule, model, core, n), r.rule, skipped);
    if (lines === undefined || (lines.length === 0 && !base)) continue;
    if (base) established.delete(r.part);
    pieces.push({ layer: r.layer, selectors: r.selectors, lines: base ? [mine, ...lines] : lines, source: r.rule.source, owner: partComponent(r.part), ...(split && { component: partComponent(r.part) }) });
  }
  // a part that establishes a container and has no base rule: its own rule, so the container still exists
  for (const [part, decl] of established) pieces.push({ layer: "refract.base.parts", selectors: [{ selector: `.${className(part.slice(0, part.indexOf(".")), { prefix, part: part.slice(part.indexOf(".") + 1) })}`, wrappers: [] }], lines: [decl], source: `containers.${part}`, ...(split && { component: partComponent(part) }) });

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
    const lines = lineText(() => partDeclarations(rule, model, core, n), rule, skipped);
    if (lines === undefined || lines.length === 0) continue;
    pieces.push({ layer: layerOf(rule, model), selectors: printed, lines, source: rule.source });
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
    const lines = lineText(() => partDeclarations(rule, model, core, n), rule, skipped);
    if (lines === undefined || lines.length === 0) continue;
    // one owner for all of them: neighbours under one at-rule share its block, as a component's rules do
    pieces.push({ layer: layerOf(rule, model), selectors: printed, lines, source: rule.source, owner: "utilities", utility: true, ...(rule.condition.mode !== undefined && { mode: JSON.stringify(rule.condition.mode) }) });
  }
  for (const { rule, why } of skipped)
    ctx.report({ code: "css.not-yet", path: rule.source, problem: `the css adapter does not print the rule ${rule.source}: ${why}`, fix: "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this" });
  checkLayers(pieces.map((p) => ({ layer: p.layer, rule: { source: p.source } })), deepest);

  const names = layerNames(deepest);
  const sections = (list: Piece[]): { layer: string; blocks: string[] }[] =>
    names.flatMap((layer) => {
      const mine = list.filter((p) => p.layer === layer);
      return mine.length === 0 ? [] : [{ layer, blocks: layerBlocks(mine, 1, out) }];
    });
  const textOf = (ls: { layer: string; blocks: string[] }[]): string => ls.map((l) => layerText(out, l.layer, l.blocks)).join(out.min ? "" : "\n");
  const layers = sections(pieces.filter((p) => p.component === undefined));
  const components = new Map<string, string>();
  for (const c of split ? strategies.flatMap((x) => (x.component === undefined ? [] : [x.component])) : []) components.set(c, textOf(sections(pieces.filter((p) => p.component === c))));
  return { layers, skipped, text: textOf(layers), components };
}
