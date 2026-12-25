# Writing a theme

The theme file is the one file you edit. These pages show each part of it, from the smallest form that works to the most complete. Every page has the same shape, and every example builds: the theme code is checked, and so is the CSS printed under it.

## Levels

Each page is cut into levels. Read down to the level that fits you and stop there. [Your path](your-path.md) says which pages and levels fit each kind of reader, and what command goes with them.

| Level | For | What it adds |
| --- | --- | --- |
| Start | solo, by hand ([persona 1](your-path.md#solo-by-hand-persona-1)) | values you write yourself, in the fewest lines |
| Generated | solo with seeds ([persona 2](your-path.md#solo-with-seeds-persona-2)) | a few seeds, and Refract makes palettes, scales, grids and derived colours |
| Team | small and product teams ([personas 3–4](your-path.md#small-team-persona-3)) | names and meaning (roles, text styles, a container, readable text colours, dark values), so a new person reads the use |
| Advanced | design-system and UI-library teams ([personas 5–6](your-path.md#design-system-team-persona-5)) | control over the generated parts, modes, brands, and the variables to override |

A page leaves out a level when the part has nothing to add there, and its table says so.

## The pages

- [Anatomy of a theme](anatomy.md): what the file is, its keys, how one key reads another.
- [Your path](your-path.md): the pages, levels and commands for each of the six kinds of reader.
- [Colors](colors.md): plain colours, palettes from a seed, light and dark, roles, colour functions, modes and brands.
- [Typography](typography.md): fonts, a scale of sizes, roles, text styles, units, density and brands.
- [Layout](layout.md): spacing, gutters and widths, a spacing scale, columns, the container, stacks and grids, units, density and brands.
- [Breakpoints](breakpoints.md): names for widths, a part that changes from a width up, a container and columns that follow them, ranges and the query unit.
- [Modes](modes.md): light and dark, a mode of your own such as density, a part that changes in a mode, a binding to the OS.
- [States](states.md): hover, focus, disabled and the rest, states of your own, states in a condition.
- [Components](components.md): parts, choices a component offers as attributes, mixins, a local variable, one component inside another.
- [Borders](borders.md): radii, widths and outlines, a radius scale, roles, border mixins, a radius by mode and width.
- [Effects](effects.md): opacity, stacking, shadows, gradients, a lift mixin, a darker shadow in dark.
- [Animation](animation.md): durations and delays, easings, transitions, keyframes, a mixin for a hover, reduced motion, durations that follow the OS.
- [Containers](containers.md): a part that other parts size themselves against, ranges of sizes, a container beside a breakpoint, the anchor class.
- [Globals](globals.md): the reset, the page colours, links and headings on plain elements, any selector.
- [Utilities](utilities.md): not built in this release; the same utility words on a part with `apply`.
- [Presets](presets.md): not built in this release; a headless library's states written by hand.
- [Brands](brands.md): a few values on top of the theme, set by an attribute on any element; a seed that makes a palette, dark values, the three ways to print a brand.
- [Child themes](child-themes.md): a theme file that extends another and states only what changes; an app over a published system, what a child adds, removes and replaces.
- [Build config](build-config.md): `refract.config.ts`, the choices about how the theme is printed: the prefix, the folder, the outputs, several themes.

New to Refract? Start with [Getting started](../start/getting-started.md), then come back here. The words are in the [glossary](../start/glossary.md).
