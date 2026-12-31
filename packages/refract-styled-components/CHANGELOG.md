# @refractkit/styled-components

## 0.2.0

The styled-components adapter for 0.2. First release.

- A styled component for each part of your theme's components, with its axes as props: `<Button kind="soft">`. `GlobalStyle` holds the rest of the theme.
- The theme's own classes, attributes, layers and rules, so a page can load `theme.css` and these components together.
- `styled(Button)` and your own styled components win over the theme without `!important`.
- `vars`, `media`, `container`, `mode`, `state`, `alpha()` and `mix()` on the theme's own names, and a fragment for each component part (`buttonStyles`) to use in a component of yours.
- Layout structures and `<Scope>` as components; a server component can read `vars` and call `scope()`.
- A typed `theme` for `ThemeProvider`, written for your theme.
- styled-components 6.4.0 or later and React 18 or later. Vite, and Next.js with either router.
- `refract init --adapter styled-components` in `@refractkit/core` sets an app up, and `refract migrate` gives the 0.2 line for each use of 0.1's styled-components output.
