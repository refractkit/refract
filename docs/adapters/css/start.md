# CSS: Start

The CSS adapter prints your theme as a stylesheet: variables for your tokens, a reset and one class per part of every component. It is the stable adapter and the one most apps load.

Import one file and write the class in your markup: the look follows the tokens, and a change to a token reaches every part that reads it, with no CSS of your own to keep in step. You need it once your `theme.ts` builds ([Getting started](../../start/getting-started.md) gets you there). The examples are for an app named `acme-web`, so every name starts with its prefix, `acme`; the prefix comes from the `name` in your `package.json`.

## Quick start

Every part of a component is one class, and each axis (a variation of the component, such as its `kind`) is an attribute on it. This is the button of [Getting started](../../start/getting-started.md#2-add-a-button): `apply` takes words that read your tokens (`py-sm` is the block padding from `layout.spacing.sm`, [the words](../../theme/utilities.md)), and the same rules can be [written with `css` and `ref()`](../../theme/components.md#rule-css-and-ref), which prints the same stylesheet.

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

The stylesheet holds these rules, the first two of the button. They sit in cascade layers (named groups of rules, [explained](your-css.md#what-a-layer-is) on the next page), which is why your own CSS wins over them; the `:where(:not(…), […])` selector makes the default `solid` kind apply when the attribute is missing:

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

Import `theme.css` once, and the markup uses the class, with the axis as an attribute:

```txt
import "@refract-theme/theme.css";
```

```html preview caption="the first button is the default solid kind, the second is soft"
<button class="acme-button">Save</button>
<button class="acme-button" data-acme-button-kind="soft">Cancel</button>
```

The first button is the default `solid` kind; the second is `soft`. A default value writes no attribute, which is why the first button needs none. [Helpers](helpers.md) can write the class and the attribute for you, with types, when you would rather not type them. That is all most apps need ([the import](#import-it-once) has the alias and the no-bundler case): one import, the classes in your markup and, when a value should differ, a variable of yours.

## Import it once

<a id="rule-css-one-import"></a>
<a id="rule-css-prints"></a>
`theme.css` is the stylesheet, with a few files beside it ([the table](#the-files-it-writes)). Load it once, before your own CSS. In a Next.js or Vite app it is one import in the root layout or the entry file, through the `@refract-theme` alias, as in the line above.

`refract init` adds the line (and the alias) for you; [the CLI reference](../../reference/cli.md#rule-init-change-list) lists everything it changes. A page with no bundler links the file instead ([Loading less](loading-less.md#use-a-page-with-no-bundler)).

<a id="the-refract-theme-alias"></a>
> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path (helper imports too). [Your framework](../../start/your-framework.md) has each framework's line, and [how to add the alias by hand](../../start/your-framework.md#the-refract-theme-alias-by-hand).

## Change one variable

Every token is a variable, so a line of your own CSS changes it everywhere it is read. This one turns the brand blue into orange, on the page and on every part that reads it:

```css
:root {
  --acme-color-brand: #e8590c;
}
```

Put it in your own stylesheet, after the import. A rule of yours outside any layer beats the theme's, so it wins whatever its place in the file; [Your CSS and the theme](your-css.md) says why and how to order it when you want it to lose.

## The files it writes

<a id="rule-files-load"></a>
Only the CSS adapter writes files a page or a bundle loads; the other adapters write files for tools. These are the CSS adapter's, and which of them you load:

| File | Load it | More |
| --- | --- | --- |
| `theme.css` | always: the tokens, the reset and the page rules, in layers, and the component rules too unless the adapter writes a file per component | [above](#import-it-once) |
| `fonts.css` | when the theme has font faces (`fontFaces`), after `theme.css` | [Loading less](loading-less.md#load-the-fonts), [Typography](../../theme/typography.md#fonts-you-host) |
| `components/<name>.css` | `files: "components"`: after `theme.css`, the ones you use | [Loading less](loading-less.md#load-a-file-per-component), [`files`](../../reference/values.md#values-adapters-files) |
| `scopes/<name>.css` | the page that uses an island (a part of the page with its own token values, see [Brands](../../theme/brands.md)) | [below](#rule-file-theme-css) |
| `components/<name>.js`, `index.js` | in your code, for the typed helpers, `scope()` and the theme data | [Helpers](helpers.md) |
| `derivations.js` | in your code, for `retheme`; written only when the theme derives something (a ladder, a scale, a role) | [Helpers](helpers.md#change-a-seed-at-run-time-retheme) |
| `css-data.json` | never by the page: the editor's variable list | [below](#rule-file-css-data) |

<a id="rule-file-theme-css"></a>
`theme.css`: the theme's CSS, in its layers. `scopes/<name>.css` is one island's stylesheet, written when the theme has
an island. `fonts.css` and `components/<name>.css` are in [Loading less](loading-less.md).

<a id="rule-file-css-data"></a>
`css-data.json`: VS Code's CSS custom data, one entry per variable with its resolved value, so a variable completes and
hovers where app CSS uses it.

## Common mistakes

### A word the theme has no step for

`py-xl` reads `layout.spacing`, which has `sm` and `md` only.

```ts theme fails
export default {
  colors: { brand: "#4c6ef5" },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: { apply: "py-xl bg-brand" },
  },
};
```

```txt
theme.ts: error[value.unknown-utility] components.button.apply: py-xl: "py-xl" is not a utility of this theme; py reads layout.spacing: sm, md
```

### A token path with a typo

```ts theme fails
import { ref } from "@refractkit/core";

export default {
  colors: { brand: "#4c6ef5" },
  components: {
    button: { css: { background: ref("colors.brnd") } },
  },
};
```

```txt
theme.ts: error[ref.unknown-token] components.button.css.background.ref: unknown token "colors.brnd"; did you mean "colors.brand"?
```

## Next steps

- [Your CSS and the theme](your-css.md): Your rules beside the theme's, which one wins, and the layer list at the top of `theme.css`.
- [Loading less](loading-less.md): A file per component, fonts, a page with no bundler.
- [Helpers and switching themes](helpers.md): The typed helpers, a mode or a brand on any element.
- [Options](options.md): Every option of the adapter.
