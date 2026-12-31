// The call-site pattern table (step 222, Q1232; 223b adds the scan that reads app code with it): a 0.1 runtime API an app calls, the text that finds it, and what replaces it in 0.2. A row is data, so the scan and the
// report read the same words. The 0.2 names are the examples' (`brands/08-brands-at-runtime.ts`): `retheme.apply(document, seeds)` puts a partial theme's seeds on the page, `retheme(seeds, { selector })` gives the
// scope of a section as `{ css, vars }`, and a brand known at build time is a child theme (`extends`), not a runtime call. `retheme` takes seeds (a literal token, a pair, a generator parameter): a token that reads another
// (`colors.accent: ref("colors.brand.700")`) is no seed and it rejects it.
import { apiUse, sassNames, themeUse } from "./sass.js";
import type { SassNames } from "./sass.js";

// A theme expression the scan accepts as a receiver: `theme`, `<name>Theme`, `$theme` and `useTheme()`, after any chain (`this.props.`, `app.`), and any access to a member of it: `.x`, `?.x`, `!.x`, `["x"]`.
const ID = String.raw`[A-Za-z_$][\w$]*`;
export const RECV = String.raw`(?:(?:${ID}(?:\(\s*\))?)(?:\?\.|!\.|\.))*(?:theme|\$theme|${ID}Theme|useTheme\(\s*\))`;
export const MEM = (names: string): string => String.raw`(?:\s*(?:\?\.|!\.|\.)\s*(?:${names})\b|\s*\[\s*["'](?:${names})["']\s*\])`;
export interface CallSiteRow {
  /** The row's id: the 0.1 API and the form of its call. */
  id: string;
  /** What 0.1 called. */
  was: string;
  /** Finds the call in source text (one line of code; the scan is 223b's). */
  pattern: RegExp;
  /** What replaces it. */
  now: string;
  /** What the author does. */
  fix: string;
}

/** 0.1's `theme.override(partial)` (a receiver named `theme` or `<name>Theme`: another object's `override` is not matched, and a theme held under another name is missed)  and `theme.override(partial, { scope })` (`core/extendTheme.ts`'s merge at run time). */
export const CALL_SITE_ROWS: readonly CallSiteRow[] = [
  {
    id: "override-scope",
    was: "theme.override(partial, { scope })",
    pattern: new RegExp(String.raw`(?<![\w$/-])${RECV}${MEM("override")}\s*\(`),
    now: 'retheme(seeds, { selector: "<scope>" }) from "@refract-theme/derivations": a runtime scope, { css, vars }, for a section of the page (retheme.apply(element, seeds) applies it to an element); 0.1\'s override returned a theme object (SSR, styled-components), which retheme does not replace: a server render or a styled-components ThemeProvider takes a child theme built beforehand',
    fix: "write the partial as seeds (literal tokens, a pair, a generator parameter); a brand known at build time is a child theme (extends) with a themes entry; a partial that patches recipes is a child theme file (refract migrate child.ts --parent <migrated parent>)",
  },
  {
    id: "override",
    was: "theme.override(partial)",
    pattern: new RegExp(String.raw`(?<![\w$/-])${RECV}${MEM("override")}\s*\(`),
    now: "retheme.apply(document, seeds) from \"@refract-theme/derivations\": the changed tokens and every token that follows from them, under :root; 0.1's override returned a theme object (SSR, styled-components), which retheme.apply does not replace: a server render or a styled-components ThemeProvider takes a child theme built beforehand",
    fix: "write the partial as seeds (literal tokens, a pair, a generator parameter): retheme rejects a token that reads another, and the error names extends; a brand known at build time is a child theme (extends); a partial that patches recipes is a child theme file (refract migrate child.ts --parent <migrated parent>)",
  },
];

/** The text of the arguments of the call whose `(` is at `open`: up to its matching `)` (strings and comments are not told apart: a bracket in a string of a theme partial is rare). */
function argsAt(text: string, open: number): string {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}
/** Whether the arguments end in an options object with a `scope` key (the second argument, any layout over lines). */
function hasScope(args: string): boolean {
  let depth = 0;
  for (let i = 0; i < args.length; i++) {
    const c = args[i];
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0 && /^\s*\{[^]*\bscope\s*:/.test(args.slice(i + 1))) return true;
  }
  return false;
}
/** The row of every `.override(` call in a text (one or several lines): a call with a `{ scope }` is the scope row and never the plain one. */
export function callSitesIn(text: string): CallSiteRow[] {
  const out: CallSiteRow[] = [];
  for (const m of text.matchAll(new RegExp(CALL_SITE_ROWS[1]!.pattern.source, "g"))) {
    const open = m.index! + m[0].length - 1;
    out.push(CALL_SITE_ROWS[hasScope(argsAt(text, open)) ? 0 : 1]!);
  }
  return out;
}

// ---- 223b: the scan. The two rows above are the runtime theme's `override`; these are the rest of what app code calls or imports from 0.1's output (ADR 0009 decision 5: "Markup call sites (`getClass`, `theme.classes`) are not
// rewritten and have no legacy shim: 0.2 has no variant classes for them to return. The report lists each with the manifest helper it becomes"; styled-components `css` recipe and `GlobalStyle` call sites and SCSS rule
// imports, ADR 0010 decisions 3-4). `CALL_SITE_ROWS` stays the `override` rows, so the table a test reads is the one 222 wrote; `SCAN_ROWS` is every row the scan matches. An import is a call site when it resolves into a
// target's `outDir` (the files 0.1 wrote) or, outside one, names a file a 0.1 target wrote (Q1283).

/** One folder a 0.1 target wrote its files to. */
export interface OutDir {
  /** Absolute. */
  abs: string;
  /** The folder as the project sees it (`src/ui/theme`): an import through an alias (`@/ui/theme/theme`, `ui/theme/theme`) is matched against its tail. */
  rel: string;
  /** The adapter: `css`, `scss`, `styled-components`, `json`. */
  use: string;
  /** Of a scss folder: the folder 0.2 prints into in its place, from the project root. */
  sass?: string;
}
/** What the scan knows of the project (the 0.1 config): the names 0.1 gave its files, the folders it wrote them to and the adapters it used. */
export interface ScanNames {
  /** The file names (no folder, no extension, no leading `_`) of 0.1's CSS and Sass output. */
  files: ReadonlySet<string>;
  /** The adapters of the targets: the words of `theme.media` depend on them. Empty: unknown, both are said. */
  adapters?: ReadonlySet<string>;
  /** The folders 0.1 wrote to (those that are the project folder itself are left out by the caller). */
  outDirs?: readonly OutDir[];
  /** The folders a path in a string (angular.json, tsconfig paths, `new URL`) is read from: the project and the current folder. */
  roots?: readonly string[];
  /** The adapters the written config has commented out ("not supported yet"): their `@refract-theme/...` module needs the adapter enabled. */
  disabled?: ReadonlySet<string>;
  /** How the app's stylesheets load the 0.2 SCSS; the default is the default folder and prefix. */
  sass?: SassNames;
  /** Where the app imports the styled module and `theme.css` from, when they are not at the alias's root. */
  modules?: { styled?: string; css?: string; folders?: readonly { abs: string; styled: string }[] };
}

/** What a row says of one match: its own words, built from what the call holds (the literal arguments of `getClass`). */
export interface Said {
  was?: string;
  now: string;
  fix?: string;
}

export interface ScanRow extends CallSiteRow {
  /** The match, as the scan knows it, to the words of this one; `undefined` drops it. */
  say?(match: RegExpExecArray, text: string, names: ScanNames): Said | undefined;
  /** The row is found by another pass than its `pattern` (the imports are resolved, not matched). */
  via?: "imports" | "destructure";
}

const SUBSYSTEMS = "components|colors|typography|layout|effects|borders|animation|globals|utilities";
const kebab = (s: string): string => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const camel = (s: string): string => s.replace(/[-_ ]+([a-z0-9])/gi, (_, c: string) => c.toUpperCase()).replace(/^[A-Z]/, (c) => c.toLowerCase());
/** The string literals that start a call's arguments, up to the first argument that is not one. */
function literalArgs(args: string): string[] {
  const out: string[] = [];
  const re = /^\s*(?:"([^"\\]*)"|'([^'\\]*)'|`([^`$\\]*)`)\s*(?:,|$)/;
  for (let rest = args; ; ) {
    const m = re.exec(rest);
    if (m === null) return out;
    out.push(m[1] ?? m[2] ?? m[3] ?? "");
    rest = rest.slice(m[0].length);
    if (rest.trim() === "") return out;
  }
}
/** The last path segment of an import without its folder, leading `_` and extension: `../out/_variables.scss` is `variables`. */
const stem = (path: string): string => (path.split(/[\\/]/).pop() ?? "").replace(/\.(?:d\.ts|[cm]?[jt]sx?|s?css|json)$/, "").replace(/^_/, "");
const member = (id: string, was: string, names: string, now: string, fix: string): ScanRow => ({ id, was, pattern: new RegExp(String.raw`(?<![\w$/-])${RECV}${MEM(names)}`), now, fix });

/** What `getClass("components", "<group>", "<recipe>")` becomes, from the group and recipe (also for a literal class `<prefix>-components-<group>-<recipe>`). */
export function componentHelper(group: string, recipe: string): string {
  return `import ${camel(group)} from "@refract-theme/components/${kebab(group)}" and write ${camel(group)}.${camel(recipe)}(...) (the part ${recipe}; the 0.1 recipe ${JSON.stringify(recipe)} is a part, or an axis value of the part when the axis map made it one: ${camel(group)}.root({ <axis>: "<value>" }))`;
}
export const NO_CLASS = "no class in 0.2: 0.2 prints no class per 0.1 variant, so there is nothing to map it to";

const GET_CLASS_NOW = "the component's helper from the manifest: import button from \"@refract-theme/components/button\" and spread <button {...button.root({ kind: \"solid\" })}>: it returns the class and the data attributes of the part, typed from the theme (0.2 has no class per 0.1 variant: a variant is an axis value, a prop of the helper)";
export const GET_CLASS: ScanRow = {
  id: "get-class",
  was: 'theme.getClass("components", "<group>", "<recipe>")',
  pattern: new RegExp(String.raw`(?<![\w$])(?:(?:${ID}(?:\(\s*\))?)(?:\?\.|!\.|\.))*getClass\b|(?<![\w$/-])${RECV}\s*\[\s*["']getClass["']\s*\]`),
  now: GET_CLASS_NOW,
  fix: "import the component's module (the 0.1 group, kebab-cased, is its file name) and call the part's helper with the axis values the 0.1 variant became (refract migrate's axis map says which); a class of another subsystem (colors, typography, layout) has no markup helper: a mixin is used from a part, not from markup",
  say(m, text) {
    // a comment names it and calls nothing
    const ls = text.lastIndexOf("\n", m.index) + 1;
    if (/^\s*(?:\/\/|\*|\/\*|#|<!--)/.test(text.slice(ls, m.index + 1))) return undefined;
    // the call's `(` follows the match (after `]` for a bracket access); a reference with no call (`const f = theme.getClass`, `.bind`) is listed with the row's words
    const open = /^\s*\(/.exec(text.slice(m.index + m[0].length));
    if (open === null) return { now: GET_CLASS_NOW };
    const args = literalArgs(argsAt(text, m.index + m[0].length + open[0].length - 1));
    if (args.length >= 3 && args[0] === "components") return { now: componentHelper(args[1]!, args[2]!) };
    if (args.length >= 2 && args[0] !== "components") return { now: `no markup helper: the 0.1 ${args[0]!} recipe ${args[1]!} is a mixin in 0.2 (${args[0]!}.mixins), used by a part's use, not a class in markup` };
    return { now: GET_CLASS_NOW };
  },
};

const IMPORT_ROWS: ScanRow[] = [
  { id: "import-css", was: "an import of a 0.1 stylesheet (a <link>, an import, @import, a dynamic import, ?inline)", pattern: /(?!)/, via: "imports", now: 'the theme\'s one stylesheet: import "@refract-theme/theme.css" (a component\'s own file, with files: "components", is @refract-theme/components/<name>.css)', fix: "write the import the 0.2 path names; 0.1's variables file and rules file are one file in 0.2, so two imports become one" },
  { id: "import-scss", was: "an @use, @import or @forward of a 0.1 Sass file", pattern: /(?!)/, via: "imports", now: "the 0.2 entries: scss/theme once from the root stylesheet (it prints the rules), and scss/api as a module in every other stylesheet (it prints nothing)", fix: "write the line each place names, with the project root on Sass's load paths; an @use stands before every other rule of its file" },
  { id: "import-styled", was: "an import of a 0.1 styled-components file (theme, recipes, global, media, scheme, color-math)", pattern: /(?!)/, via: "imports", now: 'the styled module: import { ... } from "@refract-theme/styled"', fix: "import what the line used from the styled subpath" },
  { id: "import-json", was: "an import of a 0.1 JSON file", pattern: /(?!)/, via: "imports", now: 'theme.json of the JSON adapter: import tokens from "@refract-theme/theme.json" (its shape is 0.2\'s: tokens and rules as data)', fix: "import the 0.2 file and re-check the keys the code reads" },
  { id: "import-other", was: "a path to a file 0.1 wrote (a string in angular.json, styleUrls, a Vue src, tsconfig paths, new URL(...), meta.load-css)", pattern: /(?!)/, via: "imports", now: "0.2 writes its own files (the Renames section says where each of 0.1's went)", fix: "see the Renames section" },
];
const ROWS_NEW: ScanRow[] = [
  GET_CLASS,
  { ...member("classes", "theme.classes", "classes", "the component's helper from the manifest: button.root({ ... }) returns { className, ...attributes } for the part, and button.root.className is the class it always has (the part's anchor); 0.1's map from recipe to class held one class per variant, which 0.2 does not print", "replace the lookup with the helper of the component (import button from \"@refract-theme/components/button\"): spread its result on the element, or read .className for the anchor"),
    pattern: new RegExp(String.raw`(?<![\w$/-])${RECV}${MEM("classes")}|(?<![\w$])[\w$]+(?:\([^()]*\))?(?:\?\.|!\.|\.)classes(?=\s*(?:\?\.|\.|\[\s*["'])\s*(?:components|colors|typography|layout|effects|borders|animation|globals)\b)`) },
  {
    id: "destructure",
    was: "members of the 0.1 theme taken apart (const { getClass, classes } = theme)",
    pattern: /(?!)/,
    via: "destructure",
    now: "the members are the 0.1 API named by the other rows: each use of the taken-apart name (getClass(...), classes.components...) is listed where it stands",
    fix: "replace the members as their rows say, then delete the line",
  },
  {
    id: "css-recipe",
    was: "a styled-components css recipe (theme.recipes.<subsystem>.<group>.<variant>, the flat const componentsButtonsPrimary, a namespace import's member)",
    pattern: new RegExp(String.raw`(?<![\w$/-])${RECV}${MEM("recipes")}|(?<![\w$.])recipes\.(?:${SUBSYSTEMS})\b|(?<![\w$.])(?:${SUBSYSTEMS})[A-Z][A-Za-z0-9]*(?![\w$(])|(?<![\w$])${ID}\.(?:${SUBSYSTEMS})[A-Z][A-Za-z0-9]*(?![\w$(])`),
    now: "from the styled module, a generated component for each of yours, and for a styled() of your own its style fragment: ${<component>Styles.root()}, with a variant as an argument",
    fix: "render the component, or write its fragment inside your template; a colors, typography or layout recipe has no fragment of its own",
  },
  {
    id: "global-style",
    was: "GlobalStyle from the generated theme module",
    pattern: /(?<![\w$])GlobalStyle\b(?!\s*=)/,
    now: "GlobalStyle from the styled subpath: import { GlobalStyle } from \"@refract-theme/styled\", mounted once at the app root (without it the theme has no tokens, also where 0.1 needed none); it prints the tokens with their modes, the reset, the globals, the keyframes, the listed utilities and the instance parts, in the refract.* layers",
    fix: "change the import (0.1's was the generated theme module) and keep the one mount at the root; the layer statement it starts with orders the layers whichever block injects first",
    say(m, text, names) {
      // a `createGlobalStyle` of the app's own is no 0.1 output
      const start = text.lastIndexOf("\n", m.index) + 1;
      const line = text.slice(start, text.indexOf("\n", m.index) === -1 ? text.length : text.indexOf("\n", m.index));
      if (/createGlobalStyle|\bconst\s+GlobalStyle\b/.test(line) || /^\s*(?:\/\/|\*|\/\*)/.test(line)) return undefined;
      // with the css adapter listed too, the stylesheet holds what GlobalStyle would
      if (names.adapters?.has("css") === true && names.adapters.has("styled-components")) return { now: "no <GlobalStyle />: the css adapter is listed too, so import \"@refract-theme/theme.css\" once at the app root and delete GlobalStyle and its import", fix: "delete the mount and the import, and load theme.css" };
      return { now: this.now };
    },
  },
  {
    id: "theme-media",
    was: "theme.media (theme.media.md.min`...`, theme.media.min(\"md\"), max, between, exact)",
    pattern: new RegExp(String.raw`(?<![\w$/-])${RECV}${MEM("media")}|(?<![\w$.])media\.[\w$"'\[\]]+\.(?:min|max|exact)\s*\``),
    now: "media from the styled module: import { media } from \"@refract-theme/styled\" and call media.up(name) for 0.1's min, media.only(name) for exact, media.down(name) for below a breakpoint (0.1's max(name) reached up to the next breakpoint: write media.down(<the next breakpoint>) for the same query) and media.between(a, b) from a up to below b",
    fix: "replace each call with the helper named, and check the breakpoint a max or down call names",
    say(_m, _t, names) {
      const sc = "media from the styled module: import { media } from \"@refract-theme/styled\" and call media.up(name) for 0.1's min, media.only(name) for exact, media.down(name) for below a breakpoint (0.1's max(name) reached up to the next breakpoint: write media.down(<the next breakpoint>) for the same query) and media.between(a, b) from a up to below b";
      const css = "no JS helper: 0.1's css adapter built @media strings; 0.2's css adapter prints none. Write the query in your stylesheet (@media (width >= 48rem)) or read it from manifest.json (breakpoints.<name>.query)";
      const a = names.adapters;
      if (a === undefined || a.size === 0) return { now: `${sc}; for a css-adapter theme: ${css}` };
      const hasSc = a.has("styled-components");
      const hasCss = a.has("css") || a.has("scss");
      return { now: hasSc && hasCss ? `${sc}; for the css adapter: ${css}` : hasSc ? sc : css };
    },
  },
  member("theme-scheme", "theme.scheme (theme.scheme.dark`...`)", "scheme", "mode.theme.dark`...` of the styled module; a value that is a token's own dark value (modes.theme.dark) needs no rule, var(--...) follows the mode", "move the dark value into the token (a modes table), or write the rule in mode.theme.dark`...`"),
  member("theme-modes", "theme.modes (theme.modes.dark.colors.brand)", "modes", "the token's own modes table: the generated components read var(--...), which follows the mode; the values per mode are in theme.json (the JSON adapter with `modes: true`) and in the manifest", "read the value from a variable (vars.colors.brand of the styled module) and let the mode switch it"),
  {
    id: "theme-provider",
    was: "<ThemeProvider theme={theme}> with the 0.1 theme object",
    pattern: /<ThemeProvider\b[^>]*\btheme\s*=\s*\{/,
    now: "ThemeProvider is optional in 0.2: only code that reads props.theme needs it; give it providerTheme of the styled module (theme with vars beside it) and type it with import type {} from \"@refract-theme/styled/default-theme\"",
    fix: "write theme={providerTheme}, or drop the provider when nothing reads props.theme",
  },
  { id: "create-theme", was: "createTheme(raw, { adapter })", pattern: /(?<![\w$.])createTheme\s*\(/, now: "build(raw, { adapters: [...] }) of core: async, and it returns { outputs, model, messages }; 0.1's createTheme(raw, { adapter }).css is (await build(raw, { adapters: [{ use: \"css\" }] })).outputs.css[\"theme.css\"]. A page's runtime styling is retheme, not build", fix: "build at build time (refract build) and import the generated files; keep build for tools (a playground, an editor)" },
  { id: "extend-theme", was: "extendTheme(parent, ...patches)", pattern: /(?<![\w$.])extendTheme\s*\(/, now: 'a child theme file: { format: 2, extends: "./parent", ...patches } (refract migrate child.ts --parent <migrated parent> writes it)', fix: "run migrate on the file that calls it, or write the child by hand" },
  { id: "to-dtcg", was: "toDTCG(theme)", pattern: /(?<![\w$.])toDTCG\s*\(/, now: "the DTCG adapter, or refract export dtcg: the tokens as a DTCG 2025.10 document", fix: "add the dtcg adapter to the config, or run refract export dtcg" },
  member("theme-output", "theme.css, theme.variablesCss, theme.recipesCss, theme.json or theme.scss (the output as a string)", "css|variablesCss|recipesCss|json|scss", "the file refract build writes: import \"@refract-theme/theme.css\" (or (await build(raw, ...)).outputs.css[\"theme.css\"] in a tool): 0.2 has no runtime stylesheet string, and the variables and the rules are one file in layers", "import the file, or read it from build()'s outputs in a tool"),
  member("resolve-token", "theme.resolveToken(path)", "resolveToken", "the MCP tool resolveToken(path) and refract names (the value, the values per mode and the CSS variable name); in code the variable is vars.<path> of the styled module, or the var(--<prefix>-...) the manifest's tokens map names", "read the variable, not the value, so a mode or a retheme reaches it"),
  member("theme-tokens", "theme.tokens (path to Ref)", "tokens", "manifest.json's tokens map (path to CSS variable name) and the tokens of the styled module's theme and vars", "read the manifest, or the styled module's vars"),
  member("theme-model", "theme.model", "model", "(await build(raw, ...)).model: the model is a build result in 0.2, not a property of a theme object", "call build in the tool that read it"),
  member("render-recipe", "theme.renderRecipe(subsystem, group, variant)", "renderRecipe", "renderPart(component, part, props, instance) (the MCP tool, and the adapter hook): one adapter instance's output for one part", "call renderPart with the component and the part"),
  { id: "override-other", was: "<any>.override({ ... }) on a theme held under another name", pattern: /(?<![\w$])[\w$]+(?:\([^()]*\))?(?:\?\.|!\.|\.)override\s*\(\s*\{/, now: CALL_SITE_ROWS[1]!.now, fix: CALL_SITE_ROWS[1]!.fix },
  { id: "from-dtcg", was: "fromDTCG(document)", pattern: /(?<![\w$.])fromDTCG\s*\(/, now: "the import adapter package @refractkit/dtcg-import (refract import dtcg writes a 0.2 raw theme): fromDTCG of 0.1 returned a 0.1 raw theme, which 0.2 does not read", fix: "run refract import dtcg (or call the import package's function) and keep the written 0.2 theme" },
  { id: "diff-theme", was: "diffTheme(a, b)", pattern: /(?<![\w$.])diffTheme\s*\(/, now: "no function of that name in 0.2: two builds' manifest.json (the tokens, components and parts maps) compare the same facts, and refract build --check says whether the output is current", fix: "compare the two manifests, or use refract build --check" },
  { id: "emit-theme", was: "emitTheme(raw, targets)", pattern: /(?<![\w$.])emitTheme\s*\(/, now: "build(raw, { adapters: [...] }) of @refractkit/core/build (async; the files are in outputs and files), or refract build for the files on disk", fix: "call build and write the files it returns, or run refract build" },
  { id: "create-adapter", was: "createCssAdapter(options), createScssAdapter, createJsonAdapter, createStyledComponentsAdapter", pattern: /(?<![\w$.])create(?:Css|Scss|Json|StyledComponents)Adapter\s*\(/, now: "an adapter instance in refract.config.ts: { use: \"css\", prefix, ... }; the adapter factories of 0.1 are not called in 0.2", fix: "write the instance in the config (migrate wrote one per 0.1 target) and delete the call" },
  { id: "package-import", was: "an import of a 0.1 package (@theme-registry/refract, /build, /dtcg, -css, -scss, -json, -styled-components)", pattern: /(?!)/, via: "imports", now: "the 0.2 package of the same part: @refractkit/core (and /build, /config), @refractkit/dtcg, @refractkit/css, @refractkit/json, @refractkit/scss, @refractkit/styled-components, @refractkit/dtcg-import, @refractkit/tools", fix: "change the import to the 0.2 package named; the package.json dependency changes with it" },
  ...IMPORT_ROWS,
];
/** The rows of the usages only a styled-components project has, which `styled.ts` finds (it also gives the lines of the rows above). */
export const STYLED_ROWS: readonly CallSiteRow[] = ([
  ["theme-token", "a token read from 0.1's theme object (theme.colors.brandText)", "vars in a template (it follows modes, where 0.1's value did not), theme in JavaScript (the value at the defaults, a string); the keys are the theme's own paths", "write what the place says"],
  ["color-math", "lighten, darken or alpha of color-math", "mix() and alpha() of the styled module, written on the colour", "write what the place says, and compare the colour"],
  ["class-names", "the classNames export (a recipe's `within`)", "the part's own class", "write what the place says"],
  ["styled-types", "a DefaultTheme augmentation of the app's own", "the styled module's default-theme types props.theme", "write what the place says"],
  ["not-converted", "a read of 0.1's names that no line above covers", "no 0.2 line was written for it: 0.2's theme is keyed by the theme's own paths", "rewrite it by hand"],
  ["import-add", "a file that reads props.theme with no import of 0.1's to change", "the names its new lines use are imports of the styled module", "add the line the place says"],
] as const).map(([id, was, now, fix]) => ({ id, was, now, fix, pattern: /(?!)/ }));
/** Every row the scan matches: the `override` rows, then these. */
export const SCAN_ROWS: readonly ScanRow[] = [...CALL_SITE_ROWS, ...ROWS_NEW];
const ROW = (id: string): ScanRow => SCAN_ROWS.find((r) => r.id === id)!;

/** One match of a row in a text. */
export interface CallSiteHit {
  row: CallSiteRow;
  /** 1-based. */
  line: number;
  /** The line of code the match is on, trimmed and cut at 120 characters. */
  snippet: string;
  was: string;
  now: string;
  fix: string;
}

const lineOf = (text: string, index: number): number => {
  let n = 1;
  for (let i = text.indexOf("\n"); i !== -1 && i < index; i = text.indexOf("\n", i + 1)) n++;
  return n;
};
const snippetAt = (text: string, index: number): string => {
  const start = text.lastIndexOf("\n", index - 1) + 1;
  const end = text.indexOf("\n", index);
  const line = text.slice(start, end === -1 ? text.length : end).trim();
  return line.length > 120 ? `${line.slice(0, 117)}...` : line;
};

// ---- imports: any specifier that resolves into a folder 0.1 wrote to, that ends like one (an alias: `@/ui/theme/theme`), or names a file 0.1 wrote
const SPEC_QUOTED = /(?:\b(?:from|import|require)\s*\(?\s*|@(?:use|import|forward)\s+(?:url\(\s*)?|<link\b[^>]*\bhref\s*=\s*)(["'])([^"']+)\1/g;
const SPEC_URL = /@import\s+url\(\s*([^"'\s)]+)\s*\)/g;
/** Every quoted string that looks like a path to a file (a `/` or a known extension): angular.json styles, styleUrls, a Vue src, tsconfig paths, `new URL(...)`, `meta.load-css`. */
const PATH_STRING = /(["'`])((?:\.{0,2}\/|[\w@~#$-][\w@~#$.-]*\/)[^"'`\s<>{}$]*\.(?:css|scss|sass|json|html|d\.ts|[cm]?[jt]sx?)(?:\?[^"'`\s]*)?|(?:\.{0,2}\/)[^"'`\s<>{}$]+)\1/g;
const OWN = /^(?:@refract-theme\/|@refractkit\/|refract\/|sass:|https?:|data:|node:)/;
const PKG = /^@theme-registry\/(refract(?:-[a-z-]+)?)((?:\/[\w./-]+)?)$/;
const extOf = (p: string): string => (/\.(d\.ts|[cm]?[jt]sx?|s?css|json|html)$/.exec(p)?.[1] ?? "").toLowerCase();

/** The 0.2 package of a 0.1 one (and the package page: `@refractkit/core`, short adapter names). */
export function packageNow(pkg: string, sub: string): string {
  const short: Record<string, string> = { refract: "core", "refract-css": "css", "refract-scss": "scss", "refract-json": "json", "refract-styled-components": "styled-components", "refract-dtcg-import": "dtcg-import", "refract-mcp": "mcp", "refract-figma": "figma" };
  const name = short[pkg] ?? pkg.replace(/^refract-/, "");
  if (pkg === "refract" && sub === "/dtcg") return "@refractkit/dtcg";
  return `@refractkit/${name}${sub}`;
}

/** What an import (or a path in a string) of a 0.1 file becomes, by the kind of file; `useOf` is the adapter of the folder it resolved into. */
function importSay(spec: string, stmt: string, useOf: string | undefined, names: ScanNames, folder?: string): { row: string; said: Said } | undefined {
  const clean = spec.replace(/[?#].*$/, "");
  const ext = extOf(clean);
  const base = clean.split(/[\\/]/).pop() ?? clean;
  const name = stem(clean);
  const atRule = /^@(?:use|import|forward)/.test(stmt);
  let kind: "css" | "scss" | "styled" | "json" | "other" | undefined;
  if (useOf !== undefined) {
    if (base === ".refract-build.json" || base === "preview.html" || base === "llms.txt") kind = "other";
    else if (ext === "css") kind = "css";
    else if (ext === "scss") kind = "scss";
    else if (ext === "json") kind = "json";
    else if (ext !== "") kind = "styled";
    else kind = useOf === "css" ? "css" : useOf === "scss" ? "scss" : useOf === "json" ? "json" : useOf === "styled-components" ? "styled" : "other";
    // an at-rule with no extension in a Sass target is Sass
    if (kind === "css" && atRule && ext === "" && useOf === "scss") kind = "scss";
  } else if (names.files.has(name) && (ext === "css" || ext === "scss" || atRule || /^<link/.test(stmt))) kind = ext === "css" || /^<link/.test(stmt) ? "css" : "scss";
  if (kind === undefined) return undefined;
  const at = JSON.stringify(spec);
  const need = (use: string, mod: string): string => (names.disabled?.has(use) === true ? ` (the ${use} adapter is written commented out in refract.config.ts: enable it for ${mod} to exist)` : "");
  if (kind === "css") {
    const vars = /(?:^|\.)variables$/.test(name);
    return { row: "import-css", said: { now: `import "@refract-theme/theme.css" in place of ${at}${vars ? ": the variables are in theme.css, so drop this import if theme.css is imported already" : ": one stylesheet in 0.2 (a component's own file, with files: \"components\", is @refract-theme/components/<name>.css; 0.1's per-subsystem files are all in theme.css)"}${need("css", "theme.css")}` } };
  }
  if (kind === "scss") {
    const vars = /(?:^|\.)(?:variables|tokens)$/.test(name);
    const sass = names.sass ?? sassNames("df");
    const base = folder ?? sass.base;
    const api = apiUse(sass, base);
    const forward = `@forward "${base}/scss/api";`;
    let now: string;
    if (!/^@/.test(stmt)) now = `the path "${base}/scss/theme" in place of ${at} for the rules, "${base}/scss/api" for the variables and mixins`;
    else if (/^@forward/.test(stmt)) now = vars ? `\`${forward}\` in place of ${at}: the variables and mixins, under 0.2's names` : `\`${forward}\` in place of ${at} for the variables and mixins (0.2's names); the rules are \`${themeUse(base)}\`, once, in the root stylesheet`;
    else if (vars) now = `\`${api}\` in place of ${at}: the variables and mixins, printing nothing; each variable takes its 0.2 name through ${sass.ns}. (the variables list)`;
    else now = `\`${themeUse(base)}\` in place of ${at} (the rules 0.1 printed), once, from the root stylesheet; where the file also read variables of it, add \`${api}\``;
    return { row: "import-scss", said: { now: now + need("scss", "scss/api") } };
  }
  if (kind === "json") return { row: "import-json", said: { now: (base === ".refract-build.json" ? "no file: 0.2 has no build stamp, refract build --check is the freshness test" : `import tokens from "@refract-theme/theme.json" in place of ${at}: the JSON adapter's shape is 0.2's (tokens and rules as data), so re-check the keys the code reads`) + need("json", "theme.json") } };
  if (kind === "styled") {
    const words: Record<string, string> = {
      media: 'media is an export of the styled module: import { media } from "@refract-theme/styled" (media.up, media.only, media.down, media.between)',
      scheme: "no module: a dark value is the token's own (modes.theme.dark), and a rule that differs in dark goes in mode.theme.dark`...` of the styled module",
      "color-math": "no module: the helpers option is dropped; retheme from @refract-theme/derivations does the colour work at run time",
      styled: "the types come with the styled module (styled/index.d.ts)",
    };
    const w = words[name === "styled.d" || name === "styled" ? "styled" : name];
    return { row: "import-styled", said: { now: (w ?? `import { theme, vars, scope, GlobalStyle, <Component>, <component>Styles } from "@refract-theme/styled" in place of ${at} (0.1's recipes are the generated components and the components' css fragments, theme the literal theme object)`) + need("styled-components", "@refract-theme/styled") } };
  }
  return { row: "import-other", said: { now: `no 0.2 file of that name (the Renames section says where each of 0.1's files went): ${at}` } };
}

const SEP = /[\\/]/;
/** An alias in front of a specifier (`@/`, `~/`, `~`, `#/`), taken off, to match what is left against the tail of an output folder. */
const unalias = (spec: string): string => spec.replace(/^(?:@\/|~\/|#\/|~|@(?=[^/@]+\/[^/]))/, "").replace(/^\.\//, "");
/** The output folder a non-relative specifier ends in the same way as: `ui/theme/theme` and `@/ui/theme/theme` against `src/ui/theme`, `styles/theme.css` against `src/styles`. */
export function tailMatch(spec: string, dirs: readonly OutDir[]): OutDir | undefined {
  const parts = unalias(spec.replace(/[?#].*$/, "")).split("/").filter((x) => x !== "");
  for (const d of dirs) {
    const rel = d.rel.split("/").filter((x) => x !== "" && x !== "." && x !== "..");
    if (rel.length === 0 || parts.length < 2) continue;
    for (let k = Math.min(rel.length, 3); k >= 1; k--) {
      const tail = rel.slice(rel.length - k);
      // the spec starts with a tail of the folder (`styles/theme.css`), or holds the last two segments of it somewhere (`src/ui/theme/theme`)
      if (tail.every((t, i) => parts[i] === t) && parts.length > k) return d;
      const two = rel.slice(-2);
      if (rel.length >= 2) for (let j = 0; j + two.length < parts.length; j++) if (two.every((t, i) => parts[j + i] === t)) return d;
    }
  }
  return undefined;
}

/** The members a destructuring takes apart, by the name they were given (nested too: `{ classes: { components } }`): the uses of those names are call sites too. Returns the local names by row id and the places of the patterns. */
function takenApart(text: string): Map<string, string> {
  const out = new Map<string, string>();
  const known = (k: string): string | undefined => MEMBER_ROW[k];
  const walk = (body: string, within: string | undefined): void => {
    for (const part of splitTop(body)) {
      const colon = topColon(part);
      const key = (colon === -1 ? part : part.slice(0, colon)).replace(/\s*=.*$/s, "").trim();
      const rhs = colon === -1 ? "" : part.slice(colon + 1).trim();
      if (rhs.startsWith("{")) {
        walk(rhs.slice(1, rhs.lastIndexOf("}")), known(key) ?? within);
        continue;
      }
      const local = (colon === -1 ? key : rhs).replace(/\s*=.*$/s, "").trim();
      if (!/^[A-Za-z_$][\w$]*$/.test(local)) continue;
      const row = within ?? known(key);
      if (row !== undefined) out.set(local, row);
    }
  };
  for (const m of text.matchAll(/\b(?:const|let|var)\s*\{/g)) {
    const open = m.index! + m[0].length - 1;
    const close = matching(text, open);
    if (close === -1) continue;
    const init = text.slice(close + 1, close + 200);
    if (!initOk(text.slice(open + 1, close), init)) continue;
    walk(text.slice(open + 1, close), undefined);
  }
  return out;
}
/** What follows a destructuring pattern: the 0.1 theme (any name that says so), a `createTheme(...)`, or, when the pattern takes `getClass` or `classes.<subsystem>` apart, anything (a theme held under another name). */
function initOk(body: string, init: string): boolean {
  if (/^\s*(?::\s*[\w$.<>[\]]+\s*)?=\s*(?:await\s+)?(?:(?:[\w$]+(?:\(\s*\))?(?:\?\.|!\.|\.))*(?:theme|\$theme|[\w$]*Theme|useTheme\(\s*\))\b(?!\s*[.([?!])|createTheme\s*\(|[\w$.]*[tT]heme\w*\s*\()/.test(init)) return true;
  if (!/^\s*(?::\s*[\w$.<>[\]]+\s*)?=\s*(?:await\s+)?[\w$]/.test(init)) return false;
  return /\bgetClass\b/.test(body) || /\bclasses\s*:\s*\{\s*(?:components|colors|typography|layout|effects|borders|animation|globals)\b/.test(body);
}
const matching = (text: string, open: number): number => {
  let depth = 0;
  for (let i = open; i < text.length && i < open + 2000; i++) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}" && --depth === 0) return i;
  }
  return -1;
};
const splitTop = (body: string): string[] => {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of body) {
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") depth--;
    if (c === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  if (cur.trim() !== "") out.push(cur);
  return out;
};
const topColon = (part: string): number => {
  let depth = 0;
  for (let i = 0; i < part.length; i++) {
    const c = part[i]!;
    if (c === "{" || c === "[" || c === "(") depth++;
    else if (c === "}" || c === "]" || c === ")") depth--;
    else if (c === ":" && depth === 0) return i;
    else if (c === "=" && depth === 0) return -1;
  }
  return -1;
};
const MEMBER_ROW: Record<string, string> = { getClass: "get-class", classes: "classes", recipes: "css-recipe", media: "theme-media", scheme: "theme-scheme" };

/** Every call site of the table in a text, in the order they stand. `file` (absolute) resolves a relative import against the folders 0.1 wrote to. */
export function scanText(text: string, names: ScanNames = { files: new Set() }, file?: string): CallSiteHit[] {
  const out: (CallSiteHit & { at: number; order: number })[] = [];
  const push = (row: ScanRow, m: { index: number }, said: Said, order: number): void => void out.push({ row, line: lineOf(text, m.index), snippet: snippetAt(text, m.index), was: said.was ?? row.was, now: noted(said.now, names), fix: said.fix ?? row.fix, at: m.index, order });
  SCAN_ROWS.forEach((row, order) => {
    if (row.via !== undefined) return;
    for (const m of text.matchAll(new RegExp(row.pattern.source, "g"))) {
      const open = m.index! + m[0].length - 1;
      if (row.id === "override-scope" && !hasScope(argsAt(text, open))) continue;
      if (row.id === "override" && hasScope(argsAt(text, open))) continue;
      // an import line is the import's own item, whatever it names
      if (row.id === "css-recipe" && /^\s*(?:import\b|export\s*(?:\*|\{[^}]*\})\s*from)/.test(text.slice(text.lastIndexOf("\n", m.index!) + 1))) continue;
      const said = row.say === undefined ? { now: row.now } : row.say(m as RegExpExecArray, text, names);
      if (said === undefined) continue;
      push(row, { index: m.index! }, said, order);
    }
  });
  // another receiver's override on a line the theme's own rows already listed is one item
  const overrideLines = new Set(out.filter((h) => h.row.id === "override" || h.row.id === "override-scope").map((h) => h.line));
  for (let i = out.length - 1; i >= 0; i--) if (out[i]!.row.id === "override-other" && overrideLines.has(out[i]!.line)) out.splice(i, 1);
  // the members a destructuring took apart, by the name they were given
  for (const [local, rowId] of takenApart(text)) {
    const row = ROW(rowId);
    const after = rowId === "get-class" ? String.raw`\s*\(` : String.raw`\s*(?:\?\.|\.|\[)`;
    for (const m of text.matchAll(new RegExp(String.raw`(?<![\w$.])${local.replace(/\$/g, "\\$")}${after}`, "g"))) push(row, { index: m.index! }, { now: row.now }, SCAN_ROWS.indexOf(row));
  }
  for (const m of text.matchAll(/\b(?:const|let|var)\s*\{/g)) {
    const close = matching(text, m.index! + m[0].length - 1);
    if (close !== -1 && takenApartAt(text, m.index!, close)) push(ROW("destructure"), { index: m.index! }, { now: ROW("destructure").now }, SCAN_ROWS.indexOf(ROW("destructure")));
  }
  // the imports and the paths in strings
  const dirs = names.outDirs ?? [];
  const seen = new Set<string>();
  const spec = (stmt: string, path: string, index: number, str: boolean): void => {
    if (OWN.test(path)) return;
    const line = lineOf(text, index);
    const key = `${line}|${path.replace(/[?#].*$/, "")}`;
    if (seen.has(key)) return;
    // the package 0.1's `theme.ts` took the colour functions from: the color-math file under another name
    if (path === "@theme-registry/refract/color-math" && names.adapters?.has("styled-components") === true && !str) {
      seen.add(key);
      const said = importSay("./color-math", stmt, "styled-components", names);
      if (said !== undefined) push(ROW(said.row), { index }, said.said, SCAN_ROWS.indexOf(ROW(said.row)));
      return;
    }
    const pkg = PKG.exec(path);
    if (pkg !== null) {
      seen.add(key);
      const row = ROW("package-import");
      push(row, { index }, { now: `${packageNow(pkg[1]!, pkg[2]!)} in place of ${JSON.stringify(path)} (0.1's ${pkg[1]!} is a 0.1 package; the 0.2 one is named by the same short-name rule)` }, SCAN_ROWS.indexOf(row));
      return;
    }
    const abs = (p: string, from: string): string => resolvePath(from, p.replace(/[?#].*$/, ""));
    const roots = [...(names.roots ?? [])];
    let dir: OutDir | undefined;
    const clean = path.replace(/[?#].*$/, "");
    const inside = (a: string): OutDir | undefined => dirs.find((d) => a === d.abs || a.startsWith(`${d.abs}/`));
    if (path.startsWith(".") && file !== undefined) dir = inside(abs(path, file));
    if (dir === undefined && !path.startsWith(".") && str) for (const r of roots) dir ??= inside(abs(clean, `${r}/_`));
    let viaTail = false;
    if (dir === undefined && !/^\.{1,2}\//.test(path)) {
      dir = tailMatch(path, dirs);
      viaTail = dir !== undefined;
    }
    // a tail match names a file only when its last part is a file 0.1 wrote (a package that happens to hold the same folder names is not one)
    // (an extensionless path into the styled folder names one of its modules: `generated/sc/media`)
    const module = dir?.use === "styled-components" && /(?:^|\/)(?:theme|recipes|global|media|scheme|color-math)$/.test(clean);
    if (viaTail && !module && !names.files.has(stem(clean)) && !/(?:^|\/)(?:theme|recipes|global|media|scheme|color-math|styled\.d|styles|variables|\.refract-build)\.[\w.]+$/.test(clean) && !/\.(?:css|scss|json)$/.test(clean)) return;
    // a path in a string is 0.1's only when it points into a folder 0.1 wrote to: a file name alone (src/styles.css) is not
    if (str && dir === undefined) return;
    const r = importSay(path, stmt, dir?.use, names, dir?.sass);
    if (r === undefined) return;
    seen.add(key);
    const row = str && !/^(?:from|import|require|@(?:use|import|forward)|<link)/.test(stmt) ? ROW("import-other") : ROW(r.row);
    push(row, { index }, { ...r.said, fix: row.fix }, SCAN_ROWS.indexOf(row));
  };
  for (const m of text.matchAll(SPEC_QUOTED)) spec(m[0], m[2]!, m.index!, false);
  for (const m of text.matchAll(SPEC_URL)) spec(m[0], m[1]!, m.index!, false);
  for (const m of text.matchAll(PATH_STRING)) spec(m[0], m[2]!, m.index!, true);
  const once = new Set<string>();
  return out
    .sort((a, b) => a.at - b.at || a.order - b.order)
    .filter((h) => !once.has(`${h.row.id}|${h.at}`) && !!once.add(`${h.row.id}|${h.at}`))
    .map(({ at: _at, order: _o, ...hit }) => hit);
}
/** A destructuring pattern at `start..close` that takes a member of the 0.1 theme apart (the `destructure` row's own line). */
function takenApartAt(text: string, start: number, close: number): boolean {
  const body = text.slice(start, close + 1);
  const init = text.slice(close + 1, close + 200);
  if (!initOk(body, init)) return false;
  return /\b(?:getClass|classes|recipes|media|scheme)\b/.test(body);
}
/** The words of a hit, with the note that a module of an adapter written commented out needs the adapter enabled. */
export function noted(now: string, names: ScanNames): string {
  const { styled, css } = names.modules ?? {};
  if (styled !== undefined) now = now.split("@refract-theme/styled").join(styled);
  if (css !== undefined) now = now.split("@refract-theme/theme.css").join(css);
  const d = names.disabled;
  if (d === undefined || d.size === 0) return now;
  const add: string[] = [];
  if (d.has("css") && now.includes("@refract-theme/theme.css") && !now.includes("commented out")) add.push("css");
  if (d.has("json") && now.includes("@refract-theme/theme.json") && !now.includes("commented out")) add.push("json");
  if (d.has("scss") && now.includes("/scss/") && !now.includes("commented out")) add.push("scss");
  return add.length === 0 ? now : `${now} (the ${add.join(" and ")} adapter${add.length > 1 ? "s are" : " is"} written commented out in refract.config.ts: enable ${add.length > 1 ? "them" : "it"} for this module to exist)`;
}
/** `rel` against the folder of `file`, both as `/` paths. */
function resolvePath(file: string, rel: string): string {
  const parts = file.split(SEP).slice(0, -1);
  for (const seg of rel.split("/")) {
    if (seg === "..") parts.pop();
    else if (seg !== "." && seg !== "") parts.push(seg);
  }
  return parts.join("/");
}
