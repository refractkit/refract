// `styled/tokens`: the theme's tokens as two trees by the raw theme's path (ADR 0010 decisions 3 and 8), the same as SCSS's `$tokens` and `$tokens-static`. `vars` holds each token's `var(--…)`, `theme` its
// literal value at the default modes, with what each brand and island changes under `scopes`. No directive and no import, so it is usable in a server component. `styled/default-theme` types
// styled-components' `DefaultTheme` with `providerTheme`, only where an app imports it.
import type { Core, PrintContext, ThemeModel } from "@refractkit/core/adapter";
import { putPath, tokenValues } from "@refractkit/css-print";
import type { ValueTree } from "@refractkit/css-print";

/** A leaf: a string, or `undefined` where a scope's value is unknown. */
type Leaf = string | undefined;
type Tree = ValueTree<Leaf>;

const HEAD = "// The theme's tokens. No directive and no import.\n";
const VARS_DOC = "/** A variable per token, by the theme's own path: it follows modes, scopes and `retheme`. Use these first. A token that is also a group has its own value under `base`. */\n";
const THEME_DOC =
  "/** The literal values at the default modes, with no breakpoint applied: they follow no mode, breakpoint, scope or `retheme`. `scopes` holds what each brand and island changes. A colour made live from a seed (a ladder) is the build's value, fitted to sRGB, so the page's can differ slightly. A value the build can't know is left out. */\n";
const PROVIDER_DOC = "/** For styled-components' `ThemeProvider`: `theme`, with `vars` beside it. */\n";
const AUGMENT =
  "// Import this once to type `props.theme` as `providerTheme`: `import type {} from \"refract/styled/default-theme\"`.\n// A tsconfig whose `include` matches this folder (Next's default does) types it with no import. An app with two themes lists their folders in `exclude` and imports the one it wants.\n";

const keyOf = (k: string): string => (k === "__proto__" ? '["__proto__"]' : /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

/** A tree as an object literal (`type: false`) or as a `readonly` object type: the same shape, a leaf its literal string. */
function object(tree: Tree, type: boolean, min: boolean, depth = 0): string {
  if (tree.size === 0) return "{}";
  const pad = min ? "" : `\n${"  ".repeat(depth + 1)}`;
  const end = min ? "" : type ? `;\n${"  ".repeat(depth)}` : `,\n${"  ".repeat(depth)}`;
  const entries = [...tree].map(([k, v]) => {
    const value = v instanceof Map ? object(v, type, min, depth + 1) : v === undefined ? "undefined" : JSON.stringify(v);
    return `${pad}${type ? "readonly " : ""}${keyOf(k)}:${min ? "" : " "}${value}`;
  });
  return `{${entries.join(type ? ";" : ",")}${end}}`;
}

export function treesModule(model: ThemeModel, core: Core, ctx: PrintContext, ts: boolean): { module: string; dts: string; augment: { module: string; dts: string } } {
  const min = ctx.minify === true;
  const note = (text: string): string => (min ? "" : text);
  const { entries, added, parents, theme, scopes, unknown } = tokenValues(model, core, ctx.prefix, ctx.rootSize, (text) => text);

  const [first] = unknown;
  if (first !== undefined) {
    const named = unknown.slice(0, 3).map(({ entry, scope }) => (scope === undefined ? entry.path : `${entry.path} (in ${scope})`));
    const list = `${named.join(", ")}${unknown.length > 3 ? ` and ${unknown.length - 3} more` : ""}`;
    const it = unknown.length === 1 ? "it" : "them";
    ctx.report({
      code: "styled-components.unknown-value",
      path: first.entry.source,
      problem: `the build can't know the value of ${list}, so theme in styled/tokens leaves ${it} out, or has undefined under scopes (vars and the variables keep ${it})`,
      fix: "nothing to do unless code needs the value as text: then give the token a value of its own, not one the page decides (`currentColor`, a host's variable, a `calc()` over either)",
      sources: unknown.map(({ entry }) => ({ path: entry.source })),
    });
  }

  const vars: Tree = new Map();
  const values: Tree = new Map();
  for (const e of entries) {
    putPath<Leaf>(vars, e.path, `var(${core.variableName(e.path, { prefix: ctx.prefix })})`, parents);
    const value = added.has(e.path) ? undefined : theme.get(e.path);
    if (value !== undefined) putPath<Leaf>(values, e.path, value, parents);
  }
  values.set(
    "scopes",
    new Map(
      scopes.map(({ name, changes }) => {
        const tree: Tree = new Map();
        for (const { entry, value } of changes) putPath<Leaf>(tree, entry.path, value, parents);
        return [name, tree];
      }),
    ),
  );

  const gap = min ? "" : "\n";
  const constant = (doc: string, name: string, tree: Tree): string => `${gap}${note(doc)}export const ${name} = ${object(tree, false, min)}${ts ? " as const" : ""};\n`;
  const declared = (doc: string, name: string, tree: Tree): string => `${gap}${note(doc)}export declare const ${name}: ${object(tree, true, min)};\n`;
  const types = `${gap}export type Vars = typeof vars;\nexport type Theme = typeof theme;\n${note(PROVIDER_DOC)}export type ProviderTheme = Theme & { readonly vars: Vars };\n`;
  // a call and not a spread, which a bundler keeps even when nothing reads the result
  const provider = `/*#__PURE__*/ Object.assign({}, theme, { vars })`;
  const module = [
    note(HEAD),
    constant(VARS_DOC, "vars", vars),
    constant(THEME_DOC, "theme", values),
    ts ? types : "",
    `${gap}${note(PROVIDER_DOC)}export const providerTheme${ts ? ": ProviderTheme" : ""} = ${provider};\n`,
  ].join("");
  const dts = [declared(VARS_DOC, "vars", vars), declared(THEME_DOC, "theme", values), types, `${note(PROVIDER_DOC)}export declare const providerTheme: ProviderTheme;\n`].join("");

  const augmentation = 'import type { ProviderTheme } from "./tokens.js";\n\ndeclare module "styled-components" {\n  export interface DefaultTheme extends ProviderTheme {}\n}\n';
  return {
    module,
    dts,
    // at run time there is nothing to load: the module is there so that the import resolves
    augment: { module: ts ? `${note(AUGMENT)}${augmentation}` : `${note(AUGMENT)}export {};\n`, dts: `${note(AUGMENT)}${augmentation}` },
  };
}
