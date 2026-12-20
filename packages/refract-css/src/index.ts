// The CSS adapter (0.2, thin path: M1.T4.S2): `theme.css` with the layer statement and the `refract.tokens` root block at the defaults. Mode blocks, toggles, components and utilities arrive in later steps; a
// token it can't print yet is reported once. Written against the output interface only (`defineAdapter`, `core.values()`), no private hooks (ADR 0010 decision 10).
import { defineAdapter } from "@theme-registry/refract/adapter";
import { layerStatement } from "./layers.js";
import { derivationsModule } from "./derivations.js";
import { scopeBlock, tokenBlock } from "./tokens.js";

export { cssPropertyName } from "./css-names.js";
export { exprText } from "./expression.js";
export { layerNames, layerStatement } from "./layers.js";
export { derivationData, derivationsModule } from "./derivations.js";
export { scopeBlock, tokenBlock } from "./tokens.js";
export { checkLayers, layerOf, strategyResult } from "./strategy.js";
export { forcedColorsFixes } from "./forced-colors.js";
export type { Fix } from "./forced-colors.js";
export { selector } from "./selectors.js";
export type { PrintedSelector, SelectorOptions } from "./selectors.js";
export type { StrategyContext, StrategyResult, StrategyRule } from "./strategy.js";

/** The kinds this adapter prints. transition, gradient, animation and keyframes are not here: a theme with one fails the instance by the capability check, naming it, until the step that prints them (`skip` accepts the gap). */
const KINDS = ["color", "length", "number", "string", "shadow", "strokeStyle", "ratio", "fontFamily", "fontWeight", "lineHeight", "opacity", "time", "easing"];

export const css = defineAdapter({
  name: "css",
  capabilities: { kinds: KINDS, cascade: "layers" },
  print(model, core, ctx) {
    const unprinted = (list: ReturnType<typeof tokenBlock>["notYet"], file: string): void => {
      for (const { entry, why, noForm } of list)
        ctx.report({ code: noForm ? "css.no-form" : "css.not-yet", path: entry.source, level: "warning", problem: `the css adapter does not print ${entry.kind} tokens yet (${why}), so ${entry.path} is left out of ${file}`, fix: "it is printed in a later 0.2 release; remove the token to silence this" });
    };
    if (ctx.brand !== undefined) {
      const scope = model.scope;
      if (scope === undefined) {
        ctx.report({ code: "css.not-yet", path: `brands.${ctx.brand}`, level: "note", problem: `the css adapter prints no file for ${ctx.brand}: it is no island`, fix: "nothing to do" });
        return [];
      }
      // an island that changes nothing prints no file (core said so: build.scope-empty)
      if (scope.changed.length === 0) return [];
      // an island: its own file in `refract.scopes.dN`, the layer statement as long as the deepest island's depth (ADR 0010 decision 8, C38)
      const file = scopeBlock(model, core, ctx.prefix, ctx.rootSize);
      unprinted(file.notYet, `scopes/${ctx.brand}.css`);
      if (scope.themeSurface === true)
        ctx.report({ code: "css.not-yet", path: `brands.${ctx.brand}`, level: "note", problem: `globals.themeSurface applies on the scope element of ${ctx.brand}, and the css adapter prints the globals rules with a later step: ${ctx.brand}.css has no page colour yet`, fix: "nothing to do until then" });
      return [{ path: `scopes/${ctx.brand}.css`, contents: `${layerStatement(scope.deepest)}\n\n${file.text}` }];
    }
    const block = tokenBlock(model, core, ctx.prefix, ctx.rootSize);
    unprinted(block.notYet, "theme.css");
    // the brand selectors' bytes, one note per brand (the build's summary lists the tokens a brand changes; what the adapter prints beside them is reported here)
    for (const { brand, selector, bytes } of block.selectors)
      ctx.report({ code: "css.brand-selector", path: `brands.${brand}.selector`, level: "note", problem: `the brand ${brand} also prints as its own rule ${selector}, repeating its block: ${bytes} bytes in theme.css`, fix: "nothing to do: it is the cost of applying the brand with a class or an attribute of your own; remove the selector to apply the brand by data-<prefix>-brand only" });
    const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
    const derivations = ctx.options["derivations"] === false || ctx.first === false ? undefined : derivationsModule(model, core, ctx, block);
    return [
      { path: "theme.css", contents: `${layerStatement(deepest)}\n\n${block.text}` },
      ...(derivations === undefined ? [] : [{ path: "derivations.js", contents: derivations.js, role: "derivations" as const }, { path: "derivations.d.ts", contents: derivations.dts }]),
    ];
  },
});
export default css;
