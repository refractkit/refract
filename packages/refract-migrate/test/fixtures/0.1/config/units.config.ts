// Step 220b: 0.1's `units` build option, by role: the default, a subsystem, a property, and roles 0.2 has no slot unit for.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";

export default defineConfig({
  raw: {
    layout: { spacing: { base: 16, variants: { sm: 8 } }, gutters: { base: 16 }, sizes: { base: 320 } },
    typography: { fontSize: { base: 16 } },
    borders: { width: { base: 1 } },
  },
  units: { default: "rem", "layout.gutters": "px", "layout.sizes": "em", "effects.shadow": "rem" },
  targets: [{ adapter: createCssAdapter(), outDir: "dist" }],
});
