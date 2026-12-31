# What is Refract?
<!-- template: guide -->

Refract turns one theme file into the formats your stack needs. You write the design system once, in one typed file, and a build prints it as CSS for your app, JSON for your scripts and DTCG for your design tools, or in any other format through an [adapter](glossary.md#rule-glossary-adapter): yours, or one of ours.

A design system usually lives in several places at once: the CSS of the app, a token file for scripts, the file a design tool reads, sometimes a second platform. Each copy is kept in step by hand, so they drift, and every change is made again in each of them. With Refract there is one source, and the copies are printed from it.

<a id="rule-what-pipeline"></a>
The theme goes through four stages. The **raw theme** is what you write, in TypeScript, JavaScript or JSON. The [theme model](glossary.md#rule-glossary-theme-model) is that theme checked and resolved once, so every value is final. The **adapters** read the model: CSS, SCSS, JSON, DTCG or your own. The **outputs** are the files they print: `theme.css`, `theme.json`, `dtcg/tokens.json` and the files of your adapter. A DTCG file from a design tool goes the other way, imported into a raw theme.

<!-- diagram: pipeline -->

## What you write and what you get

<a id="rule-what-component"></a>
A component is written once, in the theme, from your tokens. This button has one [axis](glossary.md#rule-glossary-axis), `kind`, with the values `solid` and `soft`; the build prints a class for the button and a rule for each value of the axis, and your markup needs one class and, for a value that is not the default, one attribute.

<!-- diagram: component -->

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

The markup is one class and one attribute; the first button is the default `solid`, so it needs no attribute:

```html preview caption="the first button is the default solid kind, the second is soft"
<button class="acme-button">Save</button>
<button class="acme-button" data-acme-button-kind="soft">Cancel</button>
```

The CSS adapter prints these rules, in cascade layers. The typed helpers ([Helpers](../adapters/css/helpers.md)) catch a misspelt class or attribute in your editor, because they write the class and the attribute for you:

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

The JSON and DTCG adapters print the same colours and spacing as data from the same model, so a script and a design tool read the values the stylesheet uses ([How adapters work](../adapters/how-adapters-work.md#quick-start) shows one colour in all three files).

## What it is not

<a id="rule-what-not"></a>
- It does not run in the browser. The CSS it prints needs no JavaScript; the typed helpers are an optional module.
- It is not a component library. You write the components, and Refract prints their classes.
- It is not utility-first CSS. Your markup has one class per part, and utility words sit inside `apply`, read against your tokens. Utility classes for your own markup are there when you ask for them, with the `utilities` key ([Utility classes](../theme/utility-classes.md)).
- It is not only a CSS compiler. CSS is one adapter among several; the theme model is what they share.

## How the parts fit

<a id="rule-what-subsystems"></a>
Inside the core, the theme model is built by six **subsystems**, one for each part of the design: colors, typography, layout, borders, effects and animation. Each is a hook into the core that checks its own part of the theme and holds what it has: its tokens, the values it generates (a ladder of shades, a scale of sizes), its [mixins](glossary.md#rule-glossary-mixin) and its CSS variables. All six work the same way, so what you learn about one holds for the rest. In the theme file you meet them as the [foundations](glossary.md#rule-glossary-foundation) you write values into ([Anatomy of a theme](../theme/anatomy.md#foundations)).

<a id="rule-what-packages"></a>
Refract is a set of packages. `@refractkit/core` holds the build and the `refract` command; each adapter is its own package (`@refractkit/css`, `@refractkit/scss`, `@refractkit/json`, `@refractkit/dtcg`); `@refractkit/dtcg-import` reads a DTCG file into a raw theme; `@refractkit/migrate` converts a 0.1 theme; `@refractkit/tools` and `@refractkit/starter` add the audit and explain commands and a theme to extend; and `@refractkit/manifest` is a stub the build links over. The MCP server, the Figma bridge, the skills and the styled-components adapter are 0.1 packages for now. Each package versions on its own: [Packages and versions](packages-and-versions.md) says what each is, how settled it is and what to pin.

<!-- diagram: packages -->

## Status

<a id="rule-what-status"></a>
In 0.2 the CSS and SCSS adapters are stable, and so is the contract your own adapter is written against ([frozen](../adapters/custom/contract.md#rule-contract-freeze) from 0.2.4). The JSON adapter and the DTCG adapter are experimental: they can change in a `0.2.x` release, with a changelog note. styled-components is on 0.1 today and comes to 0.2 as an adapter in a later 0.2 release; React Native follows in a 0.2 release too, and Swift and Kotlin come later, possibly after 1.0. [What 0.2 does not build yet](../reference/cli.md#rule-cli-not-yet) lists the commands, adapters and keys that are missing.

## Next steps

- [Getting started](getting-started.md): three steps from nothing to a styled button.
- [Who is Refract for?](who-is-it-for.md): find the pages that fit how you work.
- [How adapters work](../adapters/how-adapters-work.md): the adapters that are built, the output folder and how to ask for more than one.
- [How it compares](https://refractkit.com/#compare): the table against Tailwind, Panda CSS and Style Dictionary.
