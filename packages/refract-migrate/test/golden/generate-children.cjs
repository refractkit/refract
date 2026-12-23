// How test/fixtures/0.1/children-0.1.json was produced. Run it by hand when fixtures/0.1/children-cases.json changes (the test never runs it, and never reads the 0.1 library):
//
//   node packages/refract-migrate/test/golden/generate-children.cjs <path to the 0.1 library>/packages
//
// For each case it builds the child with 0.1's real `extendTheme` over the parent and prints it with 0.1's real CSS adapter (`prefix: "df"`), then stores, for each probe (a variant of the root part, a state), the declarations 0.1 gives
// the element: the rule of the variant's class overlaid with the rule of its state (0.1 prints each variant's class whole), or `null` when 0.1 prints no class for the variant.
const { writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate-children.cjs <0.1 library>/packages");
const { createTheme, extendTheme } = require(join(lib, "refract/dist/index.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const fixtures = join(__dirname, "..", "fixtures", "0.1");
const spec = JSON.parse(readFileSync(join(fixtures, "children-cases.json"), "utf8"));
const STATE = { hover: ":hover", disabled: ":is(:disabled, [disabled])" };
/** The rules of the CSS outside any at-rule: selector -> declarations (kebab-case). */
function rulesOf(css) {
  const out = {};
  let depth = 0;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}|\{|\}/g)) {
    if (m[0] === "}") depth--;
    else if (m[0] === "{") depth++;
    else if (m[1].trim().startsWith("@")) depth++;
    else if (depth === 0) {
      const sel = m[1].trim();
      out[sel] = Object.assign(out[sel] ?? {}, Object.fromEntries(m[2].split(";").map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(":")).trim(), d.slice(d.indexOf(":") + 1).trim()])));
    }
  }
  return out;
}
const out = {};
/** Every declaration of the container rules (the base and each variant, media included), as `selector { declaration }`. */
const containerOf = (css) => [...css.matchAll(/(\.df-layout-container[\w-]*)\s*\{([^}]*)\}/g)].flatMap((m) => m[2].split(";").map((x) => x.trim()).filter(Boolean).map((x) => `${m[1]} { ${x} }`)).sort();
const vars = (css) => Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
for (const c of spec.cases) {
  const expr = c.chain === undefined ? c.expr : `extendTheme(extendTheme(parent, ${c.chain.mid}), ${c.chain.leaf})`;
  const child = new Function("extendTheme", "parent", `return ${expr}`)(extendTheme, structuredClone(spec.parent));
  const t = createTheme(child, { adapter: createCssAdapter({ prefix: "df" }) });
  const rules = rulesOf(`${t.variablesCss}\n${t.recipesCss}`);
  const found = {};
  for (const p of spec.probes) {
    const cls = `.df-components-${p.cls}`;
    const base = rules[cls];
    found[p.id] = base === undefined ? null : { ...base, ...(p.st === null ? {} : rules[`${cls}${STATE[p.st]}`] ?? {}) };
  }
  const v = vars(t.variablesCss);
  const tokens = Object.fromEntries(spec.tokens.map(([path, name]) => [path, v[name] ?? null]));
  // the container: every declaration of its rules, media included
  const container = containerOf(`${t.variablesCss}\n${t.recipesCss}`);
  out[c.name] = { probes: found, tokens, container };
}
const parentTheme = createTheme(structuredClone(spec.parent), { adapter: createCssAdapter({ prefix: "df" }) });
out["<parent>"] = { container: containerOf(`${parentTheme.variablesCss}\n${parentTheme.recipesCss}`) };
writeFileSync(join(fixtures, "children-0.1.json"), JSON.stringify(out, null, 1) + "\n");
