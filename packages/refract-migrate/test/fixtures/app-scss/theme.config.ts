import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createScssAdapter } from "@theme-registry/refract-scss";
import { raw } from "./theme.raw";

export default defineConfig({
  raw,
  targets: [
    { name: "css", adapter: createCssAdapter(), outDir: "generated/css" },
    { name: "scss", adapter: createScssAdapter(), outDir: "generated/scss", emit: "split" },
  ],
});
