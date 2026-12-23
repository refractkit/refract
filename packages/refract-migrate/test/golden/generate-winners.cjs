// How test/fixtures/0.1/winners-0.1.json was produced. Run it by hand when fixtures/0.1/winners-cases.json changes (the test never runs it, and never reads the 0.1 library):
//
//   node packages/refract-migrate/test/golden/generate-winners.cjs <path to the 0.1 library>/packages
//
// For each case it builds the 0.1 theme with 0.1's real `createTheme` and CSS adapter and stores the recipes' CSS as 0.1 printed it. The test reads that CSS with a small cascade evaluator (`test/helpers/cascade.ts`)
// for every element and state set of the case, and compares the winners with core's `resolve` on the migrated theme (step 223a, Q1280).
const { writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate-winners.cjs <0.1 library>/packages");
const { createTheme } = require(join(lib, "refract/dist/index.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const fixtures = join(__dirname, "..", "fixtures", "0.1");
const spec = JSON.parse(readFileSync(join(fixtures, "winners-cases.json"), "utf8"));
const out = {};
for (const c of spec.cases) out[c.name] = createTheme(structuredClone(c.theme), { adapter: createCssAdapter() }).recipesCss;
writeFileSync(join(fixtures, "winners-0.1.json"), `${JSON.stringify(out, null, 1)}\n`);
console.log(`${Object.keys(out).length} cases`);
