// Themes that hold every form of value `retheme` writes, for retheme-child.test.ts: a colour made another way in a mode (another function, another opacity, a reference, a plain value), a ladder's and a scale's own settings in a mode, colours worked out inside a shadow or a gradient,
// and the texts with a variable inside (`calc()`, a join, `color-mix()`, `light-dark()`, the fallback of a `var()`). `brands`: what two brands change, for the calls with `brand` and the page's calls.
import type { R } from "./brand-oracle.ts";

const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length && { modifiers }) });
const alpha = (path: string, a: number): R => ref(path, { alpha: a });
const MODES = { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } }, palette: ["standard", "pastel"] };
const DF = { density: { values: ["roomy", "compact"], flip: false } };
const D = { theme: ["light", "dark"], density: ["roomy", "compact"] };
const BP = { sm: 500, md: 768, lg: 1024 };
const ink = { ink: "#1a1a2e", paper: "#ffffff", hot: "oklch(60% 0.2 30)" };
const dark = (v: unknown): R => ({ theme: { dark: v } });
/** What compact changes, what dark changes, and what holds where both do. */
const both = (compact: R, d: unknown, all: unknown): R => ({ density: { compact: { ...compact, modes: dark(all) } }, theme: { dark: d } });
/** By name: a theme without `format`. */
export const FIXTURES: Record<string, R> = {
  "a colour with another function or opacity in a mode": { modes: MODES, colors: { ...ink, soft: { base: alpha("colors.ink", 0.1), modes: dark(alpha("colors.paper", 0.3)) }, veil: { base: alpha("colors.ink", 0.1), modes: dark(alpha("colors.ink", 0.4)) }, turn: { base: alpha("colors.hot", 0.5), modes: dark(ref("colors.hot", { shift: 10 }, { adjust: { c: 0.5 } })) }, reads: ref("colors.soft"), over: alpha("colors.soft", 0.5) } },
  "a function in one mode, a reference or a value in the other": { modes: MODES, colors: { ...ink, a: { base: ref("colors.hot"), modes: dark(alpha("colors.hot", 0.4)) }, b: { base: alpha("colors.hot", 0.4), modes: dark(ref("colors.paper")) }, c: { base: "#abcdef", modes: dark(alpha("colors.hot", 0.4)) }, d: { base: alpha("colors.hot", 0.4), modes: dark("#abcdef") }, e: { base: alpha("colors.hot", 0.4), modes: dark("transparent") }, f: ref("colors.a", { shift: 5 }), g: alpha("colors.c", 0.5) } },
  "a colour read in a mode, whose own value varies by another": { modes: MODES, colors: { ...ink, themed: ["#111111", "#eeeeee"], y: { base: alpha("colors.hot", 0.5), modes: { palette: { pastel: ref("colors.themed") } } }, z: ref("colors.y"), w: { base: ref("colors.themed"), modes: { palette: { pastel: alpha("colors.hot", 0.3) } } } } },
  "a contrast pick whose candidates change": { modes: MODES, colors: { ...ink, on: { base: ref("colors.hot", { contrast: [ref("colors.paper"), ref("colors.ink")] }), modes: dark(ref("colors.ink", { contrast: [ref("colors.hot"), ref("colors.paper")] })) }, plain: ref("colors.hot", { contrast: [ref("colors.paper"), ref("colors.ink")] }) } },
  "a ladder with pins in a mode": { modes: MODES, colors: { ...ink, brand: { base: "oklch(50% 0.15 250)", ladder: { at: { 100: { l: 95, c: 0.3 } } }, modes: dark({ base: "oklch(70% 0.12 250)", ladder: { at: { 100: { l: 20, c: 0.6 }, 900: "#f0f0ff", 300: { l: 40 } } } }) }, line: { base: "oklch(50% 0.15 150)", ladder: { curve: "linear" }, modes: dark({ ladder: { at: { 500: { l: 90 } } } }) }, far: { base: "oklch(50% 0.15 50)", ladder: true, modes: dark({ base: "oklch(80% 0.1 50)", ladder: { anchor: 200 } }) }, r: ref("colors.brand.100") } },
  "a shadow and a gradient with a function in a layer": { modes: MODES, colors: { ...ink, themed: ["#111111", "#eeeeee"] }, effects: { shadow: { one: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) }, two: [{ offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) }, { offsetX: 0, offsetY: 4, blur: 8, color: "transparent" }, { offsetX: 0, offsetY: 4, blur: 8, color: alpha("colors.themed", 0.2) }], mixed: [{ offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) }, { offsetX: 0, offsetY: 2, blur: 2, color: ref("colors.hot") }], moded: { base: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) }, modes: { palette: { pastel: { offsetX: 0, offsetY: 9, blur: 2, color: alpha("colors.themed", 0.3) } } } }, off: { base: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) }, modes: dark("none") }, alias: ref("effects.shadow.two") }, gradient: { glow: { type: "radial", shape: "circle", stops: [{ color: alpha("colors.hot", 0.4) }, { color: "transparent" }] }, line: { type: "linear", angle: 90, stops: [{ color: alpha("colors.hot", 0.4), position: 0 }, { color: ref("colors.ink"), position: 1 }] } } } },
  "a scale with another ratio in a mode": { modes: D, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, modes: { density: { compact: { scale: { ratio: 1.1 } } } }, pad: ref("layout.spacing.lg") } }, typography: { fontSize: { base: 16, scale: "major-third", modes: { density: { compact: { base: 14, scale: "minor-third" } } } } } },
  "a scale with other factors, a precision or a pin in a mode": { modes: D, layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 }, modes: { density: { compact: { scale: { lg: 5 } } } } }, gutters: { base: 5, scale: { ratio: 1.3 }, modes: { density: { compact: { scale: { precision: 2 } } } } }, sizes: { base: 7, scale: { ratio: 1.5, at: { lg: 20 } }, modes: { density: { compact: { scale: { ratio: 1.4, at: { lg: null, xl: 33 } } } } } } } },
  "a scale with another base in a mode": { modes: D, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, modes: { density: { compact: 8 } } } }, typography: { fontSize: { base: 16, scale: { ratio: 1.2 }, modes: { density: { compact: 13.5 } } } } },
  "a scale with values in two modes": { modes: D, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, modes: { density: { compact: { scale: { ratio: 1.1 }, modes: { theme: { dark: { base: 9, scale: { ratio: 1.4 } } } } } }, theme: { dark: 12 } } } } },
  "a live scale with another ratio in a mode": { modes: DF, layout: { spacing: { base: 10, live: true, scale: { ratio: 1.25 }, modes: { density: { compact: { base: 8, scale: { ratio: 1.1 } } } } } }, typography: { fontSize: { base: 16, live: true, scale: { ratio: 1.2 }, modes: { density: { compact: { scale: { ratio: 1.1 } } } } } } },
  "a scale that rounds by its kind": { modes: D, animation: { duration: { base: 200, scale: { fast: 0.6, slow: 1.7 }, modes: { density: { compact: { scale: { fast: 0.33 } } } } }, easing: "ease-out", transitions: { t: { property: "color", duration: ref("animation.duration.fast"), timingFunction: ref("animation.easing") } } }, effects: { opacity: { base: 0.8, scale: { half: 0.333 } } }, typography: { fontWeight: { base: 400 } } },
  "a scale that grows from a reference": { modes: D, layout: { sizes: { base: 4, modes: { density: { compact: 3 } } }, spacing: { base: ref("layout.sizes"), scale: { ratio: 1.5 } }, gutters: { base: ref("layout.spacing.lg"), scale: { md: 3 } } } },
  "live colours": { modes: MODES, colors: { ...ink, brand: { base: "oklch(50% 0.15 250)", live: true, ladder: true }, soft: alpha("colors.brand", 0.4), mix: { base: alpha("colors.brand", 0.4), modes: dark(alpha("colors.hot", 0.2)) }, cell: { base: ref("colors.ink"), modes: dark(alpha("colors.brand", 0.2)) }, pin: { base: "oklch(50% 0.15 100)", live: true, ladder: { at: { 100: { l: 95, c: 0.3 } } } } }, effects: { shadow: { s: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.brand", 0.1) } } } },
  "text: calc, color-mix, light-dark, a fallback in var()": { modes: MODES, colors: { ...ink, themed: ["#111111", "#eeeeee"], fb: { var: "--host", fallback: ref("colors.hot") }, fb2: { var: "--host", fallback: alpha("colors.hot", 0.4) }, jm: { join: ["color-mix(in oklab, ", ref("colors.hot"), " 50%, white)"] }, jd: { join: ["color-mix(in oklab, ", ref("colors.fb2"), " 50%, ", ref("colors.themed"), ")"] }, ld: { join: ["light-dark(", ref("colors.hot"), ", ", ref("colors.fb2"), ")"] }, jmo: { base: { join: ["color-mix(in oklab, ", ref("colors.hot"), " 50%, white)"] }, modes: dark(alpha("colors.hot", 0.2)) }, fbm: { base: { var: "--host", fallback: alpha("colors.hot", 0.4) }, modes: dark(alpha("colors.hot", 0.2)) } }, layout: { sizes: { base: 20, wide: { literal: "10rem" }, cal: { join: ["calc(", ref("layout.sizes"), " * 2 + 1px)"] }, dbl: ref("layout.sizes", { multiply: 2 }), dbm: { base: ref("layout.sizes", { multiply: 2 }), modes: { palette: { pastel: ref("layout.sizes", { multiply: 3 }) } } } } } },
  "lengths in units of their own": { modes: D, layout: { sizes: { base: 20, a: "20rem", b: "50%", c: "2em", d: "10vw", e: { base: "50%", modes: { density: { compact: 12 } } }, f: { base: 12, modes: { density: { compact: "50%" } } } } }, typography: { fontSize: { base: 16, pct: "120%", big: "2rem" }, letterSpacing: { wide: 0.1, w2: "0.2em" } } },
  "a ladder and a harmony over a moded reference": { modes: MODES, colors: { ...ink, seed: ["#336699", "#99ccff"], p: { base: ref("colors.seed"), ladder: true }, q: { base: ref("colors.hot"), ladder: { at: { 100: "#fff8f0" } }, modes: dark({ base: ref("colors.seed"), ladder: { at: { 200: { l: 30 } } } }) }, n: { base: ref("colors.hot", { adjust: { l: 55, c: 0.1 } }), ladder: true }, h: { base: "#3366cc", harmony: "complement", ladder: true } } },
  "three values and an on and off mode": { modes: { theme: { values: ["light", "dark", "dim"], scheme: { light: "light", dark: "dark", dim: "dark" } }, dense: [true] }, colors: { ...ink, s: { base: alpha("colors.ink", 0.1), modes: { theme: { dark: alpha("colors.paper", 0.2), dim: alpha("colors.hot", 0.3) } } }, t: { base: "#112233", modes: { theme: { dim: { base: "#445566", modes: { dense: { true: "#202020" } } } }, dense: { true: "#101010" } } }, u: alpha("colors.t", 0.5) } },
  "a ladder over a reference, the lightness kept": { modes: MODES, colors: { ...ink, src: ["oklch(50% 0.15 250)", "oklch(70% 0.12 250)"], far: "oklch(64% 0.15 20)", p: { base: ref("colors.src"), ladder: true }, w: { base: ref("colors.far"), ladder: { anchor: 400 } } } },
  "widths": { modes: MODES, breakpoints: { md: 700 }, colors: { ...ink }, typography: { fontSize: { base: 16, scale: { ratio: 1.2 }, at: { md: 18 } } }, layout: { spacing: { base: 4, scale: { sm: 2 } } } },
  "widths: scales and plain tokens": {
    modes: D,
    breakpoints: BP,
    typography: { fontSize: { base: 16, scale: "major-third", at: { md: 18, lg: 19.5 } }, letterSpacing: { wide: { base: 0.1, at: { lg: 0.2 } } } },
    layout: { spacing: { base: 8, scale: { sm: 0.5, lg: 2 }, at: { md: 10 }, pad: ref("layout.spacing.lg") }, gutters: { base: 10, live: true, scale: { ratio: 1.25 }, at: { md: 12 } }, sizes: { box: { base: 100, at: { md: 200 } }, half: ref("layout.sizes.box"), twice: ref("layout.sizes.box", { multiply: 2 }), same: { base: 40, at: { md: 40, lg: 60 } }, to: { base: 30, at: { md: ref("layout.sizes.box") } }, from: { base: ref("layout.sizes.same"), at: { lg: 9 } } } },
    effects: { opacity: { base: 0.8, scale: { half: 0.5 }, at: { md: 0.6 } } },
  },
  "widths: a range and an upper end": { breakpoints: BP, queryUnit: "rem", layout: { sizes: { a: { base: 10, when: [{ if: { at: { min: "md", max: "lg" } }, value: 20 }] }, b: { base: 10, when: [{ if: { at: { max: "md" } }, value: 5 }] }, c: { base: 10, when: [{ if: { at: "sm" }, value: 11 }, { if: { at: { min: "md", max: "lg" } }, value: 12 }] }, d: ref("layout.sizes.b", { multiply: 3 }) }, spacing: { base: 10, scale: { ratio: 1.3 }, when: [{ if: { at: { max: "sm" } }, value: 6 }, { if: { at: "lg" }, value: 14 }] } } },
  "widths: beside a mode and inside one": {
    modes: { ...D, tone: ["calm", "loud", "quiet"] },
    breakpoints: BP,
    layout: {
      spacing: { base: 10, scale: { ratio: 1.25 }, at: { md: 12 }, modes: { density: { compact: 8 } } },
      gutters: { base: 10, scale: { ratio: 1.25 }, at: { md: 12 }, modes: { density: { compact: { base: 8, scale: { ratio: 1.1 }, at: { lg: 9 } } } } },
      sizes: { box: { base: 100, at: { md: 200 }, modes: { tone: { loud: 150 } } }, inner: { base: 100, modes: { density: { compact: { base: 80, at: { md: 90 } } } } }, two: { base: 100, at: { lg: 140 }, modes: both({ base: 80, at: { md: 90 } }, 70, 60) }, reads: ref("layout.sizes.inner", { multiply: 2 }), plain: ref("layout.sizes.box"), later: { base: 30, at: { md: ref("layout.sizes.inner") } }, sooner: { base: ref("layout.sizes.inner"), at: { lg: 55 } } },
    },
  },
  "widths: colours": {
    modes: MODES,
    breakpoints: BP,
    colors: { ...ink, tint: { base: "#336699", at: { md: "#993366" } }, soft: alpha("colors.tint", 0.5), pair: { base: "#112233", at: { md: "#223344" }, modes: dark({ base: "#ddeeff", at: { lg: "#ffffff" } }) }, thin: alpha("colors.pair", 0.3), reads: ref("colors.pair"), grade: { base: "oklch(50% 0.15 250)", ladder: true, at: { md: "oklch(60% 0.1 20)" } }, lit: { base: "oklch(50% 0.15 150)", live: true, ladder: true, at: { md: "oklch(40% 0.1 80)" } }, made: { base: alpha("colors.hot", 0.5), at: { md: alpha("colors.ink", 0.2), lg: "#00ff00" } }, on: ref("colors.tint", { contrast: [ref("colors.paper"), ref("colors.ink")] }), over: { base: ref("colors.grade"), ladder: true } },
    effects: { shadow: { one: { base: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.tint", 0.1) }, at: { md: { offsetX: 0, offsetY: 4, blur: 2, color: alpha("colors.ink", 0.3) } } }, reads: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.tint", 0.4) } } },
  },
  "widths: texts under a scale": {
    modes: { density: D.density },
    breakpoints: BP,
    typography: { fontSize: { base: 16, scale: { ratio: 1.25 }, at: { md: "1.25rem", lg: "1.5em" } } },
    layout: {
      spacing: { base: 16, scale: { sm: 0.5, lg: 1.5 }, at: { md: "1.25rem", lg: "20px" }, modes: { density: { compact: { base: "1.5em", at: { md: 9, lg: "0.5rem" } } } } },
      gutters: { base: 10, live: true, scale: { ratio: 1.25 }, at: { md: "1.5rem", lg: "2rem" } },
      sizes: { base: 20, scale: { half: 0.5 }, at: { sm: "50%", md: "clamp(1rem, 2vw, 2rem)", lg: 30 }, part: { base: 200, at: { md: "50%", lg: "20rem" } }, share: { base: "50%", at: { md: 300 } } },
    },
  },
  "widths: a scale over a reference": {
    modes: { density: D.density },
    breakpoints: BP,
    typography: { fontSize: { base: ref("layout.sizes.box"), scale: { ratio: 1.25 }, at: { md: 18, lg: "1.5rem" } } },
    layout: {
      sizes: { box: { base: 12, at: { sm: "1.25rem", lg: "2em" } }, other: { base: 12, at: { sm: "1.25rem", lg: 18 } }, wide: { base: 20, modes: { density: { compact: 14 } } } },
      spacing: { base: ref("layout.sizes.box"), scale: { ratio: 1.5 }, at: { md: 10 } },
      gutters: { base: ref("layout.sizes.wide"), scale: { sm: 0.5, lg: 2 }, at: { md: ref("layout.sizes.other") }, modes: { density: { compact: { base: 6, at: { md: "1.5em" } } } } },
    },
  },
  "widths: a scale over a product or a sum": {
    modes: { density: D.density },
    breakpoints: BP,
    typography: { fontSize: { base: 16, scale: { ratio: 1.25 }, at: { sm: ref("layout.sizes.wide", { multiply: 2 }, { add: "3px" }), md: ref("layout.sizes.other", { multiply: 1.5 }) } } },
    layout: {
      sizes: { box: { base: 12, at: { lg: 18 } }, other: { base: 12, at: { md: "1.25rem", lg: "2em" } }, wide: { base: 20, modes: { density: { compact: 14 } } } },
      spacing: { base: ref("layout.sizes.box", { multiply: 2 }), scale: { ratio: 1.5 }, at: { md: ref("layout.sizes.box", { multiply: 3 }, { multiply: 0.5 }) } },
      gutters: { base: 10, scale: { sm: 0.5, lg: 2 }, at: { sm: ref("layout.sizes.other", { multiply: 1.5 }), md: ref("layout.sizes.wide", { add: "1rem" }) } },
    },
  },
  "a text in a mode under a scale": { modes: { density: D.density }, typography: { fontSize: { base: 16, scale: { ratio: 1.25 }, modes: { density: { compact: "1.25em" } } } }, layout: { spacing: { base: 16, scale: { sm: 0.5 }, modes: { density: { compact: "1.25rem" } } }, gutters: { base: 10, scale: { ratio: 1.5 }, modes: { density: { compact: "50%" } } } } },
  "a scale changed in two modes": {
    modes: D,
    layout: {
      gutters: { base: 6, scale: { ratio: 1.3, precision: 1 }, modes: both({ base: 5 }, { scale: { ratio: 1.5 } }, 4) },
      spacing: { base: 10, scale: { ratio: 1.25, at: { lg: 99 } }, modes: both({ scale: { precision: 2 } }, { scale: { at: { xl: 77 } } }, { base: 6 }) },
      sizes: { base: 10, scale: { a: 1.5, b: 2.25 }, modes: both({ scale: { b: 3 } }, { base: 7 }, { scale: { a: 1.1 } }) },
    },
    typography: { fontSize: { base: 16, scale: { ratio: 1.2, at: { lg: 30 } }, modes: both({ scale: { ratio: 1.4 } }, { scale: { at: { lg: null, sm: 9 } } }, 15) } },
    effects: { opacity: { base: 0.5, scale: { low: 0.5, high: 1.5 }, modes: both({ scale: { low: 0.7 } }, { scale: { high: 1.2 } }, 0.6) } },
  },
  "a colour changed in two modes": {
    modes: D,
    colors: {
      ...ink,
      soft: { base: alpha("colors.ink", 0.1), modes: both({ base: alpha("colors.ink", 0.3) }, alpha("colors.hot", 0.2), alpha("colors.paper", 0.4)) },
      brand: { base: "oklch(50% 0.15 250)", ladder: { at: { 100: { l: 95 } } }, modes: both({ ladder: { at: { 200: { l: 85, c: 0.5 } } } }, { ladder: { at: { 300: { l: 60 } } } }, { ladder: { at: { 200: { l: 80 }, 300: { l: 60 }, 400: { l: 55 } } } }) },
      even: { base: "oklch(50% 0.15 150)", ladder: { curve: "linear" }, modes: both({ base: "oklch(60% 0.1 150)" }, { ladder: { at: { 300: { l: 44 } } } }, { ladder: { at: { 900: "#001100" } } }) },
      on: { base: alpha("colors.brand.200", 0.5), modes: { density: { compact: alpha("colors.brand.300", 0.5) } } },
    },
  },
  "a seed that is a reference in one mode": {
    modes: D,
    colors: { ink: "#1a1a2e", hot: { base: "#cc0000", modes: dark(ref("colors.ink")) }, d1: alpha("colors.hot", 0.5), steps: { base: ref("colors.hot"), ladder: true }, own: { base: "#336699", ladder: true, modes: dark(ref("colors.ink")) } },
    layout: { sizes: { base: 20, wide: { base: 90, modes: { density: { compact: ref("layout.sizes") } } } }, spacing: { base: 8, scale: { ratio: 1.5 }, modes: { density: { compact: ref("layout.sizes") } } } },
    effects: { shadow: { one: { offsetX: 0, offsetY: 1, blur: 2, color: alpha("colors.hot", 0.3) } } },
  },
  "live ladders over other colours": {
    modes: D,
    colors: { accent: { base: "oklch(60% 0.2 30)", live: true }, near: { base: ref("colors.accent"), ladder: true }, far: { base: ref("colors.accent"), ladder: { at: { 300: { l: 80, c: 0.6, h: 10 }, 900: "#200" } } }, half: alpha("colors.near.500", 0.5) },
  },
  "fluid: scales, one token between two steps, products and sums": {
    breakpoints: BP,
    typography: { fontSize: { base: 16, scale: "major-third", fluid: { base: 20, ratio: 1.333 }, hero: { ref: "typography.fontSize.lg", fluid: { from: 400, to: 1000, value: ref("typography.fontSize.2xl") } } } },
    layout: {
      spacing: { base: 4, scale: { sm: 2, md: 4, xl: 12 }, fluid: { base: 5 }, gap: { ref: "layout.spacing.sm", fluid: { value: ref("layout.spacing.xl") } }, same: { ref: "layout.spacing.gap" }, off: { ref: "layout.spacing.md", fluid: { from: 300, to: 1500, value: ref("layout.sizes.half") } } },
      sizes: { base: 100, scale: { half: 0.5, twice: 2 }, fluid: { from: 320, to: 1280, base: 130 }, wide: { ref: "layout.sizes", fluid: { value: ref("layout.spacing.xl") } } },
      gutters: { base: 20, scale: { sm: 0.5 }, fluid: { base: 10, follow: "container", from: 300, to: 600 }, mixed: { ref: "layout.gutters.sm", fluid: { value: ref("layout.spacing.md") } } },
    },
  },
  "fluid: changed in a mode": {
    modes: MODES,
    breakpoints: BP,
    typography: { fontSize: { base: 16, scale: { ratio: 1.25, at: { sm: 15 } }, fluid: { base: 20 }, modes: { density: { compact: { base: 14, fluid: null } } } } },
    layout: {
      spacing: { base: 4, scale: { sm: 2, md: 4 }, fluid: { base: 6 }, modes: { density: { compact: { fluid: { base: 5, to: "md" } } } }, gap: { base: { ref: "layout.spacing.sm", fluid: { value: ref("layout.spacing.md") } }, modes: { density: { compact: ref("layout.spacing.sm") } } } },
      sizes: { base: 10, scale: { x: 3 }, modes: { density: { compact: 8 } }, span: { ref: "layout.sizes.x", fluid: { value: ref("layout.spacing.md") } } },
    },
  },
  "widths: fluid": {
    breakpoints: BP,
    typography: { fontSize: { base: 16, at: { md: 18 }, scale: { ratio: 1.25 }, fluid: { base: 22 } } },
    layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, fluid: { base: 6 }, gap: { base: { ref: "layout.spacing.sm", fluid: { value: ref("layout.spacing.md") } }, at: { lg: 40 } } } },
  },
  "fluid: a live scale": {
    breakpoints: BP,
    typography: { fontSize: { base: 16, live: true, scale: "major-third", fluid: { base: 20, ratio: 1.5 } } },
    layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 }, fluid: { base: 6 }, gap: { ref: "layout.spacing.sm", fluid: { value: ref("layout.spacing.md") } } } },
  },
};
/** The brands a theme above is given, by the start of its name. */
export const BRANDS: Record<string, R> = {
  "a colour with another": { acme: { colors: { hot: "#22aa55", soft: { base: alpha("colors.hot", 0.2), modes: { theme: { dark: alpha("colors.paper", 0.6) } } } } }, zed: { colors: { ink: "#003300" } } },
  "a function in one": { acme: { colors: { hot: "#22aa55", b: { base: alpha("colors.hot", 0.7), modes: { theme: { dark: alpha("colors.ink", 0.2) } } } } }, zed: { colors: { c: "#123123" } } },
  "a colour read in": { acme: { colors: { themed: ["#331111", "#ffeeee"] } }, zed: { colors: { hot: "#22aa55" } } },
  "a contrast pick": { acme: { colors: { hot: "#ffee88" } }, zed: { colors: { ink: "#003300", paper: "#ffffee" } } },
  "a ladder with": { acme: { colors: { brand: { base: "#22aa55", ladder: { at: { 200: { l: 70 } } } } } }, zed: { colors: { ink: "#003300" } } },
  "a shadow and": { acme: { colors: { ink: "#003300" } }, zed: { effects: { shadow: { one: { offsetX: 0, offsetY: 3, blur: 2, color: alpha("colors.hot", 0.5) }, moded: "none" } } } },
  "a scale with another ratio": { acme: { layout: { spacing: { base: 12 } } }, zed: { typography: { fontSize: { base: 20, scale: { ratio: 1.3 } } } } },
  "a scale with other factors": { acme: { layout: { spacing: { base: 5 }, sizes: { base: 9 } } }, zed: { layout: { gutters: { base: 7 } } } },
  "a scale with another base": { acme: { layout: { spacing: { base: 12 } } }, zed: { typography: { fontSize: { base: 20 } } } },
  "a scale with values": { acme: { layout: { spacing: { scale: { ratio: 1.3 } } } } },
  "a live scale": { acme: { layout: { spacing: { base: 12 } } } },
  "a scale that rounds": { acme: { animation: { duration: { base: 300 } } }, zed: { effects: { opacity: { base: 0.7 } } } },
  "a scale that grows": { acme: { layout: { sizes: { base: 6 } } } },
  "live colours": { acme: { colors: { brand: { base: "#22aa55" } } }, zed: { colors: { hot: "#22aa55" } } },
  "text:": { acme: { colors: { hot: "#22aa55" } }, zed: { layout: { sizes: { base: 24 } } } },
  "lengths in": { acme: { layout: { sizes: { base: 24, b: "60%" } } } },
  "a ladder and": { acme: { colors: { seed: ["#663311", "#ffcc99"] } }, zed: { colors: { hot: "#22aa55" } } },
  "three values": { acme: { colors: { hot: "#22aa55" } } },
  "a ladder over": { acme: { colors: { src: ["oklch(30% 0.15 250)", "oklch(80% 0.12 250)"] } }, zed: { colors: { far: "#112211" } } },
  "a scale changed": { acme: { layout: { spacing: { scale: { ratio: 1.6 } } } }, zed: { effects: { opacity: { scale: { high: 1.3 } } } } },
  "a colour changed": { acme: { colors: { ink: "#003300" } }, zed: { colors: { hot: "#22aa55" } } },
  "a seed that is": { acme: { colors: { ink: "#003300" }, layout: { sizes: { base: 24 } } }, zed: { colors: { hot: "#22aa55" } } },
  "live ladders": { acme: { colors: { accent: "oklch(40% 0.1 150)" } } },
  widths: { acme: { typography: { fontSize: { base: 20 } } } },
  "a text in a mode": { acme: { layout: { spacing: { base: 12 } } }, zed: { typography: { fontSize: { base: 20 } } } },
  "widths: texts": { acme: { layout: { spacing: { base: 12 }, sizes: { base: 24, part: 150 } } }, zed: { typography: { fontSize: { base: 20 } }, layout: { gutters: { base: 7, at: { md: "0.75rem" } } } } },
  "widths: a scale over": { acme: { layout: { sizes: { box: 15 } } }, zed: { layout: { spacing: { base: 14, at: { md: "1rem" } }, sizes: { wide: 25 } } } },
  "widths: scales": { acme: { typography: { fontSize: { base: 20 } }, layout: { sizes: { box: { base: 120, at: { md: 260 } }, same: 44 } } }, zed: { layout: { spacing: { base: 9, at: { lg: 11 } } } } },
  "widths: beside": { acme: { layout: { gutters: { base: 11 }, sizes: { inner: { base: 110, at: { md: 130 } } } } }, zed: { layout: { sizes: { box: 130 } } } },
  "widths: colours": { acme: { colors: { tint: "#22aa55", pair: ["#331111", "#ffeeee"] } }, zed: { colors: { hot: { base: "#22aa55", at: { md: "#aa2255" } } } } },
  "fluid: scales": { acme: { layout: { spacing: { base: 5, fluid: { base: 7 } } } }, zed: { typography: { fontSize: { base: 18, fluid: null } } } },
  "fluid: changed": { acme: { layout: { spacing: { base: 5 } } }, zed: { layout: { spacing: { fluid: { base: 9 } } } } },
  "widths: fluid": { acme: { layout: { spacing: { base: 5 } } }, zed: { typography: { fontSize: { fluid: { base: 24 } } } } },
  "fluid: a live": { acme: { layout: { spacing: { base: 5 } } } },
};
