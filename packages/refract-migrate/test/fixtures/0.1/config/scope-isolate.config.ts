// A 0.1 child config: an isolated scope on the same prefix as the host.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  parent: "@acme/base",
  scope: { selector: ".mfe-a", isolate: true },
  raw: { colors: { ink: "#2255aa" } },
  targets: [{ adapter: createCssAdapter({ prefix: "df", layer: true, colorFormat: "oklch" }), outDir: "dist" }],
});
