// Step 222b (M4): the CSS rules 0.1 prints for each utility class of a small theme that has what the big golden has not: a token two scales share (text-muted, border-muted), a camelCase token (brandPrimary), a per-family
// breakpoint flag, an include on one family while another category feeds the same 0.2 family (spacing's top and aspect are both layout), a container class, and the same theme again with `naming: shortNames()`.
// Usage: node test/golden/generate-utilities-rules.cjs <path to the 0.1 library's packages folder>. Writes test/fixtures/0.1/utilities-rules-0.1.json.
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const lib = process.argv[2];
if (lib === undefined) throw new Error("usage: node generate-utilities-rules.cjs <library/packages>");
const { createTheme } = require(join(lib, "refract/dist/index.cjs.js"));
const { shortNames } = require(join(lib, "refract/dist/naming.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const baseTheme = {
  breakpoints: { md: 768 },
  containers: { card: { sizes: { sm: 320 } } },
  modes: { theme: ["light", "dark"], tone: ["neutral", "danger"] },
  colors: { brandPrimary: "#4c6ef5", ink: "#111111", muted: "#888888" },
  layout: { spacing: { base: "8px", variants: { sm: "4px", lg: "16px" } }, sizes: { base: "100px", variants: { sm: "50px", wide: "800px" } }, aspectRatio: { base: "1 / 1", variants: { wide: "16 / 9" } } },
  typography: { fontFamily: "Inter, sans-serif", fontSize: { base: "16px", variants: { sm: "14px", muted: "13px" } }, fontWeight: { base: 400, variants: { bold: 700 } } },
  borders: { radius: { base: "4px" }, width: { base: "1px", variants: { muted: "2px" } } },
  effects: { opacity: { base: 1, variants: { dim: 0.5 } }, zIndex: { base: 1, variants: { top: 10 } } },
  utilities: {
    spacing: { families: { padding: { include: ["sm"], breakpoints: true }, "margin-x": true, top: { include: ["lg"], containers: true } }, states: ["hover", "focus-visible"], keywords: true },
    colors: { families: ["background", "text", "border"], states: ["hover", "dark", "tone.danger"] },
    typography: { families: ["font-size", "font-weight", "font-family"], exclude: ["bold"] },
    borders: { families: ["border-width"] },
    sizing: { families: ["w"], include: ["sm"], keywords: true },
    aspect: true,
    effects: { families: ["z", "opacity"], states: ["group-hover"], breakpoints: ["z"] },
    layout: { families: { display: { include: ["flex", "hidden"] } }, states: ["print", "motion-reduce"] },
  },
};
function classesOf(naming, theme = baseTheme) {
  const t = createTheme(theme, { adapter: createCssAdapter({ prefix: "df", ...(naming !== undefined && { naming }), emit: { type: "split", utilities: "utilities.css" } }) });
  const css = [t.recipesCss, t.variablesCss, t.utilitiesCss ?? "", ...Object.values(t.files ?? {})].join("\n");
  const classes = {};
  const ctx = [];
  const re = /(@[^{]+)\{|([^{}@]+)\{([^{}]*)\}|\}/g;
  let m;
  while ((m = re.exec(css))) {
    if (m[1]) ctx.push(m[1].trim());
    else if (m[2]) {
      const sel = m[2].trim();
      for (const c of sel.matchAll(/\.(df-(?:utilities-)?[\w-]+)/g)) if (c[1] !== "df-group" && c[1] !== "df-peer") (classes[c[1]] ??= []).push({ sel, at: ctx.join(" | "), body: m[3].trim() });
    } else ctx.pop();
  }
  return classes;
}
// 0.1 itself refuses two classes with one short name (text-muted for a colour and a size), so the shortNames run drops the shared tokens
const apart = structuredClone(baseTheme);
delete apart.typography.fontSize.variants.muted;
delete apart.borders.width.variants.muted;
const plain = classesOf();
const short = classesOf(shortNames(), apart);
const only = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith("df-utilities-")).map(([k, v]) => [k.slice("df-utilities-".length), v]));
writeFileSync(join(__dirname, "..", "fixtures", "0.1", "utilities-rules-0.1.json"), JSON.stringify({ theme: baseTheme, classes: only(plain), shortNames: Object.keys(short).filter((k) => /^df-(p|m|bg|text|border|font|z|opacity|w|aspect|top|md|hover|dark|cq)/.test(k)).slice(0, 40) }) + "\n");
console.log(Object.keys(only(plain)).length, Object.keys(short).length);
