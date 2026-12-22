// A scoped child of a 0.1 package: main is a JS module exporting raw.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/old",
  scope: ".brand-x",
  raw: { colors: { ink: "#00aa00" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
