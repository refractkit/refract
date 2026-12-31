# @refractkit/styled-components

The styled-components output adapter for [`@refractkit/core`](https://refractkit.com). Not released yet: it prints a
styled component for each part of the theme's components, and `GlobalStyle` with everything else of the theme (tokens,
modes, keyframes, reset, globals, structures, instance parts, utilities), so a page needs no CSS file but the
theme's own font faces, if it has any (below).

In `refract.config.ts`:

```ts
export default { adapters: [{ use: "styled-components" }] };
```

In the app, after a build (`refract/styled` stands for the styled module of your output: `./refract/styled`, or
`@refract-theme/styled` with the alias `refract init` writes):

```jsx
import { Button, ButtonIcon, GlobalStyle } from "refract/styled";

// once, at the app's root
<GlobalStyle />;

<Button kind="soft" onClick={save}><ButtonIcon /> Save</Button>;
```

A theme with font faces also prints them as a file: import `refract/styled/fonts.css` once. They are not in
`GlobalStyle`, so a style injected at runtime never loads them again.

Render `GlobalStyle` once, at the root: `overrides` and `instance` (below) have their rules only there.

A part takes its axes, `overrides` and `instance` as props. To preset one, wrap the component
(`(props) => <Button kind="soft" {...props} overrides={{ padding: "md", ...props.overrides }} />`): the `attrs` of a
`styled(Button)` run too late to reach it, and nothing warns. With `as={AnotherPart}` these props stay the outer part's. The two parts' rules then tie,
and the one the app imports later may win.

`overrides` sets CSS properties of the utility families the theme lists, by token name:
`<Button overrides={{ paddingInline: "lg" }}>`. It beats the part's own value and leaves its disabled and state feedback.
`instance` names a parent's part that sits on this component: `<Button instance="rail.itemFilled">`.

A part whose `element` names a library's component (`element: { import: "@radix-ui/react-dialog", export: "Content" }`)
wraps it: its own props reach the library, the part's don't.

- Install the library in the app; the manifest's `peers` lists it. `import` is a package or a subpath of one: a path or
  alias of the app (`./`, `@/`) renders a `div`, so pass such a component with `as`.
- `export` may be `default`, or dotted (`Dialog.Content`). `component` is only the name messages use. A library's root that
  renders no element (`Dialog.Root`) is no part: use the library's own.
- Name no axis like one of the library's props (`side`, `size`). Using the component is then a type error: "the axis side is
  also a prop of Content of @radix-ui/react-popover: rename the axis in the theme". Props a library types as `any`, or by
  its `as`, can't be checked.
- `as` replaces the library's component; `forwardedAs` is the library's own `as`. A `className` function is dropped
  (styled-components takes text only): style the library's `data-*` attributes instead; a `style` function works.

A page ships only the components it uses, and only their libraries. Next's webpack build (not Turbopack, its default) is
the exception: once any server component, a layout included, imports from `refract/styled`, every page ships them all.
There, import components in `"use client"` files only, take `scope` and the portal helpers from the main entry
(`refract`), and in a server component import the structures from `refract/styled/structures` and `<Scope>` from
`refract/styled/scope`. Next's app router also needs styled-components'
[style registry](https://styled-components.com/docs/advanced#nextjs), as any app with styled-components does.

To put a part's styles on a styled component of your own, use its fragment:

```jsx
import { buttonStyles, mixins } from "refract/styled";

const Link = styled.a`${buttonStyles.root({ kind: "soft" })}`;
const Title = styled.h2`${mixins.typography("heading")}`;
```

An axis you give is fixed to that value; one you leave out follows the element's attribute, as on the class. The rules
stay in the theme's layers, so your own declarations win; `buttonStyles.root(null, { unlayered: true })` takes them out, and then your own go after
it in `& { … }` to win. Give a child part what you gave the root, `buttonStyles.icon({ kind: "soft" })`, a default you
rely on too.

A fragment goes where declarations go: in a component's or a `css` template, in `&:hover { … }`, `.child { … }` or
`@media`, and inside a rule of `createGlobalStyle`. It can't stand at the top of `createGlobalStyle` or in
`&::before { … }`, and `styled.a(fragment)` without a template prints nothing.

The theme's tokens come from the same import, usable in a server component too, with `scope`, `portalProps`,
`portalHost` and the class helpers (`buttonClass`):

```jsx
import { styled } from "styled-components";
import { vars } from "refract/styled";

const Card = styled.article`
  padding: ${vars.layout.spacing.md};
  background: ${vars.colors.surface.raised};
`;
```

Use `vars`: each leaf is the token's `var(--…)`, so it follows modes, scopes and `retheme`. `theme` is the same tree with
the literal values (colours in hex or `rgb()`), for code that needs the value itself. They are the values at the default
modes, with no breakpoint applied, and follow nothing; `theme.scopes.<name>` holds what a brand or island changes. A
colour made live from a seed (a ladder) is the build's value, fitted to sRGB, so the page's can differ slightly.

A token that is also a group has its own value under `base`: write `vars.colors.accent.base`. Interpolating the group
itself (`${vars.colors.accent}`) type-checks and prints broken CSS.

If your code reads `props.theme`, give `ThemeProvider` the ready `providerTheme` (`theme` with `vars` beside it) and
import its type once. Code that imports `vars` needs no provider.

```jsx
import { ThemeProvider } from "styled-components";
import { providerTheme } from "refract/styled";
import type {} from "refract/styled/default-theme"; // types `props.theme`

<ThemeProvider theme={providerTheme}>…</ThemeProvider>;
```

A tsconfig whose `include` matches the theme's folder (Next's default does) types `props.theme` with no import. With two
themes in one app, list the theme folders in `exclude` and import the one you want: an excluded file still loads when
imported.

The printed modules need styled-components 6.4.0 or later (an older one is an error when they load) and React 18 or
later.

Options:

- `js` (default `true`): with `js: false` the modules are TypeScript sources.
- `forcedColors` (default `false`): a focus ring drawn with a shadow and a background without a border also print a transparent outline, so they show under forced colors.
- `readable` (default `false`; on under `refract dev`, `--watch` and the Vite and Next dev servers): a comment after each expression with the value it resolves to, for reading the printed files; never in a fragment or with `minify`, and styled-components drops it when it runs.

The build's `manifest.json` lists the components for tools, under `outputs.styled.contract` (`styled` is the instance's name): for each part its export, element and props with their values, the default of each prop, and the breakpoints of a prop that takes a value per breakpoint.

## Media and container queries

In a styled component of your own, write your theme's queries by name. No import of styled-components comes with them, so reading `media.widths` in a client bundle costs nothing else.

```tsx
import { styled } from "styled-components";
import { container, media, vars } from "./refract/styled";

export const Card = styled.article`
  ${container.card.establish}
  ${media.up("md")`padding: ${vars.layout.spacing.lg};`}
`;

export const CardTitle = styled.h3`
  ${container.card.up("md")`color: ${vars.colors.ink};`}
`;

/** The condition alone, for `matchMedia`. */
export const wide = (): boolean => matchMedia(media.up("md").query).matches;
```

`media.up`, `down`, `only` and `between` have the same edges as the theme's own rules. Put a helper's block anywhere `css` is taken (`styled`, `css`, `createGlobalStyle`); for typed props inside it, give the tag a generic: ``media.up("md")<{ wide: boolean }>`…` ``. `container.card.anchor` is the class that makes an element the container.

## Modes, states and colours

The same tags for your theme's modes and states, and two colour functions on its variables.

```tsx
import { styled } from "styled-components";
import { alpha, mix, mode, state, vars } from "./refract/styled";

export const Card = styled.article`
  border: 1px solid ${alpha(vars.colors.ink, 0.2)};
  ${mode.theme.dark`background: ${mix(vars.colors.ink, "black", "30%")};`}
  ${state.hover`border-color: ${vars.colors.ink};`}
`;
```

`mode.<mode>.<value>` (an on/off mode has `true` and `false`: `mode.highContrast.true`) applies where the value is in force: the nearest element that sets the mode wins (itself, an ancestor, or a part that fixes it), exact for three setting elements inside one another, and the bound media query counts where nothing sets the mode. Your selector keeps its specificity. `.global` is the form for the top level of a `createGlobalStyle` block; the plain form there would style every element. `.selector` is the selector that sets the value, not one that asks for it. `state.<state>` is the theme's own selector at a real pseudo-class's specificity (hover under `(hover: hover)`, off when disabled), so of two states written one after the other the later wins.

Write a pseudo-element inside the helper (``${mode.theme.dark`&::before { … }`}``), not around it. A bundle that uses one mode holds them all, about 0.6 KB compressed for light and dark and 1.2 KB for four modes; without `mode` and `state` it holds none.

`alpha()` is relative colour (Chrome 131, Safari 18, Firefox 133) and `mix()` is `color-mix()` (Chrome 111, Safari 16.2, Firefox 113); both follow the modes, being written on the variables.

## Structures

The theme's rows and columns, stacks, grids and container are components: `Row`, `Col`, `Stack<Name>`, `Grid<Name>` and `Container`.

```tsx
import { Col, Container, Row } from "./refract/styled";

export const Page = () => (
  <Container>
    <Row>
      <Col span={6} md={{ span: 4 }}>side</Col>
      <Col as="main" span={6} md={{ span: 8 }}>text</Col>
    </Row>
  </Container>
);
```

A setting (`span`, `offset`, a container's `variant`) is a prop; a breakpoint's prop holds the settings from that width up, and `span={{ base: 6, md: 4 }}` says the same; with both, the breakpoint's prop wins. Each renders a `div`, or what `as` gives, and takes its props. Their rules are in `GlobalStyle`, so render it. In `styled(Col)`, use `forwardedAs` for `as`. A breakpoint named like a setting (`span`) has no prop of its own, and the build says so: write it inside the setting, `span={{ span: 4 }}`. One whose name JSX can't write (`2xl`) goes there too.

## Brands and modes for a subtree

```tsx
import { Scope } from "./refract/styled";

<Scope value="blue">…</Scope>;
<Scope value={{ brand: "blue", theme: "dark" }} as="section">…</Scope>;
```

`value` is what `scope()` takes, and the element is the same as `<div {...scope(value)}>`. It works in a server component.

A brand that is an island has its styles in a module of its own. Render its component once on a page that uses it; other pages don't load it.

```tsx
import { Scope } from "./refract/styled";
import { BlueGlobalStyle } from "./refract/styled/scopes/blue";

<>
  <BlueGlobalStyle />
  <Scope value="blue">…</Scope>
</>;
```
