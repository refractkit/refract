// A 0.1 build config whose targets disagree on the prefix, one with a banner read from package.json and an outDir above the config.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  targets: [
    { name: "a", adapter: createCssAdapter({ prefix: "one" }), outDir: "dist/a", banner: true },
    { name: "b", adapter: createCssAdapter({ prefix: "two" }), outDir: "dist/b" },
  ],
});
