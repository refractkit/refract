// A 0.1 build config with an adapter of another package, and an object parent.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  parent: { colors: { base: "#000" } },
  targets: [
    { adapter: createCssAdapter() },
    { name: "own", adapter: { name: "acme-printer" }, outDir: "dist/own" },
  ],
});
