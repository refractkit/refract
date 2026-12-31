// The styled-components adapter (0.2, ADR 0010 decision 3): the `styled` module, printed against the output interface and the shared printing code. So far `GlobalStyle`, a component for each part and structure, `<Scope>`, the islands, the fragments, the helpers, the token trees and the layer constant.
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { bool, obj, opt } from "@refractkit/core/options";
import { bannerComment, classMapOf, derivationsModule, tokenBlock } from "@refractkit/css-print";
import { contractOf } from "./contract.js";
import { styledFloor } from "./floor.js";
import { frame } from "./frame.js";
import { libraryPeers } from "./library.js";

export const styledComponentsAdapter = defineAdapter({
  name: "styled-components",
  api: 1,
  // any other key is `config.adapter-option`
  options: obj({ js: opt(bool()), forcedColors: opt(bool()), readable: opt(bool()) }),
  codes: {
    "styled-components.brand-selector": { level: "note" },
    "styled-components.breakpoint-prop": { level: "note" },
    "styled-components.fonts-base-doubled": { level: "warning" },
    "styled-components.library-element": { level: "warning" },
    "styled-components.no-form": { level: "warning" },
    "styled-components.unknown-value": { level: "note" },
  },
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", family: "css", strategies: ["composed"], rules: true, utilities: true, instanceParts: true, pseudoElements: true },
  // what the printed modules import, and will: the floor is the first 6.x that keeps a bare `&` inside `@media` and `@container` as the component's own class
  peers: { "styled-components": "^6.4.0", react: ">=18" },
  // a library whose component a part wraps
  themePeers: libraryPeers,
  print(model, core, ctx) {
    if (ctx.brand !== undefined) return [];
    const head = ctx.banner === undefined || ctx.banner === "" ? "" : `${bannerComment(ctx.banner)}\n`;
    const plain = tokenBlock(model, core, ctx.prefix, ctx.rootSize);
    const files: { path: string; contents: string; role?: "derivations" }[] = frame(model, core, ctx).map((f) => ({ path: f.path, contents: `${head}${f.contents}` }));
    // the theme's own reports and the derivations module are the family's: its first member writes them, the module byte for byte the css adapter's
    if (ctx.first !== false) {
      for (const { brand, selector, bytes } of plain.selectors)
        ctx.report({ code: "styled-components.brand-selector", path: `brands.${brand}.selector`, problem: `the brand ${brand} also prints as its own rule ${selector}, repeating its block: ${bytes} bytes in styled/components`, fix: "nothing to do: it is the cost of applying the brand with a class or an attribute of your own; remove the selector to apply the brand by data-<prefix>-brand only" });
      const twice = model.context.fontFaces.flatMap((f) => f.faces.flatMap((x) => x.src.map((s) => s.url))).find((u) => /\/([^/]+)\/\1\//.test(u.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "")));
      if (twice !== undefined) ctx.report({ code: "styled-components.fonts-base-doubled", path: "typography.fontFaces", problem: `${twice} repeats a folder: fontsBase is the deploy root, not the fonts folder (styled/fonts.css)`, fix: "drop the folder from fontsBase or from the src" });
      const module = derivationsModule(model, core, ctx, plain, model.context.tokens === undefined ? plain : tokenBlock(model, core, ctx.prefix, ctx.rootSize, { untrimmed: true }));
      if (module !== undefined) files.push({ path: "derivations.js", contents: `${head}${module.js}`, role: "derivations" }, { path: "derivations.d.ts", contents: `${head}${module.dts}` });
    }
    return files;
  },
  // the manifest's class side (ADR 0005 decision 1): each part's class string, the css adapter's, and the module of each island that prints one
  markup: (model, core, ctx) => ({ classes: classMapOf(model, core, ctx.prefix), scopes: Object.fromEntries((model.scopes ?? []).filter((x) => x.changed.length > 0).map((x) => [x.name, `./styled/scopes/${core.kebab(x.name)}`])) }),
  // the components an app imports, for a tool (ADR 0005 decision 2)
  contract: contractOf,
  floor: styledFloor,
  defaults: { js: true, forcedColors: false },
  exports: (model, _core, ctx) => {
    const ext = ctx.options["js"] === false ? "ts" : "js";
    // an exact entry wins over the pattern, so the fonts file resolves beside the modules
    return { "./styled": `styled/index.${ext}`, ...(model.context.fontFaces.length > 0 && { "./styled/fonts.css": "styled/fonts.css" }), "./styled/*": `styled/*.${ext}`, ...((model.scopes ?? []).some((x) => x.changed.length > 0) && { "./styled/scopes/*": `styled/scopes/*.${ext}` }) };
  },
});
export { styledComponentsAdapter as styledComponents };
export default styledComponentsAdapter;
