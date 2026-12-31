// A 0.1 build config with an scss target, which 0.2 builds, and the two it does not yet: styled-components and a css target with inline values.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createScssAdapter } from "@theme-registry/refract-scss";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  targets: [
    { name: "scss", adapter: createScssAdapter({ prefix: "acme" }), outDir: "dist/scss" },
    { name: "sc", adapter: createStyledComponentsAdapter({ prefix: "acme" }), outDir: "dist/sc" },
    { name: "email", adapter: createCssAdapter({ prefix: "acme", inline: true }), outDir: "dist/email" },
  ],
});
