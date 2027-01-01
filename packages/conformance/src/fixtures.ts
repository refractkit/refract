// The conformance fixtures: the worked example and six small themes (two modes, every kind, external values, brands, an island, responsive values). A third-party adapter runs the same set; `expected(fixture)` (index.ts) gives what each is checked against.
import { goldenTheme } from "./fixtures-data.js";

export interface Fixture {
  name: string;
  /** A raw theme (the grammar the build takes). */
  theme: Record<string, unknown>;
  /** The config's `themes`, when the fixture needs entries beside the theme (islands that are files of their own). */
  themes?: readonly Record<string, unknown>[];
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

/** Every kind the first-party adapters print: fractional numbers, ratio (text and number), strokeStyle, a gradient, a transition, an animation, keyframes, an on/off mode. Responsive values are `responsiveTheme`'s. */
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

/**
 * Responsive values (a token's `at` and `when` hold breakpoints only; a container query lives on a part): two widths on one token (`sm` then `md`, the narrower range wins inside both), a `max` and a
 * range (`when`), an `only`, a token with a mode table beside a width, a mode entry with its own width (mode x `at`), a colour and a rem length that change at a width, a width entry that reads a responsive
 * token (`follow`: its value at md is gap's at md) and a plain reference to one (`echo`: no `at` of its own, so its widths are gap's, `via`), and one that reads a token with a mode value at a width (`mf` reads `mg`: compact at md is 8, comfortable 24).
 */
export const responsiveTheme: Fixture = {
  name: "responsive",
  theme: {
    format: 2,
    modes: { theme: ["light", "dark"], density: ["cozy", "compact"] },
    breakpoints: { sm: 640, md: 768, lg: 1024 },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } }, at: { md: "#222222" } }, plain: "#336699" },
    layout: {
      spacing: {
        base: 16,
        gap: { base: 16, at: { sm: 20, md: 24 } },
        range: { base: 1, when: [{ if: { at: { max: "sm" } }, value: 2 }, { if: { at: { min: "sm", max: "lg" } }, value: 3 }] },
        only: { base: 4, when: [{ if: { at: { only: "md" } }, value: 5 }] },
        dense: { base: 16, at: { md: 20 }, modes: { density: { compact: { base: 8, at: { md: 10, lg: 12 } } } } },
        follow: { base: 4, at: { md: { ref: "layout.spacing.gap" } } },
        echo: { ref: "layout.spacing.gap" },
        mg: { base: 16, at: { md: 24 }, modes: { density: { compact: 8 } } },
        mf: { base: 1, at: { md: { ref: "layout.spacing.mg" } } },
      },
    },
    typography: { fontSize: { base: 16, body: { base: 16, at: { md: 18, lg: 20 } } } },
  },
};

/** Brand mode: two brands beside the theme, one changing a seed (and what reads it), one changing a plain value, one with a table on the theme mode; the generated `brand` mode is one more mode of the model. */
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

/** Brand mode and an island together: `sun` is a value of the brand mode, `isle` a brand call pinned to the brand's default. Not in the default set: it is the pin's own fixture. */
export const brandIslandTheme: Fixture = {
  name: "brand-and-island",
  theme: {
    format: 2,
    modes: { theme: ["light", "dark"] },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, plain: "#336699" },
    brands: { sun: { colors: { ink: { base: "#ffaa00", modes: { theme: { dark: "#aa5500" } } } } }, isle: { route: "island", colors: { plain: "#0044aa", ink: "#0369a1" } } },
  },
};

/**
 * An island beside the theme: `isle` changes a seed with a table on the theme mode, so what reads it (a derived colour, an alias, a shadow's colour) is re-declared in the island's file, and a second
 * island `isle2` extends the first (depth 2). A mode set inside the island must give the island's values, never the parent's (the copies of the mode blocks).
 */
export const islandTheme: Fixture = (() => {
  const parent = {
    format: 2,
    modes: { theme: ["light", "dark"], density: ["cozy", "compact"] },
    colors: {
      ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
      accent: { base: "#3366cc", modes: { theme: { dark: "#6699ee" } } },
      soft: { ref: "colors.accent", modifiers: [{ alpha: 0.5 }] },
      alias: { ref: "colors.soft" },
      plain: "#445566",
    },
    layout: { spacing: { base: 16, tight: { base: 16, modes: { density: { compact: 8 } } } } },
    effects: { shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.accent" } } } },
  };
  const isle = { format: 2, extends: parent, colors: { accent: { base: "#cc3366", modes: { theme: { dark: "#ee6699" } } } } };
  const isle2 = { format: 2, extends: isle, colors: { plain: "#665544" } };
  return { name: "islands", theme: parent, themes: [{ name: "main", theme: parent }, { name: "isle", theme: isle, route: "island" }, { name: "isle2", theme: isle2, route: "island" }] };
})();

/**
 * An island inside a brand-mode subtree: `sun` changes `plain`, the island `isle` changes `ink` only. A page brand set outside the island (`sun`) must not reach the island's `plain`: the island holds its own value.
 */
export const islandBrandTheme: Fixture = {
  name: "island-in-brand",
  theme: {
    format: 2,
    modes: { theme: ["light", "dark"] },
    colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } }, soft: { ref: "colors.ink", modifiers: [{ alpha: 0.5 }] }, plain: "#336699" },
    brands: { sun: { colors: { plain: "#ffaa00" } }, isle: { route: "island", colors: { ink: { base: "#0369a1", modes: { theme: { dark: "#66aadd" } } } } } },
  },
};

/**
 * Sizes that grow with the width: a scale in a rem slot and one in px, a large end with its own ratio, a step that shrinks, one that follows a container, a size between two steps and an alias of it, a mode that changes the large end
 * and one that stops the growth, and a value for a width. An adapter whose output knows the width prints the line between the two ends; any other prints the small end.
 */
export const fluidTheme: Fixture = {
  name: "fluid",
  theme: {
    format: 2,
    modes: { density: ["cozy", "compact"], theme: ["light", "dark"] },
    breakpoints: { sm: 320, md: 768, xl: 1120 },
    typography: { fontSize: { base: 16, scale: "major-third", fluid: { base: 20, ratio: 1.333 }, modes: { density: { compact: { base: 14, fluid: null } } } } },
    layout: {
      spacing: { base: 4, scale: { sm: 2, xl: 12 }, fluid: { from: 400, to: "xl", base: 6 }, modes: { density: { compact: { fluid: { base: 5 } } } }, gap: { ref: "layout.spacing.sm", fluid: { value: { ref: "layout.spacing.xl" } } }, same: { ref: "layout.spacing.gap" }, wide: { base: { ref: "layout.spacing.sm" }, at: { md: 40 } } },
      gutters: { base: 20, scale: { sm: 1 }, fluid: { base: 10, follow: "container", from: 300, to: 600 } },
    },
  },
};

/** Two paths that print one name in every adapter (the kebab forms are equal): core refuses the build with `name.clash` (C26), so the instance prints nothing. */
export const clashTheme: Fixture = { name: "name-clash", theme: { format: 2, colors: { fooBar: "#336699", "foo-bar": "#112233" } } };

export async function workedExample(): Promise<Fixture> {
  return { name: "worked-example", theme: goldenTheme };
}

/** The default set: the worked example, then the small themes (modes, every kind, external values, brands, islands, responsive values, sizes that grow with the width). */
export async function fixtures(): Promise<Fixture[]> {
  return [await workedExample(), modesTheme, kindsTheme, externalTheme, brandsTheme, islandTheme, responsiveTheme, fluidTheme];
}
