// Step 222b: the class names 0.1 prints for a theme that asks for every utility (every category, states of every kind, breakpoints, containers, stack), from the 0.1 library's real build.
// Usage: node test/golden/generate-utilities.cjs <path to the 0.1 library's packages folder>. Writes test/fixtures/0.1/utilities-0.1.json: the theme, and each class with its category.
const { readFileSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const lib = process.argv[2];
if (lib === undefined) throw new Error("usage: node generate-utilities.cjs <library/packages>");
const { createTheme } = require(join(lib, "refract/dist/index.cjs.js"));
const { createCssAdapter } = require(join(lib, "refract-css/dist/index.cjs.js"));
const out = join(__dirname, "..", "fixtures", "0.1", "utilities-0.1.json");
const theme = {
  breakpoints: { md: 768, lg: 1024 },
  containers: { card: { sizes: { sm: 320, md: 480 } } },
  modes: { theme: ["light", "dark"], tone: ["neutral", "danger"] },
  colors: { brand: "#4c6ef5", ink: { base: "#111111", modes: [{ mode: "tone.danger", base: "#aa0000" }] }, surface: "#ffffff", chart: "#00aa88" },
  layout: { spacing: { base: "8px", variants: { sm: "4px", lg: "16px" } }, sizes: { base: "100px", variants: { sm: "50px", lg: "200px" } }, aspectRatio: { base: "1 / 1", variants: { wide: "16 / 9" } } },
  typography: { fontFamily: "Inter, sans-serif", fontSize: { base: "16px", variants: { sm: "14px", lg: "18px" } }, fontWeight: { base: 400, variants: { bold: 700 } }, lineHeight: { base: 1.5, variants: { tight: 1.2 } }, letterSpacing: { base: "0", variants: { wide: "0.05em" } } },
  borders: { radius: { base: "4px", variants: { lg: "8px" } }, width: { base: "1px", variants: { thick: "3px" } } },
  effects: { shadow: { base: { offsetX: 0, offsetY: 1, blur: 2, color: "colors.ink" }, variants: { lg: { offsetX: 0, offsetY: 4, blur: 8, color: "colors.ink" } } }, opacity: { base: 1, variants: { dim: 0.5 } }, zIndex: { base: 1, variants: { top: 10 } }, blur: { base: "4px", variants: { lg: "12px" } } },
  animation: { duration: { base: "150ms", variants: { slow: "400ms" } }, easing: { base: "ease", variants: { out: "ease-out" } }, delay: { base: "0ms", variants: { long: "300ms" } } },
};
const states = ["hover", "focus-visible", "disabled", "group-hover", "peer-focus", "dark", "tone.danger", "print", "rtl", "motion-reduce", "motion-safe"];
const opts = { states, breakpoints: true, containers: true, stack: true };
const utilities = Object.fromEntries(["spacing", "colors", "typography", "borders", "effects", "motion", "sizing", "aspect", "layout", "interaction"].map((c) => [c, { ...opts, stack: c === "layout", ...(["spacing", "typography", "motion", "sizing"].includes(c) && { keywords: true }) }]));
let t;
try {
  t = createTheme({ ...theme, utilities }, { adapter: createCssAdapter({ prefix: "df", emit: { type: "split", utilities: "utilities.css" } }) });
} catch (e) {
  console.error(String(e.message).slice(0, 600), e.failures ? JSON.stringify(e.failures).slice(0, 600) : "");
  process.exit(1);
}
const css = [t.recipesCss, t.variablesCss, t.utilitiesCss ?? "", ...Object.values(t.files ?? {})].join("\n");
const classes = [...new Set([...css.matchAll(/\.(df-utilities-[\w-]+)/g)].map((m) => m[1]))].sort();
writeFileSync(out, JSON.stringify({ theme: { ...theme, utilities }, classes: classes.map((c) => c.slice("df-utilities-".length)) }) + "\n");
console.log(classes.length);
