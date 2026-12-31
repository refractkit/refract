# Getting started

Refract turns one theme file into CSS: variables for your tokens, one class per component, and attributes for a
component's axes, the choices it offers. You write values and component rules once, in `theme.ts`, and the build prints the stylesheet,
the names and the types for your editor, instead of you keeping a stylesheet, a token list and a type file in step by
hand. This page takes you from nothing to a styled button in three steps. The [first hour](first-hour.md) goes on from
there.

You need an app: Next.js, Vite, Astro, Nuxt, SvelteKit, Remix, Angular, a plain HTML page, or a workspace monorepo
([monorepo setup](../guides/monorepo-deploy-docker.md)); [Your framework](your-framework.md) has the line each one needs. A plain page needs a `package.json` first (`npm init -y`) and has no dev server, so
its step 3 is [a page without a bundler](../adapters/css/loading-less.md#use-a-page-with-no-bundler): the `<link>` `init` adds is root-absolute (`/refract/theme.css`), so serve the project folder (`npx serve .`); opening `index.html` from the disk shows no theme. The examples are for an app named `acme-web`.

<a id="rule-what-it-needs"></a>
Refract needs Node 22.18 or later to run `refract`, a browser with Chrome 111, Safari 15.4 or Firefox 113 for the printed CSS ([the floor, and what raises it](../adapters/css/start.md#browser-support)), and, for the typed helpers and the other JavaScript the packages ship, ES2020 (Chrome 80, Safari 13.1, Node 14 and later).

## 1. Run `init`

<a id="rule-init-one-command"></a>
In the app's folder:

```sh
npx @refractkit/core init
```

Under pnpm or Yarn PnP, use `pnpm dlx` or `yarn dlx` instead of `npx`.

`init` lists every change before it writes it (`--dry-run` writes nothing). Then it:

- installs `@refractkit/core` and the CSS adapter, and writes `theme.ts` and a `refract.config.ts`;
- adds the scripts that build the theme: `prepare`, `theme:build`, and `prebuild` when you have a `build` script;
- makes your `dev` rebuild the theme on every save: with a plugin in a Vite or Next 16 app ([Vite](your-framework.md#the-vite-plugin), [Next](your-framework.md#the-next-plugin)), with `refract dev` in front of your command elsewhere, Next 15 included ([Other bundlers](your-framework.md#other-bundlers));
- adds the theme's CSS import to your entry, and runs the first build into `./refract/`.

[What it changes, in full](../reference/cli.md#rule-init-change-list), is in the CLI reference. Run it again at any time: it keeps your theme and finishes whatever is missing.

<a id="rule-init-values-only"></a>
The `theme.ts` it wrote holds plain values: a brand colour, a text and a surface colour, a font and a spacing value.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
} satisfies RawThemeInput;
```

A theme can be TypeScript, JavaScript or JSON. Every theme example on this site has TS · JS · JSON tabs showing the same theme as `theme.ts`, `theme.js` or `theme.json`; pick the one your project uses, and the choice is kept.

<a id="rule-init-choose"></a>
**Choose formats and adapters.** `init` writes TypeScript files and the CSS adapter unless you say otherwise: `--theme-format ts|js|json` picks the theme file, `--config-format ts|js|json` the config file, `--adapter css,scss,styled-components,json,dtcg` the adapters to install and list, and `--starter` starts from the starter theme. For example `npx @refractkit/core init --theme-format json --adapter css,dtcg`. `npx @refractkit/core init --help` lists every flag with its values and default; [the CLI reference](../reference/cli.md#rule-init-adapter) has the rules. An app styled in Sass: `npx @refractkit/core init --adapter scss` ([SCSS](../adapters/scss/start.md)). An app written with styled-components: `--adapter styled-components` ([styled-components](../adapters/styled-components/start.md)).

<a id="rule-prefix"></a>
The prefix comes from the `name` in your app's `package.json` (`acme-web` → `acme`); `init` prints it. Every class,
attribute and variable starts with it. Each token is already a CSS variable you can use in your own CSS:
`color: var(--acme-color-brand)` ([how the names are made](../theme/anatomy.md#rule-variable-names)). The build prints
colours as `oklch()`, converting the hex you wrote.

<a id="rule-tokens-read"></a>
> **Good to know:** "Each token is a CSS variable" holds for the names something reads. Once a file of your project reads one (`var(--acme-color-text)` in `src/app.css`), the build prints only the tokens a file reads and the theme's own rules use, and says `tokens: 4 of 17 printed (13 unread; …)`. A variable you type in devtools, build at run time or read from a file outside the project is then absent. `tokens: "all"` on the CSS adapter keeps every token ([Values](../reference/values.md#values-adapters-tokens), [Print fewer tokens](../adapters/css/loading-less.md#print-fewer-tokens)); `refract check --list=trimmed` names what was left out.

<a id="rule-template-rules"></a>
> **Warning:** Read `init`'s warnings. A fresh create-next-app or create-vite stylesheet has rules on elements
> (`* { padding: 0 }`, `button { … }`) that beat the theme's layers, and `init` names them. Delete them from an
> untouched template, or keep them as defaults under the theme: wrap them in `@layer app { … }` and put
> `@layer app, refract;` at the top of the first stylesheet, before the theme import. `init` edits no stylesheet itself.

## 2. Add a button

<a id="rule-first-component"></a>
A component is a name under `components`. Give `spacing` two steps, because a utility word names a step and the plain
`spacing: 4` has none, then add a `button` with two kinds:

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

<a id="rule-apply-words"></a>
`apply` is utility words that read your theme's tokens: `py-sm` is the block padding from `layout.spacing.sm`,
`bg-brand` is the background from `colors.brand`, `text-surface` is the text colour from `colors.surface`. A word the
theme does not have is an error that suggests the nearest word ([all the words](../reference/values.md#the-apply-words)).

<a id="rule-axes-value-map"></a>
`axes` lists the component's own axes, the choices it offers; the first value, `solid`, is the default. The same button can be written
with `css` and `ref()` instead of words, for a property no word covers
([the second form](../theme/components.md#rule-css-and-ref)).

## 3. Use it and build

<a id="rule-part-markup"></a>
A part is one class and an axis is an attribute on it. This is all the markup there is:

```html preview caption="the button, as built from the theme above"
<button class="acme-button">Save</button>
<button class="acme-button" data-acme-button-kind="soft">Cancel</button>
```

In React, write `className`, or use the typed helper the build writes, which checks the values. Save this as `src/Save.tsx` (`app/Save.tsx` in a Next app without `src/`) and render `<Save />` from your app component or page:

```tsx
import button from "@refract-theme/components/button";

export function Save() {
  return <button {...button({ kind: "soft" })}>Save</button>;
}
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path, and the helper from `./refract/components/button` the same way. [Your framework](your-framework.md) has each framework's line.

<a id="rule-build-artifact"></a>
In a Vite or Next 16 app, run `npm run dev` as before: the plugin builds the theme and rebuilds it on every save. When the theme has a mistake, the terminal prints it and the page keeps the last good styles until you fix it. Vite shows it in the browser too. For any other bundler, see [Other bundlers](your-framework.md#other-bundlers).

`npm run build` runs `refract build` first, so a mistake in the theme stops the build with the message. `npm run theme:build` builds once. The output goes to `./refract/`,
regenerated on every build and never committed:

```txt
refract 0.2.0 build  theme.ts → ./refract

  ✓ CSS       theme.css  1.7 kB · 0.5 kB gzip · 0.4 kB brotli · 4 rules
    Browsers  works in Chrome 111 · Safari 15.4 · Firefox 113
  ✓ Types     theme.tokens.d.ts

  Done  wrote 11 files in 104 ms · 0 errors
        variable names → npx refract check --list=variables (or "tokens" in
        ./refract/manifest.json)
```

The sizes and the file count are those of a clean build here; yours differ a little. The header names no config note because `init` wrote `refract.config.ts`, which lists `./theme.ts` and the `css` adapter: open it when you want to add an adapter, a prefix or another theme. A config is optional: delete it and the build runs with the defaults and says `no config file: defaults`. (Piped into a file or a CI log, the same build prints one plain line per fact; [the CLI reference](../reference/cli.md#rule-output-forms) shows both.)

The button's rules, in `refract/theme.css` inside the theme's layers: the base rule, and the rule for the default kind, `solid`:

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
```

The `soft` kind is one more rule, under its attribute:

```css output
.acme-button:where([data-acme-button-kind="soft"]) {
  background-color: var(--acme-color-surface);
  color: var(--acme-color-brand);
}
```

<a id="rule-getting-started-audit"></a>
Each kind is text on a background, and `npx refract audit` (add it with `npm install -D @refractkit/tools`) checks every such pair against the WCAG contrast ratio. The brand `#3b5bdb` is chosen so this button passes, as white text on the brand and as brand text on white:

```txt
theme theme (WCAG 2)
2 pairings in 1 part: 0 problems (0 contexts), 0 disabled exempt, 0 not measurable
```

<a id="rule-variable-list"></a>
The default value, `solid`, also applies when the attribute is absent (the `:where(:not([data-acme-button-kind]), …)` in its selector). Change `sm` and `md` in `layout.spacing` and the padding follows. `npx refract check --list=variables`
lists every variable the build printed and the token it comes from (`--list=tokens` adds the values), and the [files in `./refract/`](../adapters/how-adapters-work.md)
are described under Adapters. A page with no bundler links them itself:
[a page without a bundler](../adapters/css/loading-less.md#use-a-page-with-no-bundler).

## Next steps

- [The first hour](first-hour.md): Grow the theme with shades, a dark value, type and spacing steps, and a config.
- [Who is Refract for?](who-is-it-for.md): Find the pages and sections that fit you, from a solo developer to a design-system team.
- [Anatomy of a theme](../theme/anatomy.md): See the keys of the file, and how the variable names are made.
- [CSS › Add it to your app](../adapters/css/start.md): Load the build's files in your app, and add the alias by hand where `init` did not.
