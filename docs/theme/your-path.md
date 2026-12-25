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

Read the **Start** level of six pages, in this order: [Anatomy](anatomy.md), [Colors](colors.md#start), [Typography](typography.md#start), [Layout](layout.md#start), [Modes](modes.md#start) (light and dark) and [Components](components.md#start). That is a theme.

When you need it, in the order of the [page list](README.md#the-pages): [Breakpoints](breakpoints.md#start) (a part that changes from a width), [States](states.md#start), [Borders](borders.md#start), [Effects](effects.md#start), [Animation](animation.md#start) (durations, easings, a fade), [Containers](containers.md#start) (a part that follows the room it has), [Globals](globals.md#start) (the reset and the page colours), [Presets](presets.md#start) (a headless library's attributes, by hand), [Brands](brands.md#start) (a section of the page in another colour), [Child themes](child-themes.md#start) (a copy of a theme with one line changed) and [Build config](build-config.md#start) (a prefix, a folder, a second output). [Utilities](utilities.md#start) is not built in this release, and its page shows the words you write on a part today.

You end with a `theme.ts` of plain values that prints CSS variables, and nothing else to learn.

```sh
npx @refractkit/core init
npx refract build
```

`init` writes the file, installs the packages and wires your app ([Getting started](../start/getting-started.md)). `build` prints into `./refract/`; `npx refract dev -- <your dev command>` rebuilds on every save. To print JSON as well, run `npm install -D @refractkit/json` and add `adapters: ["css", "json"]` to a `refract.config.ts` ([the config](../start/first-hour.md#the-config)).

## Solo, with seeds (persona 2)

You want a bigger system than you have time to write. You give a few seeds, a brand colour, a base spacing, a column count, and Refract makes the rest.

Read **Start** and **Generated** of each page: [Colors](colors.md#generated) (a palette from one seed, related hues), [Typography](typography.md#generated) (a scale of sizes), [Layout](layout.md#generated) (a spacing scale, columns), [Breakpoints](breakpoints.md#generated) (a container and spans that follow your widths), [Borders](borders.md#generated) (a radius scale, a derived radius), [Effects](effects.md#generated) (scales and shadow colours from the ink), [Modes](modes.md#generated) (a density that changes a seed) and [Animation](animation.md#generated) (a scale of durations), [Brands](brands.md#generated) (one seed makes a brand's palette) and [Child themes](child-themes.md#generated) (a new seed in a child). [States](states.md), [Components](components.md), [Containers](containers.md), [Globals](globals.md), [Utilities](utilities.md), [Presets](presets.md) and [Build config](build-config.md) have no Generated level.

You end with a theme of a dozen seeds that prints whole palettes, scales and a grid, and changes everywhere when a seed does.

```sh
npx @refractkit/core init --starter
```

`--starter` writes a theme that extends the [starter](../start/glossary.md#rule-glossary-starter), a ready system you move by its seeds, with the [reduced-motion floor](animation.md#less-motion-for-everyone-who-asks) turned on, and writes five components to edit ([With the starter](../start/first-hour.md#with-the-starter)).

## Small team (persona 3)

You ship fast and want the knowledge in the theme, not in people. A new hire should read the theme and know what everything is for.

Read **Team** on [Colors](colors.md#team) (roles, readable text, dark values), [Typography](typography.md#team) (named sizes and text styles), [Layout](layout.md#team) (named spacing, the container, stacks and grids), [Modes](modes.md#team) (a third theme value, a part in a mode), [Components](components.md#team) (choices as attributes) and [Build config](build-config.md#team) (a file per component, a size budget, a check in CI). Read the levels before each too: Team uses what they show.

When you need it, in the order of the [page list](README.md#the-pages): [Breakpoints](breakpoints.md#team) (what changes below a width), [States](states.md#team) (states of your own), [Borders](borders.md#team), [Effects](effects.md#team), [Animation](animation.md#team), [Containers](containers.md#team), [Globals](globals.md#team), [Utilities](utilities.md#team), [Presets](presets.md#team), [Brands](brands.md#team) (dark values in a brand, the mistake to avoid, `scope()`) and [Child themes](child-themes.md#team) (an app over a published system, additions, what a child takes away).

You end with a theme where every colour, size and gap has a name that says its use, so a new person changes one line and the rest follows.

```sh
npx refract check
npx refract audit
```

`check` reads the theme and lists every fault, with its fix, and writes nothing. `audit` lists text and background pairs whose contrast is too low; it comes from a package you add first, `npm install -D @refractkit/tools` ([CLI reference](../reference/cli.md)).

## Product team (persona 4)

Your team builds one or more products on top of a theme. When a platform or framework changes how it takes styles, you swap the adapter and the theme stays untouched.

Read **Team** on each page, as for a small team, and then [Build config](build-config.md#start) from its start: the `adapters` key is where an output is added or swapped, and [the config](../start/first-hour.md#the-config) in the first hour shows the first one.

You end with a theme that does not know what prints it: the CSS, JSON and DTCG outputs are adapters, and a new platform is a new adapter, not a new theme.

```sh
npx refract build --only css
npx refract export dtcg
```

`--only` builds the named adapter instances alone. `export dtcg` builds the DTCG output; run `npm install -D @refractkit/dtcg` and add `adapters: ["css", "dtcg"]` to `refract.config.ts` first, or it stops and says so ([CLI reference](../reference/cli.md), [DTCG and migrate](../reference/dtcg-and-migrate.md)). Today the CSS, JSON and DTCG adapters are built.

## Design system team (persona 5)

Your source of truth is outside the code, in Figma or another design tool, and it feeds several products and platforms. The theme is generated from it and written out to many formats.

Start with [DTCG import and export](../reference/dtcg-and-migrate.md): it is how your design tool's tokens reach Refract, and it shows what an import gives you. Then read **Advanced** on the pages your tokens touch, after the levels before them, in the order of the [page list](README.md#the-pages): [Colors](colors.md#advanced), [Typography](typography.md#advanced), [Layout](layout.md#advanced), [Modes](modes.md#advanced), [Components](components.md#advanced), [Brands](brands.md#advanced) (the three ways to print a brand, what a brand may hold, brands at run time) and [Build config](build-config.md#advanced) (several themes, partials, a shared or published output).

When you need it: [Breakpoints](breakpoints.md#advanced), [States](states.md#advanced), [Borders](borders.md#advanced), [Effects](effects.md#advanced), [Animation](animation.md#advanced), [Containers](containers.md#advanced), [Globals](globals.md#advanced), [Utilities](utilities.md#advanced) (Presets has no Advanced level) and [Child themes](child-themes.md#advanced) (what merges, what a child hides, replacing a part).

You read the levels to know what an import gives you and what you still map by hand: your design tool's names against the theme's keys, and its modes against `modes` and `brands`. You end with a raw theme imported from your design tool's tokens, checked, and exported to every format your products use.

```sh
npx refract import figma.tokens.json --out imported/theme.json
npx refract export dtcg
```

`import` needs `npm install -D @refractkit/dtcg-import`; it reads a DTCG file and writes the raw theme it returns. Give `--out` a file of its own and name it in `themes` in `refract.config.ts`, or remove the old `theme.ts` first: a `theme.ts` and a `theme.json` side by side is an error. `export dtcg` needs the setup above, and a round trip back into the same names also needs the adapter written as `{ use: "dtcg", profile: true }` ([DTCG import and export](../reference/dtcg-and-migrate.md)). A design tool reaches Refract through DTCG in this release.

## UI library or white-label team (persona 6)

You build a library or a white-label system that other teams extend. They change it at two levels: the theme, and the output.

Read **Advanced** on each page, as for a design system team, and [Child themes](child-themes.md#team) from its Team level: a consumer's theme file with `extends` states only what it changes, and everything that follows from it is recomputed. [Brands](brands.md#advanced) shows the other way a consumer changes your theme, by values, and [Build config](build-config.md#advanced) shows how you publish the output (`package`, `link`). At the output level every variable the build prints, such as `--acme-color-brand`, is a name your consumers can override in their own CSS.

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
