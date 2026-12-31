# SCSS: Add it to your app
<!-- template: guide -->

The SCSS adapter prints your theme as a Sass module: a variable for every token, a mixin for every component part, and the stylesheet itself.

Use it when your app's styles are written in Sass. The compiled CSS has the same classes, attributes and layers as the [CSS adapter's](../css/start.md), so markup written for one works with the other. It needs Dart Sass 1.50.0 or later (`sass` or `sass-embedded`). The examples are for an app named `acme-web`, so every name starts with `acme`; the prefix comes from the `name` in your `package.json`.

## Quick start

In the app's folder. A Vite app with no `vite.config` file needs one first, so `init` can write the settings into it. Put this in `vite.config.ts`:

```ts
import { defineConfig } from "vite";

export default defineConfig({});
```

Then run:

```sh
npx @refractkit/core init --adapter scss
```

`init` installs `@refractkit/core`, `@refractkit/scss` and, if the project has no Sass compiler, `sass`. It writes `theme.ts` and `refract.config.ts`, builds the theme into `./refract/`, and loads it from your root `.scss` file (with the `sass` command, after one step of yours: [Every route](#every-route)). Read what it prints: it says what it changed and what is left for you to do.

Then give the theme a button. Replace `theme.ts` with this:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } } },
  breakpoints: { md: 768 },
  colors: {
    brand: "#3b5bdb",
    text: "#1f2937",
    surface: { base: "#ffffff", modes: { theme: { dark: "#111827" } } },
  },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    button: {
      axes: {
        kind: {
          solid: { apply: "bg-brand text-surface" },
          soft: { apply: "bg-surface text-brand" },
        },
      },
      parts: {
        root: { apply: "py-sm px-md border-none" },
        icon: {
          css: { display: "inline-block" },
          when: [{ if: { within: { part: "root", state: "hover" } }, css: { transform: "translateX(2px)" } }],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

Each [axis](../../start/glossary.md#rule-glossary-axis) is a choice the component offers. Here `kind` is `solid` (the first value, so the default) or `soft`. `apply` takes the theme's utility names (`py-sm` is block padding of `spacing.sm`); `css` takes plain declarations. The dark values follow the OS ([`bind`](../../reference/values.md#values-modes-bind)), and the icon moves while its button is [hovered](../../reference/values.md#values-states-as).

## What you get

The build writes a `scss/` folder. You load two files of it by name:

| Load | Written as | When |
| --- | --- | --- |
| the theme | `@use "refract/scss/theme";` | once, first in the app's root stylesheet: it prints the CSS |
| the API | `@use "refract/scss/api" as acme;` | in every other stylesheet that needs a variable, a function or a mixin: it prints nothing |

`acme` is your theme's prefix, used as the Sass namespace. `init` prints the line with your own. Each `@include` of a part prints that part's rules again on your selector, so prefer the class where the markup can carry it.

## Load the theme

`init` writes this line as the first rule of your root stylesheet, for example `src/style.scss`:

```scss
@use "refract/scss/theme";
```

A `.css` file can't load Sass. If your root stylesheet is `style.css`, rename it to `style.scss`, change the import, and add the line yourself; `init` says so and renames nothing. Do not also import `theme.css`: that loads the theme twice.

If `init` warns about element rules outside any `@layer` (a starter stylesheet often styles `h1` or `body`), those rules beat the theme. Put them in a layer that comes before the theme's. The order goes in a partial beside the root stylesheet, `_order.scss`, holding `@layer app, refract;`, because Sass takes no rule before `@use`:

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

Sass 1.77 to 1.91 warns (`mixed-decls`) about a declaration after an include; it is harmless here.

The same module has the theme's [breakpoints](../../theme/breakpoints.md), [modes](../../theme/modes.md) and states:

```scss
@use "refract/scss/api" as acme;

.save {
  @include acme.media-up(md) { inline-size: auto; }
  @include acme.mode(theme, dark) { outline: 1px solid; }
  @include acme.state(hover) { text-decoration: underline; }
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

`init` writes the Vite and Next.js settings (in Vite, the absolute form, for both `scss` and `sass`). It does not edit your `sass` script: add the `--load-path` it prints, then run `init` again and it writes the theme line into your root stylesheet (or add the line yourself). Other frameworks need the project root on Sass's load paths in their own config. Angular, a route we do not test: `"stylePreprocessorOptions": { "includePaths": ["."] }` in the build options of `angular.json`.

A page with no bundler compiles the root stylesheet with the `sass` command and links the result with `<link rel="stylesheet" href="dist/style.css">`.

## Things that surprise

**A sheet with mixins that loads before the theme changes which rules win.** The theme fixes the order of its cascade layers. Load the theme first, or start that sheet with the order:

```scss
@use "refract/scss/layers";
@use "refract/scss/api" as acme;

.save { @include acme.button; }
```

**Inside an `@layer` of your own, pass `$unlayered: true`** (a layer declared after the theme's). The mixin's layers would otherwise nest inside yours:

```scss
@use "refract/scss/api" as acme;

@layer components {
  .save { @include acme.button($unlayered: true); }
}
```

The rules are then in your layer. Outside any layer, they beat every layered rule, the theme's disabled and forced-colors ones too.

**A declaration after an `$unlayered: true` include loses on Sass older than 1.92.** Wrap it in `& { … }`:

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

**In a CSS module, that class is renamed.** A `*.module.scss` file turns `.acme-button` into a generated name, and the rule matches nothing. Write such an include in a plain stylesheet. Variables, `mode()`, `state()`, the media mixins and a part that looks for no other class work in a module as they are.

**`mode()` goes inside the rule, not around it.** `@include acme.mode(theme, dark) { .card { … } }` matches only a `.card` inside a dark element, not one that carries `data-acme-theme="dark"` itself.

## Common mistakes

### Maths or a colour function on a variable

```scss fails
@use "refract/scss/api" as acme;

.save { margin: acme.$spacing-md * 2; }
```

```txt
Undefined operation "var(--acme-spacing-md) * 2".
```

A variable holds `var(--…)`, not a number or a colour, so Sass can't calculate with it. Let the browser do it: `calc(#{acme.$spacing-md} * 2)`, `acme.alpha(…)`, `acme.mix(…)`. Or read the literal value, which does not follow modes: `acme.value("layout.spacing.md") * 2`. `rgba(acme.$color-brand, 0.5)` gives no error and prints CSS the browser drops; use `acme.alpha()` ([Functions](reference.md#functions)).

### A name the theme doesn't have

```scss fails
@use "refract/scss/api" as acme;

.other { @include acme.media-up(xl) { display: none; } }
```

```txt
media-up(): unknown breakpoint "xl": this theme has "md".
```

Every function and mixin names what it did not find and lists what there is.

### A token path with a typo

```scss fails
@use "refract/scss/api" as acme;

.save { color: acme.token("colors.brnd"); }
```

```txt
token(): unknown token "colors.brnd": "colors" has "brand", "text", "surface".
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
