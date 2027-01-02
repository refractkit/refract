// The SCSS adapter (0.2): a Sass module with two entries (ADR 0010 decision 4). `scss/_theme.scss` emits the theme and is loaded once; `scss/_api.scss` emits nothing and is what other stylesheets load. Both start
// with the version guard. The theme is printed in partials (`partials.ts`); the members are the tokens (`tokens.ts`), the registry's maps (`maps.ts`), the functions (`functions.ts`) and the condition mixins (`media.ts`,
// `conditions.ts`), and a mixin per component part and `typography()` (`mixins.ts`). Written against the output interface and the shared printing code.
import { defineAdapter, FIRST_PARTY_KINDS, kebab } from "@refractkit/core/adapter";
import { bool, obj, oneOf, opt } from "@refractkit/core/options";
import { bannerComment, classStringsOf, derivationsModule, rootOf, sheetCore, tokenBlock, printsIsland } from "@refractkit/css-print";
import { partials, scssFloor } from "./partials.js";
import { guard } from "./guard.js";
import { loudBanner, silentBanner } from "./banner.js";
import { tokensFile } from "./tokens.js";
import { mapsFile } from "./maps.js";
import { functionsFile } from "./functions.js";
import { errorsScss } from "./errors.js";
import { mediaScss } from "./media.js";
import { clashes, mixinFiles, partScss } from "./mixins.js";
import { conditionsFile } from "./conditions.js";

/** What each entry is for, at its top: the two files a user opens. */
const THEME = '// The theme. Load it once, from the app\'s root stylesheet: @use "<this folder>/theme";\n// Other stylesheets load "<this folder>/api", which prints nothing.\n';
const API = '// The theme\'s variables, maps, functions and mixins, for any stylesheet that needs them: @use "<this folder>/api" as df;\n// It prints nothing, so it can be loaded everywhere: .a { color: df.$color-…; @include df.<component>; }\n';

export const scssAdapter = defineAdapter({
  name: "scss",
  api: 2,
  // the css adapter's; any other key is `config.adapter-option`
  options: obj({ files: opt(oneOf(["single", "components"])), values: opt(oneOf(["live", "baked"])), forcedColors: opt(bool()), readable: opt(bool()), derivations: opt(bool()) }),
  codes: {
    "scss.brand-selector": { level: "note" },
    "scss.fonts-base-doubled": { level: "warning" },
    "scss.no-form": { level: "warning" },
    "scss.no-derivations": { level: "note" },
    "scss.unknown-value": { level: "note" },
  },
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", family: "css", strategies: ["composed", "atomic"], rules: true, utilities: true, instanceParts: true, pseudoElements: true },
  print(model, given, ctx) {
    // a brand's call prints nothing: the module is the theme's
    if (ctx.brand !== undefined) return [];
    const core = sheetCore(given, ctx);
    const inPage = rootOf(core) === ":root";
    if (!inPage && ctx.first !== false && ctx.options["derivations"] !== false && Object.values(model.derivations?.tokens ?? {}).some((t) => t.dep.length > 0))
      ctx.report({ code: "scss.no-derivations", path: "", problem: `derivations.js is not written for ${ctx.name}: retheme() changes the page's root, and this theme's root is a shadow host`, fix: "write derivations: false to silence this" });
    const silent = silentBanner(ctx.banner);
    const use = '@use "guard";\n';
    const tokens = tokensFile(model, core, ctx.prefix, ctx.rootSize);
    for (const { entry, why } of tokens.notPrinted)
      ctx.report({ code: "scss.no-form", path: entry.source, problem: `the scss adapter cannot print the ${entry.kind} token ${entry.path} (${why}), so it is left out of ${entry.kind === "keyframes" ? "scss/_keyframes.scss" : "scss/_root.scss and scss/_tokens.scss"}`, fix: "give it a value the adapter can write, or remove the token to silence this" });
    const [first] = tokens.unknown;
    if (first !== undefined) {
      const list = tokens.unknown.map(({ entry, scope }) => (scope === undefined ? entry.path : `${entry.path} (in ${scope})`));
      ctx.report({
        code: "scss.unknown-value",
        path: first.entry.source,
        problem: `the build can't know the value of ${list.join(", ")}, so $tokens-static and $scopes-static leave ${list.length === 1 ? "it" : "them"} out ($tokens and the variables keep ${list.length === 1 ? "it" : "them"})`,
        fix: "nothing to do unless a stylesheet needs the value at build time: then give the token a value of its own, not one the page decides (`currentColor`, a host's variable, a `calc()` over either)",
        sources: tokens.unknown.map(({ entry }) => ({ path: entry.source })),
      });
    }
    // the class side's files are the first family member's to write: the css adapter's twin reports and its derivations module, byte for byte
    const derivations: { path: string; contents: string; role?: "derivations" }[] = [];
    if (ctx.first !== false) {
      const plain = tokenBlock(model, core, ctx.prefix, ctx.rootSize);
      for (const { brand, selector, bytes } of plain.selectors)
        ctx.report({ code: "scss.brand-selector", path: `brands.${brand}.selector`, problem: `the brand ${brand} also prints as its own rule ${selector}, repeating its block: ${bytes} bytes in scss/_root.scss`, fix: "nothing to do: it is the cost of applying the brand with a class or an attribute of your own; remove the selector to apply the brand by data-<prefix>-brand only" });
      const twice = model.context.fontFaces.flatMap((f) => f.faces.flatMap((x) => x.src.map((s) => s.url))).find((u) => /\/([^/]+)\/\1\//.test(u.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "")));
      if (twice !== undefined) ctx.report({ code: "scss.fonts-base-doubled", path: "typography.fontFaces", problem: `${twice} repeats a folder: fontsBase is the deploy root, not the fonts folder (scss/_fonts.scss)`, fix: "drop the folder from fontsBase or from the src" });
      const module = ctx.options["derivations"] === false || !inPage ? undefined : derivationsModule(model, core, ctx, plain, model.context.tokens === undefined ? plain : tokenBlock(model, core, ctx.prefix, ctx.rootSize, { untrimmed: true }));
      const comment = ctx.banner === undefined ? "" : bannerComment(ctx.banner);
      const head = comment === "" ? "" : `${comment}\n`;
      if (module !== undefined) derivations.push({ path: "derivations.js", contents: `${head}${module.js}`, role: "derivations" }, { path: "derivations.d.ts", contents: `${head}${module.dts}` });
    }
    const theme = partials(model, core, ctx);
    for (const { path, problem } of clashes(model, core)) ctx.report({ code: "name.clash", path, problem, fix: "rename one of them" });
    const mixins = mixinFiles(model, core, ctx.prefix, theme.pieces);
    // the comments and messages show the namespace this theme's prefix suggests, the one `refract init` writes
    const ns = /^[a-z_][\w-]*$/i.test(ctx.prefix) ? ctx.prefix : "theme";
    const named = (text: string): string => text.replace(/@include df\./g, `@include ${ns}.`);
    return [
      { path: "scss/_theme.scss", contents: `${loudBanner(ctx.banner)}${THEME}${use}${theme.entry}` },
      ...theme.files,
      ...derivations,
      // nothing this file loads may reach the CSS, so its banner is a silent comment
      { path: "scss/_api.scss", contents: `${silent}${named(API).replace("as df;", `as ${ns};`).replace("df.$", `${ns}.$$`)}${use}@forward "tokens";\n@forward "maps";\n@forward "functions";\n@forward "media";\n@forward "conditions";\n@forward "mixins";\n` },
      { path: "scss/_tokens.scss", contents: `${silent}${tokens.text}` },
      { path: "scss/_maps.scss", contents: `${silent}${mapsFile(model, core, ctx.prefix, ctx.rootSize, new Set(tokens.notPrinted.map((x) => x.entry.path)))}` },
      { path: "scss/_functions.scss", contents: `${silent}${functionsFile(model, core, tokens)}` },
      { path: "scss/_media.scss", contents: `${silent}${named(mediaScss)}` },
      { path: "scss/_conditions.scss", contents: `${silent}${named(conditionsFile(model, core, ctx.prefix))}` },
      { path: "scss/_mixins.scss", contents: `${silent}${mixins.index}` },
      ...mixins.files.map((f) => ({ ...f, contents: `${silent}${named(String(f.contents))}` })),
      { path: "scss/_part.scss", contents: `${silent}${named(partScss)}` },
      { path: "scss/_errors.scss", contents: `${silent}${errorsScss}` },
      { path: "scss/_guard.scss", contents: `${silent}${guard}` },
    ];
  },
  // the manifest's class side (ADR 0005 decision 1): each part's class string, the css adapter's, and the partial of each island that prints one
  markup: (model, core, ctx) => ({ classes: classStringsOf(model, core, ctx), scopes: Object.fromEntries((model.scopes ?? []).filter(printsIsland).map((x) => [x.name, `./scss/scopes/${kebab(x.name)}`])) }),
  floor: scssFloor,
  defaults: { files: "single", values: "live", forcedColors: false },
  // the partials the entries load are not subpaths; a component's partial is one, for a project that loads single components, and so are the font faces and the islands
  exports: (model, _core, ctx) => ({
    "./scss/theme": "scss/_theme.scss",
    "./scss/api": "scss/_api.scss",
    // the order of the layers alone, for a stylesheet of includes that a page loads before the theme
    "./scss/layers": "scss/_layers.scss",
    ...(model.context.fontFaces.length > 0 && { "./scss/fonts": "scss/_fonts.scss" }),
    ...((model.scopes ?? []).some(printsIsland) && { "./scss/scopes/*": "scss/scopes/_*.scss" }),
    ...(ctx.strategy !== "atomic" && (ctx.options["files"] === "components" || model.rules.some((r) => r.owner.kind === "part")) && { "./scss/components/*": "scss/components/_*.scss" }),
  }),
});
export { scssAdapter as scss };
export default scssAdapter;
