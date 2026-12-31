# @refractkit/styled-components

The styled-components output adapter for [`@refractkit/core`](https://refractkit.com): a styled component for each part of your theme's components, `GlobalStyle` with the rest of the theme, and your tokens, breakpoints, modes and states for your own styled components.

In the app's folder (Vite or Next.js):

```sh
npx @refractkit/core init --adapter styled-components
```

Then, after a build (`refract/styled` stands for the styled module of your output: `./refract/styled`, or `@refract-theme/styled` with the alias `refract init` writes):

```jsx
import { Button, ButtonIcon, GlobalStyle } from "refract/styled";

// once, at the app's root
<GlobalStyle />;

<Button kind="soft" onClick={save}><ButtonIcon /> Save</Button>;
```

It needs styled-components 6.4.0 or later and React 18 or later.

- [Add it to your app](https://github.com/refractkit/refract/blob/main/docs/adapters/styled-components/start.md): setup by `init` or by hand in Vite and Next.js, and what can surprise.
- [Reference](https://github.com/refractkit/refract/blob/main/docs/adapters/styled-components/reference.md): components, fragments, tokens, structures, library parts, options and import paths.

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
