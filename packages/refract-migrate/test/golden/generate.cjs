// How test/fixtures/0.1/golden-0.1.json was produced. Run it by hand when a golden theme changes (the test never runs it, and never reads the 0.1 library):
//
//   node packages/refract-migrate/test/golden/generate.cjs <path to the 0.1 library>/packages
//
// For each golden theme (test/fixtures/0.1/golden-*.cjs) it builds the theme with 0.1's real `createTheme` and its real CSS adapter (`prefix: "df"`), then reads 0.1's own printed variables: the `:root`
// block is the default; each `[data-theme="<mode>"]` block gives the cells that mode sets (a variable it does not print keeps the default). Colours are stored as `[r, g, b, alpha]`, lengths and times as
// the printed text. The 0.1 CSS variable of a token comes from the adapter's own `varName`.
const { writeFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");

const lib = process.argv[2];
if (!lib) throw new Error("usage: node generate.cjs <0.1 library>/packages");
const { createTheme } = require(join(lib, "refract/dist/index.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const fixtures = join(__dirname, "..", "fixtures", "0.1");

const blocks = (text) => {
  const out = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(text))) {
    const decls = {};
    for (const d of m[2].split(";")) {
      const i = d.indexOf(":");
      if (i > 0) decls[d.slice(0, i).trim()] = d.slice(i + 1).trim();
    }
    out.push({ selector: m[1].trim().replace(/\s+/g, " "), decls });
  }
  return out;
};
const colourOf = (s) => {
  const m = /^rgba?\(([^)]*)\)$/.exec(s);
  if (!m) return undefined;
  const p = m[1].split(",").map((x) => Number(x.trim()));
  return [p[0], p[1], p[2], p[3] === undefined ? 1 : p[3]];
};

const golden = {};
for (const file of readdirSync(fixtures).filter((f) => /^golden-.*\.cjs$/.test(f)).sort()) {
  const name = file.replace(/\.cjs$/, "");
  const theme = createTheme(require(join(fixtures, file)), { adapter: createCssAdapter({ prefix: "df" }) });
  const all = blocks(theme.variablesCss);
  // the adapter prints several blocks for one selector (colours, then the other domains): they are one
  const root = Object.assign({}, ...all.filter((b) => b.selector === ":root").map((b) => b.decls));
  const modeBlocks = [];
  for (const b of all.filter((x) => /^:root\[data-theme="[\w-]+"\]/.test(x.selector))) {
    const found = modeBlocks.find((x) => x.selector === b.selector);
    if (found) Object.assign(found.decls, b.decls);
    else modeBlocks.push({ selector: b.selector, decls: { ...b.decls } });
  }
  const tokens = {};
  for (const path of Object.keys(theme.tokens)) {
    const v = root[theme.varName(path)];
    if (v === undefined) continue;
    const colour = colourOf(v);
    const entry = colour ? { colour } : { text: v };
    const modes = {};
    for (const b of modeBlocks) {
      const mv = b.decls[theme.varName(path)];
      if (mv !== undefined) modes["theme=" + /data-theme="([\w-]+)"/.exec(b.selector)[1]] = colourOf(mv) ?? mv;
    }
    if (Object.keys(modes).length > 0) entry.modes = modes;
    tokens[path] = entry;
  }
  golden[name] = tokens;
}
writeFileSync(join(fixtures, "golden-0.1.json"), JSON.stringify(golden, null, 1) + "\n");
console.log("wrote golden-0.1.json:", Object.entries(golden).map(([k, v]) => `${k} ${Object.keys(v).length} tokens`).join(", "));
