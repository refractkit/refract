// The styled-components adapter (0.2, ADR 0010 decision 3): the `styled` module, printed against the output interface and the shared printing code. So far a component for each part, and the layer constant.
import { defineAdapter, FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { bool, obj, opt } from "@refractkit/core/options";
import { bannerComment, classMapOf, derivationsModule, tokenBlock } from "@refractkit/css-print";
import { frame } from "./frame.js";

export const styledComponentsAdapter = defineAdapter({
  name: "styled-components",
  api: 1,
  // any other key is `config.adapter-option`
  options: obj({ js: opt(bool()) }),
  codes: { "styled-components.library-element": { level: "warning" }, "styled-components.no-form": { level: "warning" } },
  // `utilities` turns true when `GlobalStyle` prints them: until then core says they are left out
  capabilities: { kinds: [...FIRST_PARTY_KINDS], cascade: "layers", family: "css", strategies: ["composed"], rules: true, utilities: false, instanceParts: true, pseudoElements: true },
  // what the printed modules import, and will: the floor is the first 6.x that keeps a bare `&` inside `@media` and `@container` as the component's own class
  peers: { "styled-components": "^6.1.5", react: ">=18" },
  print(model, core, ctx) {
    if (ctx.brand !== undefined) return [];
    const head = ctx.banner === undefined || ctx.banner === "" ? "" : `${bannerComment(ctx.banner)}\n`;
    const files: { path: string; contents: string; role?: "derivations" }[] = frame(model, core, ctx).map((f) => ({ path: f.path, contents: `${head}${f.contents}` }));
    // the derivations module is the family's: its first member writes it, byte for byte the css adapter's
    if (ctx.first !== false) {
      const plain = tokenBlock(model, core, ctx.prefix, ctx.rootSize);
      const module = derivationsModule(model, core, ctx, plain, model.context.tokens === undefined ? plain : tokenBlock(model, core, ctx.prefix, ctx.rootSize, { untrimmed: true }));
      if (module !== undefined) files.push({ path: "derivations.js", contents: `${head}${module.js}`, role: "derivations" }, { path: "derivations.d.ts", contents: `${head}${module.dts}` });
    }
    return files;
  },
  // the manifest's class side (ADR 0005 decision 1): each part's class string, the css adapter's
  markup: (model, core, ctx) => ({ classes: classMapOf(model, core, ctx.prefix) }),
  defaults: { js: true },
  exports: (_model, _core, ctx) => {
    const ext = ctx.options["js"] === false ? "ts" : "js";
    return { "./styled": `styled/index.${ext}`, "./styled/*": `styled/*.${ext}` };
  },
});
export { styledComponentsAdapter as styledComponents };
export default styledComponentsAdapter;
