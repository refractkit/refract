# styled-components: Reference
<!-- template: reference -->

Every component, helper, option and import path of the styled-components output.

The examples use one theme, for an app named `acme-web`. [Add it to your app](start.md) is the place to start if you have not set the output up yet.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" } } },
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  containers: { $sizes: { sm: 280, md: 440 }, card: {} },
  colors: {
    brand: { ladder: "#3b5bdb" },
    text: { base: "#1f2937", modes: { theme: { dark: "#f3f4f6" } } },
    surface: { base: "#ffffff", modes: { theme: { dark: "#111827" } } },
  },
  typography: {
    fontFamily: "Inter, system-ui, sans-serif",
    fontSize: 16,
    fontFaces: { Inter: { src: "/fonts/inter-var.woff2", weight: "100 900" } },
    mixins: { heading: { css: { fontWeight: 700, lineHeight: 1.2 } } },
  },
  layout: { spacing: { sm: 8, md: 16 }, container: { base: "fixed" }, columns: 12, stacks: { bar: { gap: ref("layout.spacing.sm") } } },
  utilities: { spacing: true },
  components: {
    button: {
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand.600"), color: ref("colors.surface") } },
          soft: { css: { background: ref("colors.brand.100"), color: ref("colors.brand.800") } },
        },
        size: { $responsive: true, small: { css: { fontSize: "0.875rem" } }, large: { css: { fontSize: "1.25rem" } } },
      },
      parts: {
        root: { element: "button", apply: "py-sm px-md border-none", states: { hover: { css: { textDecoration: "underline" } } } },
        icon: {
          element: "span",
          css: { display: "inline-block", width: "1em" },
          when: [{ if: { within: { part: "root", state: "hover" } }, css: { transform: "translateX(2px)" } }],
        },
      },
    },
    rail: {
      parts: {
        root: { element: "nav", css: { display: "flex", flexDirection: "column" } },
        action: { instance: "button", css: { marginBlockStart: "auto" } },
      },
    },
  },
  brands: { promo: { route: "island", colors: { brand: { ladder: "#c2255c" } } } },
} satisfies RawThemeInput;
```

The lists behind some of its values: [what a mode can bind to](../../reference/values.md#values-modes-bind), [`layout.container.base`](../../reference/values.md#values-layout-container-base) and [what a state can be](../../reference/values.md#values-states-as).

```tsx
import { Button, ButtonIcon, GlobalStyle } from "@refract-theme/styled";

export const App = () => (
  <>
    <GlobalStyle />
    <Button kind="soft" size="large">Save <ButtonIcon>→</ButtonIcon></Button>
  </>
);
```

## Find it by task

| Task | Use | Entry |
| --- | --- | --- |
| Know what to import from where | `@refract-theme/styled` and its subpaths | [Import paths](#import-paths) |
| Put the tokens and modes on the page | `GlobalStyle` | [`GlobalStyle`](#globalstyle) |
| Render a component, choose its variant | `Button`, its axes | [Components](#components) |
| Change one CSS property from outside | `overrides` | [Components](#components) |
| Put a part's styles on your own element | `buttonStyles` | [Fragments and `mixins`](#fragments-and-mixins) |
| A text style on your own element | `mixins.typography()` | [Fragments and `mixins`](#fragments-and-mixins) |
| Read a token in CSS or in code | `vars`, `theme` | [Tokens](#tokens) |
| Type `props.theme` | `providerTheme`, `default-theme` | [`ThemeProvider`](#themeprovider) |
| A rule from a width up | `media.up()` | [Media and containers](#media-and-containers) |
| A rule in dark mode, or on hover | `mode`, `state` | [Modes, states and colours](#modes-states-and-colours) |
| A lighter or mixed colour | `alpha()`, `mix()` | [Modes, states and colours](#modes-states-and-colours) |
| A row, column, stack or container | `Row`, `Col`, `StackBar`, `Container` | [Layout structures](#layout-structures) |
| A brand or mode for part of a page | `Scope`, `scope()` | [Brands and modes for a subtree](#brands-and-modes-for-a-subtree) |
| Wrap a headless library's component | `element` in the theme | [Library parts](#library-parts) |
| Load the fonts | `styled/fonts.css` | [Fonts](#fonts) |
| Set how the modules print | `js`, `forcedColors`, `readable` | [Options](#options) |

## Exports

| Export | What it is | Entry |
| --- | --- | --- |
| `GlobalStyle` | the theme outside its parts | [`GlobalStyle`](#globalstyle) |
| `Button`, `ButtonIcon`, `Rail` | a component for each part | [Components](#components) |
| `buttonStyles`, `railStyles`, `mixins` | a part's CSS, or a text preset, as a string | [Fragments and `mixins`](#fragments-and-mixins) |
| `vars`, `theme`, `providerTheme` | the tokens | [Tokens](#tokens) |
| `media`, `container` | your breakpoints and containers | [Media and containers](#media-and-containers) |
| `mode`, `state`, `alpha`, `mix` | your modes and states, and colours | [Modes, states and colours](#modes-states-and-colours) |
| `Row`, `Col`, `StackBar`, `Container` | your layout structures | [Layout structures](#layout-structures) |
| `Scope`, `scope`, `portalProps`, `portalHost` | a brand or modes for a subtree | [Brands and modes for a subtree](#brands-and-modes-for-a-subtree) |
| `buttonClass`, `railClass` | the class helpers, the same as `@refract-theme/components/button` | [Helpers](../css/helpers.md) |
| `LAYERS` | the statement that orders the cascade layers, as a string | |

A part is exported as the component's name plus the part's (`ButtonIcon`); the root has the component's name alone. A theme name that would collide with one of these stops the build (`name.clash`).

## Import paths

| Path | What it holds |
| --- | --- |
| `@refract-theme/styled` | everything above; no directive, so a server component can import it |
| `…/styled/components` | `GlobalStyle` and the components, each in a `"use client"` module |
| `…/styled/styles` | the fragments and `mixins` |
| `…/styled/helpers` | `media`, `container`, `mode`, `state`, `alpha`, `mix` |
| `…/styled/tokens` | `vars`, `theme`, `providerTheme` |
| `…/styled/structures` | the layout structures |
| `…/styled/scope` | `Scope` |
| `…/styled/scopes/<name>` | one brand island |
| `…/styled/default-theme` | types `props.theme` |
| `…/styled/fonts.css` | the `@font-face` rules, when the theme has font faces |

A component comes with its library only when you use it. Under Next's webpack build (not Turbopack), a layout that imports from `@refract-theme/styled` puts every component on every page; import from the subpaths there ([Things that surprise](start.md#things-that-surprise)).

What each import added to a production bundle, gzip, over a React page with nothing else. Measured with Vite 8.4.6 and styled-components 6.7.0, on a two-part button theme with breakpoints and a mode, `@refractkit/styled-components` 0.2.0, on 31 December 2026:

| Import | Added, gzip |
| --- | --- |
| a `styled.div` (styled-components alone) | 10.4 kB |
| `vars` | 0.1 kB |
| `scope` | 0.2 kB |
| `media` | 0.3 kB |
| `alpha` | under 0.1 kB |
| `Row`, `Col` (their CSS is in `GlobalStyle`) | 1.0 kB |
| a fragment (`buttonStyles.root()`) | 0.9 kB |
| `GlobalStyle` | 14.0 kB, styled-components included |
| `Button` | 14.4 kB, styled-components included |

`GlobalStyle` and the parts grow with the theme.

## `GlobalStyle`

`GlobalStyle` has no props. Render it once, at the root. It holds what is not a part's own rule: tokens, modes, keyframes, the reset, globals, containers, layout structures, instance parts and utility classes. Without it `overrides` and `instance` do nothing.

It holds only the utility classes that a file of your app uses ([Utility classes](../../theme/utility-classes.md)). It is part of every server response; [Global styles, once](start.md#global-styles-once) says when to link `theme.css` instead.

Font faces are not in it: see [Fonts](#fonts).

## Components

A component is a styled component with its axes as props. A value the axis doesn't have is a type error. The default value writes no attribute.

```tsx
import { Button } from "@refract-theme/styled";

export const Sizes = () => (
  <>
    <Button kind="soft" size="small">Small</Button>
    <Button size={{ base: "small", md: "large" }}>Grows</Button>
    <Button as="a" href="/docs" kind="soft">A link</Button>
    <Button overrides={{ paddingInline: "sm" }}>Narrow</Button>
    <Button instance="rail.action">In a rail</Button>
  </>
);
```

| Prop | What it does |
| --- | --- |
| an axis (`kind`, `size`) | picks a value; an on/off axis takes `true` or `false` |
| a responsive axis, per breakpoint | `size={{ base: "small", md: "large" }}`; the axis needs `$responsive` |
| `overrides` | CSS properties of the utility families the theme lists, by token name; it beats the part's own value and leaves its disabled and state feedback |
| `instance` | names a parent's part that sits on this component (`rail.action`), on a root only |
| `as` | another element or component; the axes still work |
| any other | goes to the element |

A part renders the theme's `element`, and a `div` without one.

`as={AnotherPart}` keeps the outer part's `axes`, `overrides` and `instance`. The two parts' rules then weigh the same, and the one your app imports later may win.

To preset a prop, wrap the component. The `attrs` of a `styled(Button)` run too late, and nothing warns:

```tsx
import type { ComponentProps } from "react";
import { Button } from "@refract-theme/styled";

export const PrimaryButton = ({ overrides, ...props }: ComponentProps<typeof Button>) => (
  <Button kind="soft" {...props} overrides={{ paddingInline: "md", ...overrides }} />
);
```

## Fragments and `mixins`

`<component>Styles.<part>()` gives a part's CSS as a string. An axis you give is fixed to that value. One you leave out follows the element's attribute, as on the class.

```tsx
import { styled } from "styled-components";
import { buttonStyles, mixins } from "@refract-theme/styled";

const Link = styled.a`
  ${buttonStyles.root({ kind: "soft" })}
`;
const Arrow = styled.span`
  ${buttonStyles.icon({ kind: "soft" })}
`;
const Title = styled.h2`
  ${mixins.typography("heading")}
`;
```

The rules stay in the theme's layers, so your own declarations win. `buttonStyles.root(null, { unlayered: true })` takes them out of the layers, and they then beat every layered rule, the disabled and forced-colors ones too; write your own declarations after it in `& { … }`.

Give a child part what you gave the root, a default you rely on too. A part that looks at another one (the icon looks at the button) needs that one's class on the other element; the comment above each fragment says which.

A fragment goes where declarations go: in a component's or a `css` template, in `&:hover { … }`, `.child { … }` or `@media`, and inside a rule of `createGlobalStyle`. It can't stand at the top of `createGlobalStyle` or in `&::before { … }`, and `styled.a(fragment)` without a template prints nothing.

In development a wrong name throws and lists the names there are:

```txt
buttonStyles.root(): unknown value of "kind" "ghost": this theme has "solid", "soft"
```

`mixins.typography("heading")` gives a preset of `typography.mixins` in the parts' base layer. What the preset has under a state, a mode or a width is not included.

## Tokens

`vars` holds each token's `var(--…)`, by the theme's own path. It follows modes, brands and [`retheme`](../css/helpers.md#change-a-seed-at-run-time-retheme): use it first. `theme` has the same shape with literal values at the default modes (`#3b5bdb`, `8px`), with no breakpoint applied; `theme.scopes.<name>` holds what a brand or island changes.

```tsx
import { styled } from "styled-components";
import { theme, vars } from "@refract-theme/styled";

const Card = styled.article`
  padding: ${vars.layout.spacing.md};
  color: ${vars.colors.brand["600"]};
  border-color: ${vars.colors.brand.base};
`;

export const brandHex: string = theme.colors.brand["600"];
export const promoHex: string = theme.scopes.promo.colors.brand["600"];
```

A token that is also a group keeps its own value under `base`. Write `vars.colors.brand.base`: interpolating the group (`${vars.colors.brand}`) type-checks and prints broken CSS.

A colour made live from a seed (a ladder) has the build's value in `theme`, fitted to sRGB, so the page's can differ slightly. A value the build can't know is left out of `theme` ([`styled-components.unknown-value`](../../reference/messages.md#styled-components.unknown-value)).

## `ThemeProvider`

Code that imports `vars` needs no provider. If yours reads `props.theme`, give `ThemeProvider` the ready `providerTheme` (`theme` with `vars` beside it) and import its type once:

```tsx
import { styled, ThemeProvider } from "styled-components";
import { providerTheme } from "@refract-theme/styled";
import type {} from "@refract-theme/styled/default-theme";

const Note = styled.p`
  color: ${({ theme }) => theme.vars.colors.text};
`;

export const App = () => (
  <ThemeProvider theme={providerTheme}>
    <Note>Saved.</Note>
  </ThemeProvider>
);
```

A `tsconfig` whose `include` matches the theme's folder (Next's default does) types `props.theme` with no import. With two themes in one app, list the theme folders in `exclude` and import the one you want.

## Media and containers

`media.up`, `down`, `only` and `between` have the same edges as the theme's own rules. `media.widths` holds the widths in px, and `.query` gives the condition alone:

```tsx
import { styled } from "styled-components";
import { container, media, vars } from "@refract-theme/styled";

export const Card = styled.article`
  ${container.card.establish}
  ${media.up("md")`padding: ${vars.layout.spacing.md};`}
  ${media.between("sm", "lg")`gap: ${vars.layout.spacing.sm};`}
`;

export const CardTitle = styled.h3`
  ${container.card.up("md")`font-size: 2rem;`}
`;

export const wide = (): boolean => matchMedia(media.up("md").query).matches;
export const tablet: number = media.widths.md;
```

`container.<name>.up(size)` and `down(size)` query a container by its sizes, `establish` is the declaration that makes an element one, and `anchor` is the class that does.

A helper's block goes anywhere `css` is taken: `styled`, `css`, `createGlobalStyle`. For typed props inside it, give the tag a generic: ``media.up("md")<{ wide: boolean }>`…` ``.

In development a wrong name throws:

```txt
media.between(): "lg" (1024px) is not below "sm" (640px); write the lower breakpoint first
```

## Modes, states and colours

`mode.<mode>.<value>` applies its block where the value is in force: the nearest element that sets the mode wins (itself, an ancestor, or a part that fixes it), exact for three setting elements inside one another, and the bound media query counts where nothing sets the mode. An on/off mode has `true` and `false` (`mode.highContrast.true`). Your selector keeps its weight.

`state.<state>` is the theme's own selector at a real pseudo-class's weight: hover only where the device can hover, and not on a disabled element. Of two states written one after the other, the later wins. `first`, `last`, `only`, `odd` and `even` don't count a `<style>` element, as styled-components writes one before a component you define in a server file (the plain selectors of `theme.css` do, if you load it too).

```tsx
import { styled } from "styled-components";
import { alpha, mix, mode, state, vars } from "@refract-theme/styled";

export const Card = styled.article`
  border: 1px solid ${alpha(vars.colors.text, 0.2)};
  ${mode.theme.dark`background: ${mix(vars.colors.text, "black", "30%")};`}
  ${state.hover`border-color: ${vars.colors.text};`}
`;
```

`.global` is the form for the top level of a `createGlobalStyle` block; the plain form there would style every element. `.selector` is the selector that sets the value (not one that asks for it), and `state.<state>.selector` is the state's selector alone.

Write a pseudo-element inside the helper (``${mode.theme.dark`&::before { … }`}``), not around it. A bundle that uses one mode holds them all.

`alpha()` is relative colour (Chrome 131, Safari 18, Firefox 133). `mix()` is `color-mix()` in oklch (Chrome 111, Safari 16.2, Firefox 113). Both follow the modes, being written on the variables.

## Layout structures

The theme's columns, stacks, grids and container are components. A setting is a prop; a breakpoint's prop holds the settings from that width up, and `span={{ base: 6, md: 4 }}` says the same. With both, the breakpoint's prop wins.

```tsx
import { Col, Container, Row, StackBar } from "@refract-theme/styled";

export const Page = () => (
  <Container>
    <StackBar>title</StackBar>
    <Row>
      <Col span={12} md={{ span: 4 }}>side</Col>
      <Col as="main" span={{ base: 12, md: 8 }}>text</Col>
    </Row>
  </Container>
);
```

Each renders a `div`, or what `as` gives, and takes its props. Their rules are in `GlobalStyle`. In a `styled(Col)`, use `forwardedAs` for `as`. A breakpoint named like a setting (`span`) has no prop of its own ([`styled-components.breakpoint-prop`](../../reference/messages.md#styled-components.breakpoint-prop)); write it inside the setting.

On one element, a part's rule wins over a structure's: structures print in `refract.base.parts.structures`, a layer under the parts.

## Brands and modes for a subtree

`<Scope value>` takes what `scope()` takes: a brand's name, or modes and a brand together. The element is the same as `<div {...scope(value)}>`, and it works in a server component.

A brand that is an [island](../../theme/brands.md#print-a-brand-in-its-own-file) has its styles in a module of its own. Render its component once on a page that uses it:

```tsx
import { Scope, scope } from "@refract-theme/styled";
import { PromoGlobalStyle } from "@refract-theme/styled/scopes/promo";

export const Offer = () => (
  <>
    <PromoGlobalStyle />
    <Scope value="promo" as="section">offer</Scope>
    <Scope value={{ brand: "promo", theme: "dark" }}>offer at night</Scope>
    <footer {...scope({ theme: "dark" })}>dark footer</footer>
  </>
);
```

A dialog or menu that a library renders into `document.body` sits outside the element that set the mode. `portalProps(trigger)` and `portalHost()` give it the scope of its trigger ([Helpers](../css/helpers.md#keep-a-mode-in-a-portal)).

## Library parts

A part whose `element` names a library's component wraps it: the library's props reach the library, and the part's axes don't.

```txt
element: { import: "@radix-ui/react-dialog", export: "Content" }
```

- Install the library in the app; the manifest's `peers` lists it.
- `import` is a package or a subpath of one. A path or alias of your app (`./`, `@/`) renders a `div` ([`styled-components.library-element`](../../reference/messages.md#styled-components.library-element)); pass such a component with `as`.
- `export` may be `default`, or dotted (`Menu.Item`). A library's root that renders no element (`Dialog.Root`) is no part: use the library's own.
- Name no axis like a prop of the library's component (`side`). Using the component is then a type error: `the axis side is also a prop of Content of @radix-ui/react-popover: rename the axis in the theme`. Props a library types as `any`, or by its `as`, can't be checked.
- `as` replaces the library's component; `forwardedAs` is the library's own `as`. A `className` function is dropped, because styled-components takes text only: style the library's `data-*` attributes instead. A `style` function works.

## Fonts

A theme with `fontFaces` writes `styled/fonts.css`. The faces are not in `GlobalStyle`, so a style injected at run time never loads them again. Import it once, at the root; `init` does:

```txt
import "@refract-theme/styled/fonts.css";
```

With the `css` adapter listed too, `fonts.css` of that adapter holds the same faces: import one.

A font address that starts at the root has `fontsBase` in front of it ([Typography](../../theme/typography.md#fonts-you-host)).

## Options

The adapter is the package `@refractkit/styled-components`. Write it as an object to set an option ([the values `use` takes](../../reference/values.md#values-adapters-use)); the keys every adapter takes are in the [config reference](../../reference/config.md#keys-of-every-adapter).

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "styled-components", forcedColors: true }],
} satisfies RefractConfig;
```

<!-- config-docs: adapter:styled-components -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `js` | `boolean` | not set | Print JavaScript with .d.ts files (default) or TypeScript sources (false). |
| `forcedColors` | `boolean` | `false` | Print the forced-colors fix derived from each part's rules. |
| `readable` | `boolean` | `false` (on in `refract dev`, `refract build --watch` and the dev server of the Vite and Next plugins, for a css, scss or styled-components instance that does not set it) | Print a comment with the resolved value after each expression (a toggle, a calc, a live step). Never printed with minify. |
<!-- /config-docs -->

- `js: false` prints the modules as TypeScript sources.
- `forcedColors: true`: a focus ring drawn with a shadow, and a background without a border, also print a transparent outline, so they show under forced colors.
- `readable: true` puts a comment after each expression with the value it resolves to, for reading the printed files. styled-components drops it when it runs, and a fragment never has it. Build the server and the client bundle with the same `readable`: else React logs a class mismatch in development.

`minify` removes the comments and the indentation.

## The manifest

`refract/manifest.json` lists the components for tools, under `outputs.styled.contract` (`styled` is the instance's name): the import path, `global` (`GlobalStyle`), and for each part its export, element and props with their values, then `defaults` (the value of a prop left out), `responsive` (the breakpoints of a prop that takes a value per breakpoint) and `names` (a prop or `instance` value the theme spells another way). The layout structures and `Scope` are not in it.

```txt
"button.root": {
  "export": "Button",
  "element": "button",
  "props": { "kind": ["solid", "soft"], "size": ["small", "large"], "instance": ["rail.action"] },
  "defaults": { "kind": "solid", "size": "small" },
  "responsive": { "size": ["sm", "md", "lg"] }
}
```

## Versions

styled-components 6.4.0 or later and React 18 or later. An older styled-components stops when the modules load:

```txt
refract: this module needs styled-components 6.4.0 or later, and 6.3.9 is installed: npm install styled-components@6
```

The CSS in the modules needs the same browsers as the CSS adapter's; the build prints them as `floor`.

One page can hold one styled output of a theme: two give their components the same class, and in development the second says so.

## Messages

The build's own messages, each with what to do, are in [Messages](../../reference/messages.md#styled-components-the-styled-components-adapter).

## Next steps

- [Add it to your app](start.md): Set up the output and style a first component.
- [Components](../../theme/components.md): Declare parts and axes; the components follow them.
- [Config](../../reference/config.md): Every key of `refract.config.ts`.
