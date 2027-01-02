# Config
<!-- template: reference -->

Every key of `refract.config.ts`: what it takes, its default, what it does, and the options of each adapter. The tables below are generated from the config's source. For when a setting is worth making and which level of a project it belongs to, read [Build config](../theme/build-config.md); this page is the lookup.

The JSON and DTCG adapters are their own packages, so this example needs `npm install -D @refractkit/json @refractkit/dtcg` (the `css` adapter is `@refractkit/css`; the table under [Adapters](#adapters) names each package).

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "acme",
  themes: ["./theme.ts"],
  adapters: ["css", { use: "json", modes: true }, { use: "dtcg", profile: true }],
  budget: { css: "40kB" },
  messages: { "value.mapped-count": "off" },
} satisfies RefractConfig;
```

## Find a key by task

| You want to | Key | Entry |
| --- | --- | --- |
| change the prefix of every class and variable | `prefix` | [Top-level keys](#rule-config-top) |
| print into another folder, or under another import alias | `out`, `alias` | [Top-level keys](#rule-config-top) |
| build more than one theme, or a child of a base | `themes` | [Theme entries](#rule-config-entry) |
| add a theme's include files | `include` on a theme entry | [Theme entries](#rule-config-entry) |
| print JSON, DTCG or another adapter beside the CSS | `adapters` | [Adapters](#rule-config-adapters) |
| print the CSS twice, two ways | `adapters` with a `name` each | [Keys of every adapter](#rule-config-shared) |
| print a CSS file per component | `files: "components"` on the `css` instance | [CSS](#rule-config-css), [`files`](values.md#values-adapters-files) |
| keep every token in the CSS, or only the ones the app reads | `tokens` on the `css` instance, `content` | [CSS](#rule-config-css) |
| accept that an adapter does not print something | `skip` | [Keys of every adapter](#rule-config-skip) |
| fail the build when the CSS is too big | `budget` | [Set a size budget](#rule-config-budget) |
| silence or raise one message | `messages` | [Change a message's level](#rule-config-messages) |
| use a CSS property the build does not know | `cssProperties` | [Use a new CSS property](#rule-config-css-properties) |
| ship the output as a package | `link`, `package` | [Top-level keys](#rule-config-top), [Ship the output as a package](../adapters/ship-a-package.md) |
| write a DTCG file Refract can read back | `profile` on the `dtcg` instance | [DTCG](#rule-config-dtcg) |

## Writing the file

<a id="rule-config-when"></a>
You need no config for one theme printed to CSS: every key has a default, and `refract init` writes a config only when a choice needs one (a prefix your package name cannot give, another adapter). Add the file when you want to change a key below.

<a id="rule-config-file"></a>
The file sits next to `package.json`, as `refract.config.ts`, `refract.config.js` or `refract.config.json`. It is plain data: the default export is an object. In TypeScript, write `satisfies RefractConfig` so the editor completes the keys and a wrong one is an error before you build. Node runs the file without a build step, so it uses erasable syntax only (no enums, no namespaces). A JSON config can name the schema in `$schema` for the same hover text in the editor ([Editor setup](../start/your-framework.md#editor-setup)).

<a id="rule-config-checked"></a>
`refract build` reads the config first. A key outside the tables is an error that names the nearest key; a value of the wrong shape says what it expects. The build collects every problem of the file in one pass.

## Top-level keys

<a id="rule-config-top"></a>
Every key is optional. With no `themes`, the build uses the first of `theme.ts`, `theme.js` and `theme.json` in the project folder (two of them is an error naming both); the default below is the usual case. What each value of `strategy`, `additions`, `brands` and `messages` does is in [Values](values.md#values-strategy).

<!-- config-docs: top -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `$schema` | `string` | not set | The JSON Schema's URL, for editor completion. |
| `prefix` | `string` | derived from the name in the package.json beside the config file | The prefix of every class, attribute and variable. Empty for unprefixed names. |
| `strategy` | `"composed"`, `"atomic"` | `"composed"` | How components print in every class-based adapter: one class per part (composed, the default) or shared single-declaration classes beside it (atomic, experimental: the CSS and SCSS adapters print it; another prints composed and says so). |
| `root` | `string` | `":root"` | The theme root selector: :root, or :host for shadow DOM. |
| `out` | `string` | `"refract"` | The first unscoped theme's output folder. Under package or link the folder is theme/out and the package is written to &lt;out&gt;/manifest. |
| `alias` | `string` | `"@refract-theme"` | The import alias of the first unscoped theme's output. |
| `link` | `true`, `string` | not set | Write the output as a linked package: true for @refractkit/manifest, or the package's name. Not with package. |
| `raw` | `boolean` | `true` with package or link, false in an app build | Write raw.js and raw.d.ts (the raw theme, for an app that extends it). |
| `package` | `string` | not set | Write the output as a published, versioned package under this name. Not with link. |
| `fontsBase` | `string` | not set | The deploy root put before every root-absolute font URL. |
| `content` | `string[]` | not set | Files the build scans for var(--&lt;prefix&gt;-…) (a CSS build prints only the tokens something reads). Not written: every text file of the project (git-ignored files, node\_modules, dot-folders outside git, every folder that holds a Refract output, binaries and logs left out). Written globs ADD to that and may point into node\_modules or a sibling package ("../ui/src/\*\*"); a "!glob" entry leaves files out; [] turns the scan off. |
| `additions` | `"note"`, `"error"` | `"note"` | What an unscoped child's addition not marked $new: true is: a note (default) or an error. |
| `brands` | `"mode"`, `"island"` | `"mode"` | How a theme's brands print: as a mode in the main sheet (default) or as islands. |
| `themes` | `(string or theme entry)[]` | `[{ theme: "./theme.ts" }]` | The themes to build: theme file paths or package names, or entries. The first unscoped entry takes out and alias. |
| `adapters` | `(string or adapter instance)[]` | `[{ use: "css" }]` | The adapter instances to print with: names, or { use, ...options }. An empty list prints no CSS or JS: the theme is checked and only its token types and the declarations of the import alias are written (a monorepo's theme package). |
| `budget` | `budget` | not set | Size budgets for the output. They warn unless strict is true. |
| `messages` | `map of code to level` | not set | Changes a message code's level: off, note, warning or error. A code that is an error can't be lowered. |
| `cssProperties` | `string[]` | not set | New CSS properties the build does not know yet, in camelCase (["itemFlow"]). A name listed here is never reported as a typo. |
| `strictTokens` | `boolean` | `true` | Type ref() as the generated token paths only, so an unknown path is a TypeScript error. |
<!-- /config-docs -->

<a id="rule-config-top-notes"></a>
Three things the table does not say:

- `content`: not writing it scans the whole project, and only `content: []` turns the scan off ([Print fewer tokens](../adapters/css/loading-less.md#print-fewer-tokens)).
- `fontsBase` is the deploy root, not the fonts folder ([example](../adapters/css/loading-less.md#rule-css-fonts-base)).
- `$schema`: a JSON config can name the schema of the config, `"$schema": "./node_modules/@refractkit/core/schema/refract-config.schema.json"`; a build accepts the key. [Editor setup](../start/your-framework.md#editor-setup) has this and the other two lines an editor needs. The schema's `$id` is `https://refractkit.com/schema/config.json`.

### Change a message's level

<a id="rule-config-messages"></a>
`messages` maps a message code to `off`, `note`, `warning` or `error` ([Values](values.md#values-messages)); a code that is an error cannot be lowered. With `messages: { "value.mapped-count": "off" }` the note about colours mapped into sRGB is no longer printed, and the count at the end of `refract check` has one note fewer than without the key. A theme entry's `messages` wins over the top-level one. The code to write, and whether it can be lowered, is in [Messages](messages.md). A word before the dot that is not an area is `config.message-code` (an error), a code of an area that this version does not have is `config.message-unknown` (a warning), and lowering an error is `config.message-level`.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  messages: { "value.mapped-count": "off" },
} satisfies RefractConfig;
```

### Use a new CSS property

<a id="rule-config-css-properties"></a>
The build knows the CSS properties by name, so that `colr` is an error and not a line the browser drops. A property newer than that
list gives a warning, or an error when its name is a letter or two from another one. List it, in camelCase, and it gets neither:

```ts config
export default {
  cssProperties: ["itemFlow"],
};
```

The list holds for every theme of the config, and for `css`, keyframes and transitions alike. Vendor-prefixed names need no entry. This list is the only way to let such a name through: `messages` cannot lower an error.
It is read from the config of the project that builds, not from a theme you extend: a child of a published theme lists the new names that theme uses too.

## Theme entries

<a id="rule-config-entry"></a>
`themes` takes a theme file path, a package name that exports a theme, or an entry with these keys. The first unscoped entry takes the top-level `out` and `alias`. `route` is `"island"` or `"mode"` ([Values](values.md#values-themes-route)). Several themes, a child of a base and a brand as an island are on [Build config](../theme/build-config.md#several-themes) and [Child themes](../theme/child-themes.md).

<!-- config-docs: entry -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `name` | `string` | the file name | The theme's name: its brand value, its folder name and what an adapter's theme names. |
| `theme` | `string`, `object` | required | The path of the theme file, the name of a package that exports one (@acme/base), or the raw theme itself. |
| `route` | `"island"`, `"mode"` | not set | Makes the entry a scoped child: island (a file of its own) or mode (inside the main sheet). |
| `selector` | `string` | not set | One class or attribute selector that also applies a mode-routed brand. Only with route: mode. |
| `include` | `string[]` | ["src/\*\*/\*.theme.ts"] on the first unscoped theme | Paths and globs of include files (components and domain mixins), merged into the theme before the build. A `!` entry leaves files out; node\_modules, dist, build, .next, out and the output folders are never searched by a glob. Order: the entries as written, the files of one entry in path order (codepoint); that is the CSS order of their components. refract build --json lists the files read in summary.themes[].includes. |
| `out` | `string` | not set | This theme's output folder (a further unscoped theme). |
| `alias` | `string` | not set | This theme's import alias (a further unscoped theme). |
| `package` | `string` | not set | Publish this theme's output as a package under this name. |
| `additions` | `"note"`, `"error"` | not set | As the top-level additions, for this theme. |
| `brands` | `"mode"`, `"island"` | not set | As the top-level brands, for this theme. |
| `messages` | `map of code to level` | not set | As the top-level messages, for this theme (this entry's wins). |
<!-- /config-docs -->

## Budget

<a id="rule-config-budget"></a>
`budget` sets size limits for the output. A budget over its limit is a warning; with `strict: true` it fails the build.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  budget: { css: "1kB" },
} satisfies RefractConfig;
```

For the 2.9 kB theme of the [CLI](cli.md) page this prints `theme.ts: warning[build.budget] config.budget.css in theme: css prints 2,943 B of CSS in theme.css and the component files, 1,943 B over 1kB; the costliest are layer refract.tokens (1,611 B), …`; with `strict: true` the same message is an error and the run exits 1.

<!-- config-docs: budget -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `css` | `string` | not set | The largest size of the main CSS output (theme.css and every component file), in kB ("120kB"); a kB is 1000 bytes. |
| `classAtoms` | `number` | not set | The most shared classes one part may carry under `strategy: "atomic"`. |
| `strict` | `boolean` | `false` | Make every budget a build failure. |
<!-- /config-docs -->

## Adapters

<a id="rule-config-adapters"></a>
`adapters` lists what the build prints. Each entry is a name (`"css"`; the eight names, and which are built, are in [Values](values.md#values-adapters-use)), a package or a path, or an object `{ use: "css", ...options }` for an instance with options. The default is `["css"]`. The same adapter can be written twice, with a `name` each, to print one theme two ways; [Outputs](../adapters/configure-adapters.md#rule-adapters-key) shows how the folder is laid out.

<a id="rule-config-adapters-built"></a>
These adapters take part in 0.2. An instance of one that is not built yet fails the build with `adapter.not-yet` and writes nothing; the other instances still print. Take the instance out of the config until the adapter arrives.

<!-- config-docs: adapters -->
| `use` | In 0.2 | Package | Options beyond the shared keys |
| --- | --- | --- | --- |
| `css` | built | `@refractkit/css` | `files`, `values`, `sourceMap`, `forcedColors`, `readable`, `shadow`, `prefix`, `derivations`, `tokens` |
| `scss` | built | `@refractkit/scss` | `files`, `values`, `sourceMap`, `forcedColors`, `readable`, `derivations` |
| `styled-components` | built | `@refractkit/styled-components` | `js`, `forcedColors`, `readable` |
| `json` | built | `@refractkit/json` | `meta`, `modes` |
| `dtcg` | built | `@refractkit/dtcg` | `for`, `partial`, `profile` |
| `react-native` | no: a later 0.2 release | not published | none |
| `swift` | no: a later release | not published | none |
| `kotlin` | no: a later release | not published | none |
<!-- /config-docs -->

### Keys of every adapter

<a id="rule-config-shared"></a>
These keys are valid on any instance. `minify` and `banner` act on the text adapters (CSS); the JSON and DTCG adapters accept them and print the same files.

<!-- config-docs: shared -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `use` | `string` | required | The adapter: css, scss, styled-components, json, dtcg, react-native, or a package. |
| `name` | `string` | not set | The instance's name and its subpath ./&lt;name&gt;/\*. Needed for a second instance of one adapter. |
| `theme` | `string` | every theme that has an output folder, each into its own | The name of the themes entry this instance builds from. |
| `out` | `string` | not set | A folder under the theme's output this instance prints into. |
| `skip` | `string[]` | not set | Features, conditions and token kinds this instance accepts not printing. |
| `minify` | `boolean` | `false` | Minify the printed output. |
| `banner` | `string` | not set | A comment put at the top of every printed file. |
<!-- /config-docs -->

<a id="rule-config-instance-theme"></a>
`theme`: an instance with no `theme` prints every theme of the config, each into its own folder; with a name it prints that theme only ([Configure adapters](../adapters/configure-adapters.md#rule-instances-theme)). `out` of a DTCG instance moves its `dtcg/` folder with it ([the trees](../adapters/configure-adapters.md#rule-adapters-where)).

<a id="rule-config-skip"></a>
`skip` lists what an instance accepts not printing, by name: a token kind (`color`, `length`, `number`, `string`, `shadow`, `transition`, `gradient`, `animation`, `keyframes`, `strokeStyle`, `ratio`, `fontFamily`, `fontWeight`, `lineHeight`, `textTransform`, `integer`, `opacity`, `time`, `easing`), a condition kind (`state`, `aria`, `axis`, `mode`, `at`, `container`, `data`, `env`, `has`, `within`) or a feature (`rules`, `utilities`, `pseudoElements`, `instanceParts`); what each leaves out is in [Values](values.md#values-adapters-skip). A name outside those is an error (`adapter.skip-unknown`) that lists the names. Skipping something the adapter prints is a warning (`adapter.skip-supported`), because anything that references it then dangles; skipping what it cannot print is a note (`adapter.skipped`) saying what is left out. This JSON instance leaves the rules out and keeps the tokens:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "json", skip: ["rules"] }],
} satisfies RefractConfig;
```

### CSS

<a id="rule-config-css"></a>
[`css`](../adapters/css/options.md) writes `theme.css` and the files beside it. Its options (the words `tokens`, `files`, `values` and `shadow` take are in [Values](values.md#values-adapters-tokens)):

<!-- config-docs: adapter:css -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `files` | `"components"` | not set | `components`: also print a file per component. |
| `values` | `"baked"`, `{ baked: { <mode>: string } }` | not set | `baked`: print literal values resolved at the defaults, or { baked: { &lt;mode&gt;: &lt;value&gt; } } for one combination. **Not built yet:** `"baked"` and its object form (arrives in a later 0.2 release); the instance prints nothing (`adapter.not-yet`). |
| `sourceMap` | `boolean` | `false` | Write a source map back to the raw theme's paths. **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins, for a css, scss or styled-components instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
| `shadow` | `"inherit"`, `"isolated"` | not set | Print a sheet for shadow roots: inherit (no root defaults) or isolated (rooted at :host). |
| `prefix` | `string` | not set | A prefix for this instance's output (a shadow: isolated sheet needs its own). |
| `derivations` | `boolean` | `true` | css, scss: print derivations.js (the theme's derivation data and functions, for retheme) once, beside the page's sheet. Default: true; false turns it off. |
| `tokens` | `"used"`, `"all"`, `{ keep: string[] }` | `used` | `used` prints only the tokens a rule, an alias, a structure or a scanned file reads (and what they read); all prints every token; { keep: [paths or globs] } is used plus every token the entries match (\* one segment, \*\* any depth). Under package or link, or with no scan (content: []), every token is printed. |
<!-- /config-docs -->

### SCSS

<a id="rule-config-scss"></a>
[`scss`](../adapters/scss/reference.md) writes a Sass module in `scss/`. Its options:

<!-- config-docs: adapter:scss -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `files` | `"components"` | not set | `components`: the theme entry leaves the components out; load each one's file yourself. |
| `values` | `"baked"`, `{ baked: { <mode>: string } }` | not set | `baked`: print literal values resolved at the defaults, or { baked: { &lt;mode&gt;: &lt;value&gt; } } for one combination. **Not built yet:** `"baked"` and its object form (arrives in a later 0.2 release); the instance prints nothing (`adapter.not-yet`). |
| `sourceMap` | `boolean` | `false` | Write a source map back to the raw theme's paths. **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins, for a css, scss or styled-components instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
| `derivations` | `boolean` | `true` | css, scss: print derivations.js (the theme's derivation data and functions, for retheme) once, beside the page's sheet. Default: true; false turns it off. |
<!-- /config-docs -->

### JSON

<a id="rule-config-json"></a>
[`json`](../adapters/json.md) writes `theme.json`. Its options:

<!-- config-docs: adapter:json -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `meta` | `boolean` | `false` (the value only) | Print each token's kind, description, extensions, source, alias and derivation beside its value. |
| `modes` | `boolean` | `false` | Print each token's per-mode values (`values`: one entry per distinct non-default value, with the combinations `in` that hold it). |
<!-- /config-docs -->

### DTCG

<a id="rule-config-dtcg"></a>
[`dtcg`](../adapters/dtcg/export.md) (experimental) writes the DTCG 2025.10 file set. Its options:

<!-- config-docs: adapter:dtcg -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `for` | `"figma"` | plain DTCG 2025.10 | `figma` prints the files Figma's variables import takes, into ./figma/: one complete file per mode, lengths in px, times in s, one font name. |
| `partial` | `boolean` | `false` (the merged theme) | For a child theme (extends), write only the tokens the child set, for a tool that reads them on top of the parent's export. |
| `profile` | `boolean` | `false` (plain DTCG 2025.10) | Add Refract's profile (`com.refractkit.profile`) to the files, so an import gives back the same raw theme (generators, derivations, combinations, the registry, the owners). |
<!-- /config-docs -->

### styled-components

<a id="rule-config-styled"></a>
[`styled-components`](../adapters/styled-components/reference.md) writes the `styled/` modules. Its options:

<!-- config-docs: adapter:styled-components -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `js` | `boolean` | not set | Print JavaScript with .d.ts files (default) or TypeScript sources (false). |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins, for a css, scss or styled-components instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
<!-- /config-docs -->

### React Native

<a id="rule-config-notbuilt"></a>
`react-native` is not built yet (`swift` and `kotlin` are further out). An instance does not print until its adapter is built.

## Next steps

- [Build config](../theme/build-config.md): When each setting is worth making.
- [Adapters](../adapters/how-adapters-work.md): What each adapter prints and how you use it.
- [CLI](cli.md): The commands and their flags. No flag overrides a key; `--strict` and `budget.strict` are two switches (the first raises not-built warnings to errors, the second fails a budget).
- [Messages](messages.md): Every code, to write in `messages`.
