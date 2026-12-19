// The CSS adapter (0.2, thin path: M1.T4.S2): `theme.css` with the layer statement and the `refract.tokens` root block at the defaults. Mode blocks, toggles, components and utilities arrive in later steps; a
// token it can't print yet is reported once. Written against the output interface only (`defineAdapter`, `core.values()`), no private hooks (ADR 0010 decision 10).
import { defineAdapter } from "@theme-registry/refract/adapter";
import { layerStatement } from "./layers.js";
import { tokenBlock } from "./tokens.js";

export { cssPropertyName } from "./css-names.js";
export { exprText } from "./expression.js";
export { layerNames, layerStatement } from "./layers.js";
export { tokenBlock } from "./tokens.js";

/** The kinds this adapter prints. transition, gradient, animation and keyframes are not here: a theme with one fails the instance by the capability check, naming it, until the step that prints them (`skip` accepts the gap). */
const KINDS = ["color", "length", "number", "string", "shadow", "strokeStyle", "ratio", "fontFamily", "fontWeight", "lineHeight", "opacity", "time", "easing"];

export const css = defineAdapter({
  name: "css",
  capabilities: { kinds: KINDS, cascade: "layers" },
  print(model, core, ctx) {
    if (ctx.brand !== undefined) {
      ctx.report({ code: "css.not-yet", path: `brands.${ctx.brand}`, level: "note", problem: `the css adapter prints a brand's scope with the scopes step, so ${ctx.brand} has no file yet`, fix: "nothing to do until then" });
      return [];
    }
    const block = tokenBlock(model, core, ctx.prefix, ctx.rootSize);
    for (const { entry, why, noForm } of block.notYet)
      ctx.report({ code: noForm ? "css.no-form" : "css.not-yet", path: entry.source, level: "warning", problem: `the css adapter does not print ${entry.kind} tokens yet (${why}), so ${entry.path} is left out of theme.css`, fix: "it is printed in a later 0.2 release; remove the token to silence this" });
    // the brand selectors' bytes, one note per brand (the build's summary lists the tokens a brand changes; what the adapter prints beside them is reported here)
    for (const { brand, selector, bytes } of block.selectors)
      ctx.report({ code: "css.brand-selector", path: `brands.${brand}.selector`, level: "note", problem: `the brand ${brand} also prints as its own rule ${selector}, repeating its block: ${bytes} bytes in theme.css`, fix: "nothing to do: it is the cost of applying the brand with a class or an attribute of your own; remove the selector to apply the brand by data-<prefix>-brand only" });
    return [{ path: "theme.css", contents: `${layerStatement()}\n\n${block.text}` }];
  },
});
export default css;
