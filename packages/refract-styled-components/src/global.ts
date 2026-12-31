// `GlobalStyle`'s CSS (ADR 0010 decision 3): everything of theme.css that isn't a component part's rule, from the shared printing code, in theme.css's order: the layer statement, the `refract.tokens`
// block with its toggles, mode blocks and keyframes, then the reset, the globals, the containers' anchors, the structures, the utilities and the instance parts' rules. The rules are printed here once, for
// `GlobalStyle` and the components both, and what can't be written is reported here.
import type { Core, PrintContext, Rule, ThemeModel } from "@refractkit/core/adapter";
import { declarationLine, emitFor, islandBlocks, layerStatement, printRulePieces, rulePieces, tokenBlock } from "@refractkit/css-print";
import type { Emit, RulePart, RulePiece } from "@refractkit/css-print";
import { cutByStylis, safeSelector } from "./stylis.js";

const LEFT = "so it is left out of styled/components";
const FIX = "it is printed when the state or value reaches what the adapter can write; remove the rule to silence this";

/** The printer's way of writing, with a brand's own selector made safe on the way, and without the lines `keep` refuses. */
const emit = (min: boolean, keep: (line: string) => boolean): Emit => {
  const out = emitFor(min);
  return { ...out, rule: (selectors, lines, depth, oneLine) => out.rule(typeof selectors === "string" ? safeSelector(selectors) : selectors.map(safeSelector), lines.filter(keep), depth, oneLine) };
};

/** An island that changes something: its name, and the CSS of `scopes/<name>.css`. */
export interface Island {
  name: string;
  css: string;
}

export function printed(model: ThemeModel, core: Core, ctx: PrintContext, deepest: number): { pieces: readonly RulePiece[]; global: string; islands: Island[] } {
  const min = ctx.minify === true;
  // the comment after an expression with the value it resolves to; styled-components drops it when it runs
  const readable = ctx.options["readable"] === true && !min;
  const cut = new Set<string>();
  /** Reports a declaration styled-components would cut, once, and says whether it stays. */
  const keep = (path: string, line: string): boolean => {
    if (!cutByStylis(line)) return true;
    if (!cut.has(`${path}\0${line}`))
      ctx.report({ code: "styled-components.no-form", path, problem: `styled-components reads the // in \`${line}\` as a comment, which would cut the styles after it, ${LEFT}`, fix: "put the value in quotes or in url(…), or remove it to silence this" });
    cut.add(`${path}\0${line}`);
    return false;
  };
  // an island may add a font family, so its tokens are named too
  const tokenAt = new Map([model, ...(model.scopes ?? []).flatMap((s) => s.model ?? [])].flatMap((m) => core.values(m)).map((e) => [core.variableName(e.path, { prefix: ctx.prefix }), e.path]));
  const block = tokenBlock(model, core, ctx.prefix, ctx.rootSize, { min, readable, out: emit(min, (line) => keep(tokenAt.get(line.slice(0, line.indexOf(":"))) ?? "animation.keyframes", line)) });
  for (const { entry, why } of block.notYet)
    ctx.report({ code: "styled-components.no-form", path: entry.source, problem: `the styled-components adapter cannot print the ${entry.kind} token ${entry.path} (${why}), ${LEFT}`, fix: "give it a value the adapter can write, or remove the token to silence this" });
  // not split, so the pieces stand in theme.css's order and a derived forced-colors fix is grouped as there, across components too
  const { pieces: written, skipped } = rulePieces(model, core, { ...ctx, report: () => {} }, { deepest, readable });
  const said = new Set<Rule>();
  for (const { rule, why } of skipped) {
    if (said.has(rule)) continue;
    said.add(rule);
    ctx.report({ code: "styled-components.no-form", path: rule.source, problem: `the styled-components adapter cannot print the rule ${rule.source} (${why}), ${LEFT}`, fix: FIX });
  }
  const pieces = written.map((p) => ({ ...p, declarations: p.declarations.filter((d) => keep(p.source, declarationLine(d))) })).filter((p) => p.declarations.length > 0);
  // an instance part is a class on another component's root, so it is no component's rule: its own stays here
  const instance = (p: RulePart): boolean => model.context.instances?.[`${p.component}.${p.part}`] !== undefined;
  // of a fix several parts share, only the instance parts' selectors: the other parts have theirs in their components
  const global = pieces.flatMap((p): RulePiece[] => {
    if (p.sharedBy === undefined) return p.part === undefined || instance(p.part) ? [p] : [];
    const selectors = [...new Set(p.sharedBy.filter((x) => instance(x.part)).flatMap((x) => x.selectors))];
    return selectors.length === 0 ? [] : [{ ...p, selectors }];
  });
  const rules = printRulePieces(global, { deepest, min, rewrite: { selector: safeSelector } }).text;
  const sep = min ? "" : "\n\n";
  const islands = islandBlocks(model, core, ctx.prefix, ctx.rootSize, { min, readable, pruned: block.pruned, out: emit(min, (line) => keep(tokenAt.get(line.slice(0, line.indexOf(":"))) ?? "globals.themeSurface", line)) }).map(({ name, deepest, file }) => {
    for (const { entry, why } of file.notYet)
      ctx.report({ code: "styled-components.no-form", path: entry.source, problem: `the styled-components adapter cannot print the ${entry.kind} token ${entry.path} (${why}), so it is left out of styled/scopes/${core.kebab(name)}`, fix: "give it a value the adapter can write, or remove the token to silence this" });
    return { name, css: `${layerStatement(deepest, min)}${sep}${file.text}` };
  });
  return { pieces, global: `${layerStatement(deepest, min)}${sep}${block.text}${rules === "" ? "" : `${min ? "" : "\n"}${rules}`}`, islands };
}
