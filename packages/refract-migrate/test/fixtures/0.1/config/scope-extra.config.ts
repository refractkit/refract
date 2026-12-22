// A 0.1 child config: the raw adds a token the parent lacks.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/base",
  scope: ".extra",
  raw: { colors: { ink: "#2255aa", extra: "#00aa00" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
