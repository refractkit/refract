# SCSS: Add it to your app
<!-- template: guide -->

The SCSS adapter prints your theme as a Sass module: a variable for every token, a mixin for every component part, and the stylesheet itself.

Use it when your app's styles are written in Sass. The compiled CSS has the same classes, attributes and layers as the [CSS adapter's](../css/start.md), so markup written for one works with the other. It needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`). The examples are for an app named `acme-web`, so every name starts with `acme`; the prefix comes from the `name` in your `package.json`.

## Quick start

In the app's folder. A Vite app with no `vite.config` file needs an empty one first (`export default {};` in `vite.config.ts`), so `init` can write the settings into it.

```sh
npx @refractkit/core init --adapter scss
```

`init` installs `@refractkit/core`, `@refractkit/scss` and, if the project has no Sass compiler, `sass`. It writes `theme.ts` and `refract.config.ts`, builds the theme into `./refract/`, and, in a Vite or Next.js app, loads it from your root `.scss` file. Read what it prints: it says what it changed and what is left for you to do ([Every route](#every-route)).

Then give the theme a button. Replace `theme.ts` with this:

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

Each [axis](../../start/glossary.md#rule-glossary-axis) is a choice the component offers. Here `kind` is `solid` (the first value, so the default) or `soft`.

## What you get

The build writes a `scss/` folder. You load two files of it by name:

| Load | Written as | When |
| --- | --- | --- |
| the theme | `@use "refract/scss/theme";` | once, first in the app's root stylesheet: it prints the CSS |
| the API | `@use "refract/scss/api" as acme;` | in every other stylesheet that needs a variable, a function or a mixin: it prints nothing |

`acme` is your theme's prefix, used as the Sass namespace. `init` prints the line with your own.

## Load the theme

`init` writes this line as the first rule of your root stylesheet, for example `src/style.scss`:

```scss
@use "refract/scss/theme";
```

A `.css` file can't load Sass. If your root stylesheet is `style.css`, rename it to `style.scss`, change the import, and add the line yourself; `init` says so and renames nothing. Do not also import `theme.css`: that loads the theme twice.

If `init` warns about element rules outside any `@layer` (a starter stylesheet often styles `h1` or `body`), those rules beat the theme. Put them in a layer that comes before the theme's. The order goes in a partial of its own, `_order.scss`, holding `@layer app, refract;`, because Sass takes no rule before `@use`:

```txt
@use "order";
@use "refract/scss/theme";

@layer app {
  h1 { margin: 0; }
}
```

## A button, three ways

**The class.** Write it in your markup. The axis is an attribute, and the default value writes none:

```html
<button class="acme-button">Save</button>
<button class="acme-button" data-acme-button-kind="soft">Cancel</button>
```

**A mixin on your own selector.** `acme.button` writes the button's rules on any selector of yours. The attribute still picks the kind:

```scss
@use "refract/scss/api" as acme;

.save { @include acme.button; }
```

```html
<button class="save">Save</button>
<button class="save" data-acme-button-kind="soft">Cancel</button>
```

**A mixin with a fixed axis value.** Name the value as an argument, and the markup needs no attribute:

```scss
@use "refract/scss/api" as acme;

.cancel { @include acme.button($kind: soft); }
```

It compiles to the button's rules with `soft` built in:

```css compiled
@layer refract.base.parts {
  .cancel {
    padding-block: var(--acme-spacing-sm);
    padding-inline: var(--acme-spacing-md);
    border-style: none;
  }
  .cancel {
    background-color: var(--acme-color-surface);
    color: var(--acme-color-brand);
  }
}
```

Put rules like these in a stylesheet of their own, say `src/buttons.scss`, and load it after your root stylesheet. With a bundler, import it after that one:

```txt
import "./style.scss";
import "./buttons.scss";
```

With the `sass` command, add `@use "buttons";` to `style.scss`, after the theme line.

Your own values go beside the include, and every token is a variable:

```scss
@use "refract/scss/api" as acme;

.save {
  @include acme.button;
  margin-block-start: acme.$spacing-md;
}
```

Run `npm run dev`; saving `theme.ts` rebuilds the theme. A project with no bundler runs `npm run theme:dev` for that, beside its `sass` command.

## Every route

"Folder" is the default: the build writes `./refract/` and Sass finds it from the project root. "Package" is a theme built with `link` or `package` and imported by its name ([Ship the output as a package](../ship-a-package.md)): write the package name where these pages write `refract`, for example `@use "@acme/theme/scss/theme";`.

| Tool | Folder | Package |
| --- | --- | --- |
| Vite | `css.preprocessorOptions.scss.loadPaths: ["."]` in `vite.config.ts` | nothing |
| Next.js | `sassOptions.loadPaths: ["."]` in `next.config.ts` | nothing |
| the `sass` command | `sass --load-path=. src/style.scss dist/style.css` | `sass --load-path=node_modules src/style.scss dist/style.css` |

`init` writes the Vite and Next.js settings. It does not edit your `sass` script: add the `--load-path` it prints. Other frameworks need the project root on Sass's load paths in their own config (Angular: `stylePreprocessorOptions.includePaths`).

A page with no bundler compiles the root stylesheet with the `sass` command and links the result with `<link rel="stylesheet" href="dist/style.css">`.

## Things that surprise

The examples here add dark mode (the [`bind`](../../reference/values.md#values-modes-bind) follows the OS) and an icon that moves when its button is [hovered](../../reference/values.md#values-states-as). In this theme:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } } },
  colors: {
    brand: "#3b5bdb",
    surface: { base: "#ffffff", modes: { theme: { dark: "#111827" } } },
  },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      parts: {
        root: {
          apply: "py-sm px-md border-none bg-brand text-surface",
          states: { hover: { css: { textDecoration: "underline" } } },
        },
        icon: {
          css: { display: "inline-block" },
          when: [{ if: { within: { part: "root", state: "hover" } }, css: { transform: "translateX(2px)" } }],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

**A sheet with mixins that loads before the theme changes which rules win.** The theme fixes the order of its cascade layers. Load the theme first, or start that sheet with the order:

```scss
@use "refract/scss/layers";
@use "refract/scss/api" as acme;

.save { @include acme.button; }
```

**Inside an `@layer` of your own, pass `$unlayered: true`.** The mixin's layers would otherwise nest inside yours:

```scss
@use "refract/scss/api" as acme;

@layer components {
  .save { @include acme.button($unlayered: true); }
}
```

Rules printed this way are outside the theme's layers, so they beat every layered rule, including the theme's disabled and forced-colors ones.

**A declaration after an `$unlayered: true` include loses on Sass 1.50.** Older Sass moves it above the included rules, which then win. Wrap it in `& { … }`:

```scss
@use "refract/scss/api" as acme;

.save {
  @include acme.button($unlayered: true);
  & { text-decoration: none; }
}
```

**A part that follows another part needs that one's class.** The icon's mixin looks for `.acme-button`:

```scss
@use "refract/scss/api" as acme;

.save { @include acme.button; }
.save-icon { @include acme.button-icon; }
```

```html
<button class="acme-button save"><span class="save-icon">→</span></button>
```

The comment above each mixin names the classes it looks for.

**In a CSS module, that class is renamed.** A `*.module.scss` file turns `.acme-button` into a generated name, and the rule matches nothing. Write such an include in a plain stylesheet.

**`mode()` goes inside the rule, not around it.** Inside, it applies to the element itself and to anything under the element that sets the mode:

```scss
@use "refract/scss/api" as acme;

.card { @include acme.mode(theme, dark) { outline: 1px solid; } }
```

Around the rule, `@include acme.mode(theme, dark) { .card { … } }` matches only a `.card` inside a dark element, not one that carries `data-acme-theme="dark"` itself.

**An attribute value the mode doesn't have turns the OS setting off.** `data-acme-theme="system"` counts as "the mode is set", so the dark query no longer applies. To follow the OS, leave the attribute off.

**`@extend` can't stand inside `mode()`.** A value bound to a media query prints the content twice, once inside the query, and Sass stops the compile. Write the declarations out, or use a mixin of your own.

**Sass reads some words as numbers.** An axis value such as `"010"` or `"1e3"` must be quoted: `$pad: "010"`. Unquoted, `010` is the number 10, and the mixin stops and lists the values there are.

**Two names that Sass reads alike stop the build.** Sass treats `_` and `-` as the same, so components named `tag_new` and `tag-new` would be one mixin. The build prints [`name.clash`](../../reference/messages.md#name.clash); rename one.

**Loading the API takes compile time on a very large theme.** It grows with the number of tokens and parts, in every stylesheet that loads it. A stylesheet that only needs a variable can write `var(--acme-color-brand)` and load nothing.

## Common mistakes

### A name the theme doesn't have

```scss fails
@use "refract/scss/api" as acme;

.other { @include acme.media-up(md) { display: none; } }
```

```txt
media-up(): unknown breakpoint "md": this theme has none.
```

This theme declares no [breakpoints](../../theme/breakpoints.md). Every function and mixin names what it did not find and lists what there is.

### A token path with a typo

```scss fails
@use "refract/scss/api" as acme;

.save { color: acme.token("colors.brnd"); }
```

```txt
token(): unknown token "colors.brnd": "colors" has "brand", "surface".
```

### Sass can't find the theme

```txt
Error: Can't find stylesheet to import.
```

The project root is not on Sass's load paths. See [Every route](#every-route).

## Next steps

- [SCSS reference](reference.md): Every variable, map, function and mixin, and the adapter's options.
- [Your CSS and the theme](../css/your-css.md): Which of your rules and the theme's wins, and why.
- [Modes](../../theme/modes.md): Light and dark, and a mode of your own.
