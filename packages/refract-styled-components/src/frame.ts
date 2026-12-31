// The frame of the `styled` module: `_layers` (the layer-order statement, theme.css's text), `index` (server safe, no directive), `helpers`, `tokens`, `default-theme`, `styles`, `scope`, `_part`, a module for each component (`"use client"`) and `structures` behind `components`, and a module for each island under `scopes/`, as JavaScript with declarations, or
// with `js: false` as the TypeScript sources.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { fontsFile, layerStatement } from "@refractkit/css-print";
import { componentModules, partNames } from "./components.js";
import { fragmentsModule } from "./fragments.js";
import { printed } from "./global.js";
import { helpersModule } from "./helpers.js";
import { reportNames } from "./names.js";
import { scopeModule } from "./scope.js";
import { islandModules } from "./scopes.js";
import { structureNames, structuresModule } from "./structures.js";
import { treesModule } from "./trees.js";

export interface Printed {
  path: string;
  contents: string;
}

const LAYERS_NOTE = "// The layer-order statement every component block and GlobalStyle starts with, the same text as theme.css's. No directive and no import.\n";
const INDEX_NOTE = "// The server-safe entry: no directive. The components come from the client modules.\n";
/** The index: the modules of `styled/`, and from the package's own modules `scope`, the portal helpers and each component's class helper (`theme` is not the main entry's). */
function indexOf(core: Core, ctx: PrintContext, parts: readonly string[]): string {
  // from this instance's `styled/` to the package's own folder
  const up = "../".repeat(1 + (ctx.subpath ?? "").split("/").filter((s) => s !== "").length);
  const helpers = [...new Set(parts.map((p) => p.slice(0, p.indexOf("."))))].map((c) => `export { default as ${core.camel(c)}Class } from "${up}components/${core.kebab(c)}.js";\n`);
  return ['export { LAYERS } from "./_layers.js";\n', 'export * from "./components.js";\n', 'export * from "./styles.js";\n', 'export * from "./helpers.js";\n', 'export * from "./tokens.js";\n', 'export * from "./scope.js";\n', `export { portalHost, portalProps, scope } from "${up}index.js";\n`, ...helpers].join("");
}
const LAYERS_DOC = "/** The layer-order statement every component block and GlobalStyle starts with. */\n";

export function frame(model: ThemeModel, core: Core, ctx: PrintContext): Printed[] {
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const deepest = (model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
  const statement = layerStatement(deepest, min);
  const ts = ctx.options["js"] === false;
  const file = (name: string, contents: string): Printed => ({ path: `styled/${name}`, contents });
  const ext = ts ? "ts" : "js";
  const { pieces, global, islands } = printed(model, core, ctx, deepest);
  const structures = structuresModule(model, core, ctx, ts);
  const components = componentModules(model, core, ctx, deepest, ts, pieces, global, structures);
  const scope = scopeModule(ctx, ts);
  const own = [...(structures === undefined ? [] : [{ name: "structures", ...structures }]), { name: "scope", ...scope }, ...islandModules(core, ctx, ts, islands)];
  const parts = partNames(model, core, ctx);
  const fragments = fragmentsModule(model, core, ctx, ts, pieces, parts);
  const trees = treesModule(model, core, ctx, ts);
  const helpers = helpersModule(model, core, ctx, ts);
  reportNames(core, ctx, parts, parts.filter((p) => model.context.instances?.[p] === undefined), structureNames(model, core));
  const index = indexOf(core, ctx, parts);
  // the font faces are a file of their own, as fonts.css is: inside a runtime style block they would be loaded again on every injection
  const fonts = fontsFile(model, min);
  const faces = fonts === undefined ? [] : [file("fonts.css", fonts)];
  const modules = [
    file(`_layers.${ext}`, `${note(LAYERS_NOTE)}${note(ts ? LAYERS_DOC : "")}export const LAYERS${ts ? ": string" : ""} = \`${statement}\`;\n`),
    file(`index.${ext}`, `${note(INDEX_NOTE)}${index}`),
    ...[...components, ...own].map((m) => file(`${m.name}.${ext}`, m.module)),
    file(`styles.${ext}`, fragments.module),
    file(`tokens.${ext}`, trees.module),
    file(`helpers.${ext}`, helpers.module),
    file(`default-theme.${ext}`, trees.augment.module),
    ...faces,
  ];
  if (ts) return modules;
  return [
    ...modules,
    file("_layers.d.ts", `${note(LAYERS_DOC)}export declare const LAYERS: string;\n`),
    file("index.d.ts", index),
    ...[...components, ...own].map((m) => file(`${m.name}.d.ts`, m.dts)),
    file("styles.d.ts", fragments.dts),
    file("tokens.d.ts", trees.dts),
    file("helpers.d.ts", helpers.dts),
    file("default-theme.d.ts", trees.augment.dts),
  ];
}
