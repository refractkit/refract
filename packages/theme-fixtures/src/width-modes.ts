// Themes with tokens that have values per width and per mode, and brands for them: `width-modes.test.ts` of the CSS adapter and the reader test of the JSON adapter.
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- raw themes, read as data

export const ref = (path: string, ...modifiers: R[]): R => ({ ref: path, ...(modifiers.length && { modifiers }) });
const shadow = (color: R): R => ({ offsetX: 0, offsetY: 1, blur: 2, color });
const D = { density: { values: ["roomy", "compact"] } };
const T = { theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } } };
export const BP = { md: 768, lg: 1024 };
/** One form of token made from a seed that has values per width and per mode. */
export const FORMS_OF: Record<string, R> = {
  "scale steps": { modes: D, breakpoints: BP, typography: { fontSize: { base: 16, scale: "major-third", at: { md: 20 }, modes: { density: { compact: 12 } } } }, layout: { spacing: { base: 10, scale: { sm: 0.5, lg: 2 }, at: { md: 12, lg: 14 }, modes: { density: { compact: { base: 8, at: { lg: 9 } } } } } } },
  "colour functions": { modes: T, breakpoints: BP, colors: { paper: "#ffffff", night: "#111111", ink: { base: "#cc0000", at: { md: "#00aa00", lg: "#ffff99" }, modes: { theme: { dark: "#ddddff" } } }, soft: ref("colors.ink", { alpha: 0.5 }), turn: ref("colors.ink", { shift: 10 }), on: ref("colors.ink", { contrast: [ref("colors.paper"), ref("colors.night")] }), twice: ref("colors.soft", { alpha: 0.5 }) } },
  "ladder steps": { modes: T, breakpoints: BP, colors: { ink: { base: "oklch(50% 0.15 250)", ladder: true, at: { md: "oklch(60% 0.1 20)" }, modes: { theme: { dark: { base: "oklch(70% 0.1 150)", at: { lg: "oklch(80% 0.1 90)" } } } } }, over: { base: ref("colors.ink"), ladder: true } } },
  "a colour in a shadow": { modes: T, breakpoints: BP, colors: { ink: { base: "#cc0000", at: { md: "#00aa00" }, modes: { theme: { dark: "#ddddff" } } } }, effects: { shadow: { one: shadow(ref("colors.ink", { alpha: 0.3 })), two: [shadow(ref("colors.ink")), shadow(ref("colors.ink", { alpha: 0.6 }))] } } },
  "a width inside a mode only": { modes: D, breakpoints: BP, layout: { sizes: { a: { base: 10, modes: { density: { compact: { base: 8, at: { lg: 9 } } } } }, b: ref("layout.sizes.a", { multiply: 2 }) }, spacing: { base: 10, scale: { ratio: 1.25 }, modes: { density: { compact: { base: 8, at: { lg: 9 } } } } } } },
  "a width whose value reads a token with modes": { modes: { ...T, ...D }, breakpoints: BP, layout: { sizes: { a: { base: 10, modes: { density: { compact: 8 } } }, b: { base: 30, at: { md: ref("layout.sizes.a") } }, c: ref("layout.sizes.b"), d: { base: 40, modes: { theme: { dark: 44 } }, at: { md: ref("layout.sizes.a") } }, e: { base: 50, at: { md: ref("layout.sizes.d") } } } }, colors: { ink: ["#112233", "#ddeeff"], line: { base: "#888888", at: { lg: ref("colors.ink") } }, veil: ref("colors.line", { alpha: 0.5 }) } },
  "a mode entry with a width and no value of its own, a value for the mode's default, widths that cross": {
    modes: { ...D, ...T },
    breakpoints: BP,
    layout: {
      sizes: {
        a: { base: 10, at: { md: 12, lg: 14 }, modes: { density: { compact: { at: { md: 9 } } } } },
        b: { base: 10, at: { md: 12 }, modes: { density: { roomy: 11, compact: 8 } } },
        c: { base: 10, when: [{ if: { at: { max: "lg" } }, value: 12 }], modes: { density: { compact: { when: [{ if: { at: "md" }, value: 9 }] } } } },
        d: { base: 10, at: { md: 12 }, modes: { density: { compact: { when: [{ if: { at: { min: "md", max: "lg" } }, value: 9 }] }, roomy: 11 }, theme: { dark: { base: 20, modes: { density: { compact: 21, roomy: 22 } } } } } },
        e: { base: 5, modes: { density: { compact: 4 } } },
        f: { base: ref("layout.sizes.d"), at: { md: ref("layout.sizes.e") } },
        a2: ref("layout.sizes.a", { multiply: 2 }), b2: ref("layout.sizes.b", { multiply: 2 }), c2: ref("layout.sizes.c", { multiply: 2 }),
      },
      spacing: { base: ref("layout.sizes.a"), scale: { sm: 0.5 } },
      gutters: { base: ref("layout.sizes.b"), scale: { sm: 0.5 } },
    },
    animation: { duration: { base: 200, at: { md: 300 }, scale: { fast: 0.5 }, modes: { density: { compact: 100 } } } },
  },
  "no mode: widths that cross in what one shadow reads": { breakpoints: { sm: 500, ...BP }, colors: { tint: { base: "#336699", at: { sm: "#663399", lg: "#993366" } }, wr: { base: "#445566", when: [{ if: { at: { max: "md" } }, value: "#665544" }] } }, effects: { shadow: { one: [shadow(ref("colors.tint", { alpha: 0.4 })), shadow(ref("colors.wr", { alpha: 0.4 }))] } } },
  "a value the build can't know, and a live one": { modes: { density: { values: ["roomy", "compact"], flip: false } }, breakpoints: BP, layout: { sizes: { v: { base: { var: "--host", fallback: 5 }, at: { md: 20 }, modes: { density: { compact: { base: 8, at: { lg: { var: "--other", fallback: 9 } } } } } }, w: ref("layout.sizes.v", { multiply: 2 }), x: { base: 3, at: { md: ref("layout.sizes.v") } } }, spacing: { base: 10, live: true, scale: { ratio: 1.25 }, at: { md: 12 }, modes: { density: { compact: { base: 8, scale: { ratio: 1.1 }, at: { lg: 9 } } } } } } },
  "two modes": { modes: { ...D, tone: ["calm", "loud", "quiet"] }, breakpoints: BP, layout: { spacing: { base: 10, scale: { ratio: 1.25 }, at: { md: 12 }, modes: { density: { compact: { base: 8, modes: { tone: { loud: 7 } } } }, tone: { loud: 15 } } }, gutters: { base: ref("layout.spacing"), scale: { ratio: 1.5 } } } },
  "a width whose value refers to a token that changes at a wider one": {
    modes: D,
    breakpoints: BP,
    layout: {
      sizes: { box: { base: 20, at: { lg: 40 } }, plain: { base: 16, at: { md: ref("layout.sizes.box") } }, twice: ref("layout.sizes.plain", { multiply: 2 }), other: { base: 1, modes: { density: { compact: 2 } } } },
      gutters: { base: 16, scale: { sm: 0.5, lg: 2 }, at: { md: ref("layout.sizes.box") }, modes: { density: { compact: 12 } } },
      spacing: { base: 16, scale: { sm: 0.5, lg: 2 }, at: { md: ref("layout.sizes.box") } },
    },
  },
  "a live scale with widths and no mode": { breakpoints: BP, layout: { spacing: { base: 10, live: true, scale: { sm: 0.5, lg: 2 }, at: { md: 12, lg: 14 } } }, typography: { fontSize: { base: 16, live: true, scale: "major-third", at: { md: 20 } } } },
  "a ladder whose width or mode value reads a token with values of its own": {
    modes: { ...T, ...D },
    breakpoints: { sm: 500, ...BP },
    colors: {
      plain: "oklch(70% 0.1 100)",
      grade: { base: "oklch(50% 0.15 250)", at: { md: "oklch(92% 0.08 100)", lg: "oklch(20% 0.2 140)" } },
      early: { base: "oklch(50% 0.15 250)", at: { sm: "oklch(85% 0.1 20)" }, modes: { theme: { dark: { base: "oklch(30% 0.1 250)", at: { lg: "oklch(60% 0.1 90)" } } } } },
      dense: { base: "oklch(45% 0.1 200)", modes: { density: { roomy: "oklch(55% 0.1 200)", compact: "oklch(80% 0.1 200)" } } },
      a: { base: ref("colors.plain"), ladder: true, at: { md: ref("colors.grade") } },
      b: { base: ref("colors.plain"), ladder: true, at: { md: ref("colors.early") } },
      c: { base: ref("colors.plain"), ladder: true, modes: { density: { compact: ref("colors.grade") } } },
      d: { base: ref("colors.plain"), ladder: true, modes: { theme: { dark: { base: ref("colors.dense"), ladder: { at: { 100: { l: 96 } } } } } } },
      e: { base: ref("colors.dense"), ladder: true, at: { lg: ref("colors.early", { adjust: { c: 0.7 } }) } },
      f: { base: ref("colors.a"), ladder: true, when: [{ if: { at: { max: "sm" } }, value: ref("colors.dense") }] },
      g: { base: ref("colors.grade", { adjust: { c: 0.9 } }), ladder: true },
      on: ref("colors.a.300", { alpha: 0.5 }),
    },
  },
  "a ladder whose mode value reads a token with values of its own, beside a mode that is on or off": {
    modes: { ...T, dense: [true] },
    breakpoints: BP,
    colors: {
      grade: { base: "oklch(50% 0.15 250)", at: { md: "oklch(85% 0.1 100)" } },
      a: { base: "oklch(60% 0.15 30)", ladder: true, modes: { theme: { dark: { base: ref("colors.grade"), modes: { dense: { true: "oklch(40% 0.1 300)" } } } }, dense: { true: "oklch(75% 0.1 200)" } } },
      b: { base: ref("colors.a"), ladder: true, at: { lg: ref("colors.grade") } },
    },
  },
  "a ladder whose mode value equals the base": { modes: D, breakpoints: BP, colors: { ink: { base: "oklch(50% 0.15 250)", ladder: true, at: { md: "oklch(80% 0.1 20)" }, modes: { density: { compact: "oklch(50% 0.15 250)" } } }, same: { base: "oklch(50% 0.15 250)", ladder: true, at: { md: "oklch(80% 0.1 20)", lg: "oklch(50% 0.1 90)" } } } },
  "a ladder whose mode value refers to a token beside one with its own width in that mode": {
    modes: D,
    breakpoints: BP,
    colors: {
      g: { base: "oklch(50% 0.12 250)", at: { lg: "oklch(84% 0.12 20)" }, modes: { density: { compact: { base: "oklch(70% 0.12 20)", at: { lg: "oklch(84% 0.12 250)" } } } } },
      h: { base: "oklch(50% 0.12 140)", at: { lg: "oklch(30% 0.12 140)" } },
      a: { base: ref("colors.g"), ladder: { anchor: 500 }, modes: { density: { compact: ref("colors.h") } } },
    },
  },
  "a value for the mode's default over a base that is a reference, and a range beside what it reads": {
    modes: { ...D, tone: ["calm", "loud"] },
    breakpoints: BP,
    layout: {
      sizes: {
        s: { base: 16, at: { md: 12 }, modes: { tone: { loud: { at: { md: 16, lg: 12 } } } } },
        plain: 20,
        t: { base: ref("layout.sizes.s"), modes: { density: { roomy: { base: 8, at: { lg: 9 } } } } },
        u: { base: ref("layout.sizes.s"), modes: { density: { roomy: 8 } } },
        w: { base: ref("layout.sizes.s"), modes: { density: { roomy: { base: ref("layout.sizes.plain"), when: [{ if: { at: { max: "lg" } }, value: ref("layout.sizes.s", { multiply: 2 }) }] } } } },
      },
    },
  },
  "a mode value that equals the base": {
    modes: D,
    breakpoints: BP,
    layout: {
      sizes: {
        a: { base: 16, at: { md: 24 }, modes: { density: { compact: 16 } } },
        b: { base: 16, at: { md: 24 }, modes: { density: { roomy: 16 } } },
        c: { base: 16, at: { md: 24 }, modes: { density: { roomy: 16, compact: 16 } } },
        d: { base: 16, at: { md: 24 }, modes: { density: { compact: { base: 16, at: { lg: 20 } } } } },
        e: { base: 10, at: { md: 12 }, modes: { density: { roomy: 11 } } },
        f: { base: 16, when: [{ if: { at: { max: "md" } }, value: 24 }], modes: { density: { roomy: 16 } } },
        a1: ref("layout.sizes.a"), a2: ref("layout.sizes.a", { multiply: 2 }), b2: ref("layout.sizes.b", { multiply: 2 }), d2: ref("layout.sizes.d", { multiply: 2 }), e2: ref("layout.sizes.e", { multiply: 2 }), f2: ref("layout.sizes.f", { multiply: 2 }),
      },
      spacing: { base: 16, scale: { sm: 0.5, lg: 2 }, at: { md: 24 }, modes: { density: { roomy: 16 } } },
      gutters: { base: 16, scale: { sm: 0.5 }, at: { md: 24 }, modes: { density: { compact: 16 } } },
    },
    typography: { fontSize: { base: 16, scale: "major-third", at: { md: 20 }, modes: { density: { compact: 16 } } } },
    colors: { ink: { base: "#cc0000", at: { md: "#00aa00" }, modes: { density: { compact: "#cc0000" } } }, paper: { base: "#cc0000", at: { md: "#00aa00" }, modes: { density: { roomy: "#cc0000" } } }, soft: ref("colors.ink", { alpha: 0.5 }), veil: ref("colors.paper", { alpha: 0.5 }) },
    effects: { shadow: { one: shadow(ref("colors.paper", { alpha: 0.3 })) } },
  },
  "a mode value that equals the base, two modes": {
    modes: { ...D, tone: ["calm", "loud"] },
    breakpoints: BP,
    layout: {
      sizes: {
        a: { base: 16, at: { md: 24 }, modes: { density: { compact: 16 } } },
        b: { base: 16, at: { md: 24 }, modes: { density: { roomy: { base: 16, modes: { tone: { loud: 16 } } }, compact: { base: 16, modes: { tone: { loud: 16 } } } }, tone: { loud: 16 } } },
        c: { base: ref("layout.sizes.a"), modes: { tone: { loud: 5 } } },
        d: { base: 16, at: { md: 24 }, modes: { tone: { calm: 16 } } },
        e: { base: ref("layout.sizes.d"), modes: { density: { compact: 7 } } },
        b2: ref("layout.sizes.b", { multiply: 2 }), c2: ref("layout.sizes.c"), e2: ref("layout.sizes.e", { multiply: 2 }),
      },
    },
  },
};
export const BRANDS_OF: Record<string, Record<string, R>> = {
  "scale steps": { acme: { typography: { fontSize: { base: 18 } } }, zed: { layout: { spacing: { base: 11, at: { lg: 17 } } } } },
  "colour functions": { acme: { colors: { ink: "#0000cc" } }, zed: { colors: { night: "#222200" } } },
  "ladder steps": { acme: { colors: { ink: { base: "oklch(40% 0.15 100)" } } } },
  "a colour in a shadow": { acme: { colors: { ink: "#0000cc" } } },
  "a width inside a mode only": { acme: { layout: { sizes: { a: 20 }, spacing: 20 } } },
  "a width whose value reads a token with modes": { acme: { layout: { sizes: { a: 20 } } }, zed: { colors: { line: "#ff0000" } } },
  "a mode entry with a width and no value of its own, a value for the mode's default, widths that cross": { acme: { layout: { sizes: { a: 30, e: 7 } } } },
  "a value the build can't know, and a live one": { acme: { layout: { sizes: { v: 30 }, spacing: { base: 20 } } } },
  "two modes": { acme: { layout: { spacing: { base: 20 } } } },
  "a width whose value refers to a token that changes at a wider one": { acme: { layout: { sizes: { other: 3 } } }, zed: { layout: { sizes: { box: 30 } } }, high: { layout: { gutters: 18, spacing: 18 } } },
  "a ladder whose width or mode value reads a token with values of its own": { acme: { colors: { grade: "oklch(40% 0.1 120)" } }, zed: { colors: { early: { at: { sm: "oklch(75% 0.1 300)" } } } } },
  "a ladder whose mode value refers to a token beside one with its own width in that mode": { acme: { colors: { h: "oklch(40% 0.12 120)" } } },
  "a value for the mode's default over a base that is a reference, and a range beside what it reads": { acme: { layout: { sizes: { s: 30, plain: 40 } } } },
  "a mode value that equals the base": { acme: { layout: { sizes: { a: 30, b: { at: { lg: 40 } } } }, colors: { paper: "#0000cc" } }, zed: { layout: { sizes: { e: { base: 16, modes: { density: { compact: 16 } } } }, spacing: 20 } } },
  "a mode value that equals the base, two modes": { acme: { layout: { sizes: { a: 30, d: 16 } } } },
};
