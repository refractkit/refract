// a 0.1 child config with a scope, named as another config's parent.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/base",
  scope: ".brand-a",
  raw: { colors: { ink: "#aa0000" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df" }), outDir: "dist" }],
});
