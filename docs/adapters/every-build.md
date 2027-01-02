# What every build writes
<!-- template: guide -->

Whatever adapters a build prints, it also writes the same few files: the manifest, the diagnostics and the token types, plus a `package.json` whenever it writes any `.js` file (and the raw theme, with `package` or `link`).

They belong to the build, not to an adapter, so they exist even when the only adapter is JSON or DTCG, and a tool reads one contract whatever was printed. This page lists them and then reads `manifest.json` key by key; the files of one adapter are on its own pages, and [How adapters work](how-adapters-work.md) shows the whole folder.

The examples are for an app named `acme-web` (prefix `acme`) whose theme has a brand ladder, a text colour, a light and dark surface, a 16 px font, a spacing of 4 and one `button` component with a `kind` axis of `solid` and `soft`.

Beside those, each adapter adds its own files: `css` adds `theme.css`, `index.js`, `components/<name>.js` (the typed helpers, with `.d.ts` files), `_runtime.js` (what the helpers share) and `css-data.json`; `json` adds `theme.json`; `dtcg` adds `dtcg/base.tokens.json`, `dtcg/theme.resolver.json` and, for each mode value that changes a token, `dtcg/theme.dark.tokens.json`. The picture groups them.

<!-- diagram: every-build -->

| File | Load it | More |
| --- | --- | --- |
| `manifest.json` | by tools, or by `createHelpers` on a page with no bundler | [below](#the-manifest), [Helpers](css/helpers.md#use-the-helpers-in-a-script-tag) |
| `raw.js`, `raw.d.ts` | only with `package` or `link` (or `raw: true`): in a theme that `extends` this one | [below](#rule-file-raw) |
| `diagnostics.json` | never by the page: the build report | [below](#rule-file-diagnostics) |
| `.refract-files` | never: the ledger of the last build | [below](#rule-file-ledger) |
| `theme.tokens.d.ts` | by TypeScript, for `ref("…")` | [below](#rule-file-tokens-types) |

## Quick start

Run a build and read the manifest, the contract of the output as data:

```sh
npx refract build
cat refract/manifest.json
```

The sections below list the files and read the manifest key by key.

## The files

<a id="rule-file-tokens-types"></a>
One file is written outside the folder: `theme.tokens.d.ts`, the types of the theme's token paths (for `ref("…")`), beside `theme.ts`. It is gitignored with the folder.

<a id="rule-file-manifest"></a>
`manifest.json`: the contract as data, described [below](#the-manifest). Every build with at least one adapter writes it, so a build with only the JSON or the DTCG adapter has it too.

<a id="rule-file-raw"></a>
`raw.js` and `raw.d.ts`: the raw theme the folder was built from, so an app can `extends` it. They are written with `package` or `link`; an app build leaves them out unless the config says `raw: true`, and `raw: false` leaves them out of a package.

<a id="rule-file-package"></a>
<a id="rule-file-package-json"></a>
`package.json`: written whenever the build writes `.js` files. It is `{ "type": "module", "sideEffects": ["**/*.css", "**/*.scss"] }`, so a bundler leaves out the modules a page doesn't use, and Node reads them as modules and prints no `MODULE_TYPELESS_PACKAGE_JSON` warning. With `link` or `package` set in the config the package is written to a folder of its own, `<out>/manifest/`, with a whole package.json; the task is [Ship the output as a package](ship-a-package.md). A `package.json` that is already there and is not in `.refract-files` is yours: the build leaves it and prints a note when it lacks `"type": "module"` or `"sideEffects"`. A `.js` file an adapter prints must therefore do nothing by being imported: a bundler drops an import whose names aren't used.

<a id="rule-file-diagnostics"></a>
`diagnostics.json`: what the contract leaves out. It is for tools and is not an export; its schema is in [the schemas](#rule-file-schemas). Four keys:

| Key | Holds |
| --- | --- |
| `diagnostics` | the format version, `1` |
| `rules` | the rules each part and token owner has, with their conditions and sources |
| `noRules` | the parts, axis values and utilities that have none |
| `size` | what `budget` reads, in `size.instances.<name>` for each adapter instance: `files`, `layers` and `components` (bytes and rules of each), a `total`, `tokens`, one entry per token block (`{ "file": "theme.css", "selector": ":root", "declarations": 21, "raw": 1016 }`), and, only when the instance prints [utility classes](../theme/utility-classes.md#switch-the-families-on), `utilities` (`classes` and `raw` bytes in all, `plain` and `prefixed` apart, the same for each family in `families`, and `shared`, the bytes of those layers outside the class rules (the layer and at-rule lines and the whitespace between the rules, which is most of it in a pretty sheet; a minified sheet has little), so that the families and `shared` add up to `raw`); `alternatives` and `rebuildCosts` beside it are the build's own checks. `rebuildCosts` holds, each only when it applies: `brandRebuildsMain` (`{ brands }`: a brand change rebuilds the main sheet, because every brand's values are folded into it), `deepestDepth` (`{ depth, islands }`: how deep the island layers nest, and which islands) and `paddingRenumbers` (a list of `{ mode, padLines, values }`: the padded modes, with the padding lines each prints) |

<a id="rule-file-ledger"></a>
`.refract-files`: the list of the files the last build wrote, one path a line.

<a id="rule-file-schemas"></a>
`@refractkit/core` exports the JSON Schemas of `manifest.json` and `diagnostics.json`, versioned and unversioned:
`@refractkit/core/manifest.v1.schema.json`, `@refractkit/core/manifest.schema.json`,
`@refractkit/core/diagnostics.v1.schema.json` and `@refractkit/core/diagnostics.schema.json`.

<a id="rule-file-empty-adapters"></a>
With `adapters: []` the build prints no CSS and no JavaScript: it checks the theme and writes the token types and the type declarations of the import alias (`index.d.ts`, `components/*.d.ts`), for a monorepo's theme package.

## The manifest

<a id="rule-manifest-contract"></a>
`manifest.json` is the markup contract for class-based outputs, and the same data tools read: it lists every component,
part, axis and token whatever adapters printed. The format of its keys is the stable contract from 0.2.0. It is
always written, also under `--only`.

<a id="rule-manifest-empty-keys"></a>
Every top-level key is always there; an empty one prints `{}` or `[]` (`fonts: []`, `peers: {}`), so a reader needs no
`??`. The one exception is `variables`, which is absent when the theme has none.

<a id="rule-manifest-version"></a>
`manifest`: the format version, `1`. A new key that a reader can ignore keeps the number.

### Read the theme's settings

<a id="rule-manifest-theme"></a>
`theme`: the theme's `name`, the `prefix` (one setting for classes, attributes and variables), the `strategy` (how the
classes are printed; `composed`, one class per part, is the default), the `root`
(`:root` or `:host`) and the `layers`, the theme's cascade layer names in order, so your own CSS can be ordered against
them ([the layer list](css/your-css.md#the-layer-list-at-the-top) says what each is).

<a id="rule-manifest-fonts"></a>
`fonts`: each face with `preload: true` as `{ href, type, family, crossorigin }`, for the framework's
`<link rel="preload">`, plus `brands` when only some brands' family tokens name the face.

<a id="rule-manifest-modes"></a>
`modes`: each registry mode (a [mode](../start/glossary.md#rule-glossary-mode) every element can read, such as `theme`): its `attribute`, its `values`, its `default`, and `bind` (the media condition that selects a
value) and `scheme` where the theme sets them. Values are in the attribute's spelling (kebab-case: `high-contrast`). An
on/off mode prints `values: [false, true]` and `default: false`.

<a id="rule-manifest-breakpoints"></a>
`breakpoints`: each breakpoint in order, name to `{ px, query }`. `query` is the media condition as the CSS prints it
(`"(width >= 768px)"`), ready for `matchMedia`.

<a id="rule-manifest-containers"></a>
`containers`: each named container, name to `{ anchor, type, sizes }`: the class that establishes it, its containment,
and its sizes in px.

### Find a component's class and attributes

<a id="rule-manifest-components"></a>
`components.<name>`: `parts`, `axes`, `modes`, `sets` and `containers`, in the next four rules.

<a id="rule-manifest-parts"></a>
`components.<name>.parts.<part>`: `anchor` (the one class that selects the part, the same in every strategy), `className`
(every class the element carries), `attributes` (every attribute the part can carry: its component's axes and the
registry modes it may set), `styles`, `requires`, `element` (a tag as a string, an object that names a library
component, or `null`), `stateAttributes` and, for an instance part only, `instance`.

<a id="rule-manifest-styles"></a>
`styles` describes what the part styles: `states`, `aria` (attribute names), `data` (attribute names your scripts set,
unprefixed) and `properties`, each CSS property it sets with the `conditions` it sets it under (`base`, or an axis value, as in `kind=soft`; a condition
sits in a band, a fixed place in the cascade order), the `axes` it varies it
by and the variables it `reads`. The order of `properties`, `conditions` and `reads` carries no cascade meaning: treat
them as sets.

<a id="rule-manifest-axes"></a>
`components.<name>.axes.<axis>`: its `attribute` (`data-acme-button-kind`), `values`, `default` and the `parts` that carry
it. A responsive axis also lists `responsive`, breakpoint name to its attribute.

<a id="rule-manifest-component-modes"></a>
`components.<name>.modes`: the registry modes the component reacts to, with the values it has rules for. `sets` is, per
part, the modes it fixes for its subtree, and `containers` the container names a part establishes.

<a id="rule-manifest-elements"></a>
`elements`: global elements that have attributes of their own.

<a id="rule-manifest-scopes"></a>
`scopes.<name>`: each scoped child (a child theme that applies inside one element's subtree: an island, with its own
stylesheet, or a brand-mode child): its `route` (`"island"` or `"mode"`) and its `attributes`, the markup that starts the
scope (`{ "data-df-brand": "blue" }`). An island also has its `depth` and its `file` (`./scopes/blue.css`), the
stylesheet your page loads when it uses it.

<a id="rule-manifest-presets"></a>
`presets` is always `{}` for now: presets are not built yet.

<a id="rule-manifest-utilities"></a>
`utilities.<family>`: what names the [utility classes](../theme/utility-classes.md#override-one-part-from-markup) of a family, for `createHelpers` and your own tools; `{}` when the theme lists none.
`values` says which `values` and `conditions` each group of `properties` takes. The class of one is `<prefix>-`, the condition and a `:` when it has one, then the property's entry in
`properties`, `-` and the value with its dots as `-` (`padding` and `lg` under `md` are `acme-md:p-lg`; an empty entry leaves out its `-` too, and a negative's `-` comes first: `acme--m-lg`).
`exceptions` holds what that rule gets wrong: a value to what stands for it (`"layout.spacing": ""`), `"<property> <value>"` to the whole class, or `"<condition>:"` to its prefix (`"size=base:": "base"`).
Classes that set two properties (`size-md`, `rounded-t-md`) are not listed.
`utilities.mixins` is no family but a list: the paths of the [mixins that print a class](../theme/utility-classes.md#a-mixin-as-a-class), in the order they win, the last one over the others (`["colors.mixins.control"]`). The class is `<prefix>-` and the path without `mixins` (`acme-colors-control`). It is absent when no mixin prints one, so skip the key when you loop over the families.

<a id="rule-manifest-structures"></a>
`structures.<domain>.<kind>.<name>`: the structures, the layout classes core generates (layout's columns, stacks, grids
and container; each is an owner of rules, as a part is), in the same
shape as a part: `anchor`, `className`, `attributes`, `axes`.

### Find a token's variable

<a id="rule-manifest-tokens"></a>
`tokens`: each token path to its CSS variable name and its `kind`: `"colors.brand": { "variable": "--acme-color-brand",
"kind": "color" }`. A token that prints no variable has `"variable": null`; one the tokens trim left out of every sheet keeps its name and has `"trimmed": true`: no sheet declares it. The variable name is the same in every build,
whatever adapters are configured.

<a id="rule-manifest-trim"></a>
The manifest lists every token's name whether or not this build printed it. A token a [default build trimmed](css/loading-less.md#print-fewer-tokens) is still here with its variable name, marked `"trimmed": true` (`"colors.brand.50": { "variable": "--acme-color-brand-50", "kind": "color", "trimmed": true }`), though `theme.css` has no declaration of it. A script that reads variables through the manifest should skip the marked ones; `refract check --list=trimmed` names them, and `tokens: { keep }` on the CSS instance keeps one.

<a id="rule-manifest-variables"></a>
`variables`: every variable the build prints that is not a token (a generated part variable, a component's own variable, a
private padding variable), each as `{ name, kind, owner }`.

### See what was printed

<a id="rule-manifest-peers"></a>
`peers`: every package the generated modules import, with the version range they need. It is `{}` when no output imports
a package, as for the CSS adapter alone.

<a id="rule-manifest-outputs"></a>
`outputs.<adapter>`: one entry per adapter instance the build printed: its `adapter`, its `subpath` and `subpaths` (the
keys it adds to the folder's exports, main first), its `options` (the adapter's defaults first, then what the config
wrote) and, for an adapter with its own markup contract, that `contract`.

<a id="rule-manifest-outputs-example"></a>
An adapter of your own that declares `exports`, `defaults` and `contract` ([the spec](custom/contract.md#rule-spec-optional)) shows up with all three. An instance `plain` that declares the subpath `./tokens.txt`, the default `sep: "="` and the contract `{ format: "plain-1" }`, written in the config with `sep: ":"` and `minify: true`, is listed as:

```json
"plain": { "adapter": "plain", "subpath": "./tokens.txt", "subpaths": ["./tokens.txt"], "options": { "sep": ":", "minify": true }, "contract": { "format": "plain-1" } }
```

`options` lists the `defaults` first, then what the config wrote; `ctx.options` holds the adapter's own keys, and `minify` arrives as `ctx.minify`.

<a id="rule-manifest-profile"></a>
Every entry carries its `$description` and its source as `$extensions["com.refractkit.profile"]`
(`{ source: "<raw path>" }`), so docs and design tools read them from here.

### Read a whole manifest

A trimmed `manifest.json` of that app:

```json
{
  "manifest": 1,
  "theme": { "name": "theme", "prefix": "acme", "strategy": "composed", "root": ":root", "layers": ["refract.tokens", "…"] },
  "fonts": [],
  "modes": {
    "theme": {
      "attribute": "data-acme-theme",
      "values": ["light", "dark"],
      "default": "light",
      "bind": { "dark": "(prefers-color-scheme: dark)" },
      "scheme": { "light": "light", "dark": "dark" }
    }
  },
  "breakpoints": {},
  "containers": {},
  "components": {
    "button": {
      "parts": {
        "root": {
          "anchor": "acme-button",
          "className": "acme-button",
          "attributes": ["data-acme-button-kind", "data-acme-theme"],
          "requires": {},
          "element": null,
          "stateAttributes": {}
        }
      },
      "axes": { "kind": { "attribute": "data-acme-button-kind", "values": ["solid", "soft"], "default": "solid", "parts": ["root"] } },
      "modes": { "theme": ["light", "dark"] },
      "sets": {},
      "containers": {}
    }
  },
  "elements": {},
  "scopes": {},
  "presets": {},
  "structures": {},
  "utilities": {},
  "tokens": { "colors.brand": { "variable": "--acme-color-brand", "kind": "color" }, "layout.spacing": { "variable": "--acme-spacing", "kind": "length" } },
  "peers": {},
  "outputs": { "css": { "adapter": "css", "subpath": "./theme.css", "subpaths": ["./theme.css"], "options": { "files": "single", "values": "live", "forcedColors": false } } }
}
```

<a id="rule-manifest-hand-written"></a>
Under the default strategy a part's class string is its anchor alone, so markup written by hand needs no helper:

```html
<button class="acme-button" data-acme-button-kind="soft">Save</button>
```

## Common mistakes

### Installing the manifest package on its own

`@refractkit/manifest` is a stub that your theme's own linked manifest replaces; imported alone it throws.

```txt
link your theme's manifest: run `refract init`
```

### Building with an empty `adapters` list

`adapters: []` prints no CSS, only the token types and the declarations of the alias, and the build says so.

```txt
note[config.adapters-empty] adapters: adapters is empty: nothing is printed but the token types and the declarations of @refract-theme: the theme is checked (files in the folder that no build wrote are left as they are); write the adapters to print with, or remove the key for the default (css); an empty list is for a monorepo's theme package
```

## Next steps

- [How adapters work](how-adapters-work.md): The output folder and the alias.
- [CSS › Helpers](css/helpers.md): The typed helpers that read this contract.
- [Config](../reference/config.md): The keys that decide what a build writes.
