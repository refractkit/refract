# Golden fixtures (0.2 worked example)

The 0.2 worked example, hand-written as "expected per the 0.2 design records". It is the golden for the CSS, JSON,
SCSS and styled-components printers. Tests compare per parsed CSS rule and per JSON path, never bytes.

```
theme/                   the root theme and the brand-blue island (TS)
types/                   stand-in schema and builders; a stand-in until the real schema (M1.T1) replaces it
refract.config.ts        build settings: css, scss and styled-components adapters
refract.config.css-only.ts  the same with the css adapter alone
refract.config.css-components.ts  the css-only build with `files: "components"`
json/                    the JSON form of both themes (brand-blue extends ./theme.json)
expected/full/           the manifest package for the full build (CSS, SCSS, styled-components)
expected/css-only/       the manifest package for the CSS-only build
expected/css-components/  the files of that build that differ from css-only/ (see below)
expected/*/derivations.json  the data of the `derivations.js` module (below); the same in both packages
expected/TRACE-derivations-components.md  its trace, picks and findings
extras/                  a second golden theme (see below): theme/, refract.config.ts, json/, expected/
structures/              a third golden theme, layout structures (see below): same layout as extras/
harmony/                 a fourth golden theme, colour harmony and its clash case (see below)
```

The CSS-only variant differs from `full/` only in `manifest.json` (`peers: {}`, no `outputs.scss`/`outputs.styled`)
and `package.json` (no scss/styled exports), and it drops `scss/` and `styled/`.

`expected/*/derivations.json` is the golden for the `derivations.js` module the build prints (ADR 0008 decision 6): not
code but `{ "data", "functions" }`. T4.S9 compares the module's data export to `data` per JSON path and the names of
the functions it prints to `functions` as a set (`retheme`'s code is tested by behaviour). `data` lists every token
with its variable, printed form, `dep` and the declarations (text or value, with the mode, scope or `@media` bind they
are printed under), the seeds with their authored values, each resolved colour's ladder step, `alpha` or `contrast`
parameters and cells, the ladders' `at` tables and the scales. `scratch/worked-example-0.2/check/derivations-data.mjs`
(notes repo) writes it from the printed CSS and checks it against `colours.json`; `test/derivations.test.ts` checks it
against `theme.css` and `scopes/blue.css`.

`expected/css-components/` is the `files: "components"` build (ADR 0007 decision 1; T6.S6 compares against it): `theme.css`
(tokens, reset, globals), `components/button.css` (every button part rule, each in its own layer block, after the same
`@layer` statement), and the `package.json` (`./components/*.css`) and `manifest.json` (`files: "components"`) that
differ. The island file `scopes/blue.css` is `css-only/`'s in both layouts (Q145), so it is not repeated. The manifest's `subpaths` still lists `./scopes/*.css`, because the build writes `scopes/blue.css` in this layout too; the fixture just doesn't repeat the file.

`extras/` is a second, CSS-only golden for the constructs the worked example leaves out: breakpoints and a container,
`sets`, `vars`/`local`, a live seed, `external`, an instance part, a `nests: true` component and a moded part rule.
Run 3 (T0.S8) adds `states` and `at` groups, `{ any }`, axis value maps, `fontFaces`, container `$sizes` and
`container: true`, a responsive axis, `themeSurface`, the `reducedMotion` floor, a transition and an animation token, and `fluid` as the
"not built yet" warning case. Its `expected/theme.css` and `expected/manifest.json` are hand-traced to the records in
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
