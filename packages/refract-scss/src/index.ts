// The SCSS adapter (0.2): a Sass module with two entries (ADR 0010 decision 4). `scss/_theme.scss` emits the theme and is loaded once; `scss/_api.scss` emits nothing and is what other stylesheets load. Both start
// with the version guard. No tokens, members or rules yet. Written against `@refractkit/core/adapter` and `/options` only.
import { className, defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { obj } from "@refractkit/core/options";
import { guard } from "./guard.js";
import { loudBanner, silentBanner } from "./banner.js";

export const scssAdapter = defineAdapter({
  name: "scss",
  api: 1,
  // no option of its own yet: any other key is `config.adapter-option`
  options: obj({}),
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", family: "css", rules: true, utilities: true, instanceParts: true, pseudoElements: true },
  print(_model, _core, ctx) {
    // a brand's call prints nothing: the module is the theme's
    if (ctx.brand !== undefined) return [];
    const silent = silentBanner(ctx.banner);
    const use = '@use "guard";\n';
    return [
      { path: "scss/_theme.scss", contents: `${loudBanner(ctx.banner)}${use}` },
      // nothing this file loads may reach the CSS, so its banner is a silent comment
      { path: "scss/_api.scss", contents: `${silent}${use}` },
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
