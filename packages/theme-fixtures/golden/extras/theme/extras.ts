// M1.T0.S6 and S8: the extras golden. The constructs the worked example (../../theme/theme.ts) leaves out, one small
// instance each, hand-traced to the design records (expected/TRACE.md). T0.S8 added the constructs of the later
// records to this same theme. Typed against the stand-in schema (../../types/stand-in.ts) until M1.T1's schema.
//
// Covers: breakpoints and a container (`at`, `container` entries, a part that establishes one), `sets`,
// `vars` / `local`, a live seed, `external` (and a live tree over it), an instance part, a `nests: true`
// component, and a moded part rule (a part declaration under a mode).
// T0.S8 adds: `states` and `at` groups, `{ any }`, axis value maps (per-part content, state keys in a value),
// `fontFaces`, container `$sizes` and `container: true`, `themeSurface`, the `reducedMotion` floor, a transition
// and an animation token, and a `fluid` scale.
// A coverage golden, not a teaching sample: it writes each construct in every spelling the records allow
// (`when` entries beside the `states` and `at` groups); the docs teach the groups.
import { alpha, at, defineTheme, mode, ref, when, within } from "../../types/builders.ts";

export default defineTheme({
  // A parent theme's variables, read with { external } (ADR 0002 decisions 3 and 6): printed with this prefix.
  external: { prefix: "host" },

  // One registry mode, short form: the first value is the default, nothing bound, no scheme (ADR 0003 decision 1).
  modes: { density: ["comfortable", "compact"] },

  // Declared, so no "implied by use" note (ADR 0002 decision 13, Q490). Min widths in px.
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  // One container with its own sizes; type defaults to inline-size (ADR 0002 decision 13). `$sizes` is the shared
  // scale of every container without `sizes`, here the one `container: true` names after `sheet` (Q431).
  containers: { $sizes: { sm: 384, md: 448 }, panel: { sizes: { sm: 320, md: 480 } } },

  colors: {
    // A live seed (ADR 0002 decision 5, ADR 0003 decision 4): the seed prints its resolved value, and every
    // derivation over it prints as relative colour over its variable.
    brand: {
      base: "oklch(55% 0.12 160)",
      live: true,
      soft: alpha("colors.brand", 0.15),
    },
    white: "#ffffff",
    ink: "#1a1a1a",
    // A parent theme's token (ADR 0002 decision 6): its value is unknown to the build.
    page: { external: "colors.surface" },
    // A derivation over an external alias stays live (ADR 0003 decision 4: "the same holds for external sources").
    veil: alpha("colors.page", 0.5),
  },

  typography: {
    fontFamily: { base: "Inter, system-ui, sans-serif", display: "'Inter Display', Inter, system-ui, sans-serif" },
    fontWeight: { base: 400, bold: 700 },
    // Font faces, keyed by family (ADR 0002 decision 9, Q481–Q484): the long form (a variable font's weight range,
    // preloaded, so the manifest lists it) and the one-line form (one face with defaults, weight 400).
    fontFaces: {
      Inter: { src: "/fonts/inter-var.woff2", weight: "100 900", preload: true },
      "Inter Display": "/fonts/inter-display.woff2",
    },
  },

  layout: {
    spacing: {
      base: 4,
      scale: { xs: 1, sm: 2, md: 4, lg: 6 },
      // Every step grows from its small end at the first breakpoint (sm, the default) to its large end at lg (ADR 0002
      // decision 9); a note names the defaulted end (expected/messages.json).
      fluid: { to: "lg", base: 5 },
      // A length with a table on `density` (ADR 0003 decision 3): a non-colour token on a user-flipped mode, so the
      // mode is padded (ADR 0003 decision 4, "Padding").
      gap: { base: ref("layout.spacing.md"), modes: { density: { compact: ref("layout.spacing.sm") } } },
    },
  },

  animation: {
    duration: { base: 200, fast: 120 },
    easing: { base: "cubic-bezier(0.2, 0, 0, 1)" },
    // A keyframes token (ADR 0008 decision 3, Q394): flat steps, printed as an `@keyframes` at-rule.
    keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } },
    // An animation token (Q391), the commonest case: duration and timingFunction default to the groups' `base`.
    animations: { "fade-in": { keyframes: "fade-in" } },
    // A transition token (Q381, Q392).
    transitions: {
      fade: { property: "opacity", duration: ref("animation.duration.fast"), timingFunction: ref("animation.easing") },
    },
  },

  components: {
    // A container, component-local variables, breakpoint and container entries, and a moded part rule.
    card: {
      // A value map whose value holds per-part content under `parts` (ADR 0004 decision 1, Q398, Q571): `root` re-sets a component
      // variable, `header` compiles to an entry reading the root's attribute.
      axes: {
        size: { md: {}, sm: { parts: { root: { vars: { pad: ref("layout.spacing.sm") } }, header: { css: { fontSize: "0.875rem" } } } } },
      },
      parts: {
        root: {
          // establishes the `panel` container for its descendants (ADR 0004 decision 2)
          container: "panel",
          // a component-local variable, set on root and inherited by the parts inside it (ADR 0001 §4)
          vars: { pad: ref("layout.spacing.md") },
          css: { display: "grid", background: ref("colors.page") },
        },
        header: {
          css: { paddingInline: { local: "pad" }, paddingBlock: ref("layout.spacing.sm") },
          when: [
            // below sm (upper-exclusive, Q422)
            when({ at: { max: "sm" } }, { css: { paddingInline: ref("layout.spacing.xs") } }),
            // a moded part rule: a declaration that depends on a mode becomes a variable on the part (ADR 0003 d5)
            when(mode({ density: "compact" }), { css: { paddingBlock: ref("layout.spacing.xs") } }),
            // any of several states (Q491): the root hovered or holding focus
            when(within("root", { state: { any: ["hover", "focusWithin"] } }), { css: { color: ref("colors.brand") } }),
          ],
          // the `at` group, a breakpoint key (Q425, Q448)
          at: { lg: { css: { paddingInline: ref("layout.spacing.lg") } } },
        },
        body: {
          css: { display: "block", padding: { local: "pad" } },
          when: [
            when(at("md"), { css: { display: "flex" } }),
            // the nearest ancestor establishing `panel` is the card's root (Q432)
            when({ container: { panel: "md" } }, { css: { gap: ref("layout.spacing.md") } }),
          ],
        },
      },
    },

    // A component that can sit inside itself: its same-component `within` reads print the child chain (ADR 0004 d4).
    menu: {
      nests: true,
      axes: { kind: { plain: {}, inset: {} } },
      parts: {
        root: { css: { display: "grid", background: ref("colors.veil"), animation: ref("animation.animations.fade-in") } },
        item: {
          css: { paddingInline: ref("layout.spacing.sm") },
          when: [when(within("root", { axis: { kind: "inset" } }), { css: { paddingInline: ref("layout.spacing.lg") } })],
        },
      },
    },

    // `sets` fixes a mode for the part's subtree (ADR 0003 decision 6): inside it, `layout.spacing.gap` is 8px.
    toolbar: {
      parts: {
        root: { sets: { density: "compact" }, css: { display: "flex", gap: ref("layout.spacing.gap") } },
      },
    },

    // The child of the instance part below; it knows nothing of it.
    // State keys in a `states` group (Q263, Q448), and an axis value map whose value holds a state key (Q275).
    button: {
      axes: {
        tone: { neutral: {}, accent: { css: { background: ref("colors.brand.soft") }, states: { hover: { css: { background: ref("colors.brand") } } } } },
      },
      parts: {
        root: {
          element: "button",
          css: {
            paddingInline: ref("layout.spacing.md"),
            background: ref("colors.brand"),
            color: ref("colors.white"),
            fontFamily: ref("typography.fontFamily"),
            fontWeight: ref("typography.fontWeight.bold"),
            transition: ref("animation.transitions.fade"),
          },
          states: {
            hover: { css: { background: ref("colors.brand.soft") } },
            focusVisible: { css: { outlineOffset: "2px" } },
            // a `disabled` entry stops the part's own hover (Q238)
            disabled: { css: { opacity: 0.5 } },
          },
        },
      },
    },

    // An instance part: the parent's part placed on a nested component's root (ADR 0005 decision 4).
    rail: {
      parts: {
        root: { element: "nav", css: { display: "flex", flexDirection: "column" } },
        item: { instance: "button", css: { marginBlockStart: "auto" } },
      },
    },

    // `container: true` establishes a container named after the component, on the shared `$sizes` (Q431); a part
    // inside reads it through the `at` group's `@<container>/<size>` key (Q431, Q448).
    sheet: {
      parts: {
        root: { container: true, css: { display: "grid" } },
        title: {
          css: { fontFamily: ref("typography.fontFamily.display") },
          at: { "@sheet/md": { css: { paddingInline: ref("layout.spacing.md") } } },
        },
      },
    },

    // A responsive axis (Q399, Q426, Q530, Q534): `$responsive` limits the breakpoint attributes to `md` and `lg`;
    // from its breakpoint up the attribute wins, each value declaring every property the axis sets.
    badge: {
      axes: {
        size: {
          $responsive: ["md", "lg"],
          compact: {},
          cozy: { css: { paddingInline: ref("layout.spacing.md") } },
          roomy: {
            css: { fontWeight: ref("typography.fontWeight.bold") },
            states: { hover: { css: { fontWeight: ref("typography.fontWeight") } } },
          },
        },
      },
      parts: {
        root: {
          css: { display: "inline-flex", paddingInline: ref("layout.spacing.sm") },
          // the base's own `at` entry: the breakpoint rules restate it (Q539)
          at: { lg: { css: { paddingInline: ref("layout.spacing.lg") } } },
        },
      },
    },

    // `$responsive: true` (every breakpoint) over a base shorthand and a value longhand (Q540, step 67c): the
    // breakpoint rules restate the base's `padding` first, then the value's `padding-inline`.
    tag: {
      axes: { fit: { $responsive: true, snug: {}, airy: { css: { paddingInline: ref("layout.spacing.lg") } } } },
      parts: { root: { css: { display: "inline-block", padding: ref("layout.spacing.sm") } } },
    },
  },

  globals: {
    // The page colour, opt-in (Q307): with no theme mode (no mode declares `scheme`), it prints on the root only.
    themeSurface: { color: ref("colors.ink"), background: ref("colors.page") },
    // The reduced-motion floor (Q384, Q388, Q410).
    reducedMotion: true,
  },
});
