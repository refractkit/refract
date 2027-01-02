# CLI
<!-- template: reference -->

Every command `refract` runs, with its flags, its exit codes and its `--json` form. The examples are for an app named
`acme-web` (prefix `acme`) with this theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, text: "#1f2937", surface: ["#ffffff", "#0e1117"] },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing"), paddingInline: ref("layout.spacing"), border: "none" },
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand"), color: ref("colors.surface") } },
          soft: { css: { background: ref("colors.surface"), color: ref("colors.brand") } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

## Find it by task

| You want to | Run | Entry |
| --- | --- | --- |
| set a project up | `refract init` | [`init`](#rule-init) |
| print the theme into `./refract/` | `refract build` | [`build`](#rule-build) |
| rebuild on change, run your dev server | `refract dev -- astro dev` | [`dev`](#rule-dev) |
| see every fault, write nothing | `refract check` | [`check`](#rule-check) |
| look up a variable name | `refract check --list=variables` | [`--list`](#rule-check-list-variables) |
| test in CI that `./refract/` is fresh | `refract build --check` | [`--check`](#rule-build-check) |
| apply the mechanical fixes | `refract check --fix` | [`--fix`](#rule-check-fix) |
| read the result as data | `--json` | [the envelope](#rule-json-envelope) |
| find contrast problems | `refract audit` (`@refractkit/tools`) | [`audit`](#rule-audit) |
| learn where a variable or class comes from | `refract explain` (`@refractkit/tools`) | [`explain`](#rule-explain) |
| build DTCG, or read a file in | `refract export dtcg`, `refract import` | [`export`](#rule-export-dtcg), [`import`](#rule-import-with) |
| move a 0.1 theme to 0.2 | `refract migrate` (`@refractkit/migrate`) | [`migrate`](#rule-migrate-pointer) |
| read a message's form, look up its code ([Messages](messages.md)), or read an exit code | | [Message format](#rule-message-format), [Exit codes](#exit-codes) |
| fail a pipeline on a fault ([CI](../guides/ci.md)) | `refract check --strict`, `refract build --check` | [`--strict`](#rule-check-strict), [`--check`](#rule-build-check) |

## Commands

### Run it

<a id="rule-cli-bin"></a>
`refract` is the bin of `@refractkit/core`. Run it in the project folder, the one with `theme.ts` (or `theme.json`) and,
when you have one, `refract.config.ts`, with your package manager's runner: `npx refract`, `pnpm exec refract`,
`yarn refract` or `bunx refract`.

<a id="rule-cli-node"></a>
`@refractkit/core` needs Node 22.18 or later, the first version that runs a `.ts` theme and config without a flag.

<a id="rule-cli-theme-probe"></a>
With no config, the theme is the first of `theme.ts`, `theme.js` and `theme.json` in the folder (two present is an error
naming both). No theme and no config is exit 2: "no theme found".

<a id="rule-cli-first-minute"></a>
A bare `refract`, `refract --help`, `-h`, `refract help` and `refract <command> --help` print help and exit 0. `refract --version` and `-v` print the
version, and the `refract` field of every `--json` envelope has it too: the installed `@refractkit/core`. To see which package versions go together, read [Packages and versions](../start/packages-and-versions.md). `refract build --help` (and `check`, `dev`, `init`) prints that command's own usage and flags.

### The commands

<a id="rule-cli-core-commands"></a>
Core's bin runs `init`, `build` (with `--watch` and `--check`), `dev` (the watch form of `build`, with a server) and
`check`. It also runs the two interop verbs, `import` and `export`.

<a id="rule-cli-plugin-commands"></a>
Every other command comes from a package you install. A package declares its commands in its `package.json`
(`"refract": { "commands": ["audit", "explain"] }`), and core's bin finds the installed ones among your project's
dependencies and devDependencies. No package is needed to get a result.

### Commands from other packages

<a id="rule-dispatch"></a>
A package's single `bin` runs the command: `refract explain --class acme-button` runs `<bin> explain --class acme-button`,
with stdio passed through and SIGINT and SIGTERM forwarded. A package that declares a command core runs itself draws a
`cli.usage` warning that names it, and core's command runs. A declared bin that is missing, or outside its package, is
a `cli.usage` error that names the package. An unknown command names the package to install when it is one of ours.

### What is not in 0.2

<a id="rule-cli-not-yet"></a>
Not in 0.2: the commands `lint`, `diff`, `names`, `add`, `requires`, `skills` and `serve`, the MCP server, `init
--from` and `init --commit`, the adapters `react-native`, `swift` and `kotlin`, and the
theme and config keys `presets` and
`sourceMap`. A key not built yet is skipped with a warning that names it
([`--strict`](#rule-check-strict) makes that warning an error). A command in that list is a usage error (exit 2) that says
"`refract lint` is not in 0.2.1: it arrives in a later release of `@refractkit/tools`" (it names the version that runs); no package runs it yet, so there is nothing to install. When `@refractkit/tools` is installed, the message says so instead ("`@refractkit/tools 0.2.0` is installed; `refract lint` is not in it yet (a later release brings it)"). The adapter option `values: "baked"` ([its word](values.md#values-adapters-values)) is the exception to the skipped-with-a-warning rule: it fails its instance with `adapter.not-yet` and the build exits 1 (remove the option).

## Flags at a glance

| Flag | On | Default |
| --- | --- | --- |
| [`--json`](#rule-json-envelope) | every command | off: text |
| [`--strict`](#rule-build-strict) | `build`, [`check`](#rule-check-strict), `export` | off |
| [`--only <names>`](#rule-build-only) | `build`, `check`, `dev` | every theme and instance |
| [`--watch`](#rule-build-watch) | `build` | off (`dev` always watches) |
| [`--check`](#rule-build-check) | `build`, `export` | off: `build` writes |
| [`--soft`](#rule-build-soft) | `build` | off |
| [`--brotli`](#rule-build-brotli) | `build`, `check` | off: raw and gzip sizes |
| [`--fix`](#rule-check-fix), [`--dry-run`](#rule-check-dry-run) | `check` | off |
| [`--list[=<sections>] [path]`](#rule-check-list) | `check` | off; bare lists all but `breakpoints`, `containers`, `trimmed`, `utilities` and `strategies` |
| [`--adapter <name>`](#rule-init-adapter) | `init` | `css` |
| [`--starter`](#rule-init-starter), [`--force`](#rule-init-force), [`--dry-run`](#rule-init-dry-run) | `init` | off |
| [`--theme`, `--app`](#rule-init-theme-app) `<folder>` | `init` | off; bare `--theme` is `packages/ui` |
| [`--with <kind>`](#rule-import-with), [`--format json\|ts`](#rule-import-format) | `import` | by file pattern; JSON |
| [`--out <path>`](#rule-import-out), [`--force`](#rule-import-force) | `import` | `theme.json`; off |
| [`--apca`](#rule-audit-apca) | `audit` | off: WCAG 2 |
| [`--theme <name>`, `--verbose`](#rule-audit-flags) | `audit` | every theme; off |
| [`--variable`, `--class`](#rule-explain) `<name>` | `explain` | a selector argument |
| [`--mode`, `--state`, `--property`, `--theme`](#rule-explain-mode-state) | `explain` | defaults; none; all; every theme |
| [`--axes <file>`](#rule-migrate-axes), [`--draft-axes`](#rule-migrate-draft-axes) | `migrate` | drafted map; off |
| [`--delta-e <n>`](#rule-migrate-delta-e) | `migrate` | 2.0 |
| [`--out`, `--format`, `--force`, `--parent`, `--keep-tones`, `--shades-follow-modes`, `--scan`](#rule-migrate-more-flags) | `migrate` | see the entry |

## `refract build`

```txt
refract build [--watch | --check] [--soft] [--strict]
              [--only <names>] [--brotli] [--json]
```

<a id="rule-build"></a>
`refract build` prints every theme with the adapters of `refract.config.*` into `./refract/` (the config's `out`). With
no config it builds `theme.ts` with the CSS adapter. It writes atomically and only the files whose content changed, and
prints the changed files per output with the build summary.

### Read the build summary

<a id="rule-build-summary"></a>
The summary has a line for each fact the build found: a padded mode, a live tree, a brand, an island, the derivations
module and its size; then the CSS size per instance, followed under `strategy: "atomic"` ([Values](values.md#values-strategy)) by a line about the class
strings (`shared classes: 195 (80 on two or more parts), 4 per part (median), 19 at most (button.root)`), and with a further line when it prints
[utility classes](../theme/utility-classes.md#what-it-costs) (their count and bytes, and the family with the most bytes with how many of its classes carry a prefix, as in `css utilities: 893 classes, 78.4 kB, 6.0 kB gzip, largest family colors (55.1 kB, 396 of 594 classes prefixed)`, printed under the `css:` line), the browser floor, the token types file, the `wrote` line, a
pointer to the variable names, and the counts. This is the line form, what a pipe or a CI log gets; a terminal gets
[the form below](#rule-output-forms), with the same facts.

<a id="rule-build-floor"></a>
The `floor` line is the lowest browser the printed CSS needs: the base (Chrome and Edge 111, Safari 15.4, Firefox 113), raised by what the theme uses, with the feature named after the browser it sets (`Safari 16.4 (range media)`). The table of features is in [CSS: Browser support](../adapters/css/start.md#browser-support).

```txt
derivations: derivations.js, 17345 bytes (7272 gzip)
css: 2.9 kB, 0.7 kB gzip, 7 rules
floor (Refract's output): Chrome 111, Safari 15.4, Firefox 113
token types: theme.tokens.d.ts
wrote 13 files to ./refract (153 ms)
variable names: npx refract check --list=variables (or "tokens" in ./refract/manifest.json)
0 errors, 3 notes
```

### What the output looks like

<a id="rule-output-forms"></a>
`build`, `check` and `refract build --watch` print one of two forms. In a terminal (stdout
and stderr both) they print a header, one row per output, the messages as blocks and one closing line. Anywhere else
(a pipe, a file, a CI log) they print the line form above, byte for byte what earlier runs printed. `--json` is never
affected. `FORCE_COLOR` set to anything but `0` or `false` asks for the terminal form without a terminal.
A CSS output that prints utility classes has a `Utilities` row under its `CSS` row, such as
`Utilities    893 classes, 78.4 kB, 6.0 kB gzip, largest family colors (55.1 kB, 396 of 594 classes prefixed)`.

```txt
refract 0.2.0 build  theme.ts → ./refract  (no config file: defaults)

  ✓ CSS          theme.css  2.9 kB · 0.7 kB gzip · 7 rules
    Browsers     works in Chrome 111 · Safari 15.4 · Firefox 113
  ✓ Types        theme.tokens.d.ts
  ✓ Derivations  derivations.js  17.3 kB · 7.3 kB gzip

  ● 2 notes
    build.implied   theme.ts
      implied: modes theme (light, dark)
      from  colors.surface
      fix   declare them in modes to change it

    value.mapped-count   colors · theme.ts
      7 of 14 colours had their chroma lowered to fit sRGB (colors.brand.50, colors.brand.100,
      colors.brand.200 and 4 more); expected for a ladder's lightest and darkest steps
      (`refract check --list=mapped` to show)

  Done  wrote 13 files in 157 ms · 0 errors · 2 notes
        variable names → npx refract check --list=variables (or "tokens" in ./refract/manifest.json)
```

Each message is a block: a mark and the path, the full code, the file (`file:line:col` for a JSON theme or config; a
TypeScript theme has the file only), the problem, and `fix`. The order is warnings, notes (the first five, then `N more`;
`refract check` lists all), errors, and the closing line last: `Done` or `Failed`, the counts, and what was written
(`nothing written`, `wrote 4 files to ./refract` (the files of the output folder, as the line form counts them), `nothing written (--check)`). A watch prints one line per rebuild,
`12:04:58 [refract] ✓ theme.ts changed · rebuilt in 92 ms   css 4 files`, with the block of an error or a warning under it.

```txt
refract 0.2.0 build  theme.json → ./refract

  ✗ colors.accent.base   shape.out-of-range
    theme.json:5:46
    the palette step 1100 is not a whole number from 0 to 1000
    fix  write a whole number from 0 to 1000 (400), or a label in a string ({ step: "750a" })

  Failed  1 error · nothing written · 62 ms
```

Colour is a second switch, read in this order: `NO_COLOR` (not empty) turns it off; `FORCE_COLOR` turns it on, except `0` and `false`, which turn it off; `TERM=dumb` turns it off; a terminal has it on.
Every state has a symbol and a word, so nothing depends on colour. Terminals that cannot show the symbols (`TERM=linux`,
the old Windows console) get `ok`, `x`, `!`, `i` and `->`. Every line wraps at the terminal width, at most 100 columns; a path or a command is never split. With no terminal the width is `COLUMNS` when it is set, still at most 100.

### See what the CSS leaves out

<a id="rule-build-trimmed"></a>
When the build leaves tokens out of the CSS (the app reads some variables and not others), the summary says so in
one line, `tokens: 412 of 640 printed (228 unread; …)`, and `refract check --list=trimmed` lists the left-out paths (`refract build --json` has them in
`result.summary.themes[].trimmed`). A `build --watch` or `dev` prints the line on its first run and again when the set changes. `tokens: { keep: ["colors.text"] }` or `tokens: "all"`, as an option of the CSS adapter instance, keeps them. ([Values](../reference/values.md#values-adapters-tokens))

### Flags of `build`

<a id="rule-build-json"></a>
`--json`: the envelope above, with `result: { files, types, out, summary }`.

<a id="rule-build-strict"></a>
`--strict`: the warnings about keys and adapters not built yet become errors.

<a id="rule-build-only"></a>
`--only <names>`: build only the named themes or adapter instances, a comma-separated list (`--only=css,theme` works too; every flag that takes a value takes `=`: `--adapter=json`, `--theme=ui`, `--app=apps/web`, `--list=tokens`). A name that is neither a theme nor an instance is `config.unknown-only` (exit 1), and the message lists the names there are. A name that is both a theme
and an instance builds both. Naming a scoped child (a child theme that prints inside its parent's output: an island, with its own file, or a
`route: "mode"` brand, [`route`](values.md#values-themes-route)) is an error that names the
theme that builds it, since a scoped child has no output of its own.
A build that names instances (`--only css`, `refract export dtcg`) does not write `diagnostics.json`, which holds the size of every instance's CSS: only a full build writes its `size`, so an export leaves `build --check` as it was.

<a id="rule-build-watch"></a>
<a id="rule-build-watch-triggers"></a>
`--watch`: rebuild when the theme, the config, a file they read, an include, or any file the content scan reads changes
(an edit of `src/app.css` rebuilds, because that file may read a variable; a new `notes.txt` rebuilds and prints `no changes`). An invalid theme logs its
messages and keeps the last output; the next valid change shows. A rewrite of the same content writes nothing.
`--watch` with `--check` or `--soft` is a usage error.

<a id="rule-watch-lines"></a>
In the line form a watch prints one line per event on stdout, except the error line, which goes to stderr with the messages:

```txt
[refract] built → core: 1 file (176 ms)
[refract] watching theme.ts (3 files)
[refract] src/app.css changed → css: 3 files, core: 2 files (140 ms)
[refract] notes.txt changed → no changes (129 ms)
[refract] 2 error(s) in theme, kept the last output
```

The first line is the first build, the second says what is watched (the theme and how many files in all), and each change prints the file that changed and what was written (`no changes` when the output is the same). When a run leaves tokens out of the CSS the `tokens: 3 of 17 printed …` line follows the first run and again when the set changes. An invalid edit prints the error line and its messages, and the folder keeps the last good output. The terminal form is [below](#rule-output-forms).

<a id="rule-watch-redirect"></a>
A log you redirect into the project (`refract build --watch > watch.log`) does not loop: the watch ignores the file its own output goes to, and a run that only a text file of the content scan started and that changes nothing prints nothing, so a log piped through `tee` into the project is quiet too.

<a id="rule-build-check"></a>
`--check`: write nothing, and exit 1 when the files on disk differ from what a build would write. It is for a team that
commits `./refract/`. It reports a stale file, a missing or git-ignored folder, a `.dockerignore` pattern that hides the
folder, and files that differ only in line endings.

```txt
refract: error[project.stale] out: refract/ is out of date: theme.css differs, derivations.js is missing; run refract build and commit refract/
```

A fresh folder passes with the line `refract/ is up to date (14 files)` and exit 0. `--json` has the same in `result`: `stale` (one entry per folder: `{ folder, changed, missing, extra }`) and `lineEndings`, and the finding as `project.stale` ([the results](#rule-json-results)).

<a id="rule-build-soft"></a>
`--soft`: a missing theme, or a build with errors, prints its messages as warnings and exits 0; a `budget: { strict: true }` that fails exits 0 too. It is for the
`prepare` script `init` writes (`refract build --soft || exit 0`), so an install never fails on the theme while
`prebuild` stays strict. `--soft` with `--check` or `--watch` is a usage error.

<a id="rule-build-brotli"></a>
`--brotli`: the CSS size is also given compressed with Brotli at quality 11, the best a server can do for a static file:
`css: 2.9 kB, 0.7 kB gzip, 0.6 kB brotli, 7 rules`, and `brotli` in `--json`. It takes about a second for 700 kB of CSS, so a build
counts it only when asked. `--brotli` with `--watch`, or on `dev`, is a usage error.

## `refract dev`

```txt
refract dev [--only <names>] [--json] -- <command>
```

<a id="rule-dev"></a>
`refract dev -- <command>` watches like `build --watch`, runs the first build, then starts your command
(`refract dev -- astro dev`) with stdin and signals passed through. A Vite or Next 16 app does not need it: the
[Vite and Next plugins](../start/your-framework.md#rule-vite-plugin) watch inside your own `dev`. It exits with the command's exit code, except that a stop
by SIGINT is 130 and by SIGTERM 143. An invalid theme logs its messages, keeps the last output and keeps the server
running: when the first build fails, the command still starts, and the next good save prints a build.

```txt
[refract] built → no changes (116 ms)
[refract] 1 error(s) in theme
theme.ts: error[shape.unknown-key] colorz in theme: unknown key in the top level; did you mean "colors"?
[refract] watching theme.ts (4 files)
```

<a id="rule-dev-path"></a>
`dev` puts the project's `node_modules/.bin` first on the command's `PATH`, which is why `refract dev -- astro dev` finds the `astro` you installed without `npx`. `--only` limits the watched build as on `build`, and `--json` prints one envelope per run, each with a `seq` (1, 2, …) and a `trigger` (`["start"]`, then the files that changed) ([the results](#rule-json-results)).

<a id="rule-dev-command"></a>
Write the command after `--`. `dev` without one is a usage error.

## `refract check`

```txt
refract check [--json] [--strict] [--only <names>] [--brotli]
              [--fix [--dry-run]] [--list[=<sections>] [path]]
```

<a id="rule-check"></a>
`refract check` builds every theme in memory with the same config as `build`, prints the messages and the build
summary, and writes nothing. It adds the findings about the project that a build never makes: the output folder
missing, a `.dockerignore` pattern that hides it, a peer package that resolves to two copies, an unlayered `.scss`
rule, a `var(--acme-…)` in your CSS that no build prints, with the nearest printed name, and a name in your markup
that no theme has. Each has a code you can look up in
[Messages](messages.md): `project.folder-missing` (a warning when the output was never built: run `refract build`),
`project.dockerignore`, `project.peer-copies`, `project.scss-unlayered`, `check.unknown-variable` and
[`check.unknown-name`](#rule-check-unknown-name). The variable one reads:

```txt
app.css:1:14: warning[check.unknown-variable] --acme-colour-brand: app.css reads --acme-colour-brand, which no build prints; use --acme-color-brand (all names: npx refract check --list=variables)
```

<a id="rule-check-unknown-name"></a>
`check.unknown-name` is a warning about markup: a component class, a `data-acme-…` attribute or a value that no theme
has. It reads the files the content scan reads (HTML, JSX, Vue, Svelte, templates), and only what is written out:

```txt
index.html:1: warning[check.unknown-name] components: names no theme has: acme-billing-crad (line 1), data-acme-billing-card-tnoe (line 1); acme-billing-crad: write acme-billing-card; data-acme-billing-card-tnoe: write data-acme-billing-card-tone; if the name is your own, select it in a stylesheet of yours
```

- A class or an attribute name is reported only when it is one slip from a real one: two letters swapped, or a letter
  doubled, left out or changed in a longer word. `acme-cart` and `acme-cards` may be yours, so nothing is said.
- A wrong value of a component's or element's axis is reported. A value of a mode or of the brand only when it is one
  edit from a real one. A value is suggested only when it is a slip (never another number); else the values are listed.
- An on/off attribute takes any value as on, so only a slip of `false` (`fasle`) is reported: it would turn it on.
- A name a stylesheet or a selector of your app has is yours. So is anything in a comment, a built name
  (`` `acme-${x}` ``) or a filled-in value (`{tone}`, `{{ tone }}`). Bound attributes (`:data-x`) have their names
  checked, not their values.
- Utility classes have [their own warning](messages.md).
- To silence it: select the name in your CSS (`.acme-cart {}`), leave a file out with `content: ["!path"]`, or set
  `messages: { "check.unknown-name": "off" }` on any theme: it reads your app's files, which are no one theme's, so one
  theme is enough (`check.shared-classes` and `value.utility-class-unknown` too). With an empty prefix nothing is judged.

```txt
derivations: derivations.js, 17345 bytes (7272 gzip)
css: 2.9 kB, 0.7 kB gzip, 7 rules
floor (Refract's output): Chrome 111, Safari 15.4, Firefox 113
checked 13 files for refract/ (nothing written)
scanned 0 .scss/.sass files
content: default, no variable read in 2 files, every token printed (walk)
0 errors, 3 notes
```

### Flags of `check`

<a id="rule-check-json"></a>
`--json` and `--only` work as on `build`. `result` holds `summary`, `scanned` and `content` (and `list` or `fixed` and `left` with those flags: [the results](#rule-json-results)), and the project findings
are the envelope's `findings`.

<a id="rule-check-strict"></a>
`--strict` raises the warnings about keys and adapters not built yet to errors. No other warning fails a run.

<a id="rule-check-fix"></a>
`--fix`: apply the mechanical fixes the messages carry (a kebab-case property, a literal that names a token or holds
`var(`, a missing `format`) to the theme, its include files and its child themes, keeping comments and formatting, then
check. A "did you mean" is a suggestion and is never applied, even with one candidate. A fix that cannot be placed is
printed as a change to paste. `--fix` with `--watch` or `--check` is a usage error.

<a id="rule-check-fix-output"></a>
A run prints one line per change and a count, then the check as usual:

```txt
theme.ts: components.button.css.border-style: rename "border-style" → "borderStyle"
fixed 1 problem in theme.ts
```

For a TypeScript theme the edits are placed with the `typescript` package (an optional peer, 5.4 or later); without it the fix is not applied and says `typescript is not installed here: npm install -D typescript, then run --fix again`. A JSON theme needs nothing. If the fixes do not settle (the same message comes back after the edit, or a round makes a new error) the run is `cli.fix-diverged`, exit 1, and **nothing is written**.

<a id="rule-check-dry-run"></a>
`--dry-run` (with `--fix`): print each change and write nothing. The same lines print, with `would fix 1 problem in theme.ts (nothing written)` in place of the count. `--dry-run` without `--fix` is a usage error.

### List what the theme defines

<a id="rule-check-list"></a>
`--list[=<sections>] [path]`: after the check, list what the theme defines. `--list=tokens,mapped` picks some sections; a path limits `tokens` and
`mapped` to that path and below. `--list` on `build` or `dev` is a usage error. The sections ([Values](values.md#values-cli-check-list)):

| Section | Lists |
| --- | --- |
| `modes` | each mode, its values with the default first, and `flips` when visitors may flip it |
| `seeds` | the generator inputs: a ladder's seed with the step it lands on, a scale's base and ratio |
| `tokens` | every token path with its value per mode and its CSS variable |
| `mapped` | each colour that was lowered into sRGB, with the source it reads |
| `variables` | every variable name an app may read, with what it names |
| `breakpoints` | each breakpoint with its width, smallest first: as written, with its px beside a rem or em width; only by name, `--list=breakpoints` |
| `containers` | each container size as `card.md`, with its width in px, smallest first; only by name, `--list=containers` |
| `trimmed` | the tokens a `tokens: "used"` build left out of the CSS; only by name, `--list=trimmed` |
| `utilities` | the utility classes the theme makes: a line a family and a line a property; with a start of a class as the path, `--list=utilities p-`, those classes one by one; only by name |
| `strategies` | what the theme's CSS and its class strings weigh as `composed` and as `atomic`; only by name, `--list=strategies` |

`--json` lists `breakpoints` and `containers` as `[{ name, width }]`. A bare `--list` lists all sections but `breakpoints`, `containers`, `trimmed`, `utilities` and `strategies`. With `--json` the sections are in `result.list.themes[]`, one entry per theme (`modes`, `seeds`, `tokens`, … as picked).

For `utilities`, a family's line has its count and, after a build that scanned your files, how many of them your files use and the CSS bytes printed. A property's line has what its classes start with, their values, the prefixes they stand under and how many are used:

The starter's, for an app that uses some of them:

```txt
utilities
  spacing  249 classes, 9 used, 0.5 kB printed
    m-  xs sm md lg xl 2xl 3xl 4xl auto   also: -m-…
    p-  xs sm md lg xl 2xl 3xl 4xl   3 used
    gap-  xs sm md lg xl 2xl 3xl 4xl x y
    mx-  xs sm md lg xl 2xl 3xl 4xl auto   also: -mx-…
    my-  xs sm md lg xl 2xl 3xl 4xl auto   also: -my-…
    px-  xs sm md lg xl 2xl 3xl 4xl
    py-  xs sm md lg xl 2xl 3xl 4xl   1 used
    gap-x-  xs sm md lg xl 2xl 3xl 4xl
    gap-y-  xs sm md lg xl 2xl 3xl 4xl
    mb-  xs sm md lg xl 2xl 3xl 4xl auto   also: -mb-…
    me-  xs sm md lg xl 2xl 3xl 4xl auto   also: -me-…
    ml-  xs sm md lg xl 2xl 3xl 4xl auto   also: -ml-…
    mr-  xs sm md lg xl 2xl 3xl 4xl auto   also: -mr-…
    ms-  xs sm md lg xl 2xl 3xl 4xl auto   also: -ms-…
    mt-  xs sm md lg xl 2xl 3xl 4xl auto   also: -mt-…   5 used
    pb-  xs sm md lg xl 2xl 3xl 4xl
    pe-  xs sm md lg xl 2xl 3xl 4xl
    pl-  xs sm md lg xl 2xl 3xl 4xl
    pr-  xs sm md lg xl 2xl 3xl 4xl
    ps-  xs sm md lg xl 2xl 3xl 4xl
    pt-  xs sm md lg xl 2xl 3xl 4xl
  colors  594 classes, 8 used, 0.6 kB printed
    border-  accent accent-hover accent-on accent-pressed accent-subtle accent-subtle-hover and 60 more   under: hover, focus-visible   1 used
    bg-  accent accent-hover accent-on accent-pressed accent-subtle accent-subtle-hover accent-subtle-pressed and 59 more   under: hover, focus-visible   3 used
    text-  accent accent-hover accent-on accent-pressed accent-subtle accent-subtle-hover and 60 more   under: hover, focus-visible   4 used
  names one by one: refract check --list=utilities <start>, such as p-
  override code in the component helpers: spacing (src/App.tsx: paddingInline, lg)
```

The last line says which families' [overrides](../theme/utility-classes.md#override-one-part-from-markup) the component helpers carry code for, and one place in your files that caused each.

A long line is cut: `and 60 more`. The path is the start of a class without the theme's prefix or the conditions (`p-`, `bg-brand`); each class is then listed with its declaration, and `m-` lists `-m-` too. A mixin's class is found by its name after the domain as well (`control` finds `colors-control`); in `--json` its `css` has the declarations with no condition, and `when` the others: `[{ condition: "hover", css }]`. Write a start that begins with a dash as `--list=utilities=-m-`. `--json` has `utilities: [{ family, classes: [{ name, css, when?, used? }], used?, bytes? }]` and `overrides: { families: [{ family, cause }] }` (`{ all: true }` when every class prints), the classes the path picks or all of them (`bytes` only without a path).

```txt
modes
  theme  light (default), dark  flips
seeds
  colors.brand  #3b5bdb  seed → 600
```

A ladder's seed line ends with the step the seed lands on (`seed → 600`), and so does each brand or mode value that re-seeds it (a value that sets its own `ladder.anchor` shows that anchor); with `--json` it is `step` on the seed and on each of its `modes`.

<a id="rule-check-list-variables"></a>
`refract check --list=variables` is where to look up a variable name. It lists tokens and component variables with
their kind.

```txt
variables
  --acme-color-brand  token  colors.brand
  --acme-color-brand-50  token  colors.brand.50
  --acme-spacing  token  layout.spacing
```

`refract check --list=trimmed` on a build that prints every token says so:

```txt
trimmed
  none: every token is printed
```

<a id="rule-check-list-strategies"></a>
`refract check --list=strategies` helps you choose a [`strategy`](../adapters/strategies.md). It shows what your theme weighs as `composed` and as `atomic`, and marks the one your config has with `(yours)`:

```txt
strategies
  composed (yours)  242.6 kB, 18.5 kB gzip  class strings 21.2 kB: 1 class per part
  atomic            135.3 kB, 14.9 kB gzip  class strings 68.4 kB: 1 class and 4 shared per part (median), 14 shared at most
  an element repeats its part's class string, so HTML grows with atomic while the CSS file shrinks
```

The first size is the CSS of the config's first CSS instance, its main stylesheet as that config prints it (with its `minify` and other options). The class strings are each part's string, counted once. To get the other row, the theme is built once more with the other strategy and that instance alone. Only this section does that. If that build has an error, the row says `not available:` and the error, and the exit code does not change. When your own build stops, such as over a strict `budget.css`, its row says so and the other one still shows its sizes, without the budget. A small theme can print more CSS as `atomic`; the last line compares the gzip sizes and says so.

With no CSS adapter the section says `nothing to compare: the CSS adapter (@refractkit/css) is not in this build`. With `--json` it is `strategies: { config, composed, atomic }`. Each form is `{ raw, gzip, classStrings: { bytes, median, max } }`, where `median` and `max` count the shared classes of a part (0 for `composed`), or `{ error }`. With no CSS adapter it is `{ config, error }`.

## `refract init`

```txt
refract init [--theme-format ts|js|json] [--config-format ts|js|json]
             [--adapter <names>] [--starter] [--force] [--dry-run] [--yes]
             [--theme <folder>] [--app <folder>] [--json]
```

### What `init` changes

<a id="rule-init"></a>
`refract init` detects the framework (Next.js, Vite, Astro, Nuxt, SvelteKit, Remix, Angular, a headless library, or plain; [what it does for each](../start/your-framework.md)) and the package manager (from the `packageManager` field, then the lock file, else the command that ran it (`npm_config_user_agent`)), prints every change it will
make, then makes it. It never prompts. [Getting started](../start/getting-started.md) runs it once; what it changes is
listed below. This is the list for a Vite app (with `--dry-run`, which writes nothing); the install line, which names the
packages and their versions, is left out:

```txt
refract init: Vite, npm
prefix: acme (from the package name "acme-web"): your CSS variables are named --acme-…; set `prefix` in refract.config.ts to change it
changes:
  write     refract.config.ts  (themes ./theme.ts, adapters css)
  write     theme.ts  (values only)
  edit      package.json  (script prepare)
            + "prepare": "refract build --soft || exit 0"
  edit      package.json  (script prebuild)
            + "prebuild": "refract build"
  edit      package.json  (script theme:build)
            + "theme:build": "refract build"
  keep      package.json  (script dev stays `vite`: @refractkit/vite runs the watch)
  edit      tsconfig.json  (compilerOptions.paths: the @refract-theme alias)
            + "paths": { "@refract-theme": ["./refract/index"], "@refract-theme/*": ["./refract/*"] }
  edit      tsconfig.json  (include: the token types)
            + "theme.tokens.d.ts"
  edit      vite.config.ts  (resolve.alias: @refract-theme (Vite does not read tsconfig paths by itself))
            + import { fileURLToPath } from "node:url";
            + resolve: { alias: { "@refract-theme": fileURLToPath(new URL("./refract", import.meta.url)) } }
  edit      vite.config.ts  (plugins: refract() (the build and the watch run inside the dev server))
            + import { refract } from "@refractkit/vite";
            + plugins: [refract()]
  edit      src/main.tsx  (the theme's CSS, first among the imports)
            + import "@refract-theme/theme.css";
  edit      .gitignore  (created)
            + # refract
            + /refract/
            + *.tokens.d.ts
  run       refract build
  warning   src/index.css: 1 rule reaching elements outside any @layer, e.g. `body` (line 1). An unlayered rule beats every layer of the theme: wrap them in `@layer app { … }` and put `@layer app, refract;` at the top of the first stylesheet, before the theme import, so the theme wins over them (init edits no stylesheet)
dry run: nothing installed or written
```

<a id="rule-init-json"></a>
`--json` prints the envelope with `result: { framework, packageManager, prefix, changes, dryRun }`. `changes` is the
same list: each entry has a `kind` (`install`, `write`, `edit`, `keep`, `build`, `warn`, `not-yet`) and its path and lines. The `refract build` line the text form prints as `run` is kind `build`, and each "do this yourself for now" line is kind `not-yet` with the step it waits for.

<a id="rule-init-change-list"></a>
`init` also:

- installs `@refractkit/core` and the CSS adapter `@refractkit/css` as dev dependencies (and `@refractkit/vite` in a Vite app or a Vite Storybook, `@refractkit/next` in a Next 16 app; below 16 the `refract dev --` wrapper stays);
- writes `theme.ts` (or the format `--theme-format` names), the file you edit, and `refract.config.ts` (or the format `--config-format` names), which lists that theme and the adapters you chose; an existing config is kept;
- runs the first build into `./refract/`;
- adds one script per job (the table below) and wraps `dev` as `refract dev -- <your dev command>` when that command
  is a plain one. A Vite app takes [the Vite plugin](../start/your-framework.md#rule-vite-plugin) and a Next 16 app [the Next plugin](../start/your-framework.md#rule-next-plugin) instead, and both keep `dev` as it is. The scripts for everything else are on [Other bundlers](../start/your-framework.md#rule-other-bundlers);
- adds the theme's CSS import to your root layout or entry: `import "@refract-theme/theme.css"` (and
  `import "@refract-theme/fonts.css"` after it when the theme has font faces);
- adds `/refract/` and `*.tokens.d.ts` to `.gitignore`;
- adds the `@refract-theme` alias to the tsconfig that checks your app;
- with `--adapter scss`, loads the Sass theme from your root `.scss` file and adds the Sass load path in a Vite or Next.js config ([SCSS](../adapters/scss/start.md));
- with `--adapter styled-components`, wires a Vite or Next.js app for the styled modules ([below](#rule-init-styled)).

<a id="rule-init-styled"></a>
`--adapter styled-components` (alone, beside `css` or others, or listed in a config you keep) installs `@refractkit/styled-components`, and `styled-components` as a dependency of the app when it has none. It needs React 18 or later and styled-components 6.4.0 or later: without them `init` edits no file of yours for it, installs no `styled-components` and prints why.

| App | What `init` does |
| --- | --- |
| Vite | renders `<GlobalStyle />` from `@refract-theme/styled` in the file that calls `createRoot(…).render(…)` or `hydrateRoot(…)`, before your app: inside `StrictMode`, else with your tree in a fragment |
| Next.js, app router | writes `app/refract-registry` (styled-components' style registry, with `<GlobalStyle />`), wraps everything in the root layout's `<body>` with it, so that a header beside `{children}` has its styles in the server HTML too, and sets `compiler: { styledComponents: true }` in `next.config`. An app with a registry keeps it: `<GlobalStyle />` goes into `app/refract-global-style`, rendered inside it |
| Next.js, pages router | renders `<GlobalStyle />` in `_app`, writes `_document` with `ServerStyleSheet` when there is none, and sets the same compiler option. An existing `_document` with no `getInitialProps` gets one added (`create-next-app` writes such a file). Any other shape is left, and the lines to add are printed as a warning: until they are in, the server HTML has no styles |

When `css` is listed too, or your root Sass file loads the theme, the theme's global styles come from the stylesheet: `<GlobalStyle />` is not rendered, and one line says so (Next.js still gets the style registry, for the components' styles). A file of a shape `init` can't edit safely is left as it is and the lines to paste are printed; other frameworks get the lines too.

<a id="rule-init-rerun"></a>
Running `init` again keeps your theme and finishes whatever is missing, so a run that stopped halfway, or a fresh
clone, is repaired by running it again. A flag that asks for something the kept files do not hold (`--theme-format json` over an existing `theme.ts`, `--adapter dtcg` when the config lists no `dtcg`) is not applied: `init` prints one `warning` line per such flag with the edit to make, and exits 0.

<a id="rule-init-prepare"></a>
`init` writes one script per job, and the closing text prints one line for each script it wrote:

| Script | Value | When | Job |
| --- | --- | --- | --- |
| `prepare` | `refract build --soft \|\| exit 0` | always | builds the theme after an install and never fails the install |
| `prebuild` | `refract build` | the project has a `build` script | builds the theme strictly before your build |
| `pretypecheck` | `refract build` | the project has a `typecheck` script | builds the theme strictly before your typecheck |
| `theme:build` | `refract build` | always | builds the theme once |
| `theme:dev` | `refract build --watch` | the project has no `dev` script | rebuilds the theme on every change |
| `dev` | `refract dev -- <command>` | your `dev` is a single known command with its flags, and no bundler plugin is added | rebuilds the theme on every change, then runs your command |

When `dev` is not one command refract can wrap, it is left alone and the closing text prints `refract build --watch` to run beside it.

### Flags of `init`

<a id="rule-init-adapter"></a>
`--adapter <names>`: the adapters to install and list in the config (default `css`; [Values](values.md#values-cli-init-adapter)). Repeat the flag or separate the names with commas: `--adapter css,json,dtcg`. In 0.2 the names `css`, `scss`, `styled-components`, `json` and `dtcg` work; any other name (`react-native`, `swift`) ends with exit 2 naming the five. Each name is installed (`@refractkit/css`, `@refractkit/scss`, `@refractkit/styled-components`, `@refractkit/json`, `@refractkit/dtcg`) and written to the config's `adapters`; `scss` also installs `sass` when the project has no compiler, and wires the Sass theme ([SCSS](../adapters/scss/start.md)); `styled-components` also installs `styled-components` and [wires the app](#rule-init-styled). Without `css`, `scss` or `styled-components` in the list `init` still writes the scripts and the `.gitignore` lines but wires no stylesheet: no import and no alias, because the other adapters print no stylesheet; a closing line says what the build writes (`refract/theme.json`, `refract/dtcg/`) and that you read it from your code.

<a id="rule-init-theme-format"></a>
`--theme-format <ts|js|json>` (default `ts`): the theme file, `theme.ts`, `theme.js` (`export default {…}` with a JSDoc `@type` of `RawThemeInput`) or `theme.json` (the same values, with `format: 2` and a `$schema` line for the editor). With `--starter` a ts or js theme imports the starter; a json theme writes `"extends": "@refractkit/starter"`. A `js` theme is ESM (`export default {…}`) when `package.json` has `"type": "module"`, and CommonJS (`module.exports = {…}`, the starter by `require`) otherwise, so Node loads it without a warning in either kind of package. The starter's five component partials in `src/components/` are TypeScript files whatever the theme format. A wrong value is `cli.usage` (exit 2) naming `ts`, `js` and `json`.

<a id="rule-init-config-format"></a>
`--config-format <ts|js|json>` (default `ts`): the config file, `refract.config.ts`, `.js` or `.json` (with a `$schema` line). It lists `themes`, `adapters`, and `prefix` when the package name gives none. A `js` config follows the package type the same way as a `js` theme. The `$schema` line of a json theme or config is a path into `node_modules/@refractkit/core/schema/`: under Yarn PnP, which has no `node_modules`, remove the line.

<a id="rule-init-yes"></a>
`--yes` is accepted and ignored: `init` never prompts, and the flag is there so a script that passes it keeps working if a prompt is added later.

<a id="rule-init-starter"></a>
`--starter`: write `extends: starter` and a brand seed instead of the values-only theme, and the starter's five components into `src/components/`. What it writes and how to work with it: [With the starter](../start/first-hour.md#5-with-the-starter).

<a id="rule-init-force"></a>
`--force`: replace `theme.ts`, after saving the old one as `theme.ts.bak` (`.bak2` and on when it exists). It never
replaces a config. Without `--force` a second run keeps the theme and says so.

<a id="rule-init-dry-run"></a>
`--dry-run`: print the change list and write and install nothing.

<a id="rule-init-theme-app"></a>
`--theme <folder>` and `--app <folder>`, for a workspace monorepo. `--theme packages/ui` wires the theme package: it writes
`theme.ts` there with Refract and the adapters as that package's dev dependencies. `--app apps/web` wires an app and
writes its config with the theme package's prefix and `themes: [{ theme: "../../packages/ui/theme.ts" }]`; repeat it
for each app. A bare `--theme` is `packages/ui`. With `link` in the theme package's config, every other workspace package that depends on the theme package also gets the `link:` line; under pnpm an app's `files` list gets `"refract"` (see [Deploy](../guides/monorepo-deploy-docker.md#rule-deploy-default)). See the [monorepo guide](../guides/monorepo-deploy-docker.md).

<a id="rule-init-refusals"></a>
`--starter`, `--force`, `--adapter` (other than `css`), `--theme-format` and `--config-format` are not available with `--theme` or `--app` yet: each is `cli.usage` (exit 2) that says to run it in the package's own folder, without `--theme` or `--app`. `refract init` with no flag at a workspace root is `cli.init-workspace-root` (exit 2): it names the folders it found and the command for each (`cd packages/ui && refract init`, or `refract init --theme packages/ui --app packages/web`). Every `cli.init-*` code is in [Messages](messages.md#cli.init-workspace-root).

<a id="rule-init-from"></a>
`--from <package>` and `--commit` are not in 0.2.0: `init` answers that they are not available yet and exits 2.

## `refract import`

```txt
refract import <file> [--with <kind>] [--out <path>]
               [--format json|ts] [--force] [--json]
```

<a id="rule-import-export-pointer"></a>
`import` reads a file with an installed importer (a package that declares `"refract": { "importers" }`) and writes the raw theme it returns. [DTCG](../adapters/dtcg/export.md) has what the DTCG pair reads and writes.

<a id="rule-import-with"></a>
`--with <kind>`: run the importer of that kind on any file (the kind is the name an installed importer declares, such as `dtcg`: [Values](values.md#values-cli-import-with)). Without it, the importer whose file pattern matches the name runs; no match, or two, is an error naming the packages.

<a id="rule-import-format"></a>
`--format <f>`: `json` or `ts` ([Values](values.md#values-cli-import-format)). `--format ts` writes the raw theme as TypeScript instead of JSON.

<a id="rule-import-out"></a>
`--out <path>`: the file to write; its extension (`.json` or `.ts`) is the format and must agree with `--format`. The default is `theme.json`, or `theme.ts` with `--format ts`, the names `build` reads; it is refused when a theme file is already there (two would fail the build with `config.two-files`), so write `--out` another file (`--out imported.theme.json`) and name it in `themes`.

<a id="rule-import-patterns"></a>
Without `--with`, the importer is chosen by the file's name: `@refractkit/dtcg-import` takes `*.tokens.json`, `*.resolver.json`, `resolver.json` and `tokens.json`.

<a id="rule-import-force"></a>
`--force`: replace an existing output.

A theme the file adds as a child (a brand, an island) is written beside the output as `theme.<name>.json` (or `.ts`), and the line to add to `themes` in `refract.config.ts` is printed. An edit another tool made to a value that is generated is pinned into the raw theme, one line each with how to undo it.

## `refract export`

```txt
refract export dtcg [--json] [--strict] [--check]
```

<a id="rule-export-dtcg"></a>
`refract export dtcg` builds the adapter instances of the config that print DTCG, as `refract build --only <them>`: `theme.resolver.json` and the token files, into `<out>/dtcg/` (or the instance's own folder). It needs one in the config, and takes `--json`, `--strict` and `--check`, and no `--only` or `--watch`. Without a `dtcg` instance it is a usage error (exit 2) that says to add [`"dtcg"`](../reference/values.md#values-adapters-use) to `adapters`. There is no flag for the profile: the files are plain DTCG unless the config's instance sets it, `{ use: "dtcg", profile: true }`, which a later `refract import <out>/dtcg/theme.resolver.json` needs to give the same raw theme back.

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "dtcg"],
} satisfies RefractConfig;
```

## `refract audit`

```txt
refract audit [--apca] [--theme <name>] [--verbose] [--json]
```

From `@refractkit/tools`.

<a id="rule-audit"></a>
`refract audit` lists the text and background pairings whose contrast is too low, one line per problem with the two colour
tokens and the colour pair, worst first. WCAG 2 is the default: large text needs 3:1, other text 4.5:1. Large text is 24px or more, or 18.66px or more at weight 700 or more; the size and weight come from the same part's `fontSize` and `fontWeight`. Disabled contexts
are exempt and counted. It exits 1 when there is a problem.

<a id="rule-audit-apca"></a>
`--apca`: judge with APCA, where large text needs a lightness contrast of 60 and other text 75.

<a id="rule-audit-flags"></a>
`--theme <name>`: limit the run to one theme. `--verbose`: list every context, the exempt ones and the pairings that could not be measured. `--json`: the envelope above with the audit as `result`: `{ themes: [{ theme, built, method, checked, parts, rows }] }`, one row per pairing with the `part`, the `context`, the `text` and `background` colours with their token and source, the `wcag2` and `apca` scores, the `verdict` (`pass` or `fail`) and what it `needs`.

<a id="rule-audit-exit"></a>
Exit 1 when there is a problem, a theme does not build or the project has an error; 2 for a usage error.

A text size core cannot know is judged as other text: that is the "size unknown" in the line below.

```txt
theme theme (WCAG 2)
4 pairings in 1 part: 2 problems (2 contexts), 0 disabled exempt, 0 not measurable
#3b5bdb on #0e1117  3.33:1 (needs 4.5, size unknown)  text colors.brand  background colors.surface[theme=dark]  — button.root, 1 context, e.g. [theme=dark,kind=soft]
#0e1117 on #3b5bdb  3.33:1 (needs 4.5, size unknown)  text colors.surface[theme=dark]  background colors.brand  — button.root, 1 context, e.g. [theme=dark,kind=solid]
```

## `refract explain`

```txt
refract explain <selector> | --variable <name> | --class <name>
                [--mode <name>=<value>]... [--state <name>]...
                [--property <name>] [--theme <name>] [--json]
```

From `@refractkit/tools`.

<a id="rule-explain"></a>
`refract explain <selector> | --variable <name> | --class <name>` answers from the model, never from the printed files:
what a printed variable holds at the defaults and in every mode cell where it differs, from which path of the raw
theme, and what reads it; for a class or selector, the declarations that win there, each with its source path.
A name is written with or without the prefix, the dot or the `--` (`acme-button`, `.acme-button`, `button` or `--acme-color-brand`, `color-brand`).

<a id="rule-explain-mode-state"></a>
`--mode <name>=<value>` (repeatable) adds a mode to the context, and `--state <name>` (repeatable) adds a state. `--property <name>` shows only the declarations of that property, and `--theme <name>` limits the run to one theme or island.

```txt
--acme-color-brand = #3b5bdb (defaults)  from colors.brand.base
read by
  button.root  color  band base  [kind=soft]
  button.root  background  band base  [kind=solid]
  token colors.brand.50
  …
```

<a id="rule-explain-class"></a>
A class answers in another shape: the class and the part it prints (`.acme-button  ->  button.root`), the context it was asked in (`context  (defaults)`, or `[theme=dark]` with `--mode theme=dark`), and the declarations that win there grouped by band, each with where it comes from:

```txt
.acme-button  ->  button.root
context  [theme=dark]
band base
  color  #0e1117  from components.button.axes.kind.solid  (reads colors.surface[theme=dark])
```

A selector holds a class, attributes and pseudo-classes: `.acme-button[data-acme-button-kind=soft]:hover` answers in the context `[kind=soft,hover]`. What a selector holds that is not understood is listed as `ignored`, never guessed; a selector with no class is `cli.usage`. `--json` gives `result: { themes, answers }`, an answer per name, with `target`, `context`, `part`, `declarations` (each with `property`, `css`, `value`, `source`, `band` and the `token` it reads) for a class, and `value`, `from`, `cells` and `readers` for a variable.

<a id="rule-explain-exit"></a>
Exit 0 when answered (a class list answers the classes it can); 1 when a theme or the project has an error; 2 for a usage error or a name that matches nothing at all.

## `refract migrate`

From `@refractkit/migrate`.

```txt
refract migrate <file> [--axes <file>] [--draft-axes] [--parent <file>]
                       [--out <path>] [--format json|ts] [--force]
                       [--delta-e <n>] [--keep-tones] [--shades-follow-modes]
                       [--scan <glob>]... [--json]
```

<a id="rule-migrate-pointer"></a>
`refract migrate <file>` converts a 0.1 raw theme once into a 0.2 one and writes `migrate-report.md` beside it. [`refract migrate`](migrate.md) has every flag, the files, the report and the axis map. <a id="rule-migrate-axes"></a>`--axes <file>` gives the axis map; without it a map is drafted and each guess is listed in the report. <a id="rule-migrate-draft-axes"></a>`--draft-axes` writes the drafted map to `axes.json` instead of migrating, to edit and pass back with `--axes`. <a id="rule-migrate-delta-e"></a>`--delta-e <n>` is the colour-change threshold of the report (default 2.0). <a id="rule-migrate-more-flags"></a>`--out`, `--format` and `--force` are as on `import`; `--parent`, `--keep-tones`, `--shades-follow-modes` and `--scan <glob>` are in [the flag table](migrate.md#rule-migrate-flags). Exit 1 when the written theme has check errors (both files are still written); 2 for a usage error.

## Exit codes

<a id="rule-exit-0"></a>
Exit 0: the run had no error.

<a id="rule-exit-1"></a>
Exit 1: the theme, the build or an adapter instance has an error message. The other adapter instances still write
their files. Also exit 1: a config key that is unknown or of the wrong shape, a theme file the config names that does not exist (`config.load-failed`), `--only` with a name that is neither a theme nor an instance (`config.unknown-only`), `build --check` on a stale folder, and a `budget: { strict: true }` that fails (exit 0 under `build --soft`).

<a id="rule-exit-2"></a>
Exit 2: usage. An unknown command or flag, no theme file in the folder, two theme files (or two config files: `config.two-files`), or a config that does not parse.

<a id="rule-exit-70"></a>
Exit 70: an internal error. The stack goes to stderr, with a request to report it.

<a id="rule-exit-signals"></a>
`refract dev` ends with exit 130 after SIGINT and 143 after SIGTERM, whatever the command it runs returns. `build` (a watch), `check`, `init` and `export` end the same way when a signal stops them.

## Messages and `--json`

### The line form

<a id="rule-message-format"></a>
In the line form (piped output, CI logs, a file), a message prints as `<level>[<code>] <path>: <problem>; <fix>`, after
the file it is about and, for a theme message, followed by `in <theme>`. Every fault is listed in one run, in document
order, each with its fix, so `check` and every build show the same list. In a terminal the same messages print as
blocks, see [What the output looks like](#rule-output-forms).

```txt
theme.ts: note[build.implied] (root) in theme: implied: modes theme (light, dark); declare them in modes to change it (also: colors.surface)
error[cli.usage] (root): unknown command bogus; run refract --help for the commands
```

### Streams

<a id="rule-streams"></a>
In the line form the messages go to stderr; stdout carries the build summary and the counts line. The note that you
have no `refract.config.*` is in the `--json` form only (a terminal shows it in the header, as `no config file: defaults`).
In a terminal the diagnostics blocks go to stderr and the rest to stdout, in the order they are printed.

### The JSON envelope

<a id="rule-json-envelope"></a>
`--json` on core's `build`, `check`, `init`, `import` and `export`, and on `migrate`, `audit` and `explain`, prints one envelope on stdout and
nothing else, whatever the exit code (`dev` prints one envelope per run, a line each). The fields: `refract` (the version),
`command`, `ok` (true when the exit code is 0), `counts` (`{ error, warning, note }`), `messages`, `findings` (what
`check`, `init` and `build --check` find in the project around the theme: files, ignore lists, peers) and `result`. A
run that stops on a usage error (exit 2) or an internal error (exit 70) has no `result`.

<a id="rule-json-result"></a>
For `check` and `build`, `result.summary` is the build summary as `{ themes: [{ theme, … }] }`: an array in config
order, one shape for one theme or many, a theme that failed to build left out. Each entry holds `modes`, `live`,
`brands`, `scopes`, `derivations` (when the build printed one), `floor` and, for a CSS instance with tokens left out,
`trimmed`. An entry of `css` whose instance prints utility classes has `utilities` too: what
[`diagnostics.json`](../adapters/every-build.md#rule-file-diagnostics) holds for it (`classes`, `raw`, `plain`, `prefixed`,
`shared`, `families`) and `gzip`, the compressed bytes of the utility layers. A `check --json` of the theme above, trimmed (`…` marks what is left out):

```json
{
  "refract": "0.2.0",
  "command": "check",
  "ok": true,
  "counts": { "error": 0, "warning": 0, "note": 3 },
  "messages": [
    { "code": "config.no-config", "level": "note", "path": "", "problem": "no refract.config.ts, refract.config.js or refract.config.json: using the defaults", "fix": "add a config file only when a choice needs it" },
    "…"
  ],
  "findings": [],
  "result": {
    "summary": {
      "themes": [{
        "theme": "theme",
        "derivations": { "file": "css/derivations.js", "raw": 17345, "gzip": 7272 },
        "css": [{ "instance": "css", "rules": 7, "raw": 2942, "gzip": 739 }],
        "floor": { … },
        "modes": { … },
        "live": [], "brands": [], "scopes": []
      }]
    },
    "scanned": 0,
    "content": "content: default, no variable read in 2 files, every token printed (walk)"
  }
}
```

In `derivations`, `file` is the adapter instance's name and the path inside its folder (`<instance>/<path>`), not a path
in `./refract/`; the module itself is `refract/derivations.js`. A message has `code`, `level`, `path`, `problem` and `fix`, and when it is about a file also `file`, `theme` and `sources` (the raw-theme paths it is about).

<a id="rule-json-results"></a>
Every command's `result`, apart from the `summary` above:

| Command | `result` holds |
| --- | --- |
| `build` | `files` (what was written), `types`, `out`, `summary` |
| `build --check` | `stale`: `[{ folder, changed, missing, extra }]`, `lineEndings`, `out`, `summary` |
| `check` | `summary`, `scanned`, `content` |
| `check --list` | the above and `list: { themes: [{ theme, modes?, seeds?, tokens?, mapped?, variables?, breakpoints?, containers?, trimmed? }] }` |
| `check --fix` | `fixed`: `[{ file, code, path }]`, `left` (the fixes that were not applied, each with the reason) |
| `dev` | one envelope per run, each with `seq` and `trigger` beside the build's `result` |
| `init` | `framework`, `packageManager`, `prefix`, `changes`, `dryRun` |
| `import` | `input`, `kind`, `package`, `written`, `bytes`, `files` |
| `export dtcg` | as `build` |
| `audit` | `themes: [{ theme, built, method, checked, parts, rows }]` |
| `explain` | `themes` and `answers` ([above](#rule-explain-class)) |
| `migrate` | `{ out, report, config?, items }` ([the flags](migrate.md#rule-migrate-flags)) |

<a id="rule-js-api"></a>
In 0.2.0 the command line is the public surface of the tools: the packages `@refractkit/tools` and `@refractkit/migrate` export `audit`, `explain` and `migrate` as functions, and core has `/config` (`checkConfig`, `resolveConfig`), `/build`, `/query` and `/node`, but only `@refractkit/core/config` types and the build an [adapter test](../adapters/custom/test-it.md) runs are documented. To run a check or an audit from a script, run `refract … --json` and read the envelope.

<a id="rule-three-names"></a>
Three names to keep apart: `check` validates the theme, `audit` runs the contrast checks, and `build --check` tests that
the output on disk is fresh.

<a id="rule-message-levels"></a>
A message's level can be changed in the config with `messages: { "<code>": "off" }`; an error cannot be lowered ([Config](config.md#rule-config-messages)). [Messages](messages.md) lists every code with its level, what it means and whether it can be lowered.

## Next steps

- [Getting started](../start/getting-started.md): Run `refract init` and the first build.
- [Config](config.md): The keys that change what a build prints.
- [`refract migrate`](migrate.md): The 0.1 to 0.2 conversion, flag by flag.
- [Monorepo, deploy and Docker](../guides/monorepo-deploy-docker.md): Where `build --check` and the output folder meet a monorepo and a container build.
