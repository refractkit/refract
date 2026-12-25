# Effects

Effects are the depth and layering of your theme: shadows, opacity, z-index, blur and gradients. Each value you write under `effects` prints as a CSS [variable](../start/glossary.md#rule-glossary-token) such as `--acme-shadow-md`, and a mixin bundles them for a part, such as a card that lifts on hover. You need this page when your theme has shadows, a stack order or gradients. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | solo, by hand ([persona 1](your-path.md#solo-by-hand-persona-1)) | opacity and stacking numbers, one shadow, and a scale of shadows |
| [Generated](#generated) | solo with seeds ([persona 2](your-path.md#solo-with-seeds-persona-2)) | scales of opacity, stacking and blur from a seed, and shadow colours made from the ink |
| [Team](#team) | small and product teams ([personas 3–4](your-path.md#small-team-persona-3)) | shadows and stacking named for their use, a darker shadow in dark, a lift mixin, gradients |
| [Advanced](#advanced) | design-system and UI-library teams ([personas 5–6](your-path.md#design-system-team-persona-5)) | a different shadow shape per mode, a flat brand |

Read down to the level that fits and stop there; [Your path](your-path.md#the-four-levels) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You write every value. Nothing is generated.

### Opacity and stacking order

Opacity is a number between 0 and 1. `zIndex` is the stacking order, a whole number; it prints as `--acme-z-…`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  effects: {
    opacity: { muted: 0.6, disabled: 0.4 },
    zIndex: { raised: 10, modal: 100 },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-opacity-muted: 0.6;
  --acme-opacity-disabled: 0.4;
  --acme-z-raised: 10;
  --acme-z-modal: 100;
}
```

Use them in your CSS:

```css
.modal {
  z-index: var(--acme-z-modal);
}
```

### One shadow

A shadow is written as its parts, not as a CSS string: an offset, a blur, and a colour. The colour is the ink at some opacity, so the shadow stays a tint of your ink. `alpha` makes it.

```ts theme
import { alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117" },
  effects: {
    // y offset 2, blur 4, the ink at 10 % opacity
    shadow: { offsetY: 2, blur: 4, color: alpha("colors.ink", 0.1) },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-shadow: 0 2px 4px oklch(0.1773 0.0133 264.1497 / 0.1);
}
```

### A scale of shadows

Name the steps. A list is several layers, which makes a softer shadow, and `inset: true` turns a shadow inward.

```ts theme
import { alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117" },
  effects: {
    shadow: {
      sm: { offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) },
      // a list is several layers
      md: [
        { offsetY: 2, blur: 4, color: alpha("colors.ink", 0.1) },
        { offsetY: 4, blur: 12, color: alpha("colors.ink", 0.1) },
      ],
      inner: { offsetY: 1, blur: 2, inset: true, color: alpha("colors.ink", 0.1) },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-shadow-sm: 0 1px 2px oklch(0.1773 0.0133 264.1497 / 0.1);
  --acme-shadow-md: 0 2px 4px oklch(0.1773 0.0133 264.1497 / 0.1), 0 4px 12px oklch(0.1773 0.0133 264.1497 / 0.1);
  --acme-shadow-inner: inset 0 1px 2px oklch(0.1773 0.0133 264.1497 / 0.1);
}
```

<!-- level: generated personas=2 -->
## Generated

You give a seed. Refract makes the rest.

### Scales from a seed

Opacity, `zIndex` and `blur` take a `base` and a `scale` of factors, as spacing does. Steps of your own (`below`, `none`) sit beside the scale.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  effects: {
    opacity: { base: 0.8, scale: { strong: 1, muted: 0.75, faint: 0.5 } },
    zIndex: { base: 10, scale: { raised: 1, overlay: 10, top: 100 }, below: -1 },
    blur: { base: 4, scale: { sm: 1, md: 2, lg: 4 }, none: 0 },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-opacity: 0.8;
  --acme-opacity-strong: 0.8;
  --acme-opacity-muted: 0.6;
  --acme-opacity-faint: 0.4;
  --acme-z: 10;
  --acme-z-raised: 10;
  --acme-z-overlay: 100;
  --acme-z-top: 1000;
  --acme-z-below: -1;
  --acme-blur: 4px;
  --acme-blur-sm: 4px;
  --acme-blur-md: 8px;
  --acme-blur-lg: 16px;
  --acme-blur-none: 0px;
}
```

### Shadow colours made from the ink

When several shadows use one colour, give it a token. Here the ink is made at three strengths with `alpha`, and each layer of each shadow reads one. A change of the ink reaches every shadow at the next build.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    ink: "#0e1117",
    // one colour at three strengths, shared by the shadows
    shadow: { soft: alpha("colors.ink", 0.08), medium: alpha("colors.ink", 0.16), strong: alpha("colors.ink", 0.24) },
  },
  effects: {
    shadow: {
      sm: { offsetY: 1, blur: 2, color: ref("colors.shadow.soft") },
      md: [
        { offsetY: 2, blur: 4, color: ref("colors.shadow.soft") },
        { offsetY: 4, blur: 12, color: ref("colors.shadow.medium") },
      ],
      lg: [
        { offsetY: 8, blur: 16, color: ref("colors.shadow.medium") },
        { offsetY: 24, blur: 48, color: ref("colors.shadow.strong") },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-color-shadow-soft: oklch(0.1773 0.0133 264.1497 / 0.08);
  --acme-color-shadow-medium: oklch(0.1773 0.0133 264.1497 / 0.16);
  --acme-color-shadow-strong: oklch(0.1773 0.0133 264.1497 / 0.24);
  --acme-shadow-sm: 0 1px 2px var(--acme-color-shadow-soft);
  --acme-shadow-md: 0 2px 4px var(--acme-color-shadow-soft), 0 4px 12px var(--acme-color-shadow-medium);
  --acme-shadow-lg: 0 8px 16px var(--acme-color-shadow-medium), 0 24px 48px var(--acme-color-shadow-strong);
}
```

<!-- level: team personas=3,4 -->
## Team

The theme names what a shadow or a layer is for, a shadow follows the theme mode, and a mixin bundles effects for a part.

### Roles, and a darker shadow in dark

A role is a name that points at a step with `ref()`: `card` is `sm` today, and a change of mind is one line. `modal` sits at the `overlay` layer. A shadow colour may be a pair of a light and a dark value, because a shadow on a dark page needs more black to show. Every shadow that reads it follows. A pair works on opacity too.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    ink: "#0e1117",
    black: "#000000",
    // a pair: a soft shadow on light, a heavier black one on dark
    shadow: { soft: [alpha("colors.ink", 0.08), alpha("colors.black", 0.24)] },
  },
  effects: {
    shadow: {
      sm: { offsetY: 1, blur: 2, color: ref("colors.shadow.soft") },
      // roles: named for their use
      card: ref("effects.shadow.sm"),
    },
    opacity: { muted: 0.6, disabled: [0.4, 0.5] },
    zIndex: { overlay: 100, modal: ref("effects.zIndex.overlay") },
  },
} satisfies RawThemeInput;
```

Dark values are in the rule for the dark attribute; the media query and the other rules repeat them for the OS. The `--acme-theme-light` and `--acme-theme-dark` lines, and `var(--_,)`, are switches Refract uses; you never write them.

```css output
[data-acme-theme="dark"] {
  --acme-color-shadow-soft: oklch(0 0 0 / 0.24);
  --acme-shadow-sm: 0 1px 2px var(--acme-color-shadow-soft);
  --acme-shadow-card: var(--acme-shadow-sm);
  --acme-opacity-disabled: 0.5;
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

The light values and the roles are in `:root`:

```css output
:root {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-color-black: oklch(0 0 0);
  --acme-color-shadow-soft: oklch(0.1773 0.0133 264.1497 / 0.08);
  --acme-shadow-sm: 0 1px 2px var(--acme-color-shadow-soft);
  --acme-shadow-card: var(--acme-shadow-sm);
  --acme-opacity-muted: 0.6;
  --acme-opacity-disabled: 0.4;
  --acme-z-overlay: 100;
  --acme-z-modal: var(--acme-z-overlay);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}
```

### A mixin that lifts

A mixin under `effects.mixins` bundles declarations, and may use another mixin, a transition from `animation`, and states. `lift` is `elevated` plus a transition, and a deeper shadow on hover. A part pulls it in with `use`.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", shadow: { soft: alpha("colors.ink", 0.08), medium: alpha("colors.ink", 0.16) } },
  animation: {
    duration: { fast: 150 },
    easing: { out: "ease-out" },
    transitions: { shadow: { property: "boxShadow", duration: ref("animation.duration.fast"), timingFunction: ref("animation.easing.out") } },
  },
  effects: {
    shadow: {
      md: { offsetY: 2, blur: 4, color: ref("colors.shadow.soft") },
      lg: { offsetY: 8, blur: 16, color: ref("colors.shadow.medium") },
    },
    mixins: {
      elevated: { css: { boxShadow: ref("effects.shadow.md") } },
      lift: {
        use: ["effects.mixins.elevated"],
        css: { transition: ref("animation.transitions.shadow") },
        states: { hover: { css: { boxShadow: ref("effects.shadow.lg") } } },
      },
    },
  },
  components: { card: { use: ["effects.mixins.lift"] } },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  box-shadow: var(--acme-shadow-md);
  transition: var(--acme-transition-shadow);
}
```

The hover rule prints where the interactive states do:

```css output
@media (hover: hover) {
  .acme-card:where(:hover) {
    box-shadow: var(--acme-shadow-lg);
  }
}
```

```html
<div class="acme-card">Lifts on hover.</div>
```

### Gradients

A gradient is written as its parts: an angle (or `type: "radial"` and a shape) and stops that read colours. A list of them layers several. `alpha` makes a colour of the same hue more or less transparent, so a glow can fade to nothing.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", "brand-soft": "#ede9fe" },
  effects: {
    gradient: {
      brand: {
        angle: 135,
        stops: [
          { color: ref("colors.brand-soft"), position: 0 },
          { color: ref("colors.brand"), position: 1 },
        ],
      },
      // a glow that fades to the same colour, fully transparent
      glow: { type: "radial", shape: "circle", stops: [{ color: alpha("colors.brand", 0.4) }, { color: alpha("colors.brand", 0) }] },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-soft: oklch(0.9433 0.0284 294.5878);
  --acme-gradient-brand: linear-gradient(135deg, var(--acme-color-brand-soft) 0%, var(--acme-color-brand) 100%);
  --acme-gradient-glow: radial-gradient(circle, oklch(0.4907 0.2412 292.5809 / 0.4), oklch(0.4907 0.2412 292.5809 / 0));
}
```

<!-- level: advanced personas=5,6 -->
## Advanced

A shadow can change shape by mode, and a brand can take shadows away.

### A different shape in dark

A pair changes a colour. When dark needs another geometry, or a different number of layers, the shadow has a `modes` table. Here dark has one tight layer where light has two.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    ink: "#0e1117",
    black: "#000000",
    shadow: {
      soft: [alpha("colors.ink", 0.08), alpha("colors.black", 0.24)],
      medium: [alpha("colors.ink", 0.16), alpha("colors.black", 0.32)],
    },
  },
  effects: {
    shadow: {
      md: {
        base: [
          { offsetY: 2, blur: 4, color: ref("colors.shadow.soft") },
          { offsetY: 4, blur: 12, color: ref("colors.shadow.medium") },
        ],
        // in dark: one tighter layer, not two
        modes: { theme: { dark: { offsetY: 1, blur: 3, color: ref("colors.shadow.medium") } } },
      },
    },
  },
} satisfies RawThemeInput;
```

The two modes print the same line with their own value:

```css output
[data-acme-theme="light"] {
  --acme-color-shadow-soft: oklch(0.1773 0.0133 264.1497 / 0.08);
  --acme-color-shadow-medium: oklch(0.1773 0.0133 264.1497 / 0.16);
  --acme-shadow-md: 0 2px 4px var(--acme-color-shadow-soft), 0 4px 12px var(--acme-color-shadow-medium);
  --acme-theme-light: initial;
  --acme-theme-dark: var(--_,);
  color-scheme: light;
}

[data-acme-theme="dark"] {
  --acme-color-shadow-soft: oklch(0 0 0 / 0.24);
  --acme-color-shadow-medium: oklch(0 0 0 / 0.32);
  --acme-shadow-md: 0 1px 3px var(--acme-color-shadow-medium);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

### A flat brand

A [brand](../start/first-hour.md#a-brand-on-a-section) sets values only. `flat` sets a shadow step to `none`, and a role that points at the step follows. `tinted` changes the ink, so every shadow made from it follows.

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", shadow: { soft: alpha("colors.ink", 0.08), medium: alpha("colors.ink", 0.16) } },
  effects: {
    shadow: {
      md: [
        { offsetY: 2, blur: 4, color: ref("colors.shadow.soft") },
        { offsetY: 4, blur: 12, color: ref("colors.shadow.medium") },
      ],
      card: ref("effects.shadow.md"),
    },
  },
  brands: {
    // a flat brand has no shadows
    flat: { effects: { shadow: { md: "none" } } },
    tinted: { colors: { ink: "#1e1b4b" } },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="flat"] {
  --acme-color-ink: oklch(0.1773 0.0133 264.1497);
  --acme-color-shadow-soft: oklch(0.1773 0.0133 264.1497 / 0.08);
  --acme-color-shadow-medium: oklch(0.1773 0.0133 264.1497 / 0.16);
  --acme-shadow-md: none;
  --acme-shadow-card: var(--acme-shadow-md);
}

[data-acme-brand="tinted"] {
  --acme-color-ink: oklch(0.2573 0.0861 281.2883);
  --acme-color-shadow-soft: oklch(0.2573 0.0861 281.2883 / 0.08);
  --acme-color-shadow-medium: oklch(0.2573 0.0861 281.2883 / 0.16);
  --acme-shadow-md: 0 2px 4px var(--acme-color-shadow-soft), 0 4px 12px var(--acme-color-shadow-medium);
  --acme-shadow-card: var(--acme-shadow-md);
}
```

```html
<section data-acme-brand="flat">No shadows here.</section>
```

Moving from a design tool or another system? [DTCG import and export](../reference/dtcg-and-migrate.md) reads and writes these tokens. A [child theme](../start/glossary.md#rule-glossary-child-theme) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- A shadow with a spread, `{ offsetY: 4, blur: 6, spread: -8, color: … }`.
- A shadow on text or in a filter: a mixin with `textShadow: ref("effects.shadow.edge")`, or ``filter: tokens`drop-shadow(${ref("effects.shadow.edge")})` ``. A shadow with a spread cannot be read this way, and the build says so.
- A mode beyond the theme re-valuing a shadow, `modes: { contrast: { more: … } }` ([Modes](modes.md)).
- A backdrop blur mixin, ``backdropFilter: tokens`blur(${ref("effects.blur.md")})` ``, and a mixin with a z-index and a shadow for a modal.
- `globals: { reducedMotion: true }` to stop the transitions for visitors who ask for less motion.
- A mixin on a state, `states: { disabled: { css: { opacity: ref("effects.opacity.disabled") } } }`, and a part that uses it ([Components](components.md)).
