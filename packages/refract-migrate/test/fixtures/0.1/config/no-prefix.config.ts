// Step 218: no target sets a prefix, so 0.1 printed its default `dt`; the migrated config keeps it.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: { colors: { brand: "#6d28d9" } },
  targets: [{ adapter: createCssAdapter(), outDir: "dist" }],
});
