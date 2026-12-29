# Who is Refract for?

One theme file prints your CSS, and the same file can print JSON and DTCG too, whether you write it alone by hand, grow it from a few seeds (a brand colour, a base spacing), or run a design system for many products. Find your row, follow its section, and stop when the theme does what you need.

| You are | Refract gives you | Start with |
| --- | --- | --- |
| [Writing a theme by hand](#writing-a-theme-by-hand) | a small file of plain values that prints CSS variables | the Start badge of six pages |
| [Starting from a few colours and sizes](#starting-from-a-few-colours-and-sizes) | palettes, scales and a grid made from your seeds | the Generated badge of each page |
| [A small team](#a-small-team) | names that say what a value is for | the Team badge |
| [A product team sharing one theme](#a-product-team-sharing-one-theme) | one theme, apart from what prints it | the Team badge, then the build config |
| [A design-system team](#a-design-system-team) | your design tool's tokens in, every format out | DTCG import and export, then the Advanced badge |
| [A UI-library or white-label team](#a-ui-library-or-white-label-team) | a theme your consumers extend, and an output they restyle | the Advanced badge, then child themes |

Every section of a [Writing a theme](../theme/README.md) page carries a badge for the reader it suits ([the four badges](#the-four-badges) below).

## Writing a theme by hand

You work alone, on small projects, and want them to look consistent without much effort: one small file, nothing else to learn.

- **Read:** the sections with the Start badge of six pages, in this order: [Anatomy](../theme/anatomy.md), [Colors](../theme/colors.md), [Typography](../theme/typography.md), [Layout](../theme/layout.md), [Modes](../theme/modes.md#light-and-dark) (light and dark) and [Components](../theme/components.md). Each page's At a glance table shows the badge of every section. That is a theme. When you need more, take the other pages in the [page list](../theme/README.md#the-pages) at the sections with the Start badge. Two pages teach a way that builds today beside a key that does not yet: [Utilities](../theme/utilities.md#utility-words-on-a-part) (`apply` words on a part; the `utilities` key is not built yet) and [Presets](../theme/presets.md#a-librarys-attributes-in-a-state) (a headless library's attributes as states; the `presets` key is not built yet).
- **You end with:** a `theme.ts` of plain values that prints CSS variables.
- **Commands:**

```sh
npx @refractkit/core init
npx refract build
```

`init` writes the file, installs the packages and wires your app ([Getting started](getting-started.md)). `build` prints into `./refract/`; your `dev` script rebuilds on every save (through the plugin in Vite and Next, [the scripts](your-framework.md#other-bundlers) elsewhere). To print JSON as well, run `npm install -D @refractkit/json` and add `adapters: ["css", "json"]` to a `refract.config.ts` ([the config](first-hour.md#3-the-config)).

## Starting from a few colours and sizes

You want a bigger system than you have time to write, and a few seeds to start from.

- **Read:** The sections with the Start or Generated badge on each page, beginning with [Colors](../theme/colors.md#a-palette-from-a-seed) (a palette from one seed), [Typography](../theme/typography.md#a-scale-from-one-base) (a scale of sizes) and [Layout](../theme/layout.md#spacing) (a spacing scale, columns). The [page list](../theme/README.md#the-pages) has the rest.
- **You end with:** a theme of a dozen seeds that prints whole palettes, scales and a grid, and changes everywhere when a seed does.
- **Commands:**

```sh
npx @refractkit/core init --starter
```

`--starter` writes a theme that extends the [starter](glossary.md#rule-glossary-starter), a ready system you move by its seeds, with [less motion for visitors who ask](../theme/animation.md#less-motion-for-everyone-who-asks) turned on, and writes five components to edit ([With the starter](first-hour.md#5-with-the-starter)).

## A small team

You ship fast and want the knowledge in the theme, not in people: values named for what they are for.

- **Read:** The sections with the Team badge of [Colors](../theme/colors.md#roles) (roles, readable text, dark values), [Typography](../theme/typography.md#roles), [Layout](../theme/layout.md#roles), [Modes](../theme/modes.md#parts-in-a-mode), [Components](../theme/components.md#choices) (choices as attributes) and [Build config](../theme/build-config.md#size) (a file per component, a size budget, a check in CI). Read the sections with the Start and Generated badges too: Team uses what they show. The other pages follow in the [page list](../theme/README.md#the-pages).
- **You end with:** a theme where every colour, size and gap has a name that says its use, so a new person changes one line and the rest follows.
- **Commands:**

```sh
npx refract check
npx refract audit
```

`check` reads the theme and lists every fault, with its fix, and writes nothing. `audit` lists text and background pairs whose contrast is too low; it comes from a package you add first, `npm install -D @refractkit/tools` ([CLI reference](../reference/cli.md)).

## A product team sharing one theme

Your team builds one or more products on top of one theme. You can swap the output format without touching the theme: when a platform or framework changes how it takes styles, you swap the [adapter](glossary.md#rule-glossary-adapter) (the part that prints the theme in one format) and the theme stays as it is.

- **Read:** the Team badge on each page, as for a small team, and then [Build config](../theme/build-config.md#names-and-folders): the `adapters` key is where an output is added or swapped, and [the config](first-hour.md#3-the-config) in the first hour shows the first one.
- **You end with:** a theme that does not know what prints it: the CSS, JSON and DTCG outputs are adapters, and a new platform is a new adapter, not a new theme.
- **Commands:**

```sh
npx refract build --only css
npx refract export dtcg
```

`--only` builds the named adapter instances alone. `export dtcg` builds the [DTCG](../adapters/dtcg/export.md) output (the design-tokens format design tools read); run `npm install -D @refractkit/dtcg` and add `adapters: ["css", "dtcg"]` to `refract.config.ts` first, or it stops and says so ([CLI reference](../reference/cli.md)). Today the CSS, JSON and DTCG adapters are built.

## A design-system team

Your source of truth is outside the code, in Figma or another design tool, and it feeds several products and platforms. Its tokens come in, are checked, and the theme goes out to many formats.

- **Read:** [DTCG import and export](../adapters/dtcg/export.md) first: [DTCG](../adapters/dtcg/export.md) is the design-tokens file format, and it is how your design tool's tokens reach Refract. Then the sections with the Advanced badge on the pages your tokens touch, after the sections before them: [Colors](../theme/colors.md#modes-and-brands), [Typography](../theme/typography.md#units-modes-and-brands), [Layout](../theme/layout.md#units-modes-and-brands), [Modes](../theme/modes.md#follow-the-os-or-choose-a-default), [Components](../theme/components.md) (a choice on several parts, a local variable, a mixin of components), [Brands](../theme/brands.md#print-a-brand-your-way) (the three ways to print a brand, brands at run time) and [Build config](../theme/build-config.md#several-themes) (several themes, a shared or published output). The rest of the [page list](../theme/README.md#the-pages) follows, as you need it.
- **You end with:** a [raw theme](../adapters/every-build.md#rule-file-raw) (the theme as plain data) imported from your design tool's tokens, checked, and exported to every format your products use. The badges tell you what an import gives you and what you still map by hand: your design tool's names against the theme's keys, and its modes against `modes` and `brands`.
- **Commands:**

```sh
npx refract import figma.tokens.json --out imported/theme.json
npx refract export dtcg
```

`import` needs `npm install -D @refractkit/dtcg-import`. It picks the importer from the file name (`*.tokens.json`, `*.resolver.json`, `resolver.json` or `tokens.json`); for any other name add `--with dtcg`. Give `--out` a file of its own (the default `theme.json` is a second theme file beside a `theme.ts`), and see [DTCG import and export](../adapters/dtcg/import.md) for what to do with it, the round trip back into the same names, and what an import cannot carry.

## A UI-library or white-label team

You build a library or a white-label system that other teams extend. They can change it in two places: the theme, and the output.

- **Read:** the Advanced badge on each page, as for a design-system team, and [Child themes](../theme/child-themes.md#an-app-over-a-published-system) from the section with the Team badge: a consumer's theme file with `extends` states only what it changes, and everything that follows from it is recomputed. [Brands](../theme/brands.md#print-a-brand-your-way) shows the other way a consumer changes your theme, by values, and [Build config](../theme/build-config.md#several-themes) shows how you publish the output (`package`, `link`). In the output, every variable the build prints, such as `--acme-color-brand`, is a name your consumers can override in their own CSS.
- **You end with:** a theme your consumers extend by seeds, and a published output they can restyle without touching your source.
- **Commands:**

```sh
npx refract build --check
```

`build --check` tests that the output on disk is fresh, for a library that commits it ([CLI reference](../reference/cli.md#rule-build-check)). A library in a workspace, built in CI and in a container: [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md). A child theme in practice: [A child theme](https://github.com/refractkit/refract/blob/main/MIGRATING.md#a-child-theme). Publishing the theme as a package, and the pipeline around it: [Ship the output as a package](../adapters/ship-a-package.md), [CI](../guides/ci.md).

## The four badges

Every section of a [Writing a theme](../theme/README.md) page has one of four badges. A badge builds on the one before, so you read down to the one you need and stop.

| Badge | For | What it adds |
| --- | --- | --- |
| Start | you, writing a theme by hand | the fewest lines that work: plain values, a palette you write out, a dark value |
| Generated | you, starting from a few colours and sizes | a palette, a scale or a grid that Refract makes from a seed |
| Team | a team sharing one theme | names for use: roles, text styles, containers, so a new person reads what a value is for |
| Advanced | a design-system or UI-library team | control over the generated parts (fix one value, change how a scale grows), modes of your own, brands, and the variables other code overrides |

A page has no section with a badge when the part has nothing to add there; its At a glance table lists the badge of every section.

## Coming from 0.1

If you have a 0.1 theme, you start with one command (it needs `npm install -D @refractkit/migrate`), and then read the section above that fits. [Migrate from 0.1](../guides/migrate-from-0.1.md) is the short version, and the packages changed their names.

```sh
npx refract migrate theme.0.1.json
```

## Next steps

- [Getting started](getting-started.md): Run `init` and style a button, in three steps.
- [Writing a theme](../theme/README.md): Open the page list, with every key of the theme file.
