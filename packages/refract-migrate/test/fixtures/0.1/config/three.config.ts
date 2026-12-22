// Two styled-components targets and an inline css target: all three are written commented out (core's table, not a build's messages, says so).
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  targets: [
    { adapter: createStyledComponentsAdapter({ prefix: "acme" }), outDir: "dist/sc-a" },
    { adapter: createStyledComponentsAdapter({ prefix: "acme", language: "js" }), outDir: "dist/sc-b" },
    { adapter: createCssAdapter({ prefix: "acme", inline: true }), outDir: "dist/email" },
  ],
});
