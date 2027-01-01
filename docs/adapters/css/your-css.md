# CSS: Your CSS and the theme
<!-- template: guide -->

Your CSS and the theme's meet in the browser, and when both set one property of one element, one of them wins. This page says which, and how to choose.

If you only write a rule after the import, [Start](start.md) already works and you can stop there. Read on when a rule of yours does not take effect, when one takes effect that should not, or when you want your CSS ordered against the theme's, as a design system or a template does. It also explains the two things at the top of `theme.css` that look unexplained: the layer list and the mode switches.

## Quick start

<a id="rule-css-unlayered"></a>
CSS outside any layer beats every layer, so a plain `button { … }` or `* { padding: 0 }` in a stylesheet of yours beats the theme, whatever its specificity. That is the simplest thing to do and it needs nothing: write the rule after the import, or before it, and it wins. It is useful for one deliberate override and surprising for a template's leftover rules, which `refract init` warns about ([Getting started](../../start/getting-started.md#rule-template-rules)).

```css
button {
  background-color: #e8590c;
}
```

## How layers decide

### What a layer is

A cascade layer is a named group of rules: `@layer name { … }`. When two rules set the same property, the browser compares their layers first. The layer that was named later wins, whatever the selectors are; only inside one layer do specificity and then the order of the rules decide. A rule written in no layer beats every layer.

<a id="rule-css-layer-example"></a>
Here the second layer wins although its selector is weaker (`p` against `p.note`):

```css
@layer base, theme;

@layer theme { p { color: blue; } }
@layer base { p.note { color: red; } }
```

The first line only names the layers. A layer takes its place the first time it is named, in any stylesheet, and naming it again later never moves it: so the order of two layers is the order they were first mentioned in, not the order of their rules.

### The theme's layers

<a id="rule-css-layers"></a>
Every rule of the theme is in a layer whose name starts with `refract.`: `refract.tokens`, `refract.reset`, `refract.base.parts`, and so on. A dot makes a sublayer, so all of them sit inside one layer, `refract`. The first lines of `theme.css` name them all, in their order ([the layer list](#the-layer-list-at-the-top)); `theme.layers` in [`manifest.json`](../every-build.md#rule-manifest-theme) lists the same names for a tool. Reading from the weakest to the strongest:

```txt
weakest   your CSS in a layer named before refract
          refract.tokens             the variables
          refract.reset              the reset
          refract.globals.*          rules on elements (body, headings and the like)
          refract.base.*             layout's rows, columns and stacks, then the parts of a component, in their plain state
          refract.interactive.*      hover, focus, active
          refract.selected.*         checked, open, pressed
          refract.invalid-disabled.* invalid, disabled
          refract.scopes.*           an island's own stylesheet, and retheme
          refract.env.*              reduced motion, forced colors, more contrast
strongest your CSS in a layer named after refract
          your CSS in no layer
```

The band names are the [state bands](../../theme/states.md): a disabled button stays disabled under the pointer because its layer is stronger than hover's. You never write these names, except `refract` itself.

## Order your CSS against the theme

### Win over the theme with a layer of your own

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

### Lose to the theme with a layer of your own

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

`@refract-theme` is the alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path ([Your framework](../../start/your-framework.md) has each framework's line).

Your rules in `@layer app { … }` now sit below every layer of the theme, so the theme wins wherever it sets a property and yours show where it sets none. Imports keep their order, so the line is first. In a stylesheet with no bundler, the same line comes before the `@import` of the theme.

### Set a variable

<a id="rule-css-set-variable"></a>
A CSS variable the theme prints is yours to set, on `:root` or on any element. Where you write it decides whether it wins, by the same rules:

| Where you write `:root { --acme-color-brand: … }` | Result |
| --- | --- |
| in no layer | wins, in any order |
| in a layer named after `refract` | wins |
| in a layer named before `refract` | loses: the theme's own `refract.tokens` is stronger |

[Start](start.md#change-one-variable) uses the first, which needs no ordering. [Helpers and switching themes](helpers.md) changes values with a mode, a brand or a seed, with no CSS of your own.

## The layer list at the top

<a id="rule-css-layer-stack"></a>
The list is the layer stack in print. From the weakest to the strongest the groups are `refract.tokens`, `refract.reset`, `refract.globals`, `refract.base`, `refract.interactive`, `refract.selected`, `refract.invalid-disabled`, `refract.scopes` and `refract.env`. Your CSS in a layer named before `refract` is weaker than all of them; your CSS in a layer named after `refract` is stronger; your CSS in no layer beats every layer. In that order, from the strongest down:

- your CSS in no layer: always wins;
- your CSS in a layer named after `refract`: beats the theme;
- `refract.env.*`: reduced motion, forced colors, more contrast;
- `refract.scopes.*`: an island's own values, and `retheme`;
- `refract.invalid-disabled.*`: invalid, disabled;
- `refract.selected.*`: checked, open, pressed;
- `refract.interactive.*`: hover, focus, active;
- `refract.base.*`: the parts of a component, plain state; under them the layout structures (rows, columns, stacks, grids, container);
- `refract.globals.*`: rules on elements, such as body and headings;
- `refract.reset`: the reset;
- `refract.tokens`: the variables;
- your CSS in a layer named before `refract`: loses to the theme.

<!-- diagram: css-layers -->

<a id="rule-css-layer-list"></a>
Open `theme.css` and the first thing in it is one `@layer` statement, before any rule, even for a theme with two colours. It is the theme's layer list: every layer the theme can print into, weakest first, 34 names (wrapped here; the build prints it on fewer lines). This is the whole statement for this theme, with its first rule below it:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", surface: ["#ffffff", "#111827"] },
} satisfies RawThemeInput;
```

```css output
@layer refract.tokens, refract.reset, refract.globals.rules,
       refract.globals.scopes, refract.globals.scopes.d1,
       refract.base.parts.structures, refract.base.parts,
       refract.base.instances, refract.base.scopes, refract.base.scopes.d1,
       refract.base.utilities, refract.interactive.parts,
       refract.interactive.instances, refract.interactive.scopes,
       refract.interactive.scopes.d1, refract.interactive.utilities,
       refract.selected.parts, refract.selected.instances,
       refract.selected.scopes, refract.selected.scopes.d1,
       refract.selected.utilities, refract.invalid-disabled.parts,
       refract.invalid-disabled.instances, refract.invalid-disabled.scopes,
       refract.invalid-disabled.scopes.d1, refract.invalid-disabled.utilities,
       refract.scopes, refract.scopes.runtime, refract.scopes.d1,
       refract.env.floor, refract.env.globals, refract.env.parts,
       refract.env.instances, refract.env.utilities;


@layer refract.tokens {
  :root {
    --acme-color-brand: oklch(0.4907 0.2412 292.5809);
    --acme-color-surface: oklch(1 0 0);
    --acme-theme-light: initial;
    --acme-theme-dark: var(--_,);
    color-scheme: light;
  }
}
```

<a id="rule-css-layer-list-why"></a>
Every name is in every build, whether the build prints into it or not, because the browser orders a layer by where it is first named across all the stylesheets on the page. A second Refract build on the same page, such as a component library, a brand file or `retheme`'s runtime rules, starts with the same list, so it cannot open a layer in another place and reorder your cascade, whichever file loads first. A theme with no islands still lists `.d1`; a deeper one lists `.d2` and up inside the right parent, and lists of different depth on one page compose.

| Group | Layers | What prints there |
| --- | --- | --- |
| `refract.tokens`, `refract.reset` | one each | the variables and the mode rules; the reset |
| `refract.globals` | `rules`, `scopes.d1` | rules on elements; an island's changes to them |
| each band (`base`, `interactive`, `selected`, `invalid-disabled`) | `parts`, `instances`, `scopes.d1`, `utilities` | a component's parts; a part placed on another component's element (it beats that element's own part rules); an island's changes; utility words |
| `refract.base.parts.structures` | one, inside the base parts | layout's rows, columns, stacks, grids and container. A part's rule on the same element wins, whichever sheet loads first. It is the only sub-layer whose parent also holds rules |
| `refract.scopes` | `runtime`, `d1` | what `retheme` adds at run time; an island's own values (the island wins) |
| `refract.env` | `floor`, `globals`, `parts`, `instances`, `utilities` | the reduced-motion floor; accessibility rules of elements, of parts, of parts placed on another component's element (they beat that element's own, its states too: if the component has a rule for disabled under forced colours and yours sets the same property, write the disabled one too) and of utility words |

A name ending in `scopes` with no `.d1` is only the parent: islands print in `.d1` (`.d2` for an island that extends another). The same list tops every CSS file except `fonts.css`, about 0.9 kB as printed (0.8 kB with `minify: true`, about 240 bytes gzipped) each time: a one-rule `components/button.css` is 1,025 B, of which 929 B is the list. You never write it; you order your own CSS against `refract`, [above](#order-your-css-against-the-theme).

## The mode switches

<a id="rule-css-mode-switches"></a>
A mode (such as `theme`, light and dark) prints a switch for each of its values, in `:root` and in every block that sets the mode: `--<prefix>-<mode>-<value>`. The active value's switch is `initial` and every other value's is `var(--_,)`. In the theme above, `:root` (in the output above) holds the two switches with light active, and the block for `data-acme-theme="dark"` swaps them:

```css output
[data-acme-theme="dark"] {
  --acme-color-surface: oklch(0.2101 0.0318 264.6645);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

The token changes by being declared again in the mode's block. The switches are for a part's declaration that differs by mode, which is written once and reads them (`--_acme-button-root-background-color: var(--acme-theme-light, …) var(--acme-theme-dark, …)` in the output).

`initial` means no value was set, so `var(--acme-theme-light, 10px)` gives its fallback, `10px`. `var(--_,)` is an unset variable with an empty fallback, so `var(--acme-theme-dark, 20px)` gives nothing. A declaration lists one `var()` for each value of the mode, separated by a space, and exactly one of them is not empty, so it holds the value of the mode that is active:

```css
.note {
  padding-top: var(--acme-theme-light, 10px) var(--acme-theme-dark, 20px);
}
```

The padding is `10px` in light and `20px` inside `data-acme-theme="dark"` (and under the OS setting, when the mode follows it); the rule never changes, only the two switches do.

<a id="rule-css-mode-switches-all"></a>
You never write the switch lines: the mode's attribute and the OS binding set them. Your own CSS can read one the way a part does, with a `var()` for every value of the mode. Leave one out and the declaration is invalid in that value: the property goes to its initial value (`0px` here) and does not fall back to an earlier rule.

The switches print for every mode of the theme and every value of it, whether or not a rule reads them: a `density` mode nothing uses still prints its switches, in `:root` and in a block per value. So adding a rule or an island that reads a mode changes no other line of `theme.css`; a generated mode, `brand`, prints its switches only where a declaration reads them. A mode is declared in [Modes](../../theme/modes.md), a brand in [Brands](../../theme/brands.md).

### Mode padding

<a id="rule-css-mode-padding"></a>
A mode other than `theme` that changes values other than colours (a `density` mode that changes spacing) also prints, in each value block but the default's, lines such as `--acme-_pad-density-1: 0` under the comment `padding: unread on purpose`. Nothing reads them: they make the browser's mode flip cheaper in WebKit. You never write them, and `pad: false` on the mode turns them off.

## Common mistakes

Neither is a build error: nothing is printed.

### The layer line after `theme.css`

You wanted your defaults under the theme and wrote `@layer app, refract;` after the import of `theme.css`, in the same file. The theme has already named `refract`, so `app` comes after it and your rules win instead of losing. Put the line in its own file and import it first ([above](#lose-to-the-theme-with-a-layer-of-your-own)).

```txt
no message: the build and the browser print nothing; your rules beat the theme's instead of losing to them
```

### A variable set in a layer named before `refract`

You wrote `@layer app { :root { --acme-color-brand: #e8590c; } }` with `app` named before `refract`. The theme's own `refract.tokens` is stronger, so the value does not change ([the table](#set-a-variable)).

```txt
no message: the build and the browser print nothing; the brand colour stays as the theme has it
```

## Next steps

- [Loading less](loading-less.md): The files the layers are in, and a page with no bundler.
- [Theme › States](../../theme/states.md): Why the bands are in this order.
