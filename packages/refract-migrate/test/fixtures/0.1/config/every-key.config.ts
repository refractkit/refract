// A 0.1 build config that sets every key of ThemeConfig, EmitTarget and the adapters' options.
import { defineConfig } from "@theme-registry/refract/build";
import { createCssAdapter } from "@theme-registry/refract-css";
import { createJsonAdapter } from "@theme-registry/refract-json";
import { createScssAdapter } from "@theme-registry/refract-scss";
import { createStyledComponentsAdapter } from "@theme-registry/refract-styled-components";

export default defineConfig({
  raw: { colors: { brand: "#4c6ef5" } },
  parent: "./base.json",
  scope: ".brand-x",
  media: { unit: "em", baseFontSize: 20 },
  units: { default: "rem", "typography.fontSize": "rem" },
  baseFontSize: 18,
  shadesFollowModes: true,
  types: "src/theme-paths.d.ts",
  targets: [
    {
      name: "css",
      adapter: createCssAdapter({ prefix: "acme", classPrefix: "ac", inline: false, colorFormat: "hex", naming: {}, layer: "acme", reducedMotion: true, forcedColors: true, shareVariantBase: true, minify: true, colorScheme: "light-dark", modePrefix: "ac" }),
      outDir: "dist/css",
      helpers: ["color-math"],
      emit: "components",
      guide: true,
      preview: true,
      banner: true,
      content: ["src/**/*.tsx"],
      keep: ["acme-*"],
      trimComponents: true,
    },
    { name: "scss", adapter: createScssAdapter({ prefix: "acme", inline: false, indent: 4, layer: true, forcedColors: true, shareVariantBase: true, colorScheme: "blocks", modePrefix: "ac", naming: {} }), outDir: "dist/scss" },
    { name: "sc", adapter: createStyledComponentsAdapter({ language: "js", scheme: "attribute", helpers: ["color-math"], prefix: "acme", classPrefix: "ac", naming: {}, modePrefix: "ac", forcedColors: true }), outDir: "dist/sc" },
    { name: "json", adapter: createJsonAdapter({ refs: "path", indent: 4 }), outDir: "dist/json" },
  ],
});
