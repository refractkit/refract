// A 0.1 child config: a scope whose raw changes a component as well as a token.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/base",
  scope: ".promo",
  raw: { colors: { ink: "#2255aa" }, components: { recipes: { button: { root: { css: { display: "inline-flex" } } } } } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
