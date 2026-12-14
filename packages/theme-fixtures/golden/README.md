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
```

The CSS-only variant differs from `full/` only in `manifest.json` (no `peers`, no `outputs.scss`/`outputs.styled`)
and `package.json` (no scss/styled exports), and it drops `scss/` and `styled/`.

Read files with `golden(...)` (import only `.ts`; the JSON and CSS are read as text). CSS is compared as canonical
lines (`canonCss`/`expectCssEqual`; `layer` compares one layer); values and at-rule params are strings (`#FFF` is not
`#fff`). JSON is compared per path, key order ignored unless `keyOrder`. `.js`/`.d.ts` goldens go through prettier
then string equality, `_runtime.js` by behaviour (M1.T6.S11–S13).
