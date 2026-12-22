// How test/fixtures/0.1/media-0.1.json was produced. Run it by hand when fixtures/0.1/media.json changes (the test never runs it, and never reads the 0.1 library):
//
//   node packages/refract-migrate/test/golden/generate-media.cjs <path to the 0.1 library>/packages
//
// It builds the fixture with 0.1's real `createTheme` and its real CSS adapter (`prefix: "df"`) once per media unit (`media: { unit }`, 0.1's build config key) and stores what 0.1 printed: every `@media` and
// `@container` prelude, and the anchor classes of the containers (`.df-cq-<name>`), and 0.1's default breakpoints (`DEFAULT_BREAKPOINTS`), with the printed CSS itself (the step-221 test parses its windows and compares them with the windows of the CSS the migrated theme builds in 0.2).
const { writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate-media.cjs <0.1 library>/packages");
const { createTheme, DEFAULT_BREAKPOINTS } = require(join(lib, "refract/dist/index.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const fixtures = join(__dirname, "..", "fixtures", "0.1");
const raw = JSON.parse(readFileSync(join(fixtures, "media.json"), "utf8"));
const out = { defaultBreakpoints: DEFAULT_BREAKPOINTS };
for (const unit of ["px", "em", "rem"]) {
  const theme = createTheme(raw, { adapter: createCssAdapter({ prefix: "df" }), media: { unit } });
  const css = `${theme.variablesCss}\n${theme.recipesCss}`;
  const unique = (re) => [...new Set([...css.matchAll(re)].map((m) => m[1]))];
  out[unit] = { css, media: unique(/@media ([^{]+)\{/g), container: unique(/@container ([^{]+)\{/g), anchors: unique(/^\.(df-cq-[\w-]+) \{/gm), containerNames: unique(/container-name: ([\w-]+)/g) };
}
// two themes with the breakpoint entries of every shape (min, exact, max, on the zero-width xs too): one with 0.1's default breakpoints (no key), one with its own widths and xs: 0
for (const name of ["media-defaults", "media-zero"]) {
  const t = createTheme(JSON.parse(readFileSync(join(fixtures, `${name}.json`), "utf8")), { adapter: createCssAdapter({ prefix: "df" }) });
  out[name] = { css: `${t.variablesCss}\n${t.recipesCss}` };
}
// the anchors of a theme with a classPrefix of its own, and the attributes of a theme with modes, with and without a modePrefix
{
  const t = createTheme(raw, { adapter: createCssAdapter({ prefix: "df", classPrefix: "ui" }) });
  out.classPrefix = { anchors: [...new Set([...`${t.variablesCss}\n${t.recipesCss}`.matchAll(/^\.(ui-cq-[\w-]+) \{/gm)].map((m) => m[1]))] };
  const modes = JSON.parse(readFileSync(join(fixtures, "media-modes.json"), "utf8"));
  const attrs = (css) => [...new Set([...css.matchAll(/\[(data-[\w-]+)="/g)].map((m) => m[1]))];
  const plain = createTheme(modes, { adapter: createCssAdapter({ prefix: "df" }) });
  const prefixed = createTheme(modes, { adapter: createCssAdapter({ prefix: "df", modePrefix: "app" }) });
  out.modes = { attributes: attrs(`${plain.variablesCss}\n${plain.recipesCss}`), withModePrefix: attrs(`${prefixed.variablesCss}\n${prefixed.recipesCss}`) };
}
writeFileSync(join(fixtures, "media-0.1.json"), JSON.stringify(out, null, 1) + "\n");
