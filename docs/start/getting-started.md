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
- adds the theme's CSS import to your root layout or entry: `import "@refract-theme/theme.css"`;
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

### 3. Add a component

<a id="rule-first-component"></a>
A component with one part writes its `css` directly on the component. Add `ref` to the import and a
`components` block:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5", text: "#1f2937", surface: "#ffffff" },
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

<a id="rule-css-camelcase"></a>
`css` takes CSS properties in camelCase. A token is `ref("…")`; any other value is a literal.

<a id="rule-axes-value-map"></a>
`axes` lists the component's own variations. Written as a value map, each value holds what it changes, its paint
included, and the first value is the default.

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
css: 1.6 kB, 0.5 kB gzip, 0.4 kB brotli, 4 rules
floor (Refract's output): Chrome 111, Safari 15.4, Firefox 113
token types: theme.tokens.d.ts
wrote 12 files to ./refract (104 ms)
variable names: npx refract check --list=variables (or "tokens" in ./refract/manifest.json)
0 errors, 1 note
```

<a id="rule-variable-list"></a>
`npx refract check --list=variables` lists every variable the build printed, with its value.

The button's rules in `refract/theme.css`, inside the theme's layers:

```css output
.acme-button {
  padding-block: var(--acme-spacing);
  padding-inline: var(--acme-spacing);
  border: none;
}

.acme-button:where(:not([data-acme-button-kind]), [data-acme-button-kind="solid"]) {
  background: var(--acme-color-brand);
  color: var(--acme-color-surface);
}

.acme-button:where([data-acme-button-kind="soft"]) {
  background: var(--acme-color-surface);
  color: var(--acme-color-brand);
}
```

The default value, `solid`, also applies when the attribute is absent. Colours print as `oklch()`: the build converts
the hex you wrote.

What you see: a button in the brand blue with white text, 4px padding (the spacing value `init` wrote; set
`layout.spacing` to 8 and it grows), and with `kind="soft"` white with blue text.

A plain HTML page has no bundler: `init` adds `<link rel="stylesheet" href="/refract/theme.css">` to it, so serve the
folder with any static server (the link is root-relative, so opening the file from disk won't load it).

## Next

- [The first hour](first-hour.md): shades, a dark value, type and spacing scales, the config, changing colours at
  runtime.
- [Glossary](glossary.md): the words these pages use.
- [CLI reference](../reference/cli.md).
