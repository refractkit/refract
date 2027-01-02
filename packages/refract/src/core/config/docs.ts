// What each config key means, one line each (not fix text): put into the published JSON Schema as the key's `description`, so an editor shows it on hover.
// Read by the schema emitter (the generator test) and by scripts/config-docs.mjs, which writes the docs' config tables from it (`pnpm docs:check` fails when a page differs); never by the check.
import type { JsonSchema } from "../schema/index.js";

const TOP: Record<string, string> = {
  $schema: "The JSON Schema's URL, for editor completion.",
  prefix: "The prefix of every class, attribute and variable. Empty for unprefixed names. Default: derived from the name in the package.json beside the config file.",
  strategy: "How components print in every class-based adapter: one class per part (composed, the default) or shared single-declaration classes beside it (atomic, experimental: the CSS and SCSS adapters print it; another prints composed and says so).",
  root: "The theme root selector: :root, or :host for shadow DOM.",
  out: "The first unscoped theme's output folder. Default: refract. Under package or link the folder is theme/out and the package is written to <out>/manifest.",
  alias: "The import alias of the first unscoped theme's output. Default: @refract-theme.",
  link: "Write the output as a linked package: true for @refractkit/manifest, or the package's name. Not with package.",
  raw: "Write raw.js and raw.d.ts (the raw theme, for an app that extends it). Default: true with package or link, false in an app build.",
  package: "Write the output as a published, versioned package under this name. Not with link.",
  fontsBase: "The deploy root put before every root-absolute font URL.",
  content: "Files the build scans for var(--<prefix>-…) (a CSS build prints only the tokens something reads). Not written: every text file of the project (git-ignored files, node_modules, dot-folders outside git, every folder that holds a Refract output, binaries and logs left out). Written globs ADD to that and may point into node_modules or a sibling package (\"../ui/src/**\"); a \"!glob\" entry leaves files out; [] turns the scan off.",
  additions: "What an unscoped child's addition not marked $new: true is: a note (default) or an error.",
  brands: "How a theme's brands print: as a mode in the main sheet (default) or as islands.",
  themes: "The themes to build: theme file paths or package names, or entries. The first unscoped entry takes out and alias.",
  adapters: "The adapter instances to print with: names, or { use, ...options }. Default: css. An empty list prints no CSS or JS: the theme is checked and only its token types and the declarations of the import alias are written (a monorepo's theme package).",
  budget: "Size budgets for the output. They warn unless strict is true.",
  messages: "Changes a message code's level: off, note, warning or error. A code that is an error can't be lowered.",
  cssProperties: "New CSS properties the build does not know yet, in camelCase ([\"itemFlow\"]). A name listed here is never reported as a typo.",
  strictTokens: "Type ref() as the generated token paths only, so an unknown path is a TypeScript error. Default: true.",
};
const ENTRY: Record<string, string> = {
  name: "The theme's name: its brand value, its folder name and what an adapter's theme names. Default: the file name.",
  theme: "The path of the theme file, the name of a package that exports one (@acme/base), or the raw theme itself.",
  route: "Makes the entry a scoped child: island (a file of its own) or mode (inside the main sheet).",
  selector: "One class or attribute selector that also applies a mode-routed brand. Only with route: mode.",
  include: "Paths and globs of include files (components and domain mixins), merged into the theme before the build. A `!` entry leaves files out; node_modules, dist, build, .next, out and the output folders are never searched by a glob. Order: the entries as written, the files of one entry in path order (codepoint); that is the CSS order of their components. refract build --json lists the files read in summary.themes[].includes. Default: [\"src/**/*.theme.ts\"] on the first unscoped theme.",
  out: "This theme's output folder (a further unscoped theme).",
  alias: "This theme's import alias (a further unscoped theme).",
  package: "Publish this theme's output as a package under this name.",
  additions: "As the top-level additions, for this theme.",
  brands: "As the top-level brands, for this theme.",
  messages: "As the top-level messages, for this theme (this entry's wins).",
};
/** Where one adapter's option reads differently from the shared line below (the options table of that adapter). */
export const ADAPTER_OF: Record<string, Record<string, string>> = {
  scss: { files: "components: the theme entry leaves the components out; load each one's file yourself." },
};
const ADAPTER: Record<string, string> = {
  use: "The adapter: css, scss, styled-components, json, dtcg, react-native, or a package.",
  name: "The instance's name and its subpath ./<name>/*. Needed for a second instance of one adapter.",
  theme: "The name of the themes entry this instance builds from. Default: every theme that has an output folder, each into its own.",
  out: "A folder under the theme's output this instance prints into.",
  files: "components: also print a file per component.",
  values: "baked: print literal values resolved at the defaults, or { baked: { <mode>: <value> } } for one combination.",
  skip: "Features, conditions and token kinds this instance accepts not printing.",
  sourceMap: "Write a source map back to the raw theme's paths.",
  minify: "Minify the printed output.",
  banner: "A comment put at the top of every printed file.",
  tokens: "css: used prints only the tokens a rule, an alias, a structure or a scanned file reads (and what they read); all prints every token; { keep: [paths or globs] } is used plus every token the entries match (* one segment, ** any depth). Under package or link, or with no scan (content: []), every token is printed. Default: used.",
  forcedColors: "Print the forced-colors fix derived from each part's rules. Default: false.",
  readable: "Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Default: false (on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins, for a css, scss or styled-components instance that does not set it). Never printed with minify.",
  shadow: "Print a sheet for shadow roots: inherit (no root defaults) or isolated (rooted at :host).",
  js: "styled-components: print JavaScript with .d.ts files (default) or TypeScript sources (false).",
  derivations: "css, scss: print derivations.js (the theme's derivation data and functions, for retheme) once, beside the page's sheet. Default: true; false turns it off.",
  for: "dtcg: figma prints the files Figma's variables import takes, into ./figma/: one complete file per mode, lengths in px, times in s, one font name. Default: plain DTCG 2025.10.",
  partial: "dtcg: for a child theme (extends), write only the tokens the child set, for a tool that reads them on top of the parent's export. Default: false (the merged theme).",
  profile: "dtcg: add Refract's profile (`com.refractkit.profile`) to the files, so an import gives back the same raw theme (generators, derivations, combinations, the registry, the owners). Default: false (plain DTCG 2025.10).",
  meta: "json: print each token's kind, description, extensions, source, alias and derivation beside its value. Default: false (the value only).",
  modes: "json: print each token's per-mode values (`values`: one entry per distinct non-default value, with the combinations `in` that hold it). Default: false.",
  prefix: "A prefix for this instance's output (a shadow: isolated sheet needs its own).",
};
const BUDGET: Record<string, string> = {
  css: "The largest size of the main CSS output (theme.css and every component file), in kB (\"120kB\"); a kB is 1000 bytes.",
  classAtoms: "The most shared classes one part may carry under `strategy: \"atomic\"`.",
  strict: "Make every budget a build failure.",
};

/** Puts the key descriptions into an emitted config schema. */
export function describeConfigSchema(schema: JsonSchema): JsonSchema {
  const defs = (schema["$defs"] ?? {}) as Record<string, { properties?: Record<string, Record<string, unknown>> }>;
  for (const [name, docs] of [["RefractConfig", TOP], ["ThemeEntry", ENTRY], ["AdapterInstance", ADAPTER], ["Budget", BUDGET]] as const) {
    const props = defs[name]?.properties;
    if (!props) throw new Error(`describeConfigSchema: no ${name}`);
    for (const [k, text] of Object.entries(docs)) {
      if (!props[k]) throw new Error(`describeConfigSchema: ${name} has no key ${k}`);
      props[k] = { ...props[k], description: text };
    }
  }
  return schema;
}
