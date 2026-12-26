# CSS: Your CSS and the theme

Your CSS and the theme's meet in the browser, and when both set one property of one element, one of them wins. This page says which, and how to choose. You need it when a rule of yours does not take effect, when one takes effect that should not, or when you want your CSS ordered against the theme's, as a design system or a template does. If you only write a rule after the import, [Start](start.md) already works and you can stop there.

## What a layer is

A cascade layer is a named group of rules: `@layer name { … }`. When two rules set the same property, the browser compares their layers first. The layer that was named later wins, whatever the selectors are; only inside one layer do specificity and then the order of the rules decide. A rule written in no layer beats every layer.

<a id="rule-css-layer-example"></a>
Here the second layer wins although its selector is weaker (`p` against `p.note`):

```css
@layer base, theme;

@layer theme { p { color: blue; } }
@layer base { p.note { color: red; } }
```

The first line only names the layers. A layer takes its place the first time it is named, in any stylesheet, and naming it again later never moves it: so the order of two layers is the order they were first mentioned in, not the order of their rules.

## The theme's layers

<a id="rule-css-layers"></a>
Every rule of the theme is in a layer whose name starts with `refract.`: `refract.tokens`, `refract.reset`, `refract.base.parts`, and so on. A dot makes a sublayer, so all of them sit inside one layer, `refract`. The first lines of `theme.css` name them all, in their order; `theme.layers` in [`manifest.json`](../every-build.md#rule-manifest-theme) lists the same names for a tool. Reading from the weakest to the strongest:

```txt
weakest   your CSS in a layer named before refract
          refract.tokens             the variables
          refract.reset              the reset
          refract.globals.*          rules on elements (body, headings and the like)
          refract.base.*             the parts of a component, in their plain state
          refract.interactive.*      hover, focus, active
          refract.selected.*         checked, open, pressed
          refract.invalid-disabled.* invalid, disabled
          refract.scopes.*           an island's own stylesheet, and retheme
          refract.env.*              reduced motion, forced colors, more contrast
strongest your CSS in a layer named after refract
          your CSS in no layer
```

The band names are the [state bands](../../theme/states.md): a disabled button stays disabled under the pointer because its layer is stronger than hover's. You never write these names, except `refract` itself.

## Your CSS in no layer wins

<a id="rule-css-unlayered"></a>
CSS outside any layer beats every layer, so a plain `button { … }` or `* { padding: 0 }` in a stylesheet of yours beats the theme, whatever its specificity. That is the simplest thing to do and it needs nothing: write the rule after the import, or before it, and it wins. It is useful for one deliberate override and surprising for a template's leftover rules, which `refract init` warns about ([Getting started](../../start/getting-started.md#rule-template-rules)).

```css
button {
  background-color: #e8590c;
}
```

## Your CSS in a layer, over the theme

<a id="rule-css-own-layer"></a>
To keep your own rules in order with the theme's instead, put them in a layer, `@layer app { … }`, and say which side of `refract` it is. To win over the theme, `app` has to be named after `refract`. A layer first used after `theme.css` loads is already after it, so this wins as it stands; naming the order in a line before everything makes it hold whatever order the files load in:

```css
@layer refract, app;

@layer app {
  .acme-button {
    background-color: #e8590c;
  }
}
```

Your rule wins over the theme's whatever its specificity: a bare `button { … }` in `app` beats `.acme-button:where(…)` in `refract.base.parts`.

## Your CSS in a layer, under the theme

<a id="rule-css-layers-file"></a>
To lose to the theme, so that your rules are defaults it refines, `app` has to be named before `refract`, and a layer takes its place from where it is first named. A line after `theme.css` is too late: the theme has already named `refract`, and `app` would come after it. Put the line in a file of its own, `layers.css`, and import that file above `theme.css`:

```css
/* layers.css */
@layer app, refract;
```

```txt
import "./layers.css";
import "@refract-theme/theme.css";
```

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path. [Your framework](../../start/your-framework.md) has each framework's line.

Your rules in `@layer app { … }` now sit below every layer of the theme, so the theme wins wherever it sets a property and yours show where it sets none. Imports keep their order, so the line is first. In a stylesheet with no bundler, the same line comes before the `@import` of the theme.

## Setting a variable

<a id="rule-css-set-variable"></a>
A CSS variable the theme prints is yours to set, on `:root` or on any element. Where you write it decides whether it wins, by the same rules:

| Where you write `:root { --acme-color-brand: … }` | Result |
| --- | --- |
| in no layer | wins, in any order |
| in a layer named after `refract` | wins |
| in a layer named before `refract` | loses: the theme's own `refract.tokens` is stronger |

[Start](start.md#3-change-one-variable) uses the first, which needs no ordering. [Helpers and switching themes](helpers.md) changes values with a mode, a brand or a seed, with no CSS of your own.

## More

- [Getting started](../../start/getting-started.md#rule-template-rules): the template rules `init` warns about.
- [Glossary](../../start/glossary.md#rule-glossary-layer): what a layer is, in one line.
- [Theme › States](../../theme/states.md): why the bands are in this order.
- [Loading less](loading-less.md): the files the layers are in.
