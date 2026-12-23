import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createJsonAdapter } from "@theme-registry/refract-json";
import { createScssAdapter } from "@theme-registry/refract-scss";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";
import { raw } from "./theme-ok.raw";

export default defineConfig({
  raw,
  targets: [
    { name: "css", adapter: createCssAdapter({ prefix: "dt" }), outDir: "generated/css", emit: "split" },
    { name: "css-sub", adapter: createCssAdapter({ prefix: "dt" }), outDir: "generated/sub", emit: "subsystem" },
    { name: "scss", adapter: createScssAdapter({ prefix: "dt" }), outDir: "generated/scss", emit: "split" },
    { name: "sc", adapter: createStyledComponentsAdapter({ prefix: "dt", helpers: ["color-math"] }), outDir: "generated/sc", emit: "split" },
    { name: "json", adapter: createJsonAdapter(), outDir: "generated/json" },
  ],
});
