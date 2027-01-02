# Golden fixtures (0.2 worked example)

The 0.2 worked example, hand-written as "expected per the 0.2 design records". It is the golden for the CSS, JSON,
SCSS and styled-components printers. Tests compare per parsed CSS rule and per JSON path; the exceptions are `constructs/` (below), `expected/full/scss/` and `expected/full/styled/`, compared byte-equal.

```
theme/                   the root theme and the brand-blue island (TS)
types/                   stand-in schema and builders; a stand-in until the real schema (M1.T1) replaces it
refract.config.ts        build settings: css, scss and styled-components adapters
refract.config.css-only.ts  the same with the css adapter alone
refract.config.css-components.ts  the css-only build with `files: "components"`
json/                    the JSON form of both themes (brand-blue extends ./theme.json)
constructs/              the worked example's CSS cut into constructs, one file each (see below)
expected/full/           the manifest package for the full build (CSS, SCSS, styled-components)
expected/css-only/       the manifest package for the CSS-only build
expected/json-full/      the JSON adapter with `meta: true, modes: true`: `theme.json` (the token half) and `scopes/blue.json` (compared by `packages/refract-json/test/json.test.ts`; `json-tokens/` and `json-rules/` are the default options)
expected/token-types/    the `<theme>.tokens.d.ts` the build writes beside `theme/theme.ts` and `theme/brand-blue.ts` (step 199; compared byte-equal by `packages/refract/test/cli/determinism.test.ts`)
expected/dtcg/          the DTCG adapter's default `dtcg/` folder for the root theme (plain DTCG 2025.10, no profile; step 204, plain by default since step 251): `theme.resolver.json`, `base.tokens.json` and one file per mode value that changes a token; compared byte-equal by `packages/refract-dtcg/test/dtcg.test.ts`
expected/dtcg-profile/  the same with `profile: true` (step 206a, trimmed in step 251): `expected/dtcg-profile/` with every `$extensions` removed must equal `expected/dtcg/` with theirs removed; `packages/refract-dtcg/test/profile.test.ts` compares them, and the files byte for byte
expected/figma/         the DTCG adapter's `for: "figma"` files (step 235): a folder per collection, a complete file per mode; compared byte-equal by `packages/refract-dtcg/test/figma.test.ts`
expected/css-components/  the files of that build that differ from css-only/ (see below)
expected/*/css-data.json  VS Code CSS custom data the css build writes, from the model's resolved values (`full/`, `css-only/`; `css-components/` prints the same file, so it is not repeated).
                         `extras/`, `structures/` and `harmony/` list only the files their tests compare (sheets, manifest), not a whole package, so they hold no css-data.json
expected/*/derivations.json  the data of the `derivations.js` module (below); the same in both packages
expected/TRACE-derivations-components.md  its trace, picks and findings
extras/                  a second golden theme (see below): theme/, refract.config.ts, json/, expected/
structures/              a third golden theme, layout structures (see below): same layout as extras/
harmony/                 a fourth golden theme, colour harmony and its clash case (see below)
```

`expected/full/scss/` is not hand-written any more: it is what the SCSS adapter prints for `refract.config.ts` (its island and `forcedColors` as the config has them), every `.scss` file and no other.
`packages/refract-scss/test/golden.test.ts` compares the files byte for byte, and compiles them with Dart Sass 1.50.0, 1.x and 2.x: `_theme.scss` is `full/theme.css`, `scopes/_blue.scss` is `full/scopes/blue.css`, and the button's mixins on its classes are the button's rules (per parsed rule). After a change of the printer, write the folder again and read the diff:
`REFRACT_GOLDEN=write pnpm --filter @refractkit/scss exec vitest run golden.test`.

`expected/full/styled/` is not hand-written any more either: it is what the styled-components adapter prints for `refract.config.ts`, its `forcedColors` included.
`packages/refract-styled-components/test/golden.test.ts` compares the files byte for byte; `global.test.ts` compares the CSS styled-components injects with theme.css per parsed rule. After a change of the printer, write the folder again and read the diff:
`REFRACT_GOLDEN=write pnpm --filter @refractkit/styled-components exec vitest run golden.test`.
The same test compares the manifest's `outputs.styled` and `package.json`'s styled exports with the build.

The CSS-only variant differs from `full/` only in `manifest.json` (`peers: {}`, no `outputs.scss`/`outputs.styled`)
and `package.json` (no scss/styled exports), and it drops `scss/` and `styled/`.

`expected/*/derivations.json` is the golden for the `derivations.js` module the build prints (ADR 0008 decision 6): not
code but `{ "data", "functions" }`. The css adapter's test compares the printed `data` with it as text, key order
included, and the names of the functions it prints as a set (`retheme`'s code is tested by behaviour). `data` lists every
token with its printed form, `dep` and its `text` (one, or a level per mode of `dep`), the seeds with their authored
values, `names` (what the module makes each `variable` from), how each resolved colour is made, the ladders and the
scales. `test/derivations.test.ts` here works out from it every declaration of `theme.css`'s token layer and checks there
is no other. An island's values are not in it: they are in `scopes/blue.css`.

`expected/css-components/` is the `files: "components"` build (ADR 0007 decision 1; T6.S6 compares against it): `theme.css`
(tokens, reset, globals), `components/button.css` (every button part rule, each in its own layer block, after the same
`@layer` statement), and the `package.json` (`./components/*.css`) and `manifest.json` (`files: "components"`) that
differ. The island file `scopes/blue.css` is `css-only/`'s in both layouts (Q145), so it is not repeated. The manifest's `subpaths` still lists `./scopes/*.css`, because the build writes `scopes/blue.css` in this layout too; the fixture just doesn't repeat the file.

`extras/` is a second, CSS-only golden for the constructs the worked example leaves out: breakpoints and a container,
`sets`, `vars`/`local`, a live seed, `external`, an instance part, a `nests: true` component and a moded part rule.
Run 3 (T0.S8) adds `states` and `at` groups, `{ any }`, axis value maps, `fontFaces`, container `$sizes` and
`container: true`, a responsive axis, `themeSurface`, the `reducedMotion` floor, a transition and an animation token, and a
`fluid` scale. Its `expected/theme.css` and `expected/manifest.json` are hand-traced to the records in
`expected/TRACE.md` (picks and findings at the end); `expected/` holds no package, only those two files plus
`fonts.css` (the `@font-face` rules) and `messages.json` (the build's warning).

`structures/` is a third, CSS-only golden for layout's structure settings (T3.S10): the column seed `columns: { size, gap }`
(a row and a column with spans `1…size` and offsets `0…size − 1` at every width and from each breakpoint up), three
stacks, a grid and a `fixed` container with a `wide` value, all with `when` entries. `expected/` holds `theme.css`,
`manifest.json` (the `structures.layout` owners, their attributes and axes) and `TRACE.md`; `json/structures.json` is the
JSON form of the theme.

`harmony/` is a fourth, CSS-only golden for colour harmony (T3.S13): the five schemes with 0.1's members and rotations,
the object form (renamed members), and members promoted to palettes of their own with the source's ladder. Its
`expected/` holds `theme.css`, `manifest.json` (each member token carries its source's `harmony` setting as
`$extensions`), `messages.json` (three `value.mapped-srgb` notes for members the gamut map lowers) and `TRACE.md`.
The clash case (`theme/clash.ts`) is widened to three kinds, an authored palette, a source's child and members renamed
to ladder labels, all printing the same variable as a member; its build fails, so `expected/clash-messages.json` holds
the four `name.clash` errors and there is no CSS or manifest. `json/` holds the JSON forms of both themes.

Read files with `golden(...)` (import only `.ts`; the JSON and CSS are read as text). CSS is compared as canonical
lines (`canonCss`/`expectCssEqual`; `layer` compares one layer); values and at-rule params are strings (`#FFF` is not
`#fff`). JSON is compared per path, key order ignored unless `keyOrder`. `.js`/`.d.ts` goldens go through prettier
then string equality, `_runtime.js` by behaviour (M1.T6.S11–S13).

The worked-example golden under `expected/` was re-cut in T0.S8 (step 60c) for Q498 (the full layer statement, C38: every
name in every build, a `.d1` after each `scopes` parent because the theme has one scope depth) and Q495 (kebab state
names in the manifests: `focus-visible`). Theme input (`theme/`, `json/`) keeps camelCase (Q281).

`constructs/` is the CSS goldens (css-only and css-components `theme.css`, `scopes/blue.css`, `components/button.css`, the extras
`theme.css` and `fonts.css`, the structures `theme.css`) cut by `src/constructs.ts` into exact-text constructs (ADR 0010
decision 10, Q260 B): the layer statement, each token block with its toggle switches, toggle reads and `--_pad` variables,
the reset, globals and composed part rules (with their generated `--_<part>-<prop>` variables and reads), the `nests`
child chain, each island block and the scope mode blocks, `@font-face`. A construct is named `<layer> <header> #<n>`.
One folder per source holds one file per construct and `index.json`. Generated from the hand-traced files by
`pnpm --filter @theme-registry/theme-fixtures constructs` (a test fails when a folder is stale).

Whitespace contract: a printer's file equals the hand-traced file byte for byte, blank lines and the final newline
included (checked as a whole file, with the first differing line reported, except for the extras and structures files,
whose part layers are compared as a set per key because the strategy orders parts by layer and cascade key, Q940). A
construct file holds the exact text plus one final newline. The cutter reads the pretty form only and throws on minified or
compiled CSS; the normal form of compiled SCSS and stylis CSS is defined at M2.2 (Q1005).

An adapter's test calls `expectConstructs(printedText, "css-only/theme.css")` (root export; `{ switches }` for a file that
reads another's switches). Sources the printer does not print yet carry an `owed` note in `CONSTRUCT_SOURCES`
(`extras/fonts.css`: no fonts.css yet; `structures/theme.css`: structural rules). Construct goldens for the atomic strategy are
owed at M4.1.
