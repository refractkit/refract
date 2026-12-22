// Two css targets with no name: 0.2 needs each instance to have its own.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  targets: [
    { adapter: createCssAdapter({ prefix: "acme" }), outDir: "dist/web" },
    { adapter: createCssAdapter({ prefix: "acme", minify: true }), outDir: "dist/min" },
  ],
});
