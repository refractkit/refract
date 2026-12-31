// `GlobalStyle`'s CSS (ADR 0010 decision 3): everything of theme.css that isn't a component part's rule, from the shared printing code, in theme.css's order: the layer statement, the `refract.tokens`
// block with its toggles, mode blocks and keyframes, then the reset, the globals, the containers' anchors, the structures, the utilities and the instance parts' rules. The rules are printed here once, for
// `GlobalStyle` and the components both, and what can't be written is reported here.
import type { Core, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { emitFor, layerStatement, printRulePieces, rulePieces, tokenBlock } from "@refractkit/css-print";
import type { Emit, RulePiece } from "@refractkit/css-print";
import { safeSelector } from "./stylis.js";

const LEFT = "so it is left out of styled/components";
const FIX = "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this";

/** The printer's way of writing, with a brand's own selector made safe on the way. */
const emit = (min: boolean): Emit => {
  const out = emitFor(min);
  return { ...out, rule: (selectors, lines, depth, oneLine) => out.rule(typeof selectors === "string" ? safeSelector(selectors) : selectors.map(safeSelector), lines, depth, oneLine) };
};

export function printed(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number): { pieces: readonly RulePiece[]; global: string } {
  const min = ctx.minify === true;
  const block = tokenBlock(model, core, ctx.prefix, ctx.rootSize, { min, out: emit(min) });
  for (const { entry, why } of block.notYet)
    ctx.report({ code: "styled-components.no-form", path: entry.source, problem: `the styled-components adapter cannot print the ${entry.kind} token ${entry.path} (${why}), ${LEFT}`, fix: "give it a value the adapter can write, or remove the token to silence this" });
  // not split, so the pieces stand in theme.css's order, across components too: split only keeps derived forced-colours fixes apart, and this output has none
  const { pieces, skipped } = rulePieces(model, core, { ...ctx, report: () => {} }, { deepest });
  const said = new Set<Rule>();
  for (const { rule, why } of skipped) {
    if (said.has(rule)) continue;
    said.add(rule);
    ctx.report({ code: "styled-components.no-form", path: rule.source, problem: `the styled-components adapter cannot print the rule ${rule.source} (${why}), ${LEFT}`, fix: FIX });
  }
  // an instance part is a class on another component's root, so it is no component's rule: its own stays here
  const rules = printRulePieces(pieces.filter((p) => p.part === undefined || model.context.instances?.[`${p.part.component}.${p.part.part}`] !== undefined), { deepest, min, rewrite: { selector: safeSelector } }).text;
  const sep = min ? "" : "\n\n";
  return { pieces, global: `${layerStatement(deepest, min)}${sep}${block.text}${rules === "" ? "" : `${min ? "" : "\n"}${rules}`}` };
}
