// What the released 0.1 prints for themes the other utility fixtures lack: tokens named like keywords, the `light` state, camelCase breakpoints and containers, recipe classes, and a parent with a child.
// Usage: node test/golden/generate-utilities-cases.cjs <a node_modules folder that holds @theme-registry/refract and refract-css 0.1.66>. Writes test/fixtures/0.1/utilities-cases-0.1.json.
const { writeFileSync } = require("node:fs");
const { join, resolve } = require("node:path");
const modules = process.argv[2];
if (modules === undefined) throw new Error("usage: node generate-utilities-cases.cjs <node_modules>");
const at = resolve(modules, "@theme-registry");
const { createTheme, extendTheme } = require(join(at, "refract"));
const { createCssAdapter } = require(join(at, "refract-css"));

const themes = {
  // a token named like a keyword keeps its own value; a keyword prints where no token of the word is taken
  words: {
    colors: { ink: "#111111" },
    layout: {
      spacing: { base: "8px", variants: { sm: "4px", auto: "12px" } },
      sizes: { base: "100px", variants: { full: "1200px", screen: "900px", min: "3px", sm: "50px" } },
      aspectRatio: { base: "1 / 1", variants: { video: "4 / 3", square: "2 / 1" } },
    },
    borders: { radius: { base: "4px", variants: { full: "12px", none: "2px" } } },
    utilities: {
      spacing: { families: ["margin", "padding", "top"], keywords: true },
      sizing: { families: { w: true, h: true, "max-w": { exclude: ["full"] } }, keywords: true },
      borders: { families: ["rounded"] },
      aspect: true,
    },
  },
  // no keywords: the token's class is the only one
  noWords: {
    layout: { sizes: { base: "100px", variants: { full: "1200px", sm: "50px" } } },
    utilities: { sizing: { families: ["w"] } },
  },
  modes: {
    modes: { theme: ["light", "dark"] },
    colors: { ink: { base: "#111111", modes: [{ mode: "dark", base: "#eeeeee" }] } },
    utilities: { colors: { families: ["text"], states: ["light", "dark", "hover", "disabled"] } },
  },
  camel: {
    breakpoints: { tabletUp: 600 },
    containers: { sideBar: { sizes: { wideOpen: 400 } } },
    colors: { brandPrimary: "#4c6ef5" },
    layout: { spacing: { base: "8px", variants: { sm: "4px" } } },
    utilities: { spacing: { families: ["padding"], breakpoints: true, containers: true, states: ["hover", "focus-visible"], stack: true }, colors: { families: ["text"], breakpoints: true } },
  },
  recipes: {
    breakpoints: { tabletUp: 600 },
    colors: { ink: "#111111", brand: "#4c6ef5", recipes: { solid: { brand: { backgroundColor: "brand", color: "ink" }, inkOnBrand: { backgroundColor: "ink" } } } },
    typography: { fontSize: { base: "16px", variants: { sm: "14px", lg: "20px" } }, recipes: { text: { label: { fontSize: "sm", variants: { big: { fontSize: "lg" } } } } } },
    layout: { spacing: { base: "8px", variants: { sm: "4px" } }, recipes: { stacks: { stack: { gap: "sm" }, "stack-row": { gap: "base" } }, paddings: { card: { paddingY: "base", paddingX: "sm" } } } },
  },
};
const parent = {
  colors: { ink: "#111111", muted: "#888888" },
  layout: { spacing: { base: "8px", variants: { sm: "4px" } } },
  typography: { fontSize: { base: "16px", variants: { sm: "14px" } } },
  utilities: { colors: { families: ["text"] }, typography: { families: ["font-size"] }, spacing: { families: ["padding"] } },
};
const patch = { typography: { fontSize: { variants: { muted: "13px", accent: "22px" } } }, colors: { accent: "#e8590c" } };

function printed(theme) {
  let t;
  try { t = createTheme(theme, { adapter: createCssAdapter({ prefix: "df", emit: { type: "split", utilities: "utilities.css" } }) }); } catch (e) { throw new Error(String(e.message).slice(0, 700)); }
  const css = [t.variablesCss, t.recipesCss, t.utilitiesCss ?? "", ...Object.values(t.files ?? {})].filter((x) => typeof x === "string").join("\n");
  const classes = {};
  const vars = {};
  const stack = [];
  const re = /(@[^{};]+)\{|([^{}@;\s][^{}]*)\{([^{}]*)\}|\}/g;
  let m;
  while ((m = re.exec(css))) {
    if (m[1]) stack.push(m[1].trim().replace(/\s+/g, " "));
    else if (m[2]) {
      const sel = m[2].trim().replace(/\s+/g, " ");
      const body = m[3].trim().replace(/\s+/g, " ");
      const around = stack.filter((a) => !a.startsWith("@layer")).join(" | ");
      if (around === "" && sel.startsWith(":root")) for (const d of body.split(";")) { const i = d.indexOf(":"); if (d.trim().startsWith("--")) vars[d.slice(0, i).trim()] = d.slice(i + 1).trim(); }
      for (const name of new Set([...sel.matchAll(/\.df-([\w-]+)/g)].map((c) => c[1]))) {
        if (name === "group" || name === "layout-container") continue;
        const list = (classes[name] ??= []);
        const rule = { sel: sel.split(`.df-${name}`).join(".&"), at: around, body };
        if (!list.some((x) => JSON.stringify(x) === JSON.stringify(rule))) list.push(rule);
      }
    } else stack.pop();
  }
  return { vars, classes };
}
const cases = Object.fromEntries(Object.entries(themes).map(([name, theme]) => [name, { theme, ...printed(theme) }]));
const child = { parent, patch, ...printed(extendTheme(parent, patch)) };
writeFileSync(join(__dirname, "..", "fixtures", "0.1", "utilities-cases-0.1.json"), `${JSON.stringify({ cases, child })}\n`);
for (const [n, c] of Object.entries({ ...cases, child })) console.log(n, Object.keys(c.classes).length);
