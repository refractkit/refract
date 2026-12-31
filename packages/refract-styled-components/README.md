# @refractkit/styled-components

The styled-components output adapter for [`@refractkit/core`](https://refractkit.com). Not released yet: it prints a
styled component for each part of the theme's components, and no tokens, so a page also needs the theme's variables
(from the `css` adapter's `theme.css`).

In `refract.config.ts`:

```ts
export default { adapters: [{ use: "styled-components" }] };
```

In the app, after a build:

```jsx
import { Button, ButtonIcon } from "refract/styled";

<Button kind="soft" onClick={save}><ButtonIcon /> Save</Button>;
```

A part takes its axes as props. To preset one, wrap the component (`(props) => <Button kind="soft" {...props} />`): the
`attrs` of a `styled(Button)` run too late to reach it.

The printed modules need styled-components 6.1.5 or later (an older one is an error when they load) and React 18 or
later. Option: `js` (default `true`); with `js: false` the modules are TypeScript sources.
