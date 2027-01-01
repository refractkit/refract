# CSS: Options
<!-- template: guide -->

The CSS adapter works with no options; these are the ones it has, with a small example of each: what to write, and what changes in the output.

Reach for one when the defaults are not what your app wants: a smaller file, a file per component, a stylesheet a human reads. Every example is a build of a small theme with the option set.

<a id="rule-css-install"></a>
The adapter is the package `@refractkit/css`, and the one a build prints when the config names none. Name it in `adapters` to give it options: `{ use: "css", files: "components" }`.

<a id="rule-css-options"></a>
Write the adapter as an object, `{ use, … }` ([the values `use` takes](../../reference/values.md#values-adapters-use)), to set an option. The keys every adapter takes (`name`, `theme`, `out`, `skip`, `minify`, `banner`) are in the [config reference](../../reference/config.md#keys-of-every-adapter); these are the CSS adapter's own. The words `tokens` (`"used"`, `"all"`), `files` (`"components"`), `values` (`"baked"`) and `shadow` (`"inherit"`, `"isolated"`) take, and what each does, are in [Values](../../reference/values.md#values-adapters-tokens):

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

## One example for each option

The examples use this theme, a button with two kinds:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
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

[`files: "components"`](../../reference/values.md#values-adapters-files) prints a file per component beside `theme.css`:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", files: "components" }],
} satisfies RefractConfig;
```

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

`readable: true` adds a comment after each value that is an expression, with the value it comes to. It is on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins for a CSS instance that does not set it, and off in a plain `refract build`; `minify: true` never prints it. It is for reading the file, not for shipping it. For a spacing scale that follows its base:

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

`derivations: false` leaves out `derivations.js`, the module `retheme` imports. A theme that derives something (a ladder, a scale, a role) has one, and it is not small: about 16 kB (7 kB gzip) for a theme with one colour ladder. An app that never calls `retheme` can drop it:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", derivations: false }],
} satisfies RefractConfig;
```

The build then writes no `derivations.js` or `derivations.d.ts`, and `@refract-theme/derivations` is gone: [`retheme`](helpers.md#change-a-seed-at-run-time-retheme) needs it. The CSS is the same.

### `tokens`

A default build trims the tokens. It scans every text file of the project (not `node_modules`, `dist`, logs, or any folder a Refract build wrote, the old ones too), and once a file reads a variable by its whole name, the CSS prints only the tokens a rule, an alias or one of those files reads, with what they read, and says how many it left out. `tokens: "all"` prints every token, and `tokens: { keep: […] }` keeps the paths or globs you name on top of the used ones (`*` is one segment, `**` any depth). Only `content: []` turns the scan off, and then every token prints. A stylesheet that reads only `--acme-color-brand`, with the button above:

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

The file count in that line is your project's own, and `refract check --list=trimmed` names the 2 left out. With no `tokens` set it prints 4 of the 7 (the button reads the brand, the surface and the two spacings, and your stylesheet the brand); `tokens: "all"` prints all 7. With no `content` at all the build scans the whole project, as it does here; `content: []` is the one setting that reads no file, and every token prints. The table above says the default is "used in an app build with content"; today the scan is on unless `content: []`, and the default is `all` with `package`, `link` or `content: []`, or when the scan read no file. The same trim is in [Build config](../../theme/build-config.md#set-a-size-budget), and [Loading less](loading-less.md#print-fewer-tokens) says what the scan cannot see.

### `shadow` and `prefix`

A stylesheet of the page doesn't style what is inside a shadow root, so a web component needs a sheet of its own there. Add another instance for it:

- `shadow: "inherit"` ([both values](../../reference/values.md#values-adapters-shadow)) is for components of your own page. The sheet holds the rules and no values on a root: the variables reach into the shadow root from the page, with the values its modes and brands give them.
- `shadow: "isolated"` is for a component that brings its own theme to a page that may have another. The sheet holds everything, with `:host` as its root. Give it a `prefix` of its own.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [
    { use: "css" },
    { use: "css", name: "shadow", shadow: "inherit" },
    { use: "css", name: "widget", shadow: "isolated", prefix: "widget" },
  ],
} satisfies RefractConfig;
```

`refract/shadow/theme.css` and `refract/widget/theme.css` are the two sheets. Put the one you need in the shadow root, as a `<link>` or an adopted stylesheet. The classes are the same in every sheet (`.acme-button`), so the part helpers (`button()`) write the markup for all of them. [`scope()`](helpers.md) writes the page's mode attributes; write an isolated sheet's own by hand.

`prefix` renames the variables and the mode attributes of one instance, and nothing else: here `--widget-color-brand` and `data-widget-theme`. Beside the page's sheet, an isolated one without its own prefix warns (`config.shadow-prefix`), because the page's rules also match the host element and win there.

Things to know:

- **Modes of an isolated sheet** are set on the host or inside it (`<my-widget data-widget-theme="dark">`). With no attribute it follows the system, not the page's choice. Put the page's own mode attributes around the host, not on it: their colours would win over the sheet's. So would those of a brand with its own `selector`, which keeps its name in every sheet.
- **A utility class with a mode** (`dark:…`) reads the attribute, and a sheet with `inherit` can't see one outside the shadow root. The build warns (`css.shadow-outside`). Values that change with a mode do reach in.
- **An [island](../../theme/brands.md)** goes inside the shadow root: its attribute on an element there, and the instance's own file (`refract/shadow/scopes/ocean.css`) beside the sheet. On the host of an isolated sheet the attribute does nothing. Around an `inherit` sheet, its variables reach in and its changed rules don't; the build warns of that too.
- **Font faces** work only in the page: load `fonts.css` there, also for an isolated sheet.
- **An element rule on `html` or `body`** matches nothing in a shadow root. What `globals.themeSurface` sets is on the host of an isolated sheet, and so is a rule on `:root`.

`derivations.js` is for the page only, so it stands beside the page's sheet: [`retheme`](helpers.md#change-a-seed-at-run-time-retheme) changes the page's variables, which an `inherit` sheet then shows.

When the whole build is for shadow roots, write `root: ":host"`, and the `prefix`, at the top of the config instead. An instance's `shadow` wins over `root`. The css and scss adapters take it; the styled-components adapter doesn't yet.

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
`out` puts an instance's stylesheet under another folder of the output; the helpers stay at the top with the first instance. [Configure adapters](../configure-adapters.md#rule-adapters-where) has the tree of each adapter. With `{ use: "css", name: "web", out: "web" }` beside the first instance, the output is `refract/theme.css` and `refract/css-data.json` for the first, `refract/web/theme.css` and `refract/web/css-data.json` for `web` (each instance also writes its own `fonts.css` when the theme has font faces), and `refract/index.js` once.

## Messages

<a id="rule-css-messages"></a>
The config's [`messages`](../../reference/config.md#change-a-messages-level) can switch off or raise the adapter's `css.` codes. What the CSS adapter says is on [Messages](../../reference/messages.md): [`css.not-yet`](../../reference/messages.md#css.not-yet) and [`css.no-form`](../../reference/messages.md#css.no-form) when a rule or a token has no CSS form yet and is left out, [`css.brand-selector`](../../reference/messages.md#css.brand-selector) (a brand with its own `selector` repeats its block), [`css.fonts-base-doubled`](../../reference/messages.md#css.fonts-base-doubled) ([`fontsBase`](loading-less.md#rule-css-fonts-base) repeats a folder), [`config.tokens-used-without-scan`](../../reference/messages.md#config.tokens-used-without-scan) and [`config.tokens-keep-unmatched`](../../reference/messages.md#config.tokens-keep-unmatched) for [`tokens`](#tokens), [`adapter.not-yet`](../../reference/messages.md#adapter.not-yet) for `values: "baked"` ([Values](../../reference/values.md#values-adapters-values): an error, the build exits 1) and [`build.not-yet`](../../reference/messages.md#build.not-yet) for `sourceMap`. For shadow roots: [`config.shadow-prefix`](../../reference/messages.md#config.shadow-prefix), [`css.shadow-outside`](../../reference/messages.md#css.shadow-outside) and [`css.no-derivations`](../../reference/messages.md#css.no-derivations).

## Common mistakes

### An option the adapter does not have

A misspelt key is an error that lists the keys the adapter takes.

```ts config fails config.adapter-option
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", forcedcolors: true }],
} satisfies RefractConfig;
```

```txt
refract.config.ts: error[config.adapter-option] adapters[0].forcedcolors: css takes no option "forcedcolors"; its options are name, theme, out, skip, minify, banner, files, values, sourceMap, forcedColors, readable, shadow, prefix, derivations, tokens
```

### A value the option does not take

```ts config fails shape.wrong-form
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "css", tokens: "some" }],
} satisfies RefractConfig;
```

```txt
refract.config.ts: error[shape.wrong-form] adapters[0].tokens: tokens takes "used", "all" or { keep: [...] }; write tokens: "used" to print only the tokens something reads, tokens: "all", or tokens: { keep: ["colors.brand.**"] }
```

## Next steps

- [Start](start.md): The three things most apps need, with no option set.
- [Configure adapters](../configure-adapters.md): `name`, `theme`, `out` and several instances.
- [Loading less](loading-less.md): A file per component, fonts, a page with no bundler.

### Reference

- [Config](../../reference/config.md#css): Every option, with the keys every adapter takes.
