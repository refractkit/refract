import { createTheme, extendTheme } from "@theme-registry/refract";
import { createCssAdapter } from "@theme-registry/refract-css";
import { toDTCG } from "@theme-registry/refract/dtcg"; // eslint-disable-line no-restricted-imports
import { raw } from "../theme.raw";
export const theme = createTheme(raw, { adapter: createCssAdapter({ prefix: "dt" }) });
export const css = theme.css;
export const vars = theme.variablesCss;
export const rules = theme.recipesCss;
export const brand = theme.resolveToken("colors.brand.dark");
export const tok = theme.tokens["colors.brand"];
export const model = theme.model;
export const one = theme.renderRecipe("colors", "solid", "brand");
export const night = theme.override({ colors: { brand: { base: "#1c2333" } } });
export const scoped = theme.override({ colors: { ink: "#333" } }, { scope: ".tenant" });
export const doc = toDTCG(theme);
export const child = createTheme(extendTheme(raw, { colors: { ink: "#000" } }), { adapter: createCssAdapter() });
