# @refractkit/styled-components

The styled-components output adapter for [`@refractkit/core`](https://refractkit.com). Not released yet: it prints a
styled component for each part of the theme's components, and `GlobalStyle` with everything else of the theme (tokens,
modes, keyframes, reset, globals, structures, instance parts, utilities), so a page needs no CSS file but the
theme's own font faces, if it has any (below).

In `refract.config.ts`:

```ts
export default { adapters: [{ use: "styled-components" }] };
```

In the app, after a build:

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
`styled(Button)` run too late to reach it, and nothing warns. With `as={AnotherPart}` these props stay the outer part's.

`overrides` sets CSS properties of the utility families the theme lists, by token name:
`<Button overrides={{ paddingInline: "lg" }}>`. It beats the part's own value and leaves its disabled and state feedback.
`instance` names a parent's part that sits on this component: `<Button instance="rail.itemFilled">`.

A part whose `element` names a library's component (`element: { import: "@radix-ui/react-dialog", export: "Content" }`)
wraps it: its own props reach the library, the part's don't. Name no axis like one of the library's props (`side`,
`size`): the component's type then says so, and using it is a type error.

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

The printed modules need styled-components 6.4.0 or later (an older one is an error when they load) and React 18 or
later. Option: `js` (default `true`); with `js: false` the modules are TypeScript sources.
