# Refract docs

Write one theme file and get it in any format: CSS variables, a class per component and attributes for their axes (the choices a component offers), plus SCSS, styled-components, JSON and DTCG when you ask, and any other format through an adapter. [What is Refract?](start/what-is-refract.md) explains it end to end. These are the pages for it, in five folders; [Getting started](start/getting-started.md) takes you from nothing to a styled button in three steps.

## Start

- [What is Refract?](start/what-is-refract.md) — one theme, any format: the idea, the parts and where it stands.
- [Getting started](start/getting-started.md) — from nothing to a styled button, in three steps.
- [The first hour](start/first-hour.md) — from the button to shades, dark values, a config and a second brand.
- [Your framework](start/your-framework.md) — what `init` sets up for Next.js, Vite, Astro, Nuxt, SvelteKit, Remix, Angular and plain HTML.
- [Who is Refract for?](start/who-is-it-for.md) — find the pages and sections that fit you.
- [Packages and versions](start/packages-and-versions.md) — the packages, what each is, and what to pin.
- [Glossary](start/glossary.md) — the words the docs use.

Coming from 0.1? [Migrate from 0.1](guides/migrate-from-0.1.md) lists what changed and moves a theme in one command.

Refract needs Node 22.18 or later to run `refract`, and a browser with Chrome 111, Safari 15.4 or Firefox 113 for the CSS it prints (ES2020 for the JavaScript the packages ship). [What 0.2 does not build yet](reference/cli.md#rule-cli-not-yet) lists the commands, adapters and keys that are 0.1 only or later, and the [changelog](https://github.com/refractkit/refract/blob/main/CHANGELOG.md#020) lists what changed.

## Theme

- [Writing a theme](theme/README.md) — every part of the theme file, one page each, from colours to the build config.
  - [Anatomy of a theme](theme/anatomy.md) — the file, its keys, and how one key reads another.
  - [Colors](theme/colors.md) — colours, palettes, light and dark, roles and colour functions.
  - [Typography](theme/typography.md) — fonts, a scale of sizes, text styles, units and density.
  - [Layout](theme/layout.md) — spacing, gutters and widths, columns, the container, stacks and grids.
  - [Borders](theme/borders.md) — radii, widths and outlines, border mixins.
  - [Effects](theme/effects.md) — opacity, stacking, shadows, gradients.
  - [Animation](theme/animation.md) — durations, easings, transitions, keyframes, reduced motion.
  - [Breakpoints](theme/breakpoints.md) — name widths, and change a part from a width up.
  - [Containers](theme/containers.md) — size a part against another part, not the window.
  - [Modes](theme/modes.md) — light and dark, a mode of your own, the OS.
  - [States](theme/states.md) — hover, focus, disabled and states of your own.
  - [Components](theme/components.md) — parts, axes as attributes, mixins.
  - [Globals](theme/globals.md) — style plain elements: the reset, links, headings.
  - [Brands](theme/brands.md) — repaint a section with a few values and one attribute.
  - [Child themes](theme/child-themes.md) — extend another theme and state only what changes.
  - [Build config](theme/build-config.md) — the prefix, the folder, the outputs, several themes.
  - [Utility words](theme/utilities.md) (on a part, with `apply`), [Utility classes](theme/utility-classes.md) (in your markup, and overrides) and [Presets](theme/presets.md) (a headless library's attributes as states); the `presets` key is not built yet.

## Adapters

What a build prints, by adapter, and how you use it. [CSS › Add it to your app](adapters/css/start.md) is the shortest way to a styled page.

- Setup
  - [How adapters work](adapters/how-adapters-work.md) — themes in, files out: the adapters that are built, the output folder, the alias and the build step.
  - [Configure adapters](adapters/configure-adapters.md) — `use`, `name`, `theme`, `out` and several instances of one adapter.
  - [Composed and atomic](adapters/strategies.md) — one class per part, or shared classes beside it (experimental).
  - [What every build writes](adapters/every-build.md) — the manifest, the raw theme, the diagnostics and the token types.
  - [Ship the output as a package](adapters/ship-a-package.md) — `link` and `package`, the generated `package.json`, versions and how an app imports it.
- CSS (stable)
  - [Add it to your app](adapters/css/start.md) — what you get, the one import, a class, one variable.
  - [Your CSS and the theme](adapters/css/your-css.md) — cascade layers from zero, and your rules over or under the theme's.
  - [Loading less](adapters/css/loading-less.md) — a file per component, fonts, a page with no bundler.
  - [Helpers and switching themes](adapters/css/helpers.md) — the typed helpers, `scope()`, brands and `retheme`.
  - [Options](adapters/css/options.md) — every option with an example.
- SCSS (stable)
  - [Add it to your app](adapters/scss/start.md) — the Sass module, a component three ways, each tool's setting.
  - [Reference](adapters/scss/reference.md) — variables, maps, functions, mixins and options.
- styled-components (stable)
  - [Add it to your app](adapters/styled-components/start.md) — components, global styles, your own styled components, Vite and Next.
  - [Reference](adapters/styled-components/reference.md) — components, fragments, tokens, helpers, import paths and options.
- [JSON](adapters/json.md) — the theme as data.
- DTCG (experimental)
  - [Export](adapters/dtcg/export.md) — the files for a design tool, and the profile.
  - [Import](adapters/dtcg/import.md) — a design tool's file back into a raw theme.
- Custom
  - [Write an adapter](adapters/custom/write-an-adapter.md) — a walkthrough from a small working adapter.
  - [The contract](adapters/custom/contract.md) — the spec, the call and the model.
  - [Print a component's rules](adapters/custom/print-rules.md) — from tokens to classes, states and modes.
  - [Test it](adapters/custom/test-it.md) — check an adapter against the model.

## Reference

- [CLI](reference/cli.md) — the commands and their flags.
- [Config](reference/config.md) — every key of `refract.config.ts` and every adapter's options.
- [Functions](reference/functions.md) — `ref`, `alpha`, `shift`, `adjust`, `contrast`, `multiply`, `add`, `pow`, `round`, `tokens`, `local` and the condition helpers: what each takes, its ranges, an example and its JSON form.
- [Messages](reference/messages.md) — every message code: when it appears, the fix, and the page that teaches it.
- [`refract migrate`](reference/migrate.md) — the command that converts a 0.1 theme.
- [Values](reference/values.md) — every key that takes a fixed set of values, with what each value does, the `apply` words and the pseudo-element names.
- Formats: the [manifest format](adapters/every-build.md#the-manifest).

## Guides

- [CI](guides/ci.md) — `check`, `build --check` and `audit` in a pipeline, exit codes and the `--json` result.
- [Monorepo, deploy and Docker](guides/monorepo-deploy-docker.md) — one theme in a monorepo, publishing it, and a container build.

## Writing a page

`pnpm docs:check` keeps the pages honest: links and anchors resolve, rule ids are unique, and every code block that claims to be a theme, a config or app code compiles.

Rules a page states are marked `<a id="rule-<words>"></a>` right before their paragraph; link to them as `page.md#rule-<words>`. A code block's fence says what the check does with it:

| fence | the check |
| --- | --- |
| `ts theme`, `json theme` | type-check, then build with the CSS adapter as the app `acme-web` (the prefix is `acme`); add `expect=<code>,<code>` to allow listed warnings. A JSON theme needs `"format": 2` |
| `ts config` | type-check, then `checkConfig`; `expect=` as above |
| `ts config fails <code>` | a config the check must reject with that code (not type-checked); the next `txt` block must show the message it prints (code, path, problem and fix; the related paths after the fix, as in `(also: adapters[0])`, are not compared). A `fails` block (theme or config) with no `txt` block after it fails, also as the last block of a page. Covers the messages `checkConfig` prints from the config alone (`name.clash`, `name.reserved`, `config.adapter-option`, `shape.wrong-form`, `shape.pattern`); the ones that need a build or a command (`adapter.not-yet`, `adapter.not-installed`, `adapter.capability`, `adapter.failed`, `cli.usage`, `project.*`) stay `txt` blocks checked by hand |
| `ts`, `tsx` | type-check, with `@refract-theme/…` read from the build of the nearest `ts theme` or `json theme` block before it on the page, else from the worked example's build (prefix `df`); a failure says which. `ts continues` joins the previous `ts` block of the page. JSX is checked for Refract's imports and calls only, not for element or prop names |
| `html` | every `acme-…` class and `data-acme-…` attribute (and its value, where the manifest lists values) must be in the manifest of that same build (failure `markup`). With no theme block before it, the worked example's manifest answers under its own prefix `df`, so `acme-…` names are not checked |
| `ts theme fails` | a theme the build must reject (not type-checked); the next `txt` block must show the message the build prints |
| `html preview`, `txt preview=swatches`, `txt preview=specimen`, `txt preview=bars`, `txt preview=wheel` | see "Rendered previews" below |
| `css output` | must be a contiguous run of rules of that build's `theme.css`: same selectors and declarations, same order, whitespace ignored (failure `output`, naming the first rule that differs) |
| `css`, `sh`, `bash`, `txt`, `dockerfile`, `jsonc`, `json`, none, other languages | not compiled |
| `typescript`, `js`, `jsx`, `javascript`, `mjs` | fail: write `ts` or `tsx` |

## The page template

Every page has one shape, like a user guide: a reader who has seen one page knows where things are on the next. A page is organised by feature, not by reader level: a reader looks for "light and dark" or "a palette from a seed", not for "Generated". Pages are converted one at a time; a page that declares `<!-- template: concept -->` (or `guide`, `reference`) right after its title is checked for the parts below by `pnpm docs:check` (`template`). Colors (`theme/colors.md`) is the worked example. Which template a page declares: a Theme page is `concept`; every Adapters page and every Guide is `guide` (a page under `docs/adapters/` or `docs/guides/` with no declaration fails); the Reference pages are `reference`. The Start pages declare none yet.

**Long pages in chapters.** A page whose sections are numbered chapters (`## 1. …`) can put `<!-- chapters: folded -->` right after its title: on the site each chapter becomes a section you open and close, chapter 1 open and the rest closed, and "On this page" lists the chapters. A link to anything inside a closed chapter opens it. Without script every chapter shows, and the Markdown is unchanged.

**Fixed values.** A key with a fixed set of values shows them where it is taught and links its row in [Values](reference/values.md). `pnpm docs:check` (`values`) fails a page that writes a value of such a key, in a theme or config block or in inline code as `key: "value"`, and neither lists the key's values nor links its entry; `<!-- docs-check: values-ok <reason> -->` on a page leaves it out, and the reason is listed. Put the link in the sentence that names the key; a line of its own that only says "What `key` takes" fails (`lead-in`). The Values page is written from the theme's schema by `pnpm docs:values`.

**Voice: specify and sell.** The page is a specification and an invitation. The opening says what the reader gets and why it beats doing it by hand, in plain words, and only then how it works. Every claim is true and was built, never an adjective that promises ("powerful", "seamless").

- Good: "Write one seed colour and get a full palette, shades 50 to 950, with light and dark values beside it, instead of choosing eleven hex values by hand."
- Bad: "Colors are powerful, flexible tokens that integrate seamlessly with your design system." (no result, nothing a reader can check)

### Concept page (Theme)

1. **Title and one line**: `# Title`, then one short line saying what it is.
2. **Why it matters**: one or two sentences, the benefit and not the mechanism.
3. **Read first**: `**Read first:** [page](path.md) …`, the pages needed before this one; leave it out when there are none.
4. **Quick start**: `## Quick start`, the first `##`: the smallest example, above the fold. The theme block, a rendered preview, then the output tabs (the site adds CSS, JSON and DTCG under a `ts theme` block). The site adds TS, JS and JSON tabs to the theme block itself.
5. **At a glance**: `## At a glance`, a table with one row per feature or form on the page: `You write`, `You get` (linking its section), `Level`.
6. **One `##` per feature**, in the order a reader meets them. Each feature heading is the feature's name ("Light and dark", "A palette from a seed") with a level comment on the line before it, `<!-- level: start personas=1 -->`; the site draws it as a small badge beside the heading, with the level's own word (start, generated, team, advanced), never as a heading of its own. The level is a hint (Start, Generated, Team, Advanced), the same level can mark several features, and the sections are not grouped or ordered by it. There are no `## Start`, `## Generated`, `## Team` or `## Advanced` headings.
7. **Sub-sections, `###`, named as a task** the reader would search for: "Generate complementary colours", not "Harmony". Everything about a feature sits in its section; link to another section only where two features combine ("Colours from colours" links to Functions).
8. **Callouts**, four kinds only: `> **Note:** …` (what the reader must not miss), `> **Warning:** …`, `> **Not built yet:** …`, and `> **Good to know:** …` (side information: a setup detail, how a framework differs; lighter than a Note). They read as quotes on GitHub.
9. **Common mistakes**: `## Common mistakes`, 2 to 4 items, each a `###` heading, a `ts theme fails` block and a `txt` block with the message the build prints. The check builds the theme, requires it to fail, and requires every error's code, path, problem and fix to be in the `txt` block (the theme's name left out).
10. **Next steps**: `## Next steps`, 2 to 4 lines `- [Title](path.md): one sentence on why you would go there`. The site draws them as a grid of cards. An optional `### Reference` list under it has the same line form (title, then what the page holds); the site draws one line each. A page has no `**Next:**` line: the site's pager (Previous on the left, Next on the right, plain text links) always points at the neighbouring pages of the sidebar.
11. The footer (Edit this page on GitHub, Report a problem, the version) is added by the site.

What the check requires of a concept page: the two opening paragraphs; `## Quick start` first with a `ts theme` block and a preview before the second `##`; `## At a glance` with a Level column; at least one feature `##`, each with a level comment and each linked from an At a glance row (its own anchor or one of its `###` tasks); with more than six features, at least one with `###` tasks; none of `## Start`, `## Generated`, `## Team`, `## Advanced` or `## More` (move what a "More" section holds into the feature it belongs to); Common mistakes; Next steps. Every `##` except Quick start, At a glance, Common mistakes and Next steps is a feature. A page that declares the template does not need a Start-level section.

### Guide page (Adapters, Guides)

A guide is a concept page without the feature machinery: it shows how to do one thing with the tool, or how a part of the output works. Declare `<!-- template: guide -->` right after the title. It has the concept page's opening, example, Common mistakes and Next steps, and none of its preview, At a glance table or level badges.

What the check requires of a guide: two to four paragraphs before the first heading or code block (what it is, one line, then why it matters; a **Read first:** line is not counted); a code block before its second `##` (a command, a config or a file; no theme block is needed, and a message block of Common mistakes does not count), and a `## Quick start`, wherever it is, must be the first `##`; no `## Start`, `## Generated`, `## Team`, `## Advanced` or `## More`; `## Next steps` in the concept form; the same callouts. `## Common mistakes` is optional (a page with nothing to get wrong has none); when it is there it has 1 to 4 items, each a `###` heading with its message in a `txt` block, and a message that the config check prints from the config alone (`name.clash`, `name.reserved`, `config.adapter-option`, `shape.wrong-form`, `shape.pattern` at `adapters[…]`) must come with its `ts config fails <code>` block before it (checked). A feature `##` needs no level comment, and no feature has to be in a table. The opening has no length cap.

### Reference page (CLI, Config, Functions, `refract migrate`)

A reference page is a lookup: a reader comes with a name and wants its form, what it does and its default. Declare `<!-- template: reference -->` right after the title to have it checked. No narrative: the pages that teach are the concept pages, and a reference page links to them.

1. **Title and one line**: what the page holds, in one sentence.
2. **A minimal example**: the smallest use, with the output where there is output (a command with what it prints, a function with the CSS it gives).
3. **A key table** (a table of its own, apart from the task table; parts 3 and 4 may come in either order): one short line per command, key or function, linking its entry (a flags-at-a-glance table, the generated tables of Config, the function table).
4. **`## Find it by task`**: a table of what a reader wants to do, what to use and a link to the entry. The heading may read "Find a key by task" or "Find a function by task".
5. **One `##` per command, key group or function**, named by what it is (`` `refract build` ``, "Top-level keys", `` `alpha` ``). Under it: the signature or form first (a `txt` block, `refract build [--watch | --check] …`), what it does, the default, an example with its output, the related messages; `###` entries named as a task ("Read the build summary", "Set a size budget") or as the flags of that command. A generated table (`pnpm docs:config`) is never edited by hand.
6. **Stable anchors**: each rule or entry a link may need has an `<a id="rule-…"></a>` before it; a `rule-*` anchor keeps its name when the entry moves.
7. **Next steps**: `## Next steps`, 2 to 4 lines `- [Title](path.md): one sentence on why you would go there`.

What the check requires of a reference page: a one-line purpose first, a code block, a key table outside the task table, `## Find it by task` whose every row links an entry of the page, and Next steps in the form above. Functions is the worked example. A page that teaches by doing and ends in Common mistakes is a guide, not a reference page.

### Rendered previews

A fenced block after a `ts theme` block draws the example. The site builds the same theme once, so a preview uses the CSS of the output tabs; it sits in its own iframe, follows the site's light/dark switch, and fails the site build when its markup uses a class or attribute the CSS does not have.

| fence | preview |
| --- | --- |
| `html preview` | the block's markup, rendered (the block is also shown as code); the check is the `html` check |
| `txt preview=swatches` | colour variables: a row of steps (`brand-50` … `brand-950`) and chips for single colours, light and dark when the theme has both. The lines of the block are globs on variable names (`--acme-color-brand-*`); none means every colour |
| `txt preview=specimen` | font families and sizes |
| `txt preview=bars` | spacing and sizes as bars |
| `txt preview=wheel` | one small colour wheel per harmony scheme, drawn at build time from the theme (no script): the dots sit at the hues the build printed. The block names the source token and optionally schemes: `colors.brand triadic tetradic` (none: the scheme the theme writes). `harmony` is the only thing it draws |

`docs:check` requires a theme block before a preview and, for `preview=…`, a glob that matches a printed variable.

Skip a block with `<!-- docs-check: skip <reason> -->` on the line right before it; the reason is required and listed in the output.

The check builds from `packages/*/dist`: when a `src` file is newer than its `dist`, it stops with exit 2 and asks for `pnpm -r build`.
