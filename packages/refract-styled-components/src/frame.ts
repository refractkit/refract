// The frame of the `styled` module: `_layers` (the layer-order statement, theme.css's text), `index` (server safe, no directive) and `components` (`"use client"`), as JavaScript with declarations, or
// with `js: false` as the TypeScript sources.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { fontsFile, layerStatement } from "@refractkit/css-print";
import { componentsModule, partNames } from "./components.js";
import { fragmentsModule } from "./fragments.js";
import { printed } from "./global.js";

export interface Printed {
  path: string;
  contents: string;
}

const LAYERS_NOTE = "// The layer-order statement every component block and GlobalStyle starts with, the same text as theme.css's. No directive and no import.\n";
const INDEX_NOTE = "// The server-safe entry: no directive. The components come from the client module.\n";
const INDEX = 'export { LAYERS } from "./_layers.js";\nexport * from "./components.js";\nexport * from "./styles.js";\n';
const LAYERS_DOC = "/** The layer-order statement every component block and GlobalStyle starts with. */\n";

export function frame(model: ThemeModel, core: Core, ctx: PrintContext): Printed[] {
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
  const statement = layerStatement(deepest, min);
  const ts = ctx.options["js"] === false;
  const file = (name: string, contents: string): Printed => ({ path: `styled/${name}`, contents });
  const ext = ts ? "ts" : "js";
  const { pieces, global } = printed(model, core, ctx, deepest);
  const components = componentsModule(model, core, ctx, deepest, ts, pieces, global);
  const fragments = fragmentsModule(model, core, ctx, deepest, ts, pieces, partNames(model, core, ctx));
  // the font faces are a file of their own, as fonts.css is: inside a runtime style block they would be loaded again on every injection
  const fonts = fontsFile(model, min);
  const faces = fonts === undefined ? [] : [file("fonts.css", fonts)];
  const modules = [
    file(`_layers.${ext}`, `${note(LAYERS_NOTE)}${note(ts ? LAYERS_DOC : "")}export const LAYERS${ts ? ": string" : ""} = \`${statement}\`;\n`),
    file(`index.${ext}`, `${note(INDEX_NOTE)}${INDEX}`),
    file(`components.${ext}`, components.module),
    file(`styles.${ext}`, fragments.module),
    ...faces,
  ];
  if (ts) return modules;
  return [
    ...modules,
    file("_layers.d.ts", `${note(LAYERS_DOC)}export declare const LAYERS: string;\n`),
    file("index.d.ts", INDEX),
    file("components.d.ts", components.dts),
    file("styles.d.ts", fragments.dts),
  ];
}
