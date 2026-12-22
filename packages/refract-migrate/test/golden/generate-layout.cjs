// How test/fixtures/0.1/layout-0.1.json was produced. Run it by hand when fixtures/0.1/layout.json changes (the test never runs it, and never reads the 0.1 library):
//
//   node packages/refract-migrate/test/golden/generate-layout.cjs <path to the 0.1 library>/packages
//
// It builds the layout fixture with 0.1's real `createTheme` and its real CSS adapter (`prefix: "df"`) and stores the two CSS texts 0.1 printed: the variables (`:root` blocks) and the recipes
// (the container, columns, grids and stacks rules). The step-220b test reads the file and compares what each structure computes to at several widths with what the migrated theme's rules compute to.
const { writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate-layout.cjs <0.1 library>/packages");
const { createTheme } = require(join(lib, "refract/dist/index.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const fixtures = join(__dirname, "..", "fixtures", "0.1");
const raw = JSON.parse(readFileSync(join(fixtures, "layout.json"), "utf8"));
const theme = createTheme(raw, { adapter: createCssAdapter({ prefix: "df" }) });
writeFileSync(join(fixtures, "layout-0.1.json"), JSON.stringify({ variablesCss: theme.variablesCss, recipesCss: theme.recipesCss }, null, 1) + "\n");
