// A target that writes into the config's own folder.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  targets: [{ adapter: createCssAdapter({ prefix: "acme" }), outDir: "." }],
});
