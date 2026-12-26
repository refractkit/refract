# JSON
<!-- template: reference -->

The JSON adapter prints the built theme as data, `refract/theme.json`, for a script, a design-token pipeline or any tool that wants your values without parsing CSS. It is **experimental** through 0.2.x: the shape can change in a 0.2.x release, with a changelog note, and the page's CSS and the markup contract do not depend on it.

## Quick start

<a id="rule-json-install"></a>
It is its own package. Install it and add `"json"` to the adapters of `refract.config.ts`, beside `"css"`:

```sh
npm install -D @refractkit/json
```

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

What `use` takes: [Values](../reference/values.md#values-adapters-use).

`refract build` now also writes `theme.json` into `./refract/`. The Theme pages show it too: the JSON tab under each theme example is this file's token part.

<a id="rule-json-prints"></a>
It prints one file, `theme.json`, in the folder of the build (`refract/`; a second JSON instance goes in the folder its `out` names). It writes no CSS, no helpers and no class names; a build with only this adapter still writes `manifest.json` and `diagnostics.json` ([What every build writes](every-build.md)).

## What is in it

<a id="rule-json-keys"></a>
One object with up to seven keys (`fonts` is there only when the theme has font faces):

| Key | Holds |
| --- | --- |
| `version` | the format version of the file (`0` while it is experimental) |
| `rootSize` | the root font size in px, which `rem` values are measured against |
| `modes` | each mode with its `values` and its `default` |
| `registry` | the query unit, the breakpoints, containers, states and axes, in the order the build uses them |
| `fonts` | each font family with its faces |
| `tokens` | every token, by its path in the theme (`"colors.brand"`, `"layout.spacing.sm"`) |
| `rules` | every owner's rules (a component's parts, the globals) as data: conditions, declarations and the token each one reads, with no class names |

<a id="rule-json-tokens"></a>
A token prints its default value and nothing else (a token with a breakpoint entry also lists them in `responsive`, as `[{ condition, value }]`, each value resolved like the default), in the shapes of DTCG 2025.10: a colour is `{ colorSpace, components, alpha, hex }`, a length is `{ value, unit }`. For a theme with `colors: { brand: "#4c6ef5" }` and `layout: { spacing: { sm: 8 } }`, the `tokens` key is:

```json
{
  "colors.brand": {
    "value": { "colorSpace": "srgb", "components": [0.298, 0.4314, 0.9608], "alpha": 1, "hex": "#4c6ef5" }
  },
  "layout.spacing.sm": {
    "value": { "value": 8, "unit": "px" }
  }
}
```

(The file itself is indented one value to a line; the lists are folded here.)

## Options

<a id="rule-json-options"></a>
Write the adapter as `{ use: "json", … }` to add what a tool may need. The keys every adapter takes are in the [config reference](../reference/config.md#keys-of-every-adapter); `minify` and `banner` change nothing here, because the file is always written indented and JSON has no comments. The JSON adapter's own options:

<!-- config-docs: adapter:json -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `meta` | `boolean` | `false` (the value only) | Print each token's kind, description, extensions, source, alias and derivation beside its value. |
| `modes` | `boolean` | `false` | Print each token's per-mode values (`values`: one entry per distinct non-default value, with the combinations `in` that hold it). |
<!-- /config-docs -->

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "json", modes: true }],
} satisfies RefractConfig;
```

With `modes: true`, a surface written `["#ffffff", "#0e1117"]` prints its light value as `value` and the dark one as `values: [{ value: { … "hex": "#0e1117" }, in: [{ theme: "dark" }] }]`. `meta: true` adds each token's kind, description, extensions, source path, the token it aliases and how it was derived.

## Not the same as DTCG

<a id="rule-json-vs-dtcg"></a>
`theme.json` is Refract's own data: it keeps the registry and the rules, and nothing in it is meant for a design tool. To hand your tokens to Figma or another tool that reads the DTCG standard, use [DTCG](dtcg/export.md). To read a design tool's file back, [DTCG import](dtcg/import.md) has `refract import`.

## Common mistakes

### Adding `json` without installing it

The config is `adapters: ["css", "json"]` with `@refractkit/json` missing. The other instances still print and the build exits 1.

```txt
error[adapter.not-installed] adapters[1]: the adapter "json" is not installed (the package is @refractkit/json): the instance json writes nothing; install it: npm install -D @refractkit/json; or remove the instance
```

## Next steps

- [DTCG export](dtcg/export.md): The same tokens in the standard design tools read.
- [What every build writes](every-build.md): The files of a build.
- [Write an adapter](custom/write-an-adapter.md): A format of your own.
- [Config](../reference/config.md#json): Every option.
