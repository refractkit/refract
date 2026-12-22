// A 0.1 build config for the colour-scheme options: the targets come from SCHEMES (a JSON list of { use: "css" | "styled-components", options }, the test sets it), THIRD adds a third theme value to the theme, and CONTAINERS adds the containers of media.json.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";

const targets = JSON.parse(process.env["SCHEMES"] ?? "[]") as { use: "css" | "styled-components"; options?: Record<string, unknown> }[];
const third = process.env["THIRD"] === "1";
const NO_THEME_MODE = process.env["NO_THEME_MODE"] === "1";
const containers = process.env["CONTAINERS"] === "1";

export default defineConfig({
  raw: {
    ...(containers && { containers: { card: { sizes: { sm: 280, md: 440 } }, mainNav: { type: "size", sizes: { sm: 100, md: 200 } } } }),
    colors: NO_THEME_MODE
      ? { surface: "#ffffff", ink: "#0e1117" }
      : { surface: { base: "#ffffff", modes: [{ mode: "dark", base: "#111827" }, ...(third ? [{ mode: "dim", base: "#1f2937" }] : [])] }, ink: "#0e1117" },
  },
  targets: targets.map((t, k) => ({ name: `t${k}`, adapter: t.use === "css" ? createCssAdapter({ prefix: "df", ...t.options }) : createStyledComponentsAdapter({ prefix: "df", ...t.options }), outDir: `dist/t${k}` })),
});
