# @refractkit/styled-components

## 0.2.4

### Patch Changes

- 20db0fe: Ordering the printed rules takes less work on a theme with many parts. The output is the same, byte for byte.

## 0.2.3

### Patch Changes

- Carries the printing code that the CSS and SCSS adapters share as of this release. What these two adapters print does not change.

## 0.2.2

### Patch Changes

- 97a499b: Sizes that grow with the window: `fluid` beside `base` and `scale`.

  `fontSize: { base: 16, scale: "major-third", fluid: { from: "sm", to: "xl", base: 20 } }` makes every step a `clamp()` between its size in a small window and its size in a large one. It works on every scale of lengths (type, spacing, gutters, sizes, border widths, radii and offsets), with its own ratio at the large end, over the nearest container (`follow: "container"`), in modes and brands (`fluid: null` stops it) and in a `live` scale. One size may run between two steps: `{ ref: "layout.spacing.md", fluid: { to: "xl", value: ref("layout.spacing.2xl") } }`. `retheme` works the steps out again from a new seed. An adapter of your own gets the small ends until it states `api: 2`; one that prints CSS rules is refused for such a theme until then. The build warns when a font size grows so much that zooming in can't reach 200%.

  In `theme.json` the small end stays the token's `value`, and `fluid` beside it holds both ends, the range and the `clamp()`.

## 0.2.1

### Patch Changes

- de973c1: A child theme with a `route` (an island or a `"mode"` child) can now change a component's declarations, a mixin's and a global element's, not only token values. An island's file also repeats the other rules of a property it changes, so an axis value, a breakpoint or a state still wins inside it. An entry for a condition the part doesn't have and a declaration an island removes are errors (`merge.scoped-structure`); a `"mode"` child may remove one, unless the parent's other rules give the property different values there. `utilities`, `presets`, accessibility entries and a mixin's utility class stay the parent's, with the new warning `merge.scoped-shared`.

  New warning `cascade.mode-hides`: a part that sets a property under some values of a mode only, where another rule of the part (a breakpoint, another axis, a shorthand) sets it for the others. Under the other values of the mode, the breakpoint's, the axis's or the shorthand's value does not show; set the property there without a mode too.

  `refract migrate` no longer says that a scope's rule changes print nowhere.

  Fixes:

  - `chip: { instance: "button", … }`, the short form of a component whose only part is another component, is an instance as the long form is: its rules win over the button's axis values.
  - In Safari, a property set under some values of a mode only, with nothing below it, lost its value under the others. It now falls back as it does in Chrome.
  - A value a part's mixin sets for a state or a width is no longer replaced, under the other values of the mode, by the part's base value.

- f56a9ff: A part that fixes a mode for its subtree (`sets`) shows the island's values inside an island. It showed the parent's.
- 4c14987: The theme in shadow roots: `shadow`, `prefix` and `root: ":host"` build.

  - `{ use: "css", shadow: "inherit" }` prints the theme's sheet for shadow roots of its own page: the variables, modes and brands reach in from the page.
  - `{ use: "css", shadow: "isolated", prefix: "widget" }` prints a theme that is its own root on the shadow host. `prefix` renames the instance's variables and mode attributes; the classes stay, so the class helpers fit every sheet.
  - `root: ":host"` prints the whole build for shadow roots, in the css and scss adapters. The styled-components adapter doesn't take it yet (`adapter.not-yet`).
  - New messages: the warnings `config.shadow-prefix` and `css.shadow-outside`, and the notes `css.no-derivations` and `scss.no-derivations`.

  A fix: a part that is the scope element of an island (`<button class="df-button" data-df-brand="blue">`) keeps its own colours. It was painted with the page's, `globals.themeSurface`, which now print in `refract.globals.scopes`.

- cdb64b6: A part now beats a layout structure (a row, column or stack) on the same element, and an instance part beats its component under forced colours, reduced motion and more contrast, whatever order the files or style blocks load in.

  A `revert-layer` in a part now falls back to a structure's value on the same element.

  If your app lists Refract's layers by hand, add `refract.base.parts.structures` before `refract.base.parts`, and `refract.env.instances` between `refract.env.parts` and `refract.env.utilities`. Until every Refract sheet on a page is rebuilt with this version, or your list has the new names, an instance part's accessibility rule also beats a `forced-colors:` or `reduced-motion:` utility on the same element.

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
