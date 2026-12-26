# CSS: Options
<!-- template: reference -->

The CSS adapter works with no options; these are the ones it has, with a small example of each: what to write, and what changes in the output.

Reach for one when the defaults are not what your app wants: a smaller file, a file per component, a stylesheet a human reads. Every example is a build of a small theme with the option set.

<a id="rule-css-install"></a>
The adapter is the package `@refractkit/css`, and the one a build prints when the config names none. Name it in `adapters` to give it options: `{ use: "css", files: "components" }`.

<a id="rule-css-options"></a>
Write the adapter as an object to set an option. The keys every adapter takes (`name`, `theme`, `out`, `skip`, `minify`, `banner`) are in the [config reference](../../reference/config.md#keys-of-every-adapter); these are the CSS adapter's own. The words `tokens` (`"used"`, `"all"`), `files` (`"components"`), `values` (`"baked"`) and `shadow` (`"inherit"`, `"isolated"`) take, and what each does, are in [Values](../../reference/values.md#values-adapters-tokens):

<!-- config-docs: adapter:css -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `files` | `"components"` | not set | `components`: also print a file per component. |
| `values` | `"baked"`, `{ baked: { <mode>: string } }` | not set | `baked`: print literal values resolved at the defaults, or { baked: { &lt;mode&gt;: &lt;value&gt; } } for one combination. **Not built yet:** `"baked"` and its object form (arrives in a later 0.2 release); the instance prints nothing (`adapter.not-yet`). |
| `sourceMap` | `boolean` | `false` | Write a source map back to the raw theme's paths. **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev` and `refract build --watch`, for a css or scss instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
| `shadow` | `"inherit"`, `"isolated"` | not set | Print a sheet for shadow roots: inherit (no root defaults) or isolated (rooted at :host). **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `prefix` | `string` | not set | A prefix for this instance's output (a shadow: isolated sheet needs its own). **Not built yet:** the option (arrives in a later 0.2 release); skipped with a warning, an error with `--strict`. |
| `derivations` | `boolean` | `true` | Print derivations.js (the theme's derivation data and functions, for retheme) from the first css instance. Default: true; false turns it off. |
| `tokens` | `"used"`, `"all"`, `{ keep: string[] }` | used in an app build with content, all with package or link, or with no content | `used` prints only the tokens a rule, an alias, a structure or a scanned file reads (and what they read); all prints every token; { keep: [paths or globs] } is used plus every token the entries match (\* one segment, \*\* any depth). |
<!-- /config-docs -->

## One example for each option

The examples use this theme, a button with two kinds:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      apply: "py-sm px-md border-none",
      axes: {
        kind: {
          solid: { apply: "bg-brand text-surface" },
          soft: { apply: "bg-surface text-brand" },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

### `files`

`files: "components"` prints a file per component beside `theme.css`:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", files: "components" }],
} satisfies RefractConfig;
```

What `files` takes: [Values](../../reference/values.md#values-adapters-files).

What `use` takes: [Values](../../reference/values.md#values-adapters-use).

The build writes `refract/components/button.css` and keeps the tokens, the reset and the page rules in `refract/theme.css`. How an app loads them is in [Loading less](loading-less.md#load-a-file-per-component).

### `forcedColors`

`forcedColors: true` prints the fix for forced-colors mode, the mode where the system replaces your colours with its own palette and drops backgrounds and shadows. Each part that paints a background and has no border or outline gets a transparent 1px edge, which the mode paints in its own colour; a focus ring drawn with a shadow gets a transparent outline as wide as the ring. The button here paints a background:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", forcedColors: true }],
} satisfies RefractConfig;
```

```css
@layer refract.env.parts {
  @media (forced-colors: active) {
    .acme-button:where(:not([data-acme-button-kind]), [data-acme-button-kind="solid"]),
    .acme-button:where([data-acme-button-kind="soft"]) {
      outline: 1px solid transparent;
      outline-offset: -1px;
    }
  }
}
```

The build's summary then names Safari 16.4 as the floor, for `forced-colors`.

### `readable`

`readable: true` adds a comment after each value that is an expression, with the value it comes to. It is on in `refract dev` and `refract build --watch` for a CSS instance that does not set it, and off in a plain `refract build`; `minify: true` never prints it. It is for reading the file, not for shipping it. For a spacing scale that follows its base:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, live: true } },
} satisfies RawThemeInput;
```

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", readable: true }],
} satisfies RefractConfig;
```

```css
--acme-spacing: 4px;
--acme-spacing-sm: calc(var(--acme-spacing) * 2); /* ≈ 8px */
--acme-spacing-md: calc(var(--acme-spacing) * 4); /* ≈ 16px */
```

### `derivations`

`derivations: false` leaves out `derivations.js`, the module `retheme` imports. A theme that derives something (a ladder, a scale, a role) has one, and it is not small: about 20 kB (7.5 kB gzip) for a theme with one colour ladder. An app that never calls `retheme` can drop it:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", derivations: false }],
} satisfies RefractConfig;
```

The build then writes no `derivations.js` or `derivations.d.ts`, and `@refract-theme/derivations` is gone: [`retheme`](helpers.md#change-a-seed-at-run-time-retheme) needs it. The CSS is the same.

### `tokens`

A default build trims the tokens. It scans every text file of the project (not `node_modules`, `dist` or the folders `refract` writes), and the CSS prints only the tokens a rule, an alias or one of those files reads, with what they read, and says how many it left out. `tokens: "all"` prints every token, and `tokens: { keep: […] }` keeps the paths or globs you name on top of the used ones (`*` is one segment, `**` any depth). Only `content: []` turns the scan off, and then every token prints. A stylesheet that reads only `--acme-color-brand`, with the button above:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  content: ["./src/**/*.css"],
  adapters: [{ use: "css", tokens: { keep: ["colors.text"] } }],
} satisfies RefractConfig;
```

```txt
tokens: 5 of 7 printed (2 unread; content scan: walk, 3 files; tokens: "all" keeps them, tokens: { keep } keeps some; refract check --list=trimmed names them)
```

The file count in that line is your project's own, and `refract check --list=trimmed` names the 2 left out. With no `tokens` set it prints 4 of the 7 (the button reads the brand, the surface and the two spacings, and your stylesheet the brand); `tokens: "all"` prints all 7. With no `content` at all the build scans the whole project, as it does here; `content: []` is the one setting that reads no file, and every token prints. The default in the table above reads "used in an app build with content": in 0.2.0 that is every build with the scan on, and `all` is the default of a build with `package` or `link`, with `content: []`, or when the scan read no file. The same trim is in [Build config](../../theme/build-config.md#set-a-size-budget), and [Loading less](loading-less.md#print-fewer-tokens) says what the scan cannot see.

### `prefix`

`prefix` is not built yet: in 0.2.0 it is skipped with a `build.not-yet` warning (an error with `--strict`) and changes nothing. It is meant for the sheet of a shadow root. A second instance with `prefix: "lite"` prints the same `--acme-…` names as the first. Leave it out.

## Print the theme twice

<a id="rule-css-options-example"></a>
A second instance with its own `name` prints the same theme again beside the first, for a shorter file to ship or a copy for another tool. This config also prints a file per component and every token, not only the ones a file reads:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [
    { use: "css", files: "components", tokens: "all", forcedColors: true },
    { use: "css", name: "lite", minify: true, banner: "Acme theme" },
  ],
} satisfies RefractConfig;
```

<a id="rule-css-lite-folder"></a>
The first instance writes at the top of the folder (`refract/theme.css`, `refract/components/button.css`); `lite` writes `refract/lite/theme.css` and `refract/lite/css-data.json`, and the helpers stay with the first instance. `minify: true` also drops the comment of a `readable` build, which is on in `refract dev` and `refract build --watch` and off in a plain `refract build`. Each instance writes its own `fonts.css`, so a second instance's folder is complete.

<a id="rule-css-out-tree"></a>
`out` puts an instance's stylesheet under another folder of the output. With `{ use: "css", name: "web", out: "web" }` beside the first instance the output is:

```txt
refract/theme.css          the first instance
refract/css-data.json
refract/fonts.css
refract/index.js           the helpers stay at the top, with the first instance
refract/web/theme.css      the instance with out: "web"
refract/web/css-data.json
refract/web/fonts.css
```

## Messages

<a id="rule-css-messages"></a>
The messages a CSS instance gives, with what to do. Every code links its entry in [Messages](../../reference/messages.md).

| Code | Level | When | What to do |
| --- | --- | --- | --- |
| [`css.not-yet`](../../reference/messages.md#css-not-yet) | warning | a rule or a token the adapter cannot write yet (a state or a structured value it has no form for) is left out, or a brand has no island file to print; the message says which | give it a value the adapter can write, or remove it to silence the message |
| [`css.no-form`](../../reference/messages.md#css-no-form) | warning | a token uses a function or expression the CSS printer has no form for, so it is left out of `theme.css` | give it a value the adapter can write, or remove the token |
| [`css.brand-selector`](../../reference/messages.md#css-brand-selector) | note | a brand with its own `selector` also prints as that rule, repeating its block (the message gives the bytes) | nothing to do; remove the `selector` to apply the brand by `data-<prefix>-brand` only |
| [`css.fonts-base-doubled`](../../reference/messages.md#css-fonts-base-doubled) | warning | `fontsBase` repeats a folder the face's `src` has | drop the folder from `fontsBase` or from the `src` ([Loading less](loading-less.md#rule-css-fonts-base)) |
| [`config.tokens-used-without-scan`](../../reference/messages.md#config-tokens-used-without-scan) | note | `tokens: "used"` with `content: []`, so there is no scan to read | write the files that read variables in `content`, or remove `tokens` |
| [`config.tokens-keep-unmatched`](../../reference/messages.md#config-tokens-keep-unmatched) | warning | a `keep` entry matches no token | fix the path or the glob, or remove the entry |
| [`adapter.not-yet`](../../reference/messages.md#adapter-not-yet) | error | `values: "baked"` ([Values](../../reference/values.md#values-adapters-values)) is set: the instance prints nothing and the build exits 1 | remove `values` for now |
| [`build.not-yet`](../../reference/messages.md#build-not-yet) | warning | `sourceMap`, `shadow` or `prefix` is set (an error with `--strict`) | remove it; it changes nothing in 0.2.0 |

## Common mistakes

### An option the adapter does not have

The config is `adapters: [{ use: "css", forcedcolors: true }]`; a misspelt key is an error that lists the keys the adapter takes.

```txt
refract.config.ts: error[config.adapter-option] adapters[0].forcedcolors: css takes no option "forcedcolors"; its options are name, theme, out, skip, minify, banner, files, values, sourceMap, forcedColors, readable, shadow, prefix, derivations, tokens
```

### A value the option does not take

The config is `adapters: [{ use: "css", tokens: "some" }]`.

```txt
refract.config.ts: error[shape.wrong-form] adapters[0].tokens: tokens takes "used", "all" or { keep: [...] }; write tokens: "used" to print only the tokens something reads, tokens: "all", or tokens: { keep: ["colors.brand.**"] }
```

## Next steps

- [Start](start.md): The three things most apps need, with no option set.
- [Configure adapters](../configure-adapters.md): `name`, `theme`, `out` and several instances.
- [Loading less](loading-less.md): A file per component, fonts, a page with no bundler.

### Reference

- [Config](../../reference/config.md#css): Every option, with the keys every adapter takes.
