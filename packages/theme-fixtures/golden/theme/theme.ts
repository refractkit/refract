// M0.T9.S1: the worked example's raw theme, in the 0.2 grammar as amended at the Phase 0 revision.
// A slice of Diffract 0.1 (its raw theme): its seeds and ladder pins, its surface/text/
// tone aliases, its button. Cut down for reading; it is a simplified slice.
// Typed against the P7 stand-in schema (types/stand-in.ts, unchanged); the
// `defineTheme`, `when(…)`, condition and derivation helpers are types/builders.ts (ADR 0004 d8, ADR 0002 d6; ADR 0006
// d6: `format: 2` is injected).
// Step 41 refresh (2026-12-15, requirements revision): derivation builders (Q239), mode-first tables (Q236), state
// keys and axis-value content (Q263), nested `when` (Q237), `disabled` (was `off`) as opacity + cursor only (Q238), `pressed` as the
// core state (Q233), the `tokens` tag for the composite. The model and outputs are those of the long forms.
// Step 42c (personas 1-3 forms): children beside `base` (Q279), `when()` for `on()` and `disabled` for `off` (Q276),
// state keys wherever a single state is meant (Q275), camelCase state names (Q281), scale shorthands (Q274).
import { alpha, contrast, defineTheme, env, hover, ref, tokens, when, within } from "../types/builders.ts";

/** The two candidates an `on` colour picks between by contrast (ADR 0002 decision 9, ADR 0008 decision 3). */
const inks = [ref("colors.white"), ref("colors.neutral.900")];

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
        curve: "linear",
        labels: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900],
        at: {
          50: { l: 96.5, c: 0.9 }, 100: { l: 91.5, c: 0.9 }, 200: { l: 83.5, c: 0.9 }, 300: { l: 73.5, c: 0.9 },
          700: { l: 33, c: 1 }, 750: { l: 28.5, c: 1 }, 800: { l: 24, c: 1 }, 900: { l: 15, c: 1 },
        },
      },
      // derivations: a source and its modifiers; `alpha` is 0–1 (Diffract 0.1 wrote 6 and 10)
      "ink-6": alpha("colors.neutral.900", 0.06),
      "ink-10": alpha("colors.neutral.900", 0.1),
    },
    violet: {
      base: "oklch(56% 0.21 295)",
      ladder: {
        curve: "linear",
        labels: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900],
        at: {
          50: { l: 96.5, c: 0.38 }, 100: { l: 91.5, c: 0.62 }, 200: { l: 83.5, c: 0.88 }, 300: { l: 73.5, c: 1 },
          700: { l: 33, c: 0.95 }, 750: { l: 28.5, c: 0.9 }, 800: { l: 24, c: 0.85 }, 900: { l: 15, c: 0.7 },
        },
      },
    },
    // `ladder: true` is the default ladder: the `table` curve, labels 50–950 (the `linear` curve above is 0.1's).
    blue: { ladder: "oklch(62% 0.18 245)" },
    red: { ladder: "oklch(60% 0.205 28)" },
    white: "#ffffff",

    // Roles: aliases into the palettes. Dark values in a mode-first table (ADR 0003 decision 3, Q236): the `dark`
    // entry carries the group's children, so one mode value reads in one place; the build spreads them into each
    // child's own table. `border` and `focus` keep the token form (a table on the token itself).
    // `palette` names the palette: a number is that palette's step (Q299), so a child swaps it in one line.
    accent: {
      palette: "violet",
      base: 400,
      hover: 300,
      pressed: 200,
      subtle: 100,
      "subtle-hover": 200,
      "subtle-pressed": 300,
      text: 700,
      on: contrast("colors.accent", inks),
      modes: {
        theme: {
          dark: {
            subtle: 700,
            "subtle-hover": 600,
            "subtle-pressed": 500,
            text: 200,
          },
        },
      },
    },
    danger: {
      base: ref("colors.red.400"),
      hover: ref("colors.red.300"),
      pressed: ref("colors.red.200"),
      subtle: ref("colors.red.100"),
      "subtle-hover": ref("colors.red.200"),
      "subtle-pressed": ref("colors.red.300"),
      text: ref("colors.red.700"),
      on: contrast("colors.danger", inks),
      modes: {
        theme: {
          dark: {
            subtle: ref("colors.red.700"),
            "subtle-hover": ref("colors.red.600"),
            "subtle-pressed": ref("colors.red.500"),
            text: ref("colors.red.200"),
          },
        },
      },
    },
    surface: {
      base: ref("colors.neutral.50"),
      raised: ref("colors.white"),
      inverse: ref("colors.neutral.800"),
      "inverse-hover": ref("colors.neutral.700"),
      "inverse-pressed": ref("colors.neutral.600"),
      modes: {
        theme: {
          dark: {
            base: ref("colors.neutral.900"),
            raised: ref("colors.neutral.800"),
            inverse: ref("colors.neutral.50"),
            "inverse-hover": ref("colors.neutral.100"),
            "inverse-pressed": ref("colors.neutral.200"),
          },
        },
      },
    },
    text: {
      base: ref("colors.neutral.900"),
      secondary: ref("colors.neutral.600"),
      modes: { theme: { dark: { base: ref("colors.neutral.50"), secondary: ref("colors.neutral.200") } } },
    },
    border: { base: ref("colors.neutral.200"), modes: { theme: { dark: ref("colors.neutral.700") } } },
    focus: { base: ref("colors.accent"), modes: { theme: { dark: ref("colors.accent.hover") } } },

    // The tone a component paints with: one mode-first table on the `tone` mode (Q236). The default value
    // (`accent`) is the group's own base and children; each other tone reads in one place. No theme entries here,
    // so no pairs are needed: dark comes through the tokens it reads.
    tone: {
      base: ref("colors.accent"),
      "fill-hover": ref("colors.accent.hover"),
      "fill-pressed": ref("colors.accent.pressed"),
      "on-fill": ref("colors.accent.on"),
      tint: ref("colors.accent.subtle"),
      "tint-hover": ref("colors.accent.subtle-hover"),
      "tint-pressed": ref("colors.accent.subtle-pressed"),
      text: ref("colors.accent.text"),
      line: ref("colors.accent"),
      modes: {
        tone: {
          neutral: {
            base: ref("colors.surface.inverse"),
            "fill-hover": ref("colors.surface.inverse-hover"),
            "fill-pressed": ref("colors.surface.inverse-pressed"),
            "on-fill": ref("colors.surface"),
            tint: ref("colors.surface.raised"),
            "tint-hover": ref("colors.neutral.100"),
            "tint-pressed": ref("colors.neutral.200"),
            text: ref("colors.text"),
            line: ref("colors.border"),
          },
          danger: {
            base: ref("colors.danger"),
            "fill-hover": ref("colors.danger.hover"),
            "fill-pressed": ref("colors.danger.pressed"),
            "on-fill": ref("colors.danger.on"),
            tint: ref("colors.danger.subtle"),
            "tint-hover": ref("colors.danger.subtle-hover"),
            "tint-pressed": ref("colors.danger.subtle-pressed"),
            text: ref("colors.danger.text"),
            line: ref("colors.danger"),
          },
        },
      },
    },
  },

  // ---- typography ----------------------------------------------------------------------------------------------
  typography: {
    fontFamily: {
      base: "Inter, ui-sans-serif, system-ui, sans-serif",
      mono: "'JetBrains Mono', ui-monospace, monospace",
    },
    fontWeight: { base: 400, medium: 500, semibold: 600 },
    lineHeight: { base: 1.5, snug: 1.25 },
    // A modular scale (ADR 0002 decision 9): the steps read the curve's values; `ratio` and `px` print as tokens only under `live: true`, which this theme does not set.
    // Unit settings sit next to the slot's tokens (decision 6), read by the kind, never tokens themselves.
    fontSize: {
      unit: "rem",
      base: 16,
      scale: "major-third", // the modular curve, steps xs…2xl, anchor md, precision 0 (Q274)
      // the theme-wide `size` mode: sm reads sm, md and lg read md (Diffract's table, lg = md)
      control: { base: ref("typography.fontSize.md"), modes: { size: { sm: ref("typography.fontSize.sm") } } },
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
      scale: { "2xs": 1, xs: 2, sm: 3, md: 4, lg: 6, xl: 8, "2xl": 12 }, // a step → factor map: the multiples curve (Q274)
      "control-x": { base: ref("layout.spacing.md"), modes: { size: { sm: ref("layout.spacing.sm"), lg: ref("layout.spacing.lg") } } },
      "control-y": { base: ref("layout.spacing.xs"), modes: { size: { lg: ref("layout.spacing.sm") } } },
      "control-gap": ref("layout.spacing.xs"),
    },
    sizes: {
      base: 20,
      "control-sm": 32,
      "control-md": 40,
      "control-lg": 48,
      control: { base: ref("layout.sizes.control-md"), modes: { size: { sm: ref("layout.sizes.control-sm"), lg: ref("layout.sizes.control-lg") } } },
    },
  },

  // ---- borders, effects, animation ----------------------------------------------------------------------------
  borders: {
    radius: {
      base: 8,
      sm: 4, md: 8, lg: 12, full: 9999,
      control: { base: ref("borders.radius.md"), modes: { size: { sm: ref("borders.radius.sm") } } },
    },
    width: { base: 1, thin: 1, thick: 2 },
  },
  effects: {
    opacity: { base: 1, disabled: 0.45 },
    // Structured shadow values: one layer or a list; the colour is always { ref } (ADR 0002 decision 7).
    shadow: {
      base: { offsetX: 0, offsetY: 4, blur: 8, spread: -2, color: ref("colors.neutral.ink-10") },
      sm: [
        { offsetX: 0, offsetY: 1, blur: 2, spread: 0, color: ref("colors.neutral.ink-6") },
        { offsetX: 0, offsetY: 1, blur: 3, spread: 0, color: ref("colors.neutral.ink-10") },
      ],
      focus: { offsetX: 0, offsetY: 0, blur: 0, spread: 3, color: ref("colors.focus") },
    },
  },
  animation: {
    duration: { base: 200, fast: 100 },
    easing: { base: "cubic-bezier(0.2, 0, 0, 1)" },
  },

  // ---- components (ADR 0004) -----------------------------------------------------------------------------------
  components: {
    button: {
      $description: "Diffract's button: three kinds, a group position, a leading icon.",
      // Axis-value content (Q263): each value of a component axis holds what it changes, written on the axis's part
      // (`root`); the first value is the default. It expands to `when` entries on `{ axis: { kind: … } }`, and a
      // value's own state keys nest under it (Q275, Q237): `kind=soft:hover`. No `nests: true`: a button doesn't sit inside
      // a button, so the icon's `within` read prints plain (ADR 0004 decision 4, Q255).
      axes: {
        kind: {
          solid: {}, // the default kind: it adds nothing to the part's base and states
          soft: {
            css: { background: ref("colors.tone.tint"), color: ref("colors.tone.text") },
            states: {
              hover: { css: { background: ref("colors.tone.tint-hover") } },
              active: { css: { background: ref("colors.tone.tint-pressed") } },
              pressed: { css: { background: ref("colors.tone"), color: ref("colors.tone.on-fill") } },
            },
          },
          outline: {
            css: { background: "transparent", borderColor: ref("colors.tone.line"), color: ref("colors.tone.text") },
            states: {
              hover: { css: { background: ref("colors.tone.tint") } },
              active: { css: { background: ref("colors.tone.tint-hover") } },
              pressed: { css: { background: ref("colors.tone.tint-pressed") } },
            },
          },
        },
        // position in a button group: Diffract's `position` mode became a component axis; an optional axis lists a
        // value that prints nothing as its default (ADR 0004 decision 1)
        position: {
          none: {},
          first: { css: { borderStartEndRadius: 0, borderEndEndRadius: 0 } },
          middle: { css: { borderRadius: 0, marginInlineStart: tokens`calc(-1 * ${ref("borders.width.thin")})` } },
          last: { css: { borderStartStartRadius: 0, borderEndStartRadius: 0, marginInlineStart: tokens`calc(-1 * ${ref("borders.width.thin")})` } },
        },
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
          // State keys sit in a `states` group (Q263, Q448): the part's own states, for every kind (each expands to a
          // `when` entry on the state); a kind's own state keys (soft, outline) outrank them by key count.
          states: {
            hover: { css: { background: ref("colors.tone.fill-hover") } },
            active: { css: { background: ref("colors.tone.fill-pressed") } },
            focusVisible: { css: { outline: "none", boxShadow: ref("effects.shadow.focus"), zIndex: 1 } },
            // `disabled` is a core state: `:disabled`, `[disabled]` or `aria-disabled` (ADR 0004 decision 5, Q276). It
            // stops the part's own hover and active (Q238), so it needs only what disabled changes; a disabled,
            // pressed toggle shows pressed paint, dimmed.
            disabled: { css: { opacity: ref("effects.opacity.disabled"), cursor: "not-allowed" } },
            // `pressed` is a core state, so it is a key too (Q233, Q275)
            pressed: { css: { background: ref("colors.tone.fill-pressed") } },
          },
          when: [
            // an accessibility environment: not a single state, so `when` (prints in refract.env.parts)
            when(env("reduced-motion"), { css: { transitionDuration: "0ms" } }),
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
            // a `within` read of this component's own root: plain ancestor form (no `nests`), with the root's `disabled`
            // members negated inside the subject (ADR 0004 decision 4, question 208)
            when(within("root", hover), { css: { transform: "translateX(2px)" } }),
            when(env("reduced-motion"), { css: { transitionDuration: "0ms" } }),
          ],
        },
      },
    },
  },

  // ---- globals (ADR 0002 decision 13, ADR 0004 decision 9) -----------------------------------------------------
  globals: {
    reset: "reset",
    // the page colour, opt-in (ADR 0002 d13, ADR 0003 d6): root and every [data-df-theme] element
    themeSurface: { color: ref("colors.text"), background: ref("colors.surface") },
    elements: {
      body: {
        css: {
          margin: 0,
          fontFamily: ref("typography.fontFamily"),
          lineHeight: ref("typography.lineHeight"),
        },
      },
    },
  },
});
