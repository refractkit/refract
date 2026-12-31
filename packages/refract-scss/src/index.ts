// The SCSS adapter (0.2): a Sass module with two entries (ADR 0010 decision 4). `scss/_theme.scss` emits the theme and is loaded once; `scss/_api.scss` emits nothing and is what other stylesheets load. Both start
// with the version guard. The members so far are the tokens (`tokens.ts`), the registry's maps (`maps.ts`), the functions (`functions.ts`) and the condition mixins (`media.ts`, `conditions.ts`); no rules of its own yet. Written against `@refractkit/core/adapter` and `/options` only.
import { className, defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { obj } from "@refractkit/core/options";
import { guard } from "./guard.js";
import { loudBanner, silentBanner } from "./banner.js";
import { tokensFile } from "./tokens.js";
import { mapsFile } from "./maps.js";
import { functionsFile } from "./functions.js";
import { errorsScss } from "./errors.js";
import { mediaScss } from "./media.js";
import { conditionsFile } from "./conditions.js";

export const scssAdapter = defineAdapter({
  name: "scss",
  api: 1,
  // no option of its own yet: any other key is `config.adapter-option`
  options: obj({}),
  codes: {
    "scss.no-form": { level: "warning" },
    "scss.unknown-value": { level: "note" },
  },
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", family: "css", rules: true, utilities: true, instanceParts: true, pseudoElements: true },
  print(model, core, ctx) {
    // a brand's call prints nothing: the module is the theme's
    if (ctx.brand !== undefined) return [];
    const silent = silentBanner(ctx.banner);
    const use = '@use "guard";\n';
    const tokens = tokensFile(model, core, ctx.prefix, ctx.rootSize);
    for (const { entry, why } of tokens.notPrinted)
      ctx.report({ code: "scss.no-form", path: entry.source, problem: `the scss adapter cannot print the ${entry.kind} token ${entry.path} (${why}), so it is left out of scss/_tokens.scss`, fix: "give it a value the adapter can write, or remove the token to silence this" });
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
    return [
      { path: "scss/_theme.scss", contents: `${loudBanner(ctx.banner)}${use}` },
      // nothing this file loads may reach the CSS, so its banner is a silent comment
      { path: "scss/_api.scss", contents: `${silent}${use}@forward "tokens";\n@forward "maps";\n@forward "functions";\n@forward "media";\n@forward "conditions";\n` },
      { path: "scss/_tokens.scss", contents: `${silent}${tokens.text}` },
      { path: "scss/_maps.scss", contents: `${silent}${mapsFile(model, core, ctx.prefix, ctx.rootSize, new Set(tokens.notPrinted.map((x) => x.entry.path)))}` },
      { path: "scss/_functions.scss", contents: `${silent}${functionsFile(model, core, tokens)}` },
      { path: "scss/_media.scss", contents: `${silent}${mediaScss}` },
      { path: "scss/_conditions.scss", contents: `${silent}${conditionsFile(model, core, ctx.prefix)}` },
      { path: "scss/_errors.scss", contents: `${silent}${errorsScss}` },
      { path: "scss/_guard.scss", contents: `${silent}${guard}` },
    ];
  },
  // the manifest's class side (ADR 0005 decision 1): each part's class string, the same as the CSS family's other members give
  markup: (model, core, ctx) => ({
    classes: Object.fromEntries(core.parts(model).map((p) => [p, className(p.slice(0, p.indexOf(".")), { prefix: ctx.prefix, part: p.slice(p.indexOf(".") + 1) })])),
  }),
  // the partials the entries load are not subpaths
  exports: () => ({ "./scss/theme": "scss/_theme.scss", "./scss/api": "scss/_api.scss" }),
});
export { scssAdapter as scss };
export default scssAdapter;
