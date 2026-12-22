// A 0.1 child config: one attribute-selector scope on a package parent, raw changes one colour.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/base",
  scope: '[data-df-brand="blue"]',
  raw: { colors: { ink: "#2255aa" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
