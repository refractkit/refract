# @refractkit/styled-components

The styled-components output adapter for [`@refractkit/core`](https://refractkit.com). Not released yet: it prints a
styled component for each part of the theme's components, and `GlobalStyle` with everything else of the theme (tokens,
modes, keyframes, reset, globals, structures, utilities), so a page needs no CSS file but the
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

Render `GlobalStyle` once. Before styled-components 6.3 a second one is written after the components, where a structure's
or a container's class can win over a part's own style on the same element.

A part takes its axes as props. To preset one, wrap the component (`(props) => <Button kind="soft" {...props} />`): the
`attrs` of a `styled(Button)` run too late to reach it.

The printed modules need styled-components 6.1.5 or later (an older one is an error when they load) and React 18 or
later. Option: `js` (default `true`); with `js: false` the modules are TypeScript sources.
