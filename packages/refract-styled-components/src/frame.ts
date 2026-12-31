// The frame of the `styled` module: `_layers` (the layer-order statement, theme.css's text), `index` (server safe, no directive) and `components` (`"use client"`), as JavaScript with declarations, or
// with `js: false` as the TypeScript sources.
import type { ThemeModel } from "@refractkit/core/adapter";
import { layerStatement } from "@refractkit/css-print";

export interface Printed {
  path: string;
  contents: string;
}

/** The first version that keeps a bare `&` inside `@media` and `@container` as the component's own class; `peers` and the package's own peer range say the same. */
const NEEDS = "6.1.5";
const [MAJOR, MINOR, PATCH] = NEEDS.split(".").map(Number) as [number, number, number];

const LAYERS_NOTE = "// The layer-order statement every component block and GlobalStyle starts with, the same text as theme.css's. No directive and no import.\n";
const INDEX_NOTE = "// The server-safe entry: no directive. The components come from the client module.\n";
const INDEX = 'export { LAYERS } from "./_layers.js";\nexport * from "./components.js";\n';
const LAYERS_DOC = "/** The layer-order statement every component block and GlobalStyle starts with. */\n";

// styled-components 6.x has no `exports` map, so plain Node ESM hands over its CommonJS `module.exports` as the default: a namespace import with the default interop works there and in a bundler.
// The version is checked here, where the copy the module really imports is known: the build may not reach the app's `node_modules`.
const components = (ts: boolean, note: (text: string) => string): string => `"use client";
${note("// The components, one per part. A module of its own, because it alone carries the directive.\n")}import * as sc from "styled-components";

${ts ? `${note("// the two module systems type the namespace differently, so it is read through the shape both have at run time\n")}const ns = sc as unknown as { version?: string; default: { version?: string; default?: unknown } };
` : "const ns = sc;\n"}const version = ns.version ?? ns.default.version;
const [major = 0, minor = 0, patch = 0] = (version ?? "0").split(".").map((part) => parseInt(part, 10));
if (major < ${MAJOR} || (major === ${MAJOR} && (minor < ${MINOR} || (minor === ${MINOR} && patch < ${PATCH}))))
  throw new Error(\`refract: this module needs styled-components ${NEEDS} or later, and \${version ?? "one that doesn't say its version"} is installed: npm install styled-components@${MAJOR}\`);

const styled = ns.default.default ?? ns.default;
${note("// no component reads it yet; the line keeps a project with `noUnusedLocals` quiet\n")}void styled;

export {};
`;

export function frame(model: ThemeModel, ctx: { options: Readonly<Record<string, unknown>>; minify?: boolean }): Printed[] {
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const statement = layerStatement((model.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1), min);
  const ts = ctx.options["js"] === false;
  const file = (name: string, contents: string): Printed => ({ path: `styled/${name}`, contents });
  const ext = ts ? "ts" : "js";
  const modules = [
    file(`_layers.${ext}`, `${note(LAYERS_NOTE)}${note(ts ? LAYERS_DOC : "")}export const LAYERS${ts ? ": string" : ""} = \`${statement}\`;\n`),
    file(`index.${ext}`, `${note(INDEX_NOTE)}${INDEX}`),
    file(`components.${ext}`, components(ts, note)),
  ];
  if (ts) return modules;
  return [
    ...modules,
    file("_layers.d.ts", `${note(LAYERS_DOC)}export declare const LAYERS: string;\n`),
    file("index.d.ts", INDEX),
    file("components.d.ts", "export {};\n"),
  ];
}
