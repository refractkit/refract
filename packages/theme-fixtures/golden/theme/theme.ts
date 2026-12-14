// M0.T9.S1: the worked example's raw theme, in the 0.2 grammar as amended at the Phase 0 revision.
// A slice of Diffract 0.1 (its raw theme): its seeds and ladder pins, its surface/text/
// tone aliases, its button. Cut down for reading; it is a simplified slice.
// Typed against the P7 stand-in schema (types/stand-in.ts, unchanged); the
// `defineTheme` and `on(…)` helpers are types/builders.ts (ADR 0004 d8, ADR 0006 d6: `format: 2` is injected).
import { and, aria, axis, defineTheme, env, hover, active, focusVisible, off, on, ref, within } from "../types/builders.ts";

/** A colour picked by contrast against white and the darkest neutral (ADR 0008 decision 3). */
const onColour = (path: string) =>
  ref(path, { modifiers: [{ contrast: [ref("colors.white"), ref("colors.neutral.900")] }] });

export default defineTheme({
  // ---- the mode registry (ADR 0003 decision 1) ----------------------------------------------------------------
  modes: {
    theme: { values: ["light", "dark"], bind: { dark: "(prefers-color-scheme: dark)" }, scheme: { light: "light", dark: "dark" } },
    tone: ["accent", "neutral", "danger"],
    size: { values: ["sm", "md", "lg"], default: "md" },
  },

  // ---- colours -------------------------------------------------------------------------------------------------
  colors: {
    // Seeds with ladders (ADR 0002 decision 9). Diffract's hand-placed labels as `at` pins: `l` absolute,
    // `c` a multiplier on the seed's chroma; 400–600 come from the curve. `750` is a label the curve doesn't have.
    neutral: {
      base: "oklch(51% 0.010 295)",
      ladder: {
        curve: "oklch-default",
        labels: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900],
        at: {
          50: { l: 96.5, c: 0.9 }, 100: { l: 91.5, c: 0.9 }, 200: { l: 83.5, c: 0.9 }, 300: { l: 73.5, c: 0.9 },
          700: { l: 33, c: 1 }, 750: { l: 28.5, c: 1 }, 800: { l: 24, c: 1 }, 900: { l: 15, c: 1 },
        },
      },
      variants: {
        // derivations: a source and its modifiers; `alpha` is 0–1 (Diffract 0.1 wrote 6 and 10)
        "ink-6": ref("colors.neutral.900", { modifiers: [{ alpha: 0.06 }] }),
        "ink-10": ref("colors.neutral.900", { modifiers: [{ alpha: 0.1 }] }),
      },
    },
    violet: {
      base: "oklch(56% 0.21 295)",
      ladder: {
        curve: "oklch-default",
        labels: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900],
        at: {
          50: { l: 96.5, c: 0.38 }, 100: { l: 91.5, c: 0.62 }, 200: { l: 83.5, c: 0.88 }, 300: { l: 73.5, c: 1 },
          700: { l: 33, c: 0.95 }, 750: { l: 28.5, c: 0.9 }, 800: { l: 24, c: 0.85 }, 900: { l: 15, c: 0.7 },
        },
      },
    },
    // `ladder: true` is the default ladder: `oklch-default`, labels 50–950.
    blue: { base: "oklch(62% 0.18 245)", ladder: true },
    red: { base: "oklch(60% 0.205 28)", ladder: true },
    white: "#ffffff",

    // Roles: aliases into the palettes; dark values in each token's `modes` table (ADR 0003 decision 3).
    accent: {
      base: ref("colors.violet.400"),
      variants: {
        hover: ref("colors.violet.300"),
        pressed: ref("colors.violet.200"),
        subtle: { base: ref("colors.violet.100"), modes: { theme: { dark: ref("colors.violet.700") } } },
        "subtle-hover": { base: ref("colors.violet.200"), modes: { theme: { dark: ref("colors.violet.600") } } },
        "subtle-pressed": { base: ref("colors.violet.300"), modes: { theme: { dark: ref("colors.violet.500") } } },
        text: { base: ref("colors.violet.700"), modes: { theme: { dark: ref("colors.violet.200") } } },
        on: onColour("colors.accent"),
      },
    },
    danger: {
      base: ref("colors.red.400"),
      variants: {
        hover: ref("colors.red.300"),
        pressed: ref("colors.red.200"),
        subtle: { base: ref("colors.red.100"), modes: { theme: { dark: ref("colors.red.700") } } },
        "subtle-hover": { base: ref("colors.red.200"), modes: { theme: { dark: ref("colors.red.600") } } },
        "subtle-pressed": { base: ref("colors.red.300"), modes: { theme: { dark: ref("colors.red.500") } } },
        text: { base: ref("colors.red.700"), modes: { theme: { dark: ref("colors.red.200") } } },
        on: onColour("colors.danger"),
      },
    },
    surface: {
      base: ref("colors.neutral.50"),
      modes: { theme: { dark: ref("colors.neutral.900") } },
      variants: {
        raised: { base: ref("colors.white"), modes: { theme: { dark: ref("colors.neutral.800") } } },
        inverse: { base: ref("colors.neutral.800"), modes: { theme: { dark: ref("colors.neutral.50") } } },
        "inverse-hover": { base: ref("colors.neutral.700"), modes: { theme: { dark: ref("colors.neutral.100") } } },
        "inverse-pressed": { base: ref("colors.neutral.600"), modes: { theme: { dark: ref("colors.neutral.200") } } },
      },
    },
    text: {
      base: ref("colors.neutral.900"),
      modes: { theme: { dark: ref("colors.neutral.50") } },
      variants: {
        secondary: { base: ref("colors.neutral.600"), modes: { theme: { dark: ref("colors.neutral.200") } } },
      },
    },
    border: { base: ref("colors.neutral.200"), modes: { theme: { dark: ref("colors.neutral.700") } } },
    focus: { base: ref("colors.accent"), modes: { theme: { dark: ref("colors.accent.hover") } } },

    // The tone a component paints with: one table on the `tone` mode per token. The default value (`accent`)
    // takes the base. No theme entries here, so no pairs are needed: dark comes through the tokens it reads.
    tone: {
      base: ref("colors.accent"),
      modes: { tone: { neutral: ref("colors.surface.inverse"), danger: ref("colors.danger") } },
      variants: {
        "fill-hover": { base: ref("colors.accent.hover"), modes: { tone: { neutral: ref("colors.surface.inverse-hover"), danger: ref("colors.danger.hover") } } },
        "fill-pressed": { base: ref("colors.accent.pressed"), modes: { tone: { neutral: ref("colors.surface.inverse-pressed"), danger: ref("colors.danger.pressed") } } },
        "on-fill": { base: ref("colors.accent.on"), modes: { tone: { neutral: ref("colors.surface"), danger: ref("colors.danger.on") } } },
        tint: { base: ref("colors.accent.subtle"), modes: { tone: { neutral: ref("colors.surface.raised"), danger: ref("colors.danger.subtle") } } },
        "tint-hover": { base: ref("colors.accent.subtle-hover"), modes: { tone: { neutral: ref("colors.neutral.100"), danger: ref("colors.danger.subtle-hover") } } },
        "tint-pressed": { base: ref("colors.accent.subtle-pressed"), modes: { tone: { neutral: ref("colors.neutral.200"), danger: ref("colors.danger.subtle-pressed") } } },
        text: { base: ref("colors.accent.text"), modes: { tone: { neutral: ref("colors.text"), danger: ref("colors.danger.text") } } },
        line: { base: ref("colors.accent"), modes: { tone: { neutral: ref("colors.border"), danger: ref("colors.danger") } } },
      },
    },
  },

  // ---- typography ----------------------------------------------------------------------------------------------
  typography: {
    fontFamily: {
      base: "Inter, ui-sans-serif, system-ui, sans-serif",
      variants: { mono: "'JetBrains Mono', ui-monospace, monospace" },
    },
    fontWeight: { base: 400, variants: { medium: 500, semibold: 600 } },
    lineHeight: { base: 1.5, variants: { snug: 1.25 } },
    // A modular scale (ADR 0002 decision 9): `ratio` and the generated `px` child become tokens the steps read.
    // Unit settings sit next to the slot's tokens (decision 6), read by the kind, never tokens themselves.
    fontSize: {
      unit: "rem",
      base: 16,
      scale: { curve: "modular", ratio: "major-third", steps: ["xs", "sm", "md", "lg", "xl", "2xl"], anchor: "md", precision: 0 },
      variants: {
        // the theme-wide `size` mode: sm reads sm, md and lg read md (Diffract's table, lg = md)
        control: { base: ref("typography.fontSize.md"), modes: { size: { sm: ref("typography.fontSize.sm") } } },
      },
    },
    // A foundation mixin (ADR 0004 decision 3): the part shape, `css` with ref().
    mixins: {
      control: {
        css: {
          fontFamily: ref("typography.fontFamily"),
          fontSize: ref("typography.fontSize.control"),
          fontWeight: ref("typography.fontWeight.medium"),
          lineHeight: ref("typography.lineHeight.snug"),
        },
      },
    },
  },

  // ---- layout --------------------------------------------------------------------------------------------------
  layout: {
    // A `multiples` scale: each step is the base times its factor (Diffract's 4 / 8 / 12 / 16 / 24 / 32 / 48 px).
    spacing: {
      base: 4,
      scale: { curve: "multiples", factors: { "2xs": 1, xs: 2, sm: 3, md: 4, lg: 6, xl: 8, "2xl": 12 } },
      variants: {
        "control-x": { base: ref("layout.spacing.md"), modes: { size: { sm: ref("layout.spacing.sm"), lg: ref("layout.spacing.lg") } } },
        "control-y": { base: ref("layout.spacing.xs"), modes: { size: { lg: ref("layout.spacing.sm") } } },
        "control-gap": ref("layout.spacing.xs"),
      },
    },
    sizes: {
      base: 20,
      variants: {
        "control-sm": 32,
        "control-md": 40,
        "control-lg": 48,
        control: { base: ref("layout.sizes.control-md"), modes: { size: { sm: ref("layout.sizes.control-sm"), lg: ref("layout.sizes.control-lg") } } },
      },
    },
  },

  // ---- borders, effects, animation ----------------------------------------------------------------------------
  borders: {
    radius: {
      base: 8,
      variants: {
        sm: 4, md: 8, lg: 12, full: 9999,
        control: { base: ref("borders.radius.md"), modes: { size: { sm: ref("borders.radius.sm") } } },
      },
    },
    width: { base: 1, variants: { thin: 1, thick: 2 } },
  },
  effects: {
    opacity: { base: 1, variants: { disabled: 0.45 } },
    // Structured shadow values: one layer or a list; the colour is always { ref } (ADR 0002 decision 7).
    shadow: {
      base: { offsetX: 0, offsetY: 4, blur: 8, spread: -2, color: ref("colors.neutral.ink-10") },
      variants: {
        sm: [
          { offsetX: 0, offsetY: 1, blur: 2, spread: 0, color: ref("colors.neutral.ink-6") },
          { offsetX: 0, offsetY: 1, blur: 3, spread: 0, color: ref("colors.neutral.ink-10") },
        ],
        focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: ref("colors.focus") },
      },
    },
  },
  animation: {
    duration: { base: 200, variants: { fast: 100 } },
    easing: { base: "cubic-bezier(0.2, 0, 0, 1)" },
  },

  // ---- components (ADR 0004) -----------------------------------------------------------------------------------
  components: {
    button: {
      $description: "Diffract's button: three kinds, a group position, a leading icon.",
      axes: {
        // shorthand: a values list, the first value is the default
        kind: ["solid", "soft", "outline"],
        // an optional axis lists a value that prints nothing as its default (ADR 0004 decision 1)
        position: ["none", "first", "middle", "last"],
      },
      parts: {
        root: {
          element: "button",
          use: ["typography.mixins.control"],
          css: {
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: ref("layout.spacing.control-gap"),
            height: ref("layout.sizes.control"),
            boxSizing: "border-box",
            position: "relative",
            paddingInline: ref("layout.spacing.control-x"),
            borderRadius: ref("borders.radius.control"),
            borderWidth: ref("borders.width.thin"),
            borderStyle: "solid",
            borderColor: "transparent",
            background: ref("colors.tone"),
            color: ref("colors.tone.on-fill"),
            cursor: "pointer",
            userSelect: "none",
            whiteSpace: "nowrap",
            textDecoration: "none",
            transitionProperty: "background-color, color, box-shadow",
            transitionDuration: ref("animation.duration.fast"),
            transitionTimingFunction: ref("animation.easing"),
          },
          when: [
            // solid (the default kind): the base above, plus its states
            on(hover, { css: { background: ref("colors.tone.fill-hover") } }),
            on(active, { css: { background: ref("colors.tone.fill-pressed") } }),
            on(focusVisible, { css: { outline: "none", boxShadow: ref("effects.shadow.focus"), zIndex: 1 } }),
            on(aria("pressed"), { css: { background: ref("colors.tone.fill-pressed") } }),
            // `off` = disabled or aria-disabled (ADR 0004 decision 5); `color` set so no pressed colour shows
            // through (the off/paint warning, question 137)
            on(off, { css: { opacity: ref("effects.opacity.disabled"), cursor: "not-allowed", background: ref("colors.tone"), color: ref("colors.tone.on-fill") } }),

            // soft
            on(axis({ kind: "soft" }), { css: { background: ref("colors.tone.tint"), color: ref("colors.tone.text") } }),
            on(and(axis({ kind: "soft" }), hover), { css: { background: ref("colors.tone.tint-hover") } }),
            on(and(axis({ kind: "soft" }), active), { css: { background: ref("colors.tone.tint-pressed") } }),
            on(and(axis({ kind: "soft" }), aria("pressed")), { css: { background: ref("colors.tone"), color: ref("colors.tone.on-fill") } }),
            on(and(axis({ kind: "soft" }), off), { css: { background: ref("colors.tone.tint"), color: ref("colors.tone.text") } }),

            // outline
            on(axis({ kind: "outline" }), { css: { background: "transparent", borderColor: ref("colors.tone.line"), color: ref("colors.tone.text") } }),
            on(and(axis({ kind: "outline" }), hover), { css: { background: ref("colors.tone.tint") } }),
            on(and(axis({ kind: "outline" }), active), { css: { background: ref("colors.tone.tint-hover") } }),
            on(and(axis({ kind: "outline" }), aria("pressed")), { css: { background: ref("colors.tone.tint-pressed"), color: ref("colors.tone.text") } }),
            on(and(axis({ kind: "outline" }), off), { css: { background: "transparent", color: ref("colors.tone.text") } }),

            // position in a button group: Diffract's `position` mode became a component axis
            on(axis({ position: "first" }), { css: { borderStartEndRadius: 0, borderEndEndRadius: 0 } }),
            on(axis({ position: "middle" }), { css: { borderRadius: 0, marginInlineStart: { join: ["calc(-1 * ", ref("borders.width.thin"), ")"] } } }),
            on(axis({ position: "last" }), { css: { borderStartStartRadius: 0, borderEndStartRadius: 0, marginInlineStart: { join: ["calc(-1 * ", ref("borders.width.thin"), ")"] } } }),

            // an accessibility environment: prints in refract.env.parts
            on(env("reduced-motion"), { css: { transitionDuration: "0ms" } }),
          ],
        },
        icon: {
          element: "span",
          css: {
            display: "inline-flex",
            flexShrink: 0,
            width: "1em",
            height: "1em",
            transitionProperty: "transform",
            transitionDuration: ref("animation.duration.fast"),
            transitionTimingFunction: ref("animation.easing"),
          },
          when: [
            // a `within` read of this component's own root: prints as the child chain at depth 2 (ADR 0004 decision 4)
            on(within("root", hover), { css: { transform: "translateX(2px)" } }),
            on(env("reduced-motion"), { css: { transitionDuration: "0ms" } }),
          ],
        },
      },
    },
  },

  // ---- globals (ADR 0002 decision 13, ADR 0004 decision 9) -----------------------------------------------------
  globals: {
    reset: "reset",
    elements: {
      body: {
        css: {
          margin: 0,
          fontFamily: ref("typography.fontFamily"),
          lineHeight: ref("typography.lineHeight"),
          color: ref("colors.text"),
          background: ref("colors.surface"),
        },
      },
    },
  },
});
