import { defineConfig } from "@theme-registry/refract/build";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";
import { raw } from "./theme.raw";

export default defineConfig({
  raw,
  targets: [
    { name: "sc", adapter: createStyledComponentsAdapter({ helpers: ["color-math"] }), outDir: "generated/sc", emit: "split" },
    { name: "sc-js", adapter: createStyledComponentsAdapter({ helpers: ["color-math"], language: "js" }), outDir: "generated/sc-js", emit: "split" },
  ],
});
