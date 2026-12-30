# Writing a theme

The theme file is the one file you edit, and each part of it has one page: from a single colour you write by hand to a design system with brands and child themes. Every page opens with the smallest example that works, then adds one section per feature, and every example builds: the theme code is checked, and so is the CSS printed under it.

New to Refract? Start with [Getting started](../start/getting-started.md), then come back here. The words are in the [glossary](../start/glossary.md).

A small badge on each section says which reader it suits. [Who is Refract for?](../start/who-is-it-for.md) says which pages and sections fit each kind of reader, and what command goes with them.

- **Start**: values you write yourself, in the fewest lines.
- **Generated**: a few seeds, from which Refract makes palettes, scales, grids and derived colours.
- **Team**: names and meaning (roles, text styles, a container, readable text colours, dark values), so a new person reads the use.
- **Advanced**: control over the generated parts, modes, brands, and the variables to override.

## The pages

| Page | What you do there |
| --- | --- |
| [Anatomy of a theme](anatomy.md) | see what the file is, its keys, and how one key reads another |
| [Colors](colors.md) | set plain colours, a palette from a seed, light and dark, roles and colour functions |
| [Typography](typography.md) | set fonts, a scale of sizes, text styles, units and density |
| [Layout](layout.md) | set spacing, gutters and widths, columns, the container, stacks and grids |
| [Borders](borders.md) | set radii, widths and outlines, border mixins, a radius by mode and width |
| [Effects](effects.md) | set opacity, stacking, shadows, gradients, a lift mixin, a darker shadow in dark |
| [Animation](animation.md) | set durations and delays, easings, transitions, keyframes, reduced motion |
| [Breakpoints](breakpoints.md) | name widths, and change a part from a width up |
| [Containers](containers.md) | size a part against another part, not the window |
| [Modes](modes.md) | switch values with light and dark, a mode of your own such as density, or the OS |
| [States](states.md) | style hover, focus, disabled and the rest, and states of your own |
| [Components](components.md) | build parts, axes a component offers as attributes, mixins, one component inside another |
| [Globals](globals.md) | style plain elements: the reset, the page colours, links and headings, any selector |
| [Brands](brands.md) | repaint a section with a few values and one attribute |
| [Child themes](child-themes.md) | extend another theme and state only what changes |
| [Build config](build-config.md) | choose the prefix, the folder, the outputs, several themes |
| [Utility words](utilities.md) | write utility words on a part with `apply` |
| [Utility classes](utility-classes.md) | write classes in your markup, override a part, print a mixin as a class |
| [Presets](presets.md) | write a headless library's states by hand (the `presets` key is not built yet) |
