// A target that writes outside the config's folder (a monorepo app).
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  targets: [{ adapter: createCssAdapter({ prefix: "acme" }), outDir: "../app/public/theme" }],
});
