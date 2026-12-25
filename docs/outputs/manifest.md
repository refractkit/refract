# Manifest and helpers

`manifest.json` key by key, and the typed helpers that return a part's class and attributes. The files of the build are in the [Overview](overview.md); the app side of modes and `retheme` is in [Switching themes](switching-themes.md). The examples are for an app named `acme-web` (prefix `acme`) with this theme:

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

## Which helper do I call

| Where the markup is written | Call | Section |
| --- | --- | --- |
| JSX (React, Preact) | the component helper, spread: `{...button({ kind: "soft" })}` | [typed helpers](#the-typed-helpers) |
| Vue, Svelte, Lit, Angular | `toAttrs(button({ … }))` for `class` and attributes | [outside JSX](#outside-jsx-toattrs-tohtml-and-apply) |
| A server template or an HTML string | `toHtml(button({ … }))` | [outside JSX](#outside-jsx-toattrs-tohtml-and-apply) |
| The DOM, from a script | `apply(element, button({ … }))` | [outside JSX](#outside-jsx-toattrs-tohtml-and-apply) |
| A script tag, with no bundler | `createHelpers(manifest)` | [`createHelpers`](#createhelpers) |
| Plain HTML | no helper: write the class and attributes | [the manifest](#the-manifest) |

## The manifest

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

## The typed helpers

<a id="rule-helper-part"></a>
A component's module has a callable default export. `button({ kind: "soft" })` is `button.root({ kind: "soft" })`; the
other parts of a component are on it by name. A helper takes the component's axes as flat props, an optional second
argument of overrides (in 0.2.0 only `instance`, which places a parent's instance part on this component's root:
`button.root({ kind: "solid" }, { instance: rail.itemFilled() })`), and returns `{ className, …attributes }` to spread onto the element. A wrong value is a type
error.

```tsx
import button from "@refract-theme/components/button";

export const Save = () => <button {...button({ kind: "soft" })}>Save</button>;
```

```txt
{"className":"acme-button","data-acme-button-kind":"soft"}
```

<a id="rule-helper-default-axis"></a>
An axis at its default value, or a missing prop, writes no attribute: `button()` is `{ className: "acme-button" }`.

<a id="rule-helper-classname"></a>
A `className` prop is appended after the part's own classes and never replaces them:
`button({ kind: "solid", className: "wide" })` gives `className: "acme-button wide"`.

<a id="rule-helper-boolean"></a>
An on/off component axis (`axes: { elevated: [true] }`) takes a boolean: `true` writes the attribute with an empty value,
and `false` or a missing prop writes none.

<a id="rule-helper-responsive"></a>
A responsive axis takes a value or a breakpoint map, `size: "sm" | { base?: "sm", md?: "md" }`. `base` writes the plain
attribute and a breakpoint writes its own `-<bp>` attribute.

<a id="rule-helper-data"></a>
Data on the helper: `button.root.anchor`, `button.root.className` and `button.root.attributes` (every attribute the part
can carry). A module's own data sits under `$` keys: `button.$axes`, `button.$modes` and `button.$part("root")`. `$part(name)` returns a part's helper by the theme's own name
(`$part("header-cell")`) and warns in development on an unknown name; `lookup(map, name)`, returned by `createHelpers`,
is the same lookup over any map and returns `undefined` for an unknown name.

```tsx
import button from "@refract-theme/components/button";

export const names = [button.root.anchor, button.root.attributes, button.$axes.kind.values];
```

```txt
acme-button ["data-acme-button-kind","data-acme-theme"] ["solid","soft"]
```

<a id="rule-helper-scope-moved"></a>
`scope({ … })`, `scope("blue")`, `elements.<name>(…)`, `portalHost` and `portalProps` are in [Switching themes](switching-themes.md#set-a-mode-or-a-brand-with-scope): they set a mode or a brand on any element, and carry a scope into portalled content.

<a id="rule-helper-structure"></a>
A theme with layout columns also has a structure module. `layout.columns.col({ span: { base: 6, md: 4 }, offset: { md: 2 } })`
returns the `acme-col` class with `data-acme-col-span-md="4"` and `data-acme-col-offset-md="2"` (and `base` writes
`data-acme-col-span`), and `layout.container()` returns the container class. A structure's values are attributes, so its
`className` is fixed.

<a id="rule-helper-selector"></a>
`selector(part, props?)` returns a CSS selector for a part, for scripts. A default value also matches the missing
attribute. A component counts as its root part.

```ts
import button from "@refract-theme/components/button";
import { selector } from "@refract-theme";

export const soft = selector(button.root, { kind: "soft" });
export const solid = selector(button, { kind: "solid" });
```

```txt
.acme-button[data-acme-button-kind="soft"]
.acme-button:not([data-acme-button-kind]), .acme-button[data-acme-button-kind="solid"]
```

<a id="rule-helper-dev-warnings"></a>
In development an unknown part or value warns and in production it is ignored. Each warning sits behind its own
`process.env.NODE_ENV !== "production"` check, so a bundler's define drops it.

## Outside JSX: `toAttrs`, `toHtml` and `apply`

<a id="rule-to-attrs"></a>
`toAttrs(result)` returns `{ class, …attributes }` for Vue, Svelte, Lit, Angular and attribute builders. It takes a part,
`scope()` or `elements.<name>()` result.

<a id="rule-to-html"></a>
`toHtml(result)` prints an escaped attribute string for templates and server rendering.

<a id="rule-apply"></a>
`apply(element, result)` adds the classes and sets or removes the listed attributes on an element, leaving its other
classes alone.

```ts
import button from "@refract-theme/components/button";
import { apply, toAttrs, toHtml } from "@refract-theme";

const result = button({ kind: "soft" });

export const attrs = toAttrs(result);
export const html = toHtml(result);
export const stop = () => apply(document.querySelectorAll("button")[0]!, result);
```

```txt
{"class":"acme-button","data-acme-button-kind":"soft"}
class="acme-button" data-acme-button-kind="soft"
```

## `createHelpers`

<a id="rule-create-helpers"></a>
`createHelpers(manifest)` builds the same helpers from the data of `manifest.json`, for script tags, several themes in one
bundle and micro-frontends. It returns `{ components, scope, portalHost, portalProps, lookup, selector, toAttrs, toHtml,
apply }`; each component is callable as its root and carries its parts and the `$` data. The parts and props are not
typed, because the data is read at run time.

```ts
import { createHelpers } from "@refract-theme";

export async function loadHelpers() {
  const manifest: object = await (await fetch("/refract/manifest.json")).json();
  const { components, scope } = createHelpers(manifest);
  return { soft: components["button"]!({ kind: "soft" }), dark: scope({ theme: "dark" }) };
}
```

<a id="rule-create-helpers-no-global"></a>
There is no global `init()` and no provider.

