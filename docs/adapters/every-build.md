# What every build writes

Whatever adapters a build prints, it also writes the same few files: the manifest, the raw theme, the diagnostics and the token types. They belong to the build, not to an adapter, and they exist even when the only adapter is JSON or DTCG. This page lists them and then reads `manifest.json` key by key. The files of one adapter are on its own pages; [How adapters work](how-adapters-work.md) shows the whole folder.

| File | Load it | More |
| --- | --- | --- |
| `manifest.json` | by tools, or by `createHelpers` on a page with no bundler | [below](#the-manifest), [Helpers](css/helpers.md#createhelpers) |
| `raw.js`, `raw.d.ts` | in a theme that `extends` this one | [below](#rule-file-raw) |
| `diagnostics.json` | never by the page: the build report | [below](#rule-file-diagnostics) |
| `.refract-files` | never: the ledger of the last build | [below](#rule-file-ledger) |
| `theme.tokens.d.ts` | by TypeScript, for `ref("…")` | [below](#rule-file-tokens-types) |

## The files

<a id="rule-file-tokens-types"></a>
One file is written outside the folder: `theme.tokens.d.ts`, the types of the theme's token paths (for `ref("…")`), beside `theme.ts`. It is gitignored with the folder.

<a id="rule-file-manifest"></a>
`manifest.json`: the contract as data, described [below](#the-manifest). Every build with at least one adapter writes it, so a build with only the JSON or the DTCG adapter has it too.

<a id="rule-file-raw"></a>
`raw.js` and `raw.d.ts`: the raw theme the folder was built from, so an app can `extends` it.

<a id="rule-file-diagnostics"></a>
`diagnostics.json`: what the contract leaves out: the rules each part and token owner has (`rules`), and the parts, axis
values and utilities that have none (`noRules`). It holds no selectors. It is for tools and is not an export.

<a id="rule-file-ledger"></a>
`.refract-files`: the list of the files the last build wrote, one path a line.

<a id="rule-file-package"></a>
`package.json`: only when `link` or `package` is set in the config, which makes the folder a package.

<a id="rule-file-schemas"></a>
`@refractkit/core` exports the JSON Schemas of `manifest.json` and `diagnostics.json`, versioned and unversioned:
`@refractkit/core/manifest.v1.schema.json`, `@refractkit/core/manifest.schema.json`,
`@refractkit/core/diagnostics.v1.schema.json` and `@refractkit/core/diagnostics.schema.json`.

<a id="rule-file-empty-adapters"></a>
With `adapters: []` the build prints no CSS and no JavaScript: it checks the theme and writes the token types and the type declarations of the import alias (`index.d.ts`, `components/*.d.ts`), for a monorepo's theme package.


## The manifest

The examples are for an app named `acme-web` (prefix `acme`) with this theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#4c6ef5" }, text: "#1f2937", surface: ["#ffffff", "#0e1117"] },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing"), paddingInline: ref("layout.spacing"), border: "none" },
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand"), color: ref("colors.surface") } },
          soft: { css: { background: ref("colors.surface"), color: ref("colors.brand") } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

<a id="rule-manifest-contract"></a>
`manifest.json` is the markup contract for class-based outputs, and the same data tools read: it lists every component,
part, axis and token whatever adapters printed. The format of its keys is the stable contract from 0.2.0. It is
always written, also under `--only`.

<a id="rule-manifest-empty-keys"></a>
Every top-level key is always there; an empty one prints `{}` or `[]` (`fonts: []`, `peers: {}`), so a reader needs no
`??`. The one exception is `variables`, which is absent when the theme has none.

<a id="rule-manifest-version"></a>
`manifest`: the format version, `1`.

<a id="rule-manifest-theme"></a>
`theme`: the theme's `name`, the `prefix` (one setting for classes, attributes and variables), the `strategy` (how the
classes are printed; `composed`, one class per part, is the default), the `root`
(`:root` or `:host`) and the `layers`, the theme's cascade layer names in order, so your own CSS can be ordered against
them.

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
`presets` and `utilities` are always `{}` in 0.2.0: neither is built yet.

<a id="rule-manifest-structures"></a>
`structures.<domain>.<kind>.<name>`: the structures, the layout classes core generates (layout's columns, stacks, grids
and container; each is an owner of rules, as a part is), in the same
shape as a part: `anchor`, `className`, `attributes`, `axes`.

<a id="rule-manifest-tokens"></a>
`tokens`: each token path to its CSS variable name and its `kind`: `"colors.brand": { "variable": "--acme-color-brand",
"kind": "color" }`. A token that prints no variable has `"variable": null`. The variable name is the same in every build,
whatever adapters are configured.

<a id="rule-manifest-variables"></a>
`variables`: every variable the build prints that is not a token (a generated part variable, a component's own variable, a
private padding variable), each as `{ name, kind, owner }`.

<a id="rule-manifest-peers"></a>
`peers`: every package the generated modules import, with the version range they need. It is `{}` when no output imports
a package, as for the CSS adapter alone.

<a id="rule-manifest-outputs"></a>
`outputs.<adapter>`: one entry per adapter instance the build printed: its `adapter`, its `subpath` and `subpaths` (the
keys it adds to the folder's exports, main first), its `options` (the adapter's defaults first, then what the config
wrote) and, for an adapter with its own markup contract, that `contract`.

<a id="rule-manifest-profile"></a>
Every entry carries its `$description` and its source as `$extensions["com.refractkit.profile"]`
(`{ source: "<raw path>" }`), so docs and design tools read them from here.

A trimmed `manifest.json` of the build above:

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

## More

- [How adapters work](how-adapters-work.md): the output folder and the alias.
- [CSS › Helpers](css/helpers.md): the typed helpers that read this contract.
- [Config](../reference/config.md): the keys that decide what a build writes.
