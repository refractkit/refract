// A scoped child named like a brand of its parent.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/base",
  scope: ".ocean",
  raw: { colors: { ink: "#00aa00" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
