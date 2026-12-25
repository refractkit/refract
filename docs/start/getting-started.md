# Getting started

Refract turns one theme file into CSS: variables for your tokens, one class per component, and attributes for a
component's variations. This page sets it up and gets you to a styled button in about ten minutes. The
[first hour](first-hour.md) goes on from there.

## Setup

You need Node 22.18 or later, and an app: Next.js, Vite, a plain HTML page, or a workspace monorepo
([monorepo setup](../guides/monorepo-deploy-docker.md)).

<a id="rule-init-one-command"></a>
Run one command in the app's folder:

```sh
npx @refractkit/core init
```

Under pnpm or Yarn PnP, use `pnpm dlx` or `yarn dlx` instead of `npx`.

<a id="rule-init-change-list"></a>
`init` lists every change before it writes it, and `--dry-run` writes nothing. It:

- detects the framework (Next.js, Vite, or a plain page) and the package manager;
- installs `@refractkit/core` and the CSS adapter `@refractkit/css` as dev dependencies;
- writes `theme.ts`, the one file you edit;
- runs the first build into `./refract/`;
- adds `refract build` before your app's scripts (`prebuild`, and `prepare` for a fresh clone) and wraps `dev` as
  `refract dev -- <your dev command>` when that command is a plain one;
- adds the theme's CSS import to your root layout or entry: `import "@refract-theme/theme.css"` (and `import "@refract-theme/fonts.css"` after it when the theme has font faces);
- adds `/refract/` and `*.tokens.d.ts` to `.gitignore`;
- adds the `@refract-theme` alias to the tsconfig that checks your app.

<a id="rule-init-rerun"></a>
Running `init` again keeps your theme and finishes whatever is missing, so a run that stopped halfway, or a fresh
clone, is repaired by running it again.

<a id="rule-template-rules"></a>
**Read `init`'s warnings.** A fresh create-next-app or create-vite stylesheet has rules on elements
(`* { padding: 0 }`, `button { … }`) that beat the theme's layers. `init` warns and names them. Delete them from an
untouched template, or keep them as defaults under the theme: wrap them in `@layer app { … }` and put
`@layer app, refract;` at the top of the first stylesheet, before the theme import. `init` edits no stylesheet
itself.

## Ten minutes to a styled button

### 1. The theme `init` wrote

The examples on these pages are for an app named `acme-web`.

<a id="rule-init-values-only"></a>
`theme.ts` holds plain values: a brand colour, a text and a surface colour, a font, and a spacing value. No
generator, mode or component.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

<a id="rule-prefix"></a>
The prefix comes from the name in the `package.json` beside the config, which is your app's (`acme-web` → `acme`);
`init` prints it. Every class, attribute and variable starts with it. Set `prefix` in a config to choose another.

### 2. Use a token in your CSS

<a id="rule-token-variable"></a>
Each token is a CSS variable, for example in `app/globals.css` or `src/index.css`:

```css
.hero {
  color: var(--acme-color-brand);
  padding: var(--acme-spacing);
}
```

### Variable names

<a id="rule-variable-names"></a>
A variable's name is `--<prefix>-<kind>-<rest>`, where the kind is the one Tailwind v4 uses for the same thing (`color`,
`font`, `text`, `spacing`, `radius`), not the theme key's name, and the path below it follows in kebab case. A name you
can't derive from the table is in `npx refract check --list=variables`. For this theme:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: { base: 16, sm: 14, lg: 20 } },
  layout: { spacing: { base: 4, sm: 8, md: 16 } },
  components: {
    card: {
      parts: { root: { css: { padding: "1rem" } }, header: { css: { fontWeight: 600 } } },
      axes: { tone: { plain: { css: { opacity: 1 } }, muted: { css: { opacity: 0.7 } } } },
    },
  },
} satisfies RawThemeInput;
```

the tokens print as:

```css output
:root {
  --acme-color-brand: oklch(0.5896 0.2054 268.6184);
  --acme-font: system-ui, sans-serif;
  --acme-text: 1rem;
  --acme-text-sm: 0.875rem;
  --acme-text-lg: 1.25rem;
  --acme-spacing: 4px;
  --acme-spacing-sm: 8px;
  --acme-spacing-md: 16px;
}
```

| In `theme.ts` | Prints | Rule |
| --- | --- | --- |
| `colors.brand` | `--acme-color-brand` | `colors` is `color`; a shade adds its label (`--acme-color-brand-700`) |
| `typography.fontFamily` | `--acme-font` | the family has no step |
| `typography.fontSize` (the base) | `--acme-text` | `fontSize` is `text` |
| `typography.fontSize.lg` (a step) | `--acme-text-lg` | the step name follows |
| `layout.spacing` (the base) | `--acme-spacing` | |
| `layout.spacing.md` (a step) | `--acme-spacing-md` | |
| `components.card.parts.header` | class `acme-card-header` | `<prefix>-<component>-<part>`; the `root` part is just `acme-card` |
| `components.card.axes.tone` | attribute `data-acme-card-tone` | `data-<prefix>-<component>-<axis>`, its values as written |

```html
<article class="acme-card" data-acme-card-tone="muted">
  <header class="acme-card-header">Title</header>
</article>
```

### 3. Add a component

<a id="rule-first-component"></a>
A component with one part writes its rules directly on the component. `apply` takes utility words that read your
theme's tokens. Give `spacing` two steps, because a word names a step and the plain `spacing: 4` has none, then add a
`components` block:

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

<a id="rule-apply-words"></a>
A word is a utility name and a token path, joined by `-`: `py-sm` is the block padding from `layout.spacing.sm`,
`bg-brand` is the background from `colors.brand`, `text-surface` is the text colour from `colors.surface`. A word the
theme doesn't have is an error; it suggests the nearest word, or lists the tokens the utility reads (`bg-primary`:
`bg reads colors: brand, text, surface`).

<a id="rule-axes-value-map"></a>
`axes` lists the component's own variations. Written as a value map, each value holds what it changes, its paint
included, and the first value is the default.

<a id="rule-css-camelcase"></a>
The same button in `css` is the other way, for a property no word covers. `css` takes CSS properties in camelCase. A
token is `ref("…")`; any other value is a literal. Add `ref` to the import:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing.sm"), paddingInline: ref("layout.spacing.md"), borderStyle: "none" },
      axes: {
        kind: {
          solid: { css: { backgroundColor: ref("colors.brand"), color: ref("colors.surface") } },
          soft: { css: { backgroundColor: ref("colors.surface"), color: ref("colors.brand") } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

The two forms print the same rules; the rest of this page uses the first.

### 4. Write the markup

<a id="rule-part-markup"></a>
Every component part is one class; each axis is an attribute on it:

```html
<button class="acme-button" data-acme-button-kind="soft">Save</button>
```

In React, write `className`. Or use the typed helper the build writes, which adds types and checks the values, for
example in `src/Save.tsx`:

```tsx
import button from "@refract-theme/components/button";

export function Save() {
  return <button {...button({ kind: "soft" })}>Save</button>;
}
```

### 5. Build and look

<a id="rule-build-artifact"></a>
`npm run dev` (the `dev` script `init` wrapped) rebuilds the theme on every save; where `init` didn't wrap it, run
`npx refract dev -- <your dev command>`. `npm run build` runs `refract build` first. The output goes to `./refract/`, a build artifact: regenerated on every build, never
committed.

```txt
css: 1.7 kB, 0.5 kB gzip, 0.4 kB brotli, 4 rules
floor (Refract's output): Chrome 111, Safari 15.4, Firefox 113
token types: theme.tokens.d.ts
wrote 12 files to ./refract (104 ms)
variable names: npx refract check --list=variables (or "tokens" in ./refract/manifest.json)
0 errors, 1 note
```

<a id="rule-variable-list"></a>
`npx refract check --list=variables` lists every variable the build printed, with its value. The files in `./refract/` are in [How adapters work](../adapters/how-adapters-work.md).

The button's rules in `refract/theme.css`, inside the theme's layers:

```css output
.acme-button {
  padding-block: var(--acme-spacing-sm);
  padding-inline: var(--acme-spacing-md);
  border-style: none;
}

.acme-button:where(:not([data-acme-button-kind]), [data-acme-button-kind="solid"]) {
  background-color: var(--acme-color-brand);
  color: var(--acme-color-surface);
}

.acme-button:where([data-acme-button-kind="soft"]) {
  background-color: var(--acme-color-surface);
  color: var(--acme-color-brand);
}
```

The default value, `solid`, also applies when the attribute is absent. Colours print as `oklch()`: the build converts
the hex you wrote.

What you see: a button in the brand blue with white text, 8px padding above and below and 16px at the sides (change
`sm` and `md` in `layout.spacing` and it follows), and with `kind="soft"` white with blue text.

### A plain page without a bundler

<a id="rule-plain-page"></a>
A plain HTML page has no bundler, so it links the build's files itself. `init` adds the first link; serve the folder
with any static server (the links are root-relative, so opening the file from disk won't load them). Your own sheet goes
after the theme's, and your own script is a module:

```html
<link rel="stylesheet" href="/refract/theme.css">
<link rel="stylesheet" href="/site.css">
<button class="acme-button" data-acme-button-kind="soft">Save</button>
<script type="module" src="/site.js"></script>
```

`site.css` can use the variables from [Variable names](#variable-names) and, being unlayered, wins over the theme's
layers. In `site.js`, a script that changes colours at runtime imports `retheme` from the file the build wrote beside
`theme.css`, `/refract/derivations.js` (it exists once the theme derives something, as a ladder does):

```html
<script type="module">
  import { retheme } from "/refract/derivations.js";
  retheme.apply(document, { colors: { brand: "#e8590c" } });
</script>
```

<a id="rule-plain-page-watch"></a>
There is no dev server in a plain page's scripts, so run `npx refract build --watch` in a second terminal while you
edit: it rebuilds `./refract/` when the theme or the config changes, and a reload shows it. When the page needs only
colours known at build time, [`brands`](first-hour.md#a-brand-on-a-section) needs no script at all.

## Next

- [The first hour](first-hour.md): shades, a dark value, type and spacing steps, the config, changing colours at
  runtime.
- [Who is Refract for?](who-is-it-for.md): which pages and levels fit you, from a solo developer to a design-system team.
- [CSS › Start](../adapters/css/start.md): the import, a class in your markup and a variable of your own, in three steps.
- [Writing a theme](../theme/README.md): every part of the theme file, from the smallest form up.
- [Adapters](../adapters/how-adapters-work.md): the files a build writes, and [CSS](../adapters/css/your-css.md) (your CSS beside the theme, layers, bundlers), the [typed helpers and switching modes and brands](../adapters/css/helpers.md) and the [manifest](../adapters/every-build.md#the-manifest).
- [Glossary](glossary.md): the words these pages use.
- [CLI reference](../reference/cli.md).
