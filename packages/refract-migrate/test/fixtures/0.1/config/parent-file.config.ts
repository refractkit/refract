// A parent that is a 0.1 theme file, and a banner read from the package.json nearest the outDir.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  parent: "./parent.raw.ts",
  targets: [{ adapter: createCssAdapter({ prefix: "acme" }), outDir: "pkg/dist", banner: true, emit: { type: "components" } }],
});
