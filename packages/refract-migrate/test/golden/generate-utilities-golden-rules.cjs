// The CSS rules 0.1 prints for the classes of `utilities-0.1.json`, kept small: every class of a condition prefix has the shape of the others (selector and at-rules) and the declarations of its bare class, so the
// fixture holds one shape per prefix and one body per bare class, and this script fails if 0.1 ever breaks that. `&` in a selector is the class.
// Usage: node test/golden/generate-utilities-golden-rules.cjs <path to the 0.1 library's packages folder>. Writes test/fixtures/0.1/utilities-golden-rules-0.1.json.
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const lib = process.argv[2];
if (lib === undefined) throw new Error("usage: node generate-utilities-golden-rules.cjs <library/packages>");
const { createTheme } = require(join(lib, "refract/dist/index.cjs"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs"));
const { theme, classes } = require("../fixtures/0.1/utilities-0.1.json");
const t = createTheme(theme, { adapter: createCssAdapter({ prefix: "df", emit: { type: "split", utilities: "utilities.css" } }) });
const css = [t.recipesCss, t.variablesCss, t.utilitiesCss ?? "", ...Object.values(t.files ?? {})].join("\n");
const rules = {};
const ctx = [];
const re = /(@[^{]+)\{|([^{}@]+)\{([^{}]*)\}|\}/g;
let m;
while ((m = re.exec(css))) {
  if (m[1]) ctx.push(m[1].trim());
  else if (m[2]) {
    const sel = m[2].trim();
    for (const c of sel.matchAll(/\.df-utilities-([\w-]+)/g)) (rules[c[1]] ??= []).push({ sel: sel.split(`df-utilities-${c[1]}`).join("&"), at: ctx.join(" | "), body: m[3].trim().replace(/\s+/g, " ") });
  } else ctx.pop();
}
const PREFIX = /^(?:(?:md|lg)-)?(?:(?:cq-card-(?:sm|md)|hover|focus-visible|disabled|group-hover|peer-focus|dark|tone-danger|print|rtl|motion-reduce|motion-safe)-)?/;
const prefixes = {};
const bodies = {};
for (const name of classes) if (PREFIX.exec(name)[0] === "") bodies[name] = rules[name][0].body;
for (const name of classes) {
  const p = PREFIX.exec(name)[0];
  const base = name.slice(p.length);
  // a rule written twice (a mode's two blocks) is one rule
  const shape = [...new Set(rules[name].map((r) => JSON.stringify([r.sel, r.at])))].map((x) => JSON.parse(x));
  if (rules[name].some((r) => r.body !== bodies[base])) throw new Error(`${name} does not have the body of ${base}`);
  if (prefixes[p] !== undefined && JSON.stringify(prefixes[p]) !== JSON.stringify(shape)) throw new Error(`${name} does not have the shape of its prefix`);
  prefixes[p] = shape;
}
writeFileSync(join(__dirname, "..", "fixtures", "0.1", "utilities-golden-rules-0.1.json"), `${JSON.stringify({ prefixes, bodies })}\n`);
console.log(classes.length, Object.keys(prefixes).length, Object.keys(bodies).length);
