// The conformance fixtures: the worked example and two small themes (two modes; an external value). A third-party adapter runs the same three.
import { pathToFileURL } from "node:url";
import { golden } from "@theme-registry/theme-fixtures";

export interface Fixture {
  name: string;
  /** A raw theme (the grammar the build takes). */
  theme: Record<string, unknown>;
}

/** Two modes: a token varying with one of them, with both, with neither; an alias; a derivation; a shadow over a moded colour; a moded length, time and number. */
export const modesTheme: Fixture = {
  name: "two-modes",
  theme: {
    format: 2,
    modes: { theme: ["light", "dark"], density: ["cozy", "compact"] },
    colors: {
      ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
      plain: "#336699",
      alias: { ref: "colors.ink" },
      soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] },
      camelCase: "#abcdef",
      both: { base: "#102030", modes: { theme: { dark: "#203040" }, density: { compact: { base: "#304050", modes: { theme: { dark: "#405060" } } } } } },
    },
    layout: { spacing: { base: 16, tight: { base: 16, modes: { density: { compact: 8 } } } } },
    typography: { fontWeight: { base: 400, strong: 700 }, lineHeight: { base: 1.5 }, fontFamily: { base: "Inter, system-ui, sans-serif" } },
    effects: { opacity: { base: 1, dim: 0.4 }, shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.ink" } }, plain: [{ offsetX: 1, offsetY: 1, blur: 0, spread: 1, color: { ref: "colors.plain" } }, { offsetX: 0, offsetY: 4, blur: 8, spread: -2, color: { ref: "colors.soft" } }] } },
    animation: { duration: { base: 200, slow: { base: 400, modes: { density: { compact: 250 } } } }, easing: { base: "cubic-bezier(0.2, 0, 0, 1)" } },
  },
};

/** An external value, a `var`, a `css` literal (values no token adapter can know), beside known ones. */
export const externalTheme: Fixture = {
  name: "external",
  theme: {
    format: 2,
    external: { prefix: "host" },
    modes: { theme: ["light", "dark"] },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, ext: { external: "colors.brand" }, v: { var: "--mat-sys-bg" }, plain: "#336699" },
    layout: { sizes: { fit: "min(100%, 72rem)", boxy: 40 } },
  },
};

/** Every kind the first-party adapters print: fractional numbers, ratio (text and number), strokeStyle, a gradient, a transition, an animation, keyframes, an on/off mode. `when` (responsive values) is not here: M1.T6.S7. */
export const kindsTheme: Fixture = {
  name: "every-kind",
  theme: {
    format: 2,
    modes: { contrast: [true], theme: ["light", "dark"] },
    colors: { a: "#336699", b: { base: "#112233", modes: { contrast: { true: "#000000" } } } },
    layout: { aspectRatio: { base: "16 / 9", wide: 1.5 } },
    borders: { style: { base: "dashed" } },
    typography: { fontWeight: { base: 400 }, lineHeight: { base: 1.35, tight: 1.0625 }, fontFamily: { base: "'Open Sans', Inter, sans-serif" } },
    effects: {
      opacity: { base: 0.333, half: 0.5 },
      gradient: { fade: { angle: 180, stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" }, position: 1 }] }, rad: { type: "radial", position: [50, 50], stops: [{ color: { ref: "colors.a" } }, { color: { ref: "colors.b" }, position: 1 }] } },
    },
    animation: {
      duration: { base: 200 },
      easing: { base: "ease-in-out", sharp: "cubic-bezier(0.4, 0, 0.6, 1)" },
      transitions: { fade: { property: ["color", "boxShadow"], duration: { ref: "animation.duration" } } },
      animations: { spin: { keyframes: "fade-in", duration: 200 } },
      keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } },
    },
  },
};

/** Brand mode (ADR 0003 decision 7): two brands beside the theme, one changing a seed (and what reads it), one changing a plain value, one with a table on the theme mode; the generated `brand` mode is one more mode of the model. */
export const brandsTheme: Fixture = {
  name: "brands",
  theme: {
    format: 2,
    modes: { theme: ["light", "dark"] },
    colors: {
      ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
      soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] },
      alias: { ref: "colors.soft" },
      plain: "#336699",
      fixed: "#abcdef",
    },
    layout: { spacing: { base: 16 } },
    brands: {
      sun: { colors: { ink: { base: "#ffaa00", modes: { theme: { dark: "#aa5500" } } } } },
      sea: { colors: { plain: "#0044aa" }, layout: { spacing: { base: 12 } } },
    },
  },
};

/** Brand mode and an island together (Q801): `sun` is a value of the brand mode, `isle` a brand call pinned to the brand's default. Not in the default set: it is the pin's own fixture. */
export const brandIslandTheme: Fixture = {
  name: "brand-and-island",
  theme: {
    format: 2,
    modes: { theme: ["light", "dark"] },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, plain: "#336699" },
    brands: { sun: { colors: { ink: { base: "#ffaa00", modes: { theme: { dark: "#aa5500" } } } } }, isle: { route: "island", colors: { plain: "#0044aa", ink: "#0369a1" } } },
  },
};

/** Two paths that print one name in every adapter (the kebab forms are equal): core refuses the build with `name.clash` (C26), so the instance prints nothing. */
export const clashTheme: Fixture = { name: "name-clash", theme: { format: 2, colors: { fooBar: "#336699", "foo-bar": "#112233" } } };

export async function workedExample(): Promise<Fixture> {
  return { name: "worked-example", theme: (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as Record<string, unknown> };
}

/** The default set: the worked example, then the small themes (modes, every kind, external values, brands). */
export async function fixtures(): Promise<Fixture[]> {
  return [await workedExample(), modesTheme, kindsTheme, externalTheme, brandsTheme];
}
