# Golden fixtures (0.2 worked example)

The 0.2 worked example, hand-written as "expected per the 0.2 design records". It is the golden for the CSS, JSON,
SCSS and styled-components printers. Tests compare per parsed CSS rule and per JSON path, never bytes.

```
theme/                   the root theme and the brand-blue island (TS)
types/                   stand-in schema and builders; a stand-in until the real schema (M1.T1) replaces it
refract.config.ts        build settings: css, scss and styled-components adapters
refract.config.css-only.ts  the same with the css adapter alone
json/                    the JSON form of both themes (brand-blue extends ./theme.json)
expected/full/           the manifest package for the full build (CSS, SCSS, styled-components)
expected/css-only/       the manifest package for the CSS-only build
extras/                  a second golden theme (see below): theme/, refract.config.ts, json/, expected/
```

The CSS-only variant differs from `full/` only in `manifest.json` (no `peers`, no `outputs.scss`/`outputs.styled`)
and `package.json` (no scss/styled exports), and it drops `scss/` and `styled/`.

`extras/` is a second, CSS-only golden for the constructs the worked example leaves out: breakpoints and a container,
`sets`, `vars`/`local`, a live seed, `external`, an instance part, a `nests: true` component and a moded part rule.
Run 3 (T0.S8) adds `states` and `at` groups, `{ any }`, axis value maps, `fontFaces`, container `$sizes` and
`container: true`, `themeSurface`, the `reducedMotion` floor, a transition and an animation token, and `fluid` as the
"not built yet" warning case. Its `expected/theme.css` and `expected/manifest.json` are hand-traced to the records in
`expected/TRACE.md` (picks and findings at the end); `expected/` holds no package, only those two files plus
`fonts.css` (the `@font-face` rules) and `messages.json` (the build's warning).

Read files with `golden(...)` (import only `.ts`; the JSON and CSS are read as text). CSS is compared as canonical
lines (`canonCss`/`expectCssEqual`; `layer` compares one layer); values and at-rule params are strings (`#FFF` is not
`#fff`). JSON is compared per path, key order ignored unless `keyOrder`. `.js`/`.d.ts` goldens go through prettier
then string equality, `_runtime.js` by behaviour (M1.T6.S11–S13).

The worked-example golden under `expected/` was re-cut in T0.S8 (step 60c) for Q498 (the full layer statement, C38: every
name in every build, a `.d1` after each `scopes` parent because the theme has one scope depth) and Q495 (kebab state
names in the manifests: `focus-visible`). Theme input (`theme/`, `json/`) keeps camelCase (Q281).
