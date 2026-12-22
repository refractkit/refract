// 0.1's documented shape (library/docs/authoring.md "Build to disk"): the raw theme in a sibling file, imported without its extension.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { raw } from "./theme.raw";

export default defineConfig({
  raw,
  targets: [{ name: "css", adapter: createCssAdapter({ prefix: "acme" }), outDir: "dist" }],
});
