# Effects
<!-- template: concept -->

The depth and layering of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token): shadows, opacity, stacking order, blur and gradients.

Write a shadow as its parts, in the colour of your ink, and every shadow stays a tint of it: change the ink once and each shadow follows, and a darker shadow in dark mode is one more value. A mixin bundles effects for a part, such as a card that lifts on hover.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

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
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the sm and md shadows"
<div style="display:flex; gap:24px; padding:16px; background:#f3f4f6">
  <div style="width:96px; height:56px; border-radius:8px; background:#ffffff; color:#374151; font:12px system-ui; padding:6px; box-sizing:border-box; box-shadow:var(--acme-shadow-sm)">sm</div>
  <div style="width:96px; height:56px; border-radius:8px; background:#ffffff; color:#374151; font:12px system-ui; padding:6px; box-sizing:border-box; box-shadow:var(--acme-shadow-md)">md</div>
</div>
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a shadow in your own CSS by its variable: `box-shadow: var(--acme-shadow-md)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `opacity`, `zIndex` | [opacity and stacking numbers](#opacity-and-stacking-order) | Start |
| `shadow` | [one shadow, a scale of shadows and inset shadows](#shadows) | Start |
| `base` and `scale`, `blur` | [scales of opacity, stacking and blur from a seed](#scales-from-a-seed) | Generated |
| `alpha` | [shadow colours made from the ink](#tint-shadows-from-the-ink) | Generated |
| a role: `card: ref(...)`, a pair | [shadows and layers named for their use, a darker shadow in dark](#name-a-shadow-for-its-use-and-darken-it-in-dark) | Team |
| `apply`, `boxShadow: [ref, ref]` | [a shadow, a blur or a layer on a part, as a word or a list](#put-a-shadow-on-a-part) | Start |
| `mixins` | [a mixin that lifts a card on hover](#lift-a-card-on-hover) | Team |
| `gradient` | [linear and radial gradients](#gradients) | Team |
| `brands` | [a flat or tinted brand](#flatten-a-brand) | Advanced |
| `modes: { theme: { dark } }` | [a different shadow shape in dark](#change-the-shape-of-a-shadow-in-dark) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Functions: [`alpha`](../reference/functions.md#alpha) on a shadow colour; [`multiply`](../reference/functions.md#multiply), [`add`](../reference/functions.md#add) and [`round`](../reference/functions.md#round) on an opacity, a z-index or a blur (a blur adds a length, `add("effects.blur", "2px")`); [`pow`](../reference/functions.md#pow) on an opacity or a z-index only.
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): `{ var }` on an opacity, a z-index or a blur; ``tokens`…` `` and `{ literal }` on a blur only.
- Modes and widths: a light and dark pair on an opacity, a z-index, a blur or a shadow's colour (a list on a shadow is layers, not a pair: use a `modes` table for another shadow in dark); a [`modes` table](modes.md) and an [`at` entry](breakpoints.md#change-a-token-at-a-width) on any token here.
- [Mixins](#mixins), and `when` on a part that reads a token.
- Notes: `$description` on a token ([Add a note to a token](anatomy.md#add-a-note-to-a-token)); on a shadow it needs the base form (see [Write a shadow](#write-a-shadow)).

<!-- level: start personas=1 -->
## Opacity and stacking order

Opacity is a number between 0 and 1, never a percent string (`1.5` and `"50%"` are errors). `zIndex` is the stacking order, a whole number, negative allowed; it prints as `--acme-z-…`. A scale of either rounds its steps (opacity to two places, a z-index to a whole number).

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

Read one in your CSS: `z-index: var(--acme-z-modal)`.

<!-- level: start personas=1 -->
## Shadows

A shadow is written as its parts, in the colour of your ink, so a change of the ink reaches every shadow.

### Write a shadow

A shadow is written as its parts, not as a CSS string: an offset, a blur, and a colour. The colour is the ink at some opacity, so the shadow stays a tint of your ink; `alpha` ([Functions](../reference/functions.md#alpha)) makes it. The example at the top is a scale: name the steps, give a list for several layers (a softer shadow), and `inset: true` turns a shadow inward: `inner: { offsetY: 1, blur: 2, inset: true, color: alpha("colors.ink", 0.1) }` prints `inset 0 1px 2px …`. One shadow with no step is `shadow: { offsetY: 2, blur: 4, color: alpha("colors.ink", 0.1) }`, printed as `--acme-shadow: 0 2px 4px oklch(0.1773 0.0133 264.1497 / 0.1)`.

The keys of one layer:

| Key | Takes | Default |
| --- | --- | --- |
| `offsetX` | a number (px), a CSS length string (`"0.5rem"`) or a `ref()` to a length token | 0 |
| `offsetY` | the same | none: required |
| `blur` | the same, from 0 | none: required |
| `spread` | the same; negative shrinks | 0 |
| `color` | a `ref()` to a colour, a function such as `alpha(…)`, `"transparent"` or `"currentColor"` | none: required |
| `inset` | `true` for an inner shadow | `false` |

A layer with no `offsetY` or no `blur` stops the build, even when the offset is `0`: write `offsetY: 0`. A length string, such as `"calc(1px + 1px)"` or `"clamp(1px, 0.1vw, 3px)"`, prints as written.

A layer without them is an error ([A shadow with no blur](#a-shadow-with-no-blur)).

`{ offsetX: 3, offsetY: ref("layout.spacing.sm"), blur: "0.5rem", spread: 1, color: ref("colors.brand") }` prints `3px var(--acme-spacing-sm) 0.5rem 1px var(--acme-color-brand)`. A colour written as a hex, `rgb()` or any other literal is an error: give the colour a token first (`colors.ink: "#000"`) and write `ref("colors.ink")` ([A literal colour in a shadow](#a-literal-colour-in-a-shadow)). A gradient's stop takes the same colours.

Also:

- A shadow with a spread, `{ offsetY: 4, blur: 6, spread: -8, color: … }`.
- A note on a shadow, `$description`, goes beside the shadow in its `base` form: `md: { base: { offsetY: 2, blur: 4, color: … }, $description: "The card shadow" }`. Written beside the layer keys it is an error, `shape.unknown-key` ("unknown key in a shadow layer"). The same holds for a gradient (`{ base: { stops: … }, $description }`) and an animation.

### Put a shadow on a part

Read a shadow in a part's `css` with `ref()`, or write it as a word in `apply`. The words that read effects:

| Word | Prints | Reads |
| --- | --- | --- |
| `shadow-md` | `box-shadow` | the `md` shadow; bare `shadow` reads the shadow named `base` |
| `shadow-none` | `box-shadow: none` | no token |
| `text-shadow-md` | `text-shadow` | the `md` shadow |
| `drop-shadow-md` | `filter: drop-shadow(…)` | the `md` shadow |
| `blur-md` | `filter: blur(…)` | the `md` step of `effects.blur` |
| `backdrop-blur-md` | `backdrop-filter: blur(…)`, and the `-webkit-` form | the `md` step of `effects.blur` |
| `z-modal`, `z-auto` | `z-index` | the `modal` step of `effects.zIndex`, or `auto` |

`blur-…` and `drop-shadow-…` both set `filter`, so one part cannot take both words (`condition.duplicate`). A list of shadows in a part's `css` prints one comma-separated value, and `boxShadow: [ref("effects.shadow.md"), ref("effects.shadow.edge")]` layers two shadows of two names. The same list form works for `transition` and `animation` ([Animation](animation.md)).

```ts theme
import { ref, alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117" },
  effects: {
    blur: { md: 8 },
    zIndex: { modal: 100 },
    shadow: {
      base: { offsetY: 1, blur: 2, color: alpha("colors.ink", 0.1) },
      md: { offsetY: 2, blur: 4, color: alpha("colors.ink", 0.1) },
      edge: { offsetY: 1, blur: 1, color: alpha("colors.ink", 0.3) },
    },
  },
  components: {
    card: { apply: "shadow-md z-modal" },
    plain: { apply: "shadow" },
    flat: { apply: "shadow-none" },
    title: { apply: "text-shadow-edge" },
    glow: { apply: "drop-shadow-md" },
    frost: { apply: "backdrop-blur-md" },
    over: { apply: "z-auto" },
    double: { css: { boxShadow: [ref("effects.shadow.md"), ref("effects.shadow.edge")] } },
  },
} satisfies RawThemeInput;
```

```css output
.acme-card {
  box-shadow: var(--acme-shadow-md);
  z-index: var(--acme-z-modal);
}

.acme-plain {
  box-shadow: var(--acme-shadow);
}

.acme-flat {
  box-shadow: none;
}

.acme-title {
  text-shadow: var(--acme-shadow-edge);
}

.acme-glow {
  filter: drop-shadow(var(--acme-shadow-md));
}

.acme-frost {
  -webkit-backdrop-filter: blur(var(--acme-blur-md));
  backdrop-filter: blur(var(--acme-blur-md));
}

.acme-over {
  z-index: auto;
}

.acme-double {
  box-shadow: var(--acme-shadow-md), var(--acme-shadow-edge);
}
```

The [words](../reference/values.md#the-apply-words) are listed with every other family on [Utility words](utilities.md).

### Tint shadows from the ink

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

```html preview caption="the shadows sm, md and lg"
<div style="display:flex; gap:24px; flex-wrap:wrap; padding:24px 24px 80px; background:#f3f4f6">
  <div style="width:80px; height:52px; border-radius:8px; background:#fff; color:#374151; font:12px system-ui; padding:6px; box-sizing:border-box; box-shadow:var(--acme-shadow-sm)">sm</div>
  <div style="width:80px; height:52px; border-radius:8px; background:#fff; color:#374151; font:12px system-ui; padding:6px; box-sizing:border-box; box-shadow:var(--acme-shadow-md)">md</div>
  <div style="width:80px; height:52px; border-radius:8px; background:#fff; color:#374151; font:12px system-ui; padding:6px; box-sizing:border-box; box-shadow:var(--acme-shadow-lg)">lg</div>
</div>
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

### Name a shadow for its use, and darken it in dark

A role is a name that points at a step with `ref()`: `card` is `sm` today, and a change of mind is one line. `modal` sits at the `overlay` layer. A shadow colour may be a pair of a light and a dark value, because a shadow on a dark page needs more black to show. Every shadow that reads it follows. A pair works on opacity and on `zIndex` too. A shadow written as a list of two layers is two layers drawn together, never a light and dark pair: two layers that differ only in colour get `value.shadow-pair` ("this shadow is two layers that differ only in colour: a list draws both, it is not a light and dark pair; a pair? use a colour pair or a `theme` table"), and the fix is a colour pair, as here.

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

Dark values are in the rule for the dark attribute; the media query and the other rules repeat them for the OS. The `--acme-theme-light` and `--acme-theme-dark` lines, and `var(--_,)`, are [mode switches](../adapters/css/your-css.md#the-mode-switches).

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

### Change the shape of a shadow in dark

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

The dark rule prints the same line with its own value (the light rule holds the two layers):

```css output
[data-acme-theme="dark"] {
  --acme-color-shadow-soft: oklch(0 0 0 / 0.24);
  --acme-color-shadow-medium: oklch(0 0 0 / 0.32);
  --acme-shadow-md: 0 1px 3px var(--acme-color-shadow-medium);
  --acme-theme-light: var(--_,);
  --acme-theme-dark: initial;
  color-scheme: dark;
}
```

Also:

- A shadow changes by width with `at`, like any token ([Breakpoints](breakpoints.md#change-a-token-at-a-width)).
- A mode beyond the theme re-valuing a shadow, `modes: { contrast: { more: … } }` ([Modes](modes.md)).

<!-- level: generated personas=2 -->
## Scales from a seed

Opacity, `zIndex` and `blur` take a `base` and a `scale` of factors, as spacing does (a scale may also be a named ratio or a number: [Values](../reference/values.md#values-typography-fontSize-scale)). Steps of your own (`below`, `none`) sit beside the scale.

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

Also:

- `live: true` beside `base` and `scale` prints each step as an expression over the base, so setting the base in CSS moves every step (see [live](../start/glossary.md#rule-glossary-live)); a scale that rounds (opacity, z-index) raises the browser floor to Chrome 125 and Firefox 118. `scale` takes every form it takes elsewhere ([Values](../reference/values.md#values-typography-fontSize-scale)).
- A blur is a length, and [`unit`](../reference/values.md#values-effects-blur-unit) sets the unit it prints in: `blur: { base: 4, unit: "rem", scale: { sm: 1, md: 2 } }` prints `0.25rem` and `0.5rem` (`rootSize` says what `1rem` is).
- A `live` blur with a named ratio also prints `--acme-blur-ratio` and `--acme-blur-px`; set either in CSS and every step follows.
- The same with words: `apply: "shadow-md opacity-muted z-raised"` ([the words](../reference/values.md#the-apply-words), [Utility words](utilities.md)).

<!-- level: team personas=3,4 -->
## Mixins

A mixin bundles declarations, so a part states them once.

### Lift a card on hover

A mixin under `effects.mixins` bundles declarations, and may use another mixin, a transition from `animation` (its easing is a [keyword or a curve](../reference/values.md#values-animation-easing)), and states. `lift` is `elevated` plus a transition, and a deeper shadow on hover. A part pulls it in with `use` (`<div class="acme-card">`).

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

Also:

- A shadow on text or in a filter: a mixin with `textShadow: ref("effects.shadow.edge")`, or ``filter: tokens`drop-shadow(${ref("effects.shadow.edge")})` ``. A shadow with a spread cannot be read this way, and the build says so.
- A backdrop blur mixin, ``backdropFilter: tokens`blur(${ref("effects.blur.md")})` ``, and a mixin with a z-index and a shadow for a modal.
- `globals: { reducedMotion: true }` to stop the transitions for visitors who ask for less motion.
- A mixin on a state, `states: { disabled: { css: { opacity: ref("effects.opacity.disabled") } } }`, and a part that uses it ([Components](components.md)).

<!-- level: team personas=3,4 -->
## Gradients

A gradient is written as its parts: an angle (or `type: "radial"` and a shape) and stops that read colours. A list of them layers several. `alpha` makes a colour of the same hue more or less transparent, so a glow can fade to nothing.

| Key | Takes | What it does |
| --- | --- | --- |
| `type` | `"linear"`, `"radial"` or `"conic"` | prints `linear-gradient(…)`, `radial-gradient(…)` or `conic-gradient(…)`; not written: `linear` |
| `shape` | `"circle"` or `"ellipse"` | the form of a `radial` gradient; not written: the CSS default, `ellipse` |
| `angle` | degrees | the direction of a `linear` gradient; on `conic` it is where the sweep starts (`from 90deg`); not allowed on `radial` |
| `position` | `[x, y]`, percents | the centre of a `radial` or `conic` gradient (`at 20% 30%`); not allowed on `linear` |
| `stops` | a list of two or more | each stop has a `color` and a `position` from 0 to 1, in order, printed as a percent (`0.5` is `50%`) |
| a stop's `color` | a `ref()` to a colour, or `"transparent"` or `"currentColor"` | the colour at that stop (`"inherit"` is refused: a CSS-wide keyword, not a colour) |

Each is in [Values](../reference/values.md#values-effects-gradient-type); a radial gradient's [`shape`](../reference/values.md#values-effects-gradient-shape) is `"circle"` or `"ellipse"`. A whole gradient or shadow may be `"none"`, which prints as `none` ([Values](../reference/values.md#values-effects-shadow)).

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

### Put a gradient on a part

A gradient is a variable that holds the whole `linear-gradient(…)`, and the property that reads it is `backgroundImage`: write it in a part's `css` with `ref()`. No `apply` word reads a gradient (`bg-gradient-brand` is an error, because `bg` reads colours).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", soft: "#ede9fe" },
  effects: {
    gradient: {
      brand: {
        angle: 135,
        stops: [
          { color: ref("colors.soft"), position: 0 },
          { color: ref("colors.brand"), position: 1 },
        ],
      },
      sun: {
        type: "conic",
        angle: 90,
        position: [50, 50],
        stops: [
          { color: ref("colors.soft"), position: 0 },
          { color: ref("colors.brand"), position: 1 },
        ],
      },
    },
  },
  components: { hero: { css: { backgroundImage: ref("effects.gradient.brand") } } },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-soft: oklch(0.9433 0.0284 294.5878);
  --acme-gradient-brand: linear-gradient(135deg, var(--acme-color-soft) 0%, var(--acme-color-brand) 100%);
  --acme-gradient-sun: conic-gradient(from 90deg at 50% 50%, var(--acme-color-soft) 0%, var(--acme-color-brand) 100%);
}

.acme-hero {
  background-image: var(--acme-gradient-brand);
}
```

The shape and place rules are checked: a `shape` only on `radial`, an `angle` not on `radial`, a `position` not on `linear`, at least two stops, positions from 0 to 1 and not decreasing.

<!-- level: advanced personas=5,6 -->
## Brands

### Flatten a brand

A [brand](brands.md) sets values only. `flat` sets a shadow step to `none`, and a role that points at the step follows. `tinted` changes the ink, so every shadow made from it follows.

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

Set `data-acme-brand="flat"` on any element to use the brand there.

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes these tokens. A [child theme](child-themes.md) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A shadow written as a CSS string

```ts theme fails
export default {
  effects: { shadow: { md: "0 2px 4px rgba(0, 0, 0, 0.1)" } },
};
```

```txt
theme.ts: error[shape.old-spelling] effects.shadow.md: a CSS string is not a shadow: "0 2px 4px rgba(0, 0, 0, 0.1)"; write the layer object ({ offsetY: 1, blur: 2, color: ref("colors.ink") }), or "none"
```

### A shadow with no blur

```ts theme fails
import { alpha } from "@refractkit/core";

export default {
  colors: { ink: "#000" },
  effects: { shadow: { md: { offsetY: 2, color: alpha("colors.ink", 0.1) } } },
};
```

```txt
theme.ts: error[shape.missing-key] effects.shadow.md.blur: missing; a shadow layer has offsetY and blur (offsetY: 1, blur: 2)
```

### A stacking order or an opacity that is out of range

A stacking order is a whole number:

```ts theme fails
export default {
  effects: { zIndex: { modal: "top" } },
};
```

```txt
theme.ts: error[shape.pattern] effects.zIndex.modal: "top" is a string: this slot takes a whole number; write a whole number (10)
```

An opacity is from 0 to 1:

```ts theme fails
export default {
  effects: { opacity: { strong: 1.5 } },
};
```

```txt
theme.ts: error[shape.out-of-range] effects.opacity.strong: opacity of 1.5 is outside 0–1; write a number from 0 to 1
```

### A literal colour in a shadow

```ts theme fails
export default {
  effects: { shadow: { md: { offsetY: 2, blur: 4, color: "#000" } } },
};
```

```txt
theme.ts: error[shape.wrong-form] effects.shadow.md.color: "#000" is a literal colour in a structured field; give it a token (colors.ink: "#000") and write ref("colors.ink"), or use transparent, currentColor
```

## Next steps

- [Animation](animation.md): Add the transition that makes a lift smooth.
- [Modes](modes.md): Give a shadow another value in dark, or in a mode of your own.
- [Brands](brands.md): Take shadows away, or tint them, for one brand.
- [Colors](colors.md): Make the ink and the shadow colours that every shadow reads.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens effects` lists every effect with its value and its variable.
- [Glossary](../start/glossary.md): Mixin, mode, pair and the other words this page uses.
