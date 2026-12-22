// A scoped child whose parent is a raw theme object: no themes entry can name it.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: { colors: { ink: "#111111" } },
  scope: ".brand-x",
  raw: { colors: { ink: "#2255aa" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
