# Your path

Refract serves six kinds of reader, and they need different amounts of it. This page says which pages and which levels of them to read for each, what you end up with, and the command that fits. Find the section that sounds like you, follow it, and stop when the theme does what you need.

## The four levels

Every page of [Writing a theme](README.md) is cut into the same four levels. A level builds on the one before, and the simple path stays simple: you never read a level you do not need.

| Level | You | What it adds |
| --- | --- | --- |
| Start | write every value by hand | the fewest lines that work: plain values, a palette you write out, a dark value |
| Generated | give a few seeds | a palette, a scale or a grid that Refract makes from a seed |
| Team | name things for their use | roles, text styles, containers: what a value is for, so a new person reads the use |
| Advanced | control the generated parts | pins, curves, modes of your own, brands, and the variables other code overrides |

A page leaves out a level when the part has nothing to add there, and the table at the top of the page says so.

## Solo, by hand (persona 1)

You work alone on small projects and want them consistent with the least effort. You write a small theme and build it.

Read the **Start** level of each page, in this order: [Anatomy](anatomy.md), then [Colors](colors.md#start), [Typography](typography.md#start), [Layout](layout.md#start), [Breakpoints](breakpoints.md#start), [Borders](borders.md#start), [Effects](effects.md#start), [Modes](modes.md#start) (light and dark), [States](states.md#start), [Components](components.md#start), [Animation](animation.md#start) (durations, easings, a fade), [Containers](containers.md#start) (a part that follows the room it has), [Globals](globals.md#start) (the reset and the page colours) and [Presets](presets.md#start) (a headless library's attributes, by hand). [Utilities](utilities.md#start) is not built in this release, and its page shows the words you write on a part today.

You end with a `theme.ts` of plain values that prints CSS variables, and nothing else to learn.

```sh
npx @refractkit/core init
npx refract build
```

`init` writes the file, installs the packages and wires your app ([Getting started](../start/getting-started.md)). `build` prints into `./refract/`; `npx refract dev -- <your dev command>` rebuilds on every save. To print JSON as well, run `npm install -D @refractkit/json` and add `adapters: ["css", "json"]` to a `refract.config.ts` ([the config](../start/first-hour.md#the-config)).

## Solo, with seeds (persona 2)

You want a bigger system than you have time to write. You give a few seeds, a brand colour, a base spacing, a column count, and Refract makes the rest.

Read **Start** and **Generated** of each page: [Colors](colors.md#generated) (a palette from one seed, related hues), [Typography](typography.md#generated) (a scale of sizes), [Layout](layout.md#generated) (a spacing scale, columns), [Breakpoints](breakpoints.md#generated) (a container and spans that follow your widths), [Borders](borders.md#generated) (a radius scale, a derived radius), [Effects](effects.md#generated) (scales and shadow colours from the ink), [Modes](modes.md#generated) (a density that changes a seed) and [Animation](animation.md#generated) (a scale of durations). [States](states.md), [Components](components.md), [Containers](containers.md), [Globals](globals.md), [Utilities](utilities.md) and [Presets](presets.md) have no Generated level.

You end with a theme of a dozen seeds that prints whole palettes, scales and a grid, and changes everywhere when a seed does.

```sh
npx @refractkit/core init --starter
```

`--starter` writes a theme that extends the [starter](../start/glossary.md#rule-glossary-starter), a ready system you move by its seeds, and five components to edit ([With the starter](../start/first-hour.md#with-the-starter)).

## Small team (persona 3)

You ship fast and want the knowledge in the theme, not in people. A new hire should read the theme and know what everything is for.

Read **Team** on each page: [Colors](colors.md#team) (roles, readable text, dark values), [Typography](typography.md#team) (named sizes and text styles), [Layout](layout.md#team) (named spacing, the container, stacks and grids), [Breakpoints](breakpoints.md#team) (what changes below a width, an axis that changes by width), [Borders](borders.md#team) (named radii, shared mixins), [Effects](effects.md#team) (named shadows, a darker shadow in dark, a lift mixin, gradients), [Modes](modes.md#team) (a third theme value, a part in a mode), [States](states.md#team) (states of your own), [Components](components.md#team) (choices as attributes), [Animation](animation.md#team) (roles, a hover that eases, reduced motion), [Containers](containers.md#team) (a container read from another component, ranges), [Globals](globals.md#team) (a dark page, states on links, text styles on headings), [Utilities](utilities.md#team) (words under a state, a width or a mode, with `apply`) and [Presets](presets.md#team) (a name for a library's state, an exit that plays). Read the levels before it too: Team uses what they show.

You end with a theme where every colour, size and gap has a name that says its use, so a new person changes one line and the rest follows.

```sh
npx refract check
npx refract audit
```

`check` reads the theme and lists every fault, with its fix, and writes nothing. `audit` lists text and background pairs whose contrast is too low; it comes from a package you add first, `npm install -D @refractkit/tools` ([CLI reference](../reference/cli.md)).

## Product team (persona 4)

Your team builds one or more products on top of a theme. When a platform or framework changes how it takes styles, you swap the adapter and the theme stays untouched.

Read **Team** on each page, as for a small team, and then the [config](../start/first-hour.md#the-config): the `adapters` key is where an output is added or swapped.

You end with a theme that does not know what prints it: the CSS, JSON and DTCG outputs are adapters, and a new platform is a new adapter, not a new theme.

```sh
npx refract build --only css
npx refract export dtcg
```

`--only` builds the named adapter instances alone. `export dtcg` builds the DTCG output; run `npm install -D @refractkit/dtcg` and add `adapters: ["css", "dtcg"]` to `refract.config.ts` first, or it stops and says so ([CLI reference](../reference/cli.md), [DTCG and migrate](../reference/dtcg-and-migrate.md)). Today the CSS, JSON and DTCG adapters are built.

## Design system team (persona 5)

Your source of truth is outside the code, in Figma or another design tool, and it feeds several products and platforms. The theme is generated from it and written out to many formats.

Read **Advanced** on each page, after the levels before it: [Colors](colors.md#advanced), [Typography](typography.md#advanced), [Layout](layout.md#advanced), [Breakpoints](breakpoints.md#advanced), [Borders](borders.md#advanced), [Effects](effects.md#advanced), [Modes](modes.md#advanced), [States](states.md#advanced), [Components](components.md#advanced), [Animation](animation.md#advanced), [Containers](containers.md#advanced), [Globals](globals.md#advanced) and [Utilities](utilities.md#advanced) (Presets has no Advanced level): control over the generated parts, your own modes, brands on one page.

You read the levels to know what an import gives you and what you still map by hand: your design tool's names against the theme's keys, and its modes against `modes` and `brands`. You end with a raw theme imported from your design tool's tokens, checked, and exported to every format your products use.

```sh
npx refract import figma.tokens.json --out imported/theme.json
npx refract export dtcg
```

`import` needs `npm install -D @refractkit/dtcg-import`; it reads a DTCG file and writes the raw theme it returns. Give `--out` a file of its own and name it in `themes` in `refract.config.ts`, or remove the old `theme.ts` first: a `theme.ts` and a `theme.json` side by side is an error. `export dtcg` needs the setup above, and a round trip back into the same names also needs the adapter written as `{ use: "dtcg", profile: true }` ([DTCG import and export](../reference/dtcg-and-migrate.md)). A design tool reaches Refract through DTCG in this release.

## UI library or white-label team (persona 6)

You build a library or a white-label system that other teams extend. They change it at two levels: the theme, and the output.

Read **Advanced** on each page, as for a design system team, and the [child theme](../start/glossary.md#rule-glossary-child-theme): a consumer's theme file with `extends` states only what it changes, and everything that follows from it is recomputed. At the output level every variable the build prints, such as `--acme-color-brand`, is a name your consumers can override in their own CSS.

You end with a theme your consumers extend by seeds, and a published output they can restyle without touching your source.

```sh
npx refract build --check
```

`build --check` tests that the output on disk is fresh, for a library that commits it ([CLI reference](../reference/cli.md#rule-build-check)). A library in a workspace, built in CI and in a container: [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md). A child theme in practice: [A child theme](../guides/migrate-from-0.1.md#a-child-theme).

## Coming from 0.1

Any persona with a 0.1 theme starts with one command (it needs `npm install -D @refractkit/migrate`), and then reads the section above that fits. [Migrate from 0.1](../guides/migrate-from-0.1.md) walks through it.

```sh
npx refract migrate theme.0.1.json
```
