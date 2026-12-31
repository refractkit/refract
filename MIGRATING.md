# Moving from Refract 0.1 to 0.2

0.2 is published under a new scope, `@refractkit/*` (core is `@refractkit/core`), and each package versions on its own.
The 0.1 packages (`@theme-registry/refract` and its adapters) get no new releases; they are deprecated after 0.2.0 and
stay installable.

**Convert your theme once.** Install the core and the migrate package, then give `refract migrate` your 0.1 build config
(or a raw theme file); install each adapter the config names (`@refractkit/css` at least, as [the walkthrough below](#install-the-adapters-the-config-names) does):

```sh
npm install -D @refractkit/core @refractkit/css @refractkit/migrate
npx refract migrate theme.config.ts
```

`npx @refractkit/migrate theme.config.ts` does the same in one line, without adding the packages to the project first.

It writes `theme.json`, `migrate-report.md` and, from a build config, `refract.config.ts`, beside your files and never over
them. Nothing is dropped silently: each 0.1 feature is converted, or listed in the report with its file, line and what to do.
To migrate a raw `theme.json` in place, give `--out` another path: the output is never the input, and the message says so. Review the diff, fix what the report lists, then `npx refract build`.

Not in 0.2 yet: the MCP server, the Figma bridge and the skills (they stay
on 0.1 for now), and the keys `presets` and `fluid` (skipped with a warning that names them).

What changed: [CHANGELOG.md](CHANGELOG.md#020). The short version is on the site, [Migrate from 0.1](docs/guides/migrate-from-0.1.md); the walkthrough follows, on a real report, and every flag, file and exit code is in [`refract migrate`](docs/reference/migrate.md).

A script that writes 0.1 themes (from Figma, a token file) is ported rather than migrated: see the package's [porting checklist](packages/refract-migrate/docs/porting.md).

<a id="rule-migrate-guide-nothing-silent"></a>
Nothing is dropped silently. Each 0.1 feature is converted, or listed in `migrate-report.md` with its source file and
line and what to do about it. A feature 0.2 has no form for is listed as a decision or under "Dropped"; a feature 0.2.0
does not build yet is listed under "Not built yet", or as a warning the build prints.

## The example

The walkthrough runs on a 0.1 project with a build config (`theme-ok.config.ts`: five targets, `css`, a second `css`, `scss`,
`styled-components` and `json`) and a raw theme in `theme-ok.raw.ts`: colours with a dark mode, spacing and type scales,
two components (`buttons` with a `primary` and a `secondary` recipe, `dropdownMenu`) and `utilities`. It is the synthetic
project `theme-ok` of the `app-0.1` fixture of `@refractkit/migrate`, copied to an empty folder with
`@refractkit/migrate` installed; no real client data. The fixtures have no single project with a config, components and a
child theme, so a child theme comes [further down](#a-child-theme) from a second fixture.

## Before you start

- Node 22.18 or later (the `engines` of `@refractkit/core`).
- Commit your 0.1 project first, or work on a branch: `migrate` writes `theme.json`, `migrate-report.md` and, from a 0.1
  build config, `refract.config.ts` into the folder, and review that diff before you build. It never edits your 0.1 files.
- Install 0.2 as [getting started](docs/start/getting-started.md) does; `@refractkit/migrate` is the one more package (or run `npx @refractkit/migrate <file>` without installing anything). 0.1's `@theme-registry/refract*` packages are replaced by `@refractkit/*`: [what changed](docs/guides/migrate-from-0.1.md#rule-migrate-what-changed).

## What it does to a theme

A few lines of the example's 0.1 theme, and what `migrate` writes for them:

```txt
// 0.1: theme-ok.raw.ts
colors: { ink: "#111111", brand: { base: "#4c6ef5", text: "#fff", modes: [{ mode: "dark", base: "#91a7ff" }] } },
layout: { spacing: { base: 16, variants: { sm: 8, md: 16 } } },
components: { recipes: { dropdownMenu: { item: { css: { display: "block" } } } } },
```

```txt
// 0.2: theme.json (as JSON, shown here as the same keys)
colors: { ink: "#111111", brand: { base: "#4c6ef5", text: "#fff", modes: { theme: { dark: "#91a7ff" } } } },
layout: { spacing: { base: 16, sm: 8, md: 16, none: 0 } },
components: { dropdownMenu: { css: { display: "block" } } },
```

A mode block is the token's `modes` table, `variants` are plain keys beside the base, and a component with one recipe is
one part. The full theme is [below](#run-it).

## Run it

<a id="rule-migrate-guide-run"></a>
Install the package once, then give `migrate` the 0.1 build config. It reads the `raw` the config holds and the `targets`
it lists:

```sh
npm install -D @refractkit/migrate
npx refract migrate theme-ok.config.ts
```

```txt
The migrated theme has 65 utility classes. 36 of 78 0.1 utility classes have a 0.2 class in the migrated theme (42 have none, listed with why; most are generated tones, which --keep-tones writes). An app build prints only the classes its files write in the new spelling: change your markup (--scan writes migrate-classes.json, old name to new) or the class is gone; name the classes built at run time in utilities.keep. 0.1's 1 recipe class is listed old to new in the report (1 printed as a mixin class): an app build prints only the ones its files write, so change your markup
wrote theme.json (1837 bytes) and migrate-report.md and refract.config.ts from theme-ok.config.ts
20 decisions to make · 2 guesses to review · 0 colour changes · 8 renames · 2 call sites · 3 done · mechanical: 12 rewrites
0 errors
```

It exits 0: the written theme [checks clean](docs/reference/migrate.md#rule-migrate-exit). Three files are new, beside the 0.1 ones, which it never edits: `theme.json`, `refract.config.ts` (the config
input is a 0.1 build config, so it writes one) and `migrate-report.md`. This is the theme (its container's `base` is `"fixed"` or `"fluid"`: [Values](docs/reference/values.md#values-layout-container-base)):

```json theme
{
  "format": 2,
  "breakpoints": {
    "sm": 576,
    "md": 768,
    "lg": 1024
  },
  "colors": {
    "ink": "#111111",
    "muted": "#666666",
    "brand": {
      "base": "#4c6ef5",
      "text": "#fff",
      "modes": {
        "theme": {
          "dark": "#91a7ff"
        }
      }
    },
    "mixins": {
      "solid": {
        "brand": {
          "css": {
            "background": {
              "ref": "colors.brand"
            },
            "color": {
              "ref": "colors.brand.text"
            }
          }
        }
      }
    }
  },
  "layout": {
    "spacing": {
      "base": 16,
      "sm": 8,
      "md": 16,
      "none": 0
    },
    "container": {
      "base": "fixed",
      "inset": {
        "ref": "layout.spacing"
      }
    }
  },
  "typography": {
    "fontSize": {
      "base": 16,
      "sm": 14
    }
  },
  "components": {
    "buttons": {
      "parts": {
        "root": {},
        "primary": {
          "use": [
            "colors.mixins.solid.brand"
          ],
          "css": {
            "display": "inline-flex"
          },
          "states": {
            "hover": {
              "css": {
                "opacity": 0.8
              }
            }
          }
        },
        "secondary": {
          "css": {
            "display": "inline-flex",
            "opacity": 0.9
          }
        }
      }
    },
    "dropdownMenu": {
      "css": {
        "display": "block"
      }
    }
  },
  "utilities": {
    "spacing": {
      "states": [
        "hover"
      ],
      "at": true,
      "include": {
        "properties": [
          "p",
          "m"
        ]
      }
    },
    "colors": {
      "include": {
        "properties": [
          "bg",
          "text"
        ]
      }
    },
    "mixins": [
      "colors.mixins.solid"
    ]
  }
}
```

The `utilities` block is what the [utility classes](#utility-classes) come from. The
config is the written file, with an instance for each of the five targets:

```txt
// Written by refract migrate from theme-ok.config.ts (a 0.1 build config). Each 0.1 key it could not rewrite is a line of migrate-report.md.
import type { RefractConfig } from "@refractkit/core/config";

export default {
  prefix: "dt",
  out: "./generated",
  themes: ["./theme.json"],
  adapters: [
    { use: "css", out: "./css" },
    { use: "css", name: "css-sub", out: "./sub" },
    "scss",
    { use: "styled-components", name: "sc", out: "./sc", js: false },
    { use: "json", out: "./json", modes: true },
  ],
} satisfies RefractConfig;
```

The config's import names the core package you have installed, `@refractkit/core/config`. A project on 0.1's
styled-components changes its imports, templates and recipes:
[A project on 0.1's styled-components](docs/reference/migrate.md#rule-migrate-styled) has the table, and the report gives
each line with this theme's names (`styled.usages`, and place by place with `--scan`); the new modules are described in
[styled-components](docs/adapters/styled-components/start.md). A project on 0.1's SCSS also changes its `@use` lines, variables and `@extend`s:
[A project on 0.1's SCSS](docs/reference/migrate.md#rule-migrate-scss) has the table, and the report names each place; the new
module is described in [SCSS](docs/adapters/scss/start.md).

## Utility classes

<a id="rule-migrate-guide-utilities"></a>
0.2's [utility classes](docs/theme/utility-classes.md) have other names, and an app build prints only the ones its files write.
So a 0.1 class in your markup does nothing until you change it: `dt-utilities-padding-md` is now `dt-p-md`.

- **Change the markup.** `migrate --scan 'src/**/*'` lists each place and writes `migrate-classes.json`, the old name to
  the new one (`null`: there is none). No file of yours is edited.
- **Names built at run time** (from a database, a CMS, or parts of a string) go in `utilities.keep`, without the prefix:
  `keep: ["p-lg"]`.
- **0.1's recipe classes** (`dt-colors-solid-brand`) are [mixins printed as classes](docs/theme/utility-classes.md#a-mixin-as-a-class),
  listed in `utilities.mixins`.
- **Some classes have no 0.2 form:** `peer-` and `motion-safe` variants, the base spacing value (`p`, `m` or `gap` with no
  size; write a step), and generated tones that are not written (`--keep-tones` writes them). The report lists every one
  under its reason.
- **Some print otherwise:** `hover` applies only where the pointer can hover, a `group-` class reads the attribute
  `data-dt-group` in place of the class `dt-group` (`migrate-classes.json` lists it under `markers`, not `classes`),
  `disabled` also matches `aria-disabled="true"`, and a border-width class also sets `border-style: solid`. Of `light:` and
  `dark:`, the one for the default theme mode (the first value, `light` as a rule) applies only where the theme attribute
  says so; 0.1 also applied it when the operating system prefers that mode and no attribute was set. Font sizes written in
  px print in rem. A theme with a fixed container and no breakpoints gets 0.1's widths written as `breakpoints`; a child
  theme cannot, so the report gives the line for the parent.
- **The class prefix can change.** A theme file with no build config takes your package's name (`dt-p-md` becomes
  `acme-p-md` in a package named `acme`); the run says so. Set `prefix: "dt"` in `refract.config.ts` to keep it.
- **A component or part named like a utility class** is renamed, and the report says to what.

## Read the report

Start with the lines at the top of `migrate-report.md`: a headline when 0.2 does something different from 0.1 on the
whole theme (here, utilities), then one count line, then what was scanned and assumed:

```txt
20 decisions to make · 2 guesses to review · 0 colour changes · 8 renames · 2 call sites · 3 done · mechanical: 12 rewrites

call sites not scanned: pass --scan

shades follow modes: no (0.1's default)
```

<a id="rule-migrate-guide-sections"></a>
The sections, in the order the report prints them. A section is there only when it has items; the sections with items (every one but "Mechanical rewrites", "Next steps", "What was converted" and the colour table) are
checklists: each item is a checkbox with its kind, the 0.2 path, the 0.1 file and line, what happened and its `Fix:` (the
kinds are [listed in the reference](docs/reference/migrate.md#rule-migrate-items)):

| Section | What it means | What to do |
| --- | --- | --- |
| Decisions to make | where 0.2 behaves differently from 0.1, or the check of the written theme has a finding: every error, warning and note of it is an item with the 0.1 line it came from, besides a changed winner, two parts on one element, an adapter option that has no 0.2 form | Read each `Fix:` and act where it points: the theme (`theme.json`), the config (`refract.config.ts`) or your markup and CSS. Tick the box in the report |
| Guesses to review (drafted axis map) | `migrate` had no axis map and guessed which 0.1 variants form which axis | Run `--draft-axes`, edit `axes.json`, migrate again with `--axes`; or keep the guess |
| Colour changes (ΔE > n) | a colour whose 0.2 value differs from 0.1's by more than the threshold | Pin the 0.1 colour at the cell the last column names, or keep 0.2's |
| Done, nothing to do | something `migrate` settled for you, said once | Read it; nothing to change |
| Renames | a name that moved: a CSS variable, a mode attribute, an output file, a class | Change your markup, CSS and scripts to the new name |
| Call sites to update by hand | code that calls 0.1's output (`getClass`, `theme.classes`, `theme.media`, a utility class in markup) | Replace each with what the item names; `--scan` lists them with file and line |
| Not built yet | what `migrate` copied as it was or could only partly read, because its rewrite is not built yet: every `unmigrated` item (a key `carry` copied, a structured token's variants, containers, a partly read colour, states) and the `scoped-rules` items | Rewrite it by hand in the 0.2 grammar; see [below](#keys-migrate-does-not-rewrite-yet) |
| Dropped | 0.1 named tones nothing in the theme reads: 0.2 generates nothing unless asked | Write them again with `--keep-tones`, or by hand, if anything outside the theme reads their variable |
| Mechanical rewrites | the count of what was rewritten without asking | Nothing; the [rewrites](docs/reference/migrate.md#rule-migrate-mechanical) are listed in the reference |
| Next steps | what to delete and uninstall once the move is done, and the `npm install -D @refractkit/<adapter>` for each adapter the written config names that is not installed | Do them last |
| What was converted | the coverage table: one row per kind of 0.1 feature the input used, with what became of it | Read it to see that nothing is missing |

<a id="rule-migrate-guide-decisions"></a>
"Decisions to make" is the section to work through first. The report does not mark which items need a choice, but the
`Fix:` tells them apart. Choose: an `overlap`, `two-parts`, `two-ancestors`, `ambiguous-ref`, `moded-no-base`, `no-curve`
or `dropped` item, and an `adapter` item whose option has no 0.2 form. Verify, nothing to change unless it surprises you: a
`changed-winner` or `check` item whose `Fix:` starts "keep 0.2's rule" or "nothing to do unless", and an `adapter` item that
says "compare the built CSS". The first items here are about states; the next ones about the adapter options the config
used:

```txt
- [ ] changed-winner: components (theme-ok.config.ts) — hover no longer paints a disabled part: 0.2 prints it as :hover:not(:disabled, [disabled], [aria-disabled="true"]), where 0.1 printed it on a disabled element too (a within read of hover is the same). Fix: keep 0.2's rule; a disabled control that should still show it needs no entry, its disabled look wins.
- [ ] adapter: config.adapters[0] (theme-ok.config.ts) — the 0.1 target option emit is not where it was. Fix: write files: "components" for a file per component; the single file is the default.
  - target 0 (css) had emit: "split"
- [ ] dropped: utilities.colors (theme-ok.config.ts) — colour classes 0.1 made for named tones 0.2 does not write are lost (0.2 writes a tone only where a token, part or element reads it). Fix: write the tone again (--keep-tones, or by hand) and add the class by hand in a part, or use the palette's base.
```

<a id="rule-migrate-guide-guesses"></a>
A guess is the drafted axis map at work: `buttons` has no root recipe, so each of its parts keeps its variants as one axis
named `variant`. To decide it yourself, write the map and migrate again; an entry of the map holds only the fixed keys of the
[axis map](docs/reference/migrate.md#rule-migrate-axis-map) (here `buttons: { root: "primary" }` would name the root):

```txt
- [ ] axis-guess: components.buttons (theme-ok.config.ts) — rule unmatched: no rule matched buttons (primary, secondary): each part keeps its variants as one axis named variant, and the component has no root. Fix: run refract migrate <file> --draft-axes, edit axes.json (buttons.root), then refract migrate <file> --axes axes.json.
```

```sh
npx refract migrate theme-ok.config.ts --draft-axes
npx refract migrate theme-ok.config.ts --axes axes.json --force
```

The draft also groups sibling recipes named `<part>-<axis>-<value>` (`label-type-nav`, `label-type-footer`) into one axis
(`type`) on that part, written as `modifiers` entries with `axis`; check each such guess, since a child part can look the same. A real delta can be missed too (one that adds properties its part does not set); each component's "not drafted" note lists the name-shaped recipes the draft left as parts, with the reason.

<a id="rule-migrate-guide-colours"></a>
"Colour changes" appears when a mode changes a seed and a colour made from it moves. This one is from another synthetic
fixture (`values-modes.json`), where a dark mode changes the brand seed:

```txt
## Colour changes (ΔE > 2.0)

| token | cell | 0.1 | 0.2 | ΔE | pin the 0.1 colour at |
| --- | --- | --- | --- | --- | --- |
| colors.brand.500 | theme=dark | #6f2cdc | #6a4bb4 | 8.21 | colors.brand.modes.theme.dark.ladder.at.500 |
```

Writing the 0.1 colour (`#6f2cdc`) at `colors.brand.modes.theme.dark.ladder.at.500` keeps it. The threshold is
[`--delta-e`](docs/reference/migrate.md#rule-migrate-colour).

"Renames" is the section that touches the most files outside the theme. The variables are the usual one: 0.1 printed
`--dt-colors-brand`, 0.2 prints `--dt-color-brand`; the report lists every variable of the theme with its new name, and
the mode attribute carries the prefix (`data-theme` is `data-dt-theme`):

```txt
- [ ] rename: modes.theme (theme-ok.config.ts) — the attribute that sets the theme mode was data-theme in 0.1 and is data-dt-theme in 0.2: 0.2's mode attributes carry the prefix "dt". Fix: change the markup, and any script or toggle, that sets data-theme to data-dt-theme.
  - [data-theme="<value>"] → [data-dt-theme="<value>"]
```

"Call sites to update by hand" needs `--scan <glob>` (repeatable) to list the places in your app; without it the report
says `call sites not scanned: pass --scan` and lists only what the config and the theme raise. No file is edited. With
`--scan 'src/**/*'` on the full project, each row is a group with its 0.2 replacement and one line per match:

```txt
### theme.classes

In 0.2: the component's helper from the manifest: button.root({ ... }) returns { className, ...attributes } for the part, and button.root.className is the class it always has (the part's anchor); 0.1's map from recipe to class held one class per variant, which 0.2 does not print. Fix: replace the lookup with the helper of the component (import button from "@refract-theme/components/button"): spread its result on the element, or read .className for the anchor.

- [ ] src/Alias.tsx:8 — `const a = th.classes.components.buttons;`
- [ ] src/Alias.tsx:9 — `const b = store.getTheme().classes.colors;`
- [ ] src/Alias.tsx:10 — `const c = themes.light.classes.layout;`
…
- [ ] src/Card.tsx:11 — `const c = classes.components.buttons.primary;`
- [ ] src/Card.tsx:12 — `const d = theme["classes"].colors.solid.brand;`
…
```

0.2 has [no compatibility helper](docs/reference/migrate.md#rule-migrate-no-calls) for these.

"What was converted" is the last check. Each row names its unit; `converted` is a count of what was written, `cut` means
0.2 has no form for it, `not built yet` means the key was copied or the config entry commented out. The excerpt is shortened: five of this run's eight rows (the `structures`, `breakpoints` and `modes` rows are left out):

```txt
| what | unit | result |
| --- | --- | --- |
| states | state blocks written in components and globals | converted (1) |
| utilities | utility families written | converted (2); cut (2): utilities, utilities.colors; an app build prints only the classes its files write in the new spelling: change the markup (migrate-classes.json, with --scan) or the class is gone; names built at run time go to utilities.keep |
| adapter instances | instances written live in the config (an instance written commented out is not built yet) | converted (5) |
| components and mixins | components, and mixins under the subsystems, written | converted (4) |
| files | 0.1 files whose name or folder changes, listed under Renames (a file with no 0.2 file, and a file that keeps its name, are not counted) | renamed (8) |
```

## What 0.2.0 does not build yet

<a id="rule-migrate-guide-not-yet-keys"></a>
A theme or config key that 0.2.0 accepts and does not build is [skipped with a warning](docs/start/first-hour.md#rule-not-yet-keys)
(`build.not-yet`), and `refract check --strict` makes it an error. Today the keys are `presets`, `fluid`
(fluid scales), `root: ":host"` and `shadow` (shadow roots), `budget.classAtoms` (atomic output) and source maps. The
migrated theme above has none of them.

<a id="rule-migrate-guide-not-yet-adapters"></a>
An adapter instance 0.2 does not build yet ([`react-native`](docs/start/first-hour.md#rule-not-yet-adapters),
a baked instance (`values: "baked"`, what 0.1's `inline` targets become) and the class-based instances
under `strategy: "atomic"`, see [Values](docs/reference/values.md#values-strategy)) fails alone with an error naming it; `strict` does not raise it. `migrate` therefore writes each one
commented out in `refract.config.ts` and lists it under "Decisions to make" and in the coverage row "adapter instances", so
a migrated project builds with exit 0. Remove the comment marks when the release that brings the adapter is installed. ([Values](docs/reference/values.md#values-adapters-values))

### Keys migrate does not rewrite yet

`migrate` rewrites most of a theme and lists what it cannot. A 0.1 key no rewrite takes (`carry`) is copied as it was and
listed under "Not built yet"; so are the `unmigrated` items (a structured token's variants, containers, a colour it
could only partly read, states) and the `scoped-rules` items. Two you may still meet are `effects` transitions and
`globals`. `globals.preset` is rewritten to `globals.reset` (same values), and a plain `effects.transitions` (a base
transition and plain variants) is rewritten to `animation.transitions`, with the base as the group's own value and
each variant under its name, and the recipes that named it point at the new paths. What is not plain is copied, and the
check then reports 0.1's grammar as errors, so the run exits 1 until you rewrite it in 0.2's form by hand; both files are still
written. In 0.2 `globals` takes the keys `reset`, `themeSurface`, `reducedMotion` and `elements` (the check names them;
[first hour](docs/start/first-hour.md) shows `themeSurface`). An `animation.transitions` entry reads
`animation.duration` and `animation.easing` tokens (`{ property: "opacity", duration: ref("animation.duration"),
timingFunction: ref("animation.easing") }`), and a part or mixin applies it with `transition: ref("animation.transitions.fade")`.
A small 0.1 theme with a `transitions` entry of named groups and
`globals: { preset: "normalize", elements: { a: { color: "ink" } } }` gives:

```txt
## Not built yet

- [ ] check: effects.transitions (old.json:3) — unknown key in effects (keys: mixins, shadow, gradient, blur, opacity, zIndex). Fix: allowed: mixins, shadow, gradient, blur, opacity, zIndex, $description, $extensions.
- [ ] unmigrated: effects.transitions (old.json:3) — this 0.1 key has no rewrite yet (a later release of migrate). Fix: it is copied as it is: rewrite it by hand in the 0.2 grammar, or migrate again when its rewrite is built.
- [ ] unmigrated: globals (old.json:4) — this 0.1 key has no rewrite yet (a later release of migrate). Fix: it is copied as it is: rewrite it by hand in the 0.2 grammar, or migrate again when its rewrite is built.
- [ ] check: globals.elements.a.color (old.json:4) — unknown key in a global element (keys: name, css, use, when, pseudo, states, at; axes with a name). Fix: allowed: name, css, apply, use, pseudo, states, at, $description, $extensions, when.
```

The check errors under such a key are listed here, next to the key, not as decisions. Rewrite the key by hand, then `refract check` again.

## A child theme

A 0.1 `extendTheme(parent, patch)` is a child file with `extends`, and a `null` on a recipe variant is a `null` on the
axis value. Migrate the parent first (with its own axis map if it has components), then the child with `--parent` naming the
migrated parent, so the child's `extends` points at it and its axes are read against the parent's. This is the
`children` fixture (a parent theme with one `button` and a child that removes a colour and a size):

```sh
npx refract migrate parent.0.1.json --axes parent.axes.json --out parent.ts --format ts
npx refract migrate child-null.ts --out child.ts --format ts --parent parent.ts --force
```

```txt
wrote child.ts (618 bytes) and migrate-report.md from child-null.ts
2 decisions to make · 0 guesses to review · 0 colour changes · 0 renames · 0 call sites · 2 done · mechanical: 2 rewrites
0 errors
```

```txt
export default {
  format: 2,
  extends: "./parent.ts",
  colors: { promo: null },
  components: { button: { axes: { size: { sm: null } }, states: { busy: { css: { opacity: "0.7" } } } } },
  states: { busy: { as: "invalid", members: [{ aria: "busy" }] } },
};
```

(Shortened by one entry: the file also has `disabled: { css: { opacity: null } }` under `states`.) The child's report says what it cannot compare: its
recipes are patches over the parent's, so 0.1's cascade of the merged recipe is not read, and the states of the merged
component are checked by hand, or by migrating the parent and the child together.

## Install the adapters the config names

The migrated config names 0.2 adapters (`css`, `scss`, `styled-components` and `json` above). Install each one before you build: with a package
missing, `build` and `check` fail that instance with `adapter.not-installed` and write nothing for it. For this config:

```sh
npm install -D @refractkit/css @refractkit/scss @refractkit/styled-components @refractkit/json sass
npm install styled-components@^6.4.0
```

`sass` is there for the SCSS output; leave it out if the project has it. The printed modules import `styled-components`, 6.4.0 or later.

## Check and build

Move `migrate-report.md` out of the project (or into a folder `content` ignores) before you check. `check` reads the
project's files, the report is one of them, and it names 0.1's variables: with the report in place `check` prints one
warning per variable, such as:

```txt
migrate-report.md: warning[cli.content-unknown-var] config.content: migrate-report.md reads --dt-colors-brand, which no token or printed variable is called; use --dt-color-brand (all names: npx refract check --list=variables)
```

The same warning for your own CSS and Sass, with the new name beside it, is the "Renames" list at work. The output below is
from a run with the report moved out. Build first, so `check` finds the output folder:

```sh
npx refract build
npx refract check
```

```txt
theme.json:1:1: note[build.implied] (root) in theme: implied: modes theme (light, dark); declare them in modes to change it (also: colors.brand.modes.theme.dark)
derivations: derivations.js, 15035 bytes (6648 gzip)
css: 7.2 kB, 1.2 kB gzip, 1.0 kB brotli, 77 rules
css utilities: 65 classes, 4.5 kB, 0.6 kB gzip, largest family spacing (3.1 kB, 40 of 50 classes prefixed)
css-sub: 7.2 kB, 1.2 kB gzip, 1.0 kB brotli, 77 rules
css-sub utilities: 65 classes, 4.5 kB, 0.6 kB gzip, largest family spacing (3.1 kB, 40 of 50 classes prefixed)
floor (Refract's output): Chrome 111, Safari 16.4 (range media), Firefox 113
utility classes: all 65 printed (no class, variable or import of the theme in the 4 files read; if the app is in another folder, name its files in content)
css-sub utility classes: all 65 printed (no class, variable or import of the theme in the 4 files read; if the app is in another folder, name its files in content)
sc utility classes: all 65 printed (no class, variable or import of the theme in the 4 files read; if the app is in another folder, name its files in content)
checked 56 files for generated/ (nothing written)
scanned 0 .scss/.sass files
content: default, no variable read in 4 files, every token printed (walk)
0 errors, 1 note
```

Every utility class is printed here because nothing in this folder uses the theme yet. In an app, only the classes its
files write are printed, so run the build there.

Then work down the list:

1. Fix every error `check` prints; each is an item of the report ("Decisions to make" or "Not built yet").
2. Change the names the "Renames" section lists in your CSS, markup and scripts, and the call sites it lists.
3. Delete the 0.1 config and uninstall the 0.1 adapter packages ("Next steps"); delete `migrate-report.md` when its
   boxes are ticked.
4. Run `npx refract check --strict`: it also fails on the warnings, such as a key that is not built yet.
5. Compare the built CSS with 0.1's before you ship it (the report says so for each adapter instance): the theme's CSS
   is always in `@layer refract` now, and colours print as `oklch()`.

From here the theme is yours: `migrate` is a one-time conversion, not a link to 0.1.

## Next steps

- [Getting started](docs/start/getting-started.md): Everything after the move, from the first build to a styled button.
- [`refract migrate`](docs/reference/migrate.md): Look up a flag, an exit code or a report section.
- [Anatomy of a theme](docs/theme/anatomy.md): Read the 0.2 shape your migrated theme is now in.
