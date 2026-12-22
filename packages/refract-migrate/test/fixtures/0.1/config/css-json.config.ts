// A 0.1 build config: a css target and a json target, a package parent, a prefix, a banner, minify and a split emit.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createJsonAdapter } from "@theme-registry/refract-json";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  parent: "@acme/base",
  targets: [
    { name: "css", adapter: createCssAdapter({ prefix: "acme", minify: true }), outDir: "dist/css", banner: "Acme theme", emit: "split" },
    { adapter: createJsonAdapter(), outDir: "dist/json" },
  ],
});
