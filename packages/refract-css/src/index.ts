// The CSS adapter (0.2): `theme.css` (the layer statement, the `refract.tokens` block with every token, mode block, toggle and `@keyframes`, then the `@layer` blocks of the reset, the globals, the component
// rules and the utility classes) and, for each island, `scopes/<brand>.css`; the instance options `minify` and `banner` (R-IN-8). A token or a rule it can't print is reported once and left out. Written against the output interface only
// (`defineAdapter`, `core.values()`), no private hooks (ADR 0010 decision 10).
import { defineAdapter, FIRST_PARTY_KINDS, kebab } from "@refractkit/core/adapter";
import type { Core, File, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { layerStatement, printsIsland } from "@refractkit/css-print";
import { derivationsModule } from "@refractkit/css-print";
import { islandBlocks, tokenBlock } from "@refractkit/css-print";
import { ruleBlocks } from "@refractkit/css-print";
import { classMapOf, strategyResult } from "@refractkit/css-print";
import { bannerComment } from "@refractkit/css-print";
import { cssDataFile } from "./css-data.js";
import { floorOf } from "@refractkit/css-print";
import { fontsFile, rootOf, sheetCore } from "@refractkit/css-print";

export { fontsFile } from "@refractkit/css-print";

export { cssPropertyName } from "@refractkit/css-print";
export { exprText } from "@refractkit/css-print";
export { EXPRESSION } from "@refractkit/css-print";
export { layerNames, layerStatement } from "@refractkit/css-print";
export { derivationData, derivationsModule } from "@refractkit/css-print";
export { scopeBlock, tokenBlock } from "@refractkit/css-print";
export { checkLayers, classMapOf, layerOf, strategyResult } from "@refractkit/css-print";
export type { Feature as FloorFeature } from "@refractkit/css-print";
export { BASE as FLOOR_BASE, FEATURES as FLOOR_FEATURES, floorOf } from "@refractkit/css-print";
export { PREFIXED } from "@refractkit/css-print";
export { forcedColorsFixes } from "@refractkit/css-print";
export type { Fix } from "@refractkit/css-print";
export { selector } from "@refractkit/css-print";
export type { PrintedSelector, SelectorOptions } from "@refractkit/css-print";
export type { StrategyContext, StrategyResult, StrategyRule } from "@refractkit/css-print";

/** The kinds this adapter prints: every first-party kind has a CSS form: a transition, an animation and a gradient print as their shorthand, a keyframes token as an `@keyframes` block (a kind with no form would fail the instance by the capability check, naming it; `skip` accepts the gap). */
/** Every first-party token kind has a CSS form (a token of a kind core adds is printed, not refused). */
const KINDS = [...FIRST_PARTY_KINDS];

/** The instance's `banner` (a comment at the top of every file it prints). `minify` is the printer's own way of writing (`emit.ts`), so it is not applied here. */
function finish(files: readonly File[], ctx: PrintContext): readonly File[] {
  const banner = ctx.banner === undefined ? "" : bannerComment(ctx.banner);
  if (banner === "") return files;
  // css-data.json is JSON: it has no comment
  return files.map((f) => (typeof f.contents !== "string" || f.path.endsWith(".json") ? f : { ...f, contents: `${banner}\n${f.contents}` }));
}

/** What a sheet in a shadow root can't do that the page's does. */
function reportShadow(model: ThemeModel, core: Core, ctx: PrintContext): void {
  if (ctx.brand !== undefined || rootOf(core) === ":root") return;
  const classes = rootOf(core) === "none" ? model.rules.filter((r) => r.owner.kind === "utility" && r.condition.mode !== undefined) : [];
  if (classes.length > 0)
    ctx.report({ code: "css.shadow-outside", path: "utilities", problem: `${classes.length} utility ${classes.length === 1 ? "class follows" : "classes follow"} a mode by its attribute (${classes[0]!.owner.selector}): in the sheet of ${ctx.name}, for shadow roots, ${classes.length === 1 ? "it sees" : "they see"} the attribute inside the shadow root only, not the page's`, fix: "give the part or the token a value for the mode, which reaches into a shadow root, or set the attribute inside it" });
  const islands = rootOf(core) === "none" ? (model.scopes ?? []).filter(printsIsland).map((s) => s.name) : [];
  if (islands.length > 0)
    ctx.report({ code: "css.shadow-outside", path: `brands.${islands[0]}`, problem: `around a shadow root, ${islands.length === 1 ? `the island ${islands[0]} reaches` : `the islands ${islands.join(", ")} reach`} into the sheet of ${ctx.name} with variables only: changed rules, and values under a mode set inside, do not`, fix: `put the island's attribute on an element inside the shadow root, and load this instance's scopes/${kebab(islands[0]!)}.css there` });
  if (ctx.first !== false && ctx.options["derivations"] !== false && Object.values(model.derivations?.tokens ?? {}).some((t) => t.dep.length > 0))
    ctx.report({ code: "css.no-derivations", path: "", problem: `derivations.js is not written for ${ctx.name}: retheme() changes the page's root, and this sheet is for a shadow root`, fix: "write derivations: false to silence this" });
}

function printFiles(model: ThemeModel, given: Core, ctx: PrintContext): readonly File[] {
  const core = sheetCore(given, ctx);
  reportShadow(model, core, ctx);
  const min = ctx.minify === true;
  const sep = min ? "" : "\n\n";
  // `readable` (ADR 0010 "Readable print"): a comment after each expression with its resolved value; a minified sheet has no comments, so `minify` wins
  const readableOn = ctx.options["readable"] === true && !min;
  {
    const unprinted = (list: ReturnType<typeof tokenBlock>["notYet"], file: string): void => {
      for (const { entry, why, noForm } of list)
        ctx.report({ code: noForm ? "css.no-form" : "css.not-yet", path: entry.source, problem: `the css adapter cannot print the ${entry.kind} token ${entry.path} (${why}), so it is left out of ${file}`, fix: "give it a value the adapter can write, or remove the token to silence this" });
    };
    // an island's file is printed by the theme's call (which knows what the theme's blocks leave out: `islandFiles`); an island that changes nothing prints no file (core said so: build.scope-empty)
    if (ctx.brand !== undefined) return [];
    // the derivations module reads the pretty block (its sizes are the sheet as written); the minified sheet is the same structure written without whitespace
    const plain = tokenBlock(model, core, ctx.prefix, ctx.rootSize);
    const block = min ? tokenBlock(model, core, ctx.prefix, ctx.rootSize, { min: true }) : readableOn ? tokenBlock(model, core, ctx.prefix, ctx.rootSize, { readable: true }) : plain;
    const block0 = plain;
    // each island's file in `refract.scopes.dN`, the layer statement as long as the deepest island's depth (ADR 0010 decision 8, C38); it says again what the theme's blocks leave out and its changes reach (`plain.pruned`, ADR 0003 decision 4: goal 6)
    const islandFiles = islandBlocks(model, core, ctx.prefix, ctx.rootSize, { min, readable: readableOn, pruned: plain.pruned }).map(({ name, deepest, file }) => {
      unprinted(file.notYet, `scopes/${kebab(name)}.css`);
      return { path: `scopes/${kebab(name)}.css`, contents: `${layerStatement(deepest, min)}${sep}${file.text}` };
    });
    unprinted(block.notYet, "theme.css");
    // the brand selectors' bytes, one note per brand (the build's summary lists the tokens a brand changes; what the adapter prints beside them is reported here)
    // second in the family it leaves the theme's reports to the first
    if (ctx.first !== false) for (const { brand, selector, bytes } of block0.selectors)
      ctx.report({ code: "css.brand-selector", path: `brands.${brand}.selector`, problem: `the brand ${brand} also prints as its own rule ${selector}, repeating its block: ${bytes} bytes in theme.css`, fix: "nothing to do: it is the cost of applying the brand with a class or an attribute of your own; remove the selector to apply the brand by data-<prefix>-brand only" });
    const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
    const split = ctx.options["files"] === "components";
    const rules = ruleBlocks(model, core, ctx, deepest, min, split, readableOn);
    const derivations = ctx.options["derivations"] === false || ctx.first === false || rootOf(core) !== ":root" ? undefined : derivationsModule(model, core, ctx, plain, model.context.tokens === undefined ? plain : tokenBlock(model, core, ctx.prefix, ctx.rootSize, { untrimmed: true }));
    const fonts = fontsFile(model, min);
    // a root-absolute src after a base that ends in the same folder (`/fonts` + `/fonts/x.woff2`) prints the folder twice: one warning (the fontsBase is the deploy root, not the fonts folder)
    const twice = model.context.fontFaces.flatMap((f) => f.faces.flatMap((x) => x.src.map((s) => s.url))).find((u) => /\/([^/]+)\/\1\//.test(u.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "")));
    if (twice !== undefined && ctx.first !== false) ctx.report({ code: "css.fonts-base-doubled", path: "typography.fontFaces", problem: `${twice} repeats a folder: fontsBase is the deploy root, not the fonts folder`, fix: "drop the folder from fontsBase or from the src" });
    const head = layerStatement(deepest, min) + sep;
    // theme.css loads before the component files (the anchor classes in it and the parts' own rules tie in refract.base.parts; the part wins when it comes later). A component with no printable rule still gets
    // its file, the statement alone, so an import of it never fails (Q955); the file name is the printed kebab name, so core's name.clash covers case and dash clashes (Q954).
    const perComponent = [...rules.components].map(([name, text]) => ({ path: `components/${kebab(name)}.css`, contents: `${head}${text}` }));
    return [
      ...islandFiles,
      { path: "theme.css", contents: `${layerStatement(deepest, min)}${sep}${block.text}${rules.text === "" ? "" : `${min ? "" : "\n"}${rules.text}`}` },
      // the faces, once, in their own document-level file (ADR 0002 decision 9): a theme with none writes none
      ...(fonts === undefined ? [] : [{ path: "fonts.css", contents: fonts }]),
      ...perComponent,
      // the editor's CSS custom data, beside the main sheet: the variables the instance printed (the trimmed ones are not in `block`), listed once whatever the files option
      { path: "css-data.json", contents: cssDataFile(model, core, ctx.prefix, ctx.rootSize, block, min) },
      ...(derivations === undefined ? [] : [{ path: "derivations.js", contents: derivations.js, role: "derivations" as const }, { path: "derivations.d.ts", contents: derivations.dts }]),
    ];
  }
}

export const css = defineAdapter({
  name: "css",
  api: 2,
  // every code this adapter reports, with the level its reports take
  codes: {
    "css.brand-selector": { level: "note", doc: "#css.brand-selector" },
    "css.fonts-base-doubled": { level: "warning", doc: "#css.fonts-base-doubled" },
    "css.no-derivations": { level: "note", doc: "#css.no-derivations" },
    "css.no-form": { level: "warning", doc: "#css.no-form" },
    "css.not-yet": { level: "warning", doc: "#css.not-yet" },
    "css.shadow-outside": { level: "warning", doc: "#css.shadow-outside" },
  },
  capabilities: { kinds: KINDS, cascade: "layers", strategies: ["composed", "atomic"], utilities: true, family: "css" },
  print: (model, core, ctx) => finish(printFiles(model, core, ctx), ctx),
  // the manifest's class side (ADR 0005 decision 1): each part's class string, and the file of each island that prints one (`print` prints none for an island that changes nothing)
  markup: (model, core, ctx) => ({ classes: ctx.strategy === "atomic" ? strategyResult(model, core, ctx, "atomic").classMap : classMapOf(model, core, ctx.prefix), scopes: Object.fromEntries((model.scopes ?? []).filter(printsIsland).map((x) => [x.name, `./scopes/${kebab(x.name)}.css`])) }),
  // the manifest's `outputs.<instance>` (ADR 0005 decision 2): the main sheet, then the islands' files and the component files when they print; `./fonts.css` follows the main sheet when the theme has font faces
  // the build summary's floor (ADR 0010 decision 1): what the printed sheets need, from one table
  floor: floorOf,
  defaults: { files: "single", values: "live", forcedColors: false },
  exports: (model, _core, ctx) => ({
    "./theme.css": "theme.css",
    ...(model.context.fontFaces.length > 0 && { "./fonts.css": "fonts.css" }),
    ...((model.scopes ?? []).some(printsIsland) && { "./scopes/*.css": "scopes/*.css" }),
    ...(ctx.options["files"] === "components" && { "./components/*.css": "components/*.css" }),
  }),
});
export default css;
