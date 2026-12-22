// A scoped child whose parent is a 0.1 build config file (0.1 read a config as an empty raw theme).
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "./scope-a.config.ts",
  scope: "[data-b]",
  raw: { colors: { ink: "#00aa00" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
