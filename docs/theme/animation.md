# Animation

Animation is the motion of your theme: how long things take (durations and delays), how they speed up and slow down (easings), the frames of a movement (keyframes), and the transitions and animations that bring them together. Each value you write under `animation` prints as a CSS [variable](../start/glossary.md#rule-glossary-token) such as `--acme-duration-fast`, and the keyframes print as `@keyframes` rules. You need this page when your theme moves: a fade, a spinner, a hover that eases. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | durations and delays, easings, a transition, an animation with its keyframes |
| [Generated](#generated) | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | a scale of durations and delays from one seed |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | roles such as enter and exit, a mixin that eases a hover, less motion for visitors who ask |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | one part that refines the reduced-motion rule, durations that follow the OS, a faster brand, curves of your own |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You write every value. Nothing is generated. Visitors who ask their system for less motion are handled in one line, `globals: { reducedMotion: true }`; see [Team](#less-motion-for-everyone-who-asks).

### Durations and delays

A duration is a number of milliseconds, and it prints with `ms`. A delay is the same kind of value, a wait before something starts. Both are groups of names you pick.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { fast: 120, normal: 200, slow: 320 },
    delay: { short: 50, long: 150 },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-duration-fast: 120ms;
  --acme-duration-normal: 200ms;
  --acme-duration-slow: 320ms;
  --acme-delay-short: 50ms;
  --acme-delay-long: 150ms;
}
```

Use them in your CSS:

```css
.drawer {
  transition: transform var(--acme-duration-normal);
}
```

### Easings

An easing is the shape of the speed. It is a string and prints as you wrote it: a CSS keyword such as `ease-out`, or a `cubic-bezier()` curve. The variable is `--acme-ease-…`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    easing: {
      out: "ease-out",
      in: "ease-in",
      standard: "cubic-bezier(0.2, 0, 0, 1)",
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-ease-out: ease-out;
  --acme-ease-in: ease-in;
  --acme-ease-standard: cubic-bezier(0.2, 0, 0, 1);
}
```

### A transition

A transition names a whole `transition` value: which property, how long, which easing. Write it as its parts. A list makes several transitions on one element, and `"none"` is a transition that switches them off.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    transitions: {
      fade: { property: "opacity", duration: 200, timingFunction: "ease-out" },
      grow: [
        { property: "transform", duration: 200, timingFunction: "ease-out" },
        { property: "opacity", duration: 120, timingFunction: "ease-out" },
      ],
      still: "none",
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-transition-fade: opacity 200ms ease-out;
  --acme-transition-grow: transform 200ms ease-out, opacity 120ms ease-out;
  --acme-transition-still: none;
}
```

```css
.card {
  transition: var(--acme-transition-fade);
}
```

### An animation and its keyframes

Keyframes are the frames of a movement, named by their key. They print as an `@keyframes` rule with the prefix on its name. An animation says how to play them: for how long, with which easing. It prints as the whole `animation` value, so one variable does the job. An animation with no `duration` uses the group's own value, `animation.duration` (see [Roles](#roles-and-delays), where a group gets one).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    keyframes: {
      "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
    },
    animations: {
      "fade-in": { keyframes: "fade-in", duration: 200, timingFunction: "ease-out" },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-animate-fade-in: 200ms ease-out acme-fade-in;
}

@keyframes acme-fade-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}
```

```css
.toast {
  animation: var(--acme-animate-fade-in);
}
```

<!-- level: generated personas=2 -->
## Generated

You give a seed. Refract makes the rest.

### A scale of durations and delays

A group's own value is its `base`, and `scale` gives each step as a factor of it. Each step is the base times its factor, rounded to a whole millisecond, so a change of the base moves every step. Delays work the same way.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 200, scale: { fast: 0.6, slow: 1.6, slower: 2.4 } },
    delay: { base: 100, scale: { short: 0.5, long: 1.5 } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-duration: 200ms;
  --acme-duration-fast: 120ms;
  --acme-duration-slow: 320ms;
  --acme-duration-slower: 480ms;
  --acme-delay: 100ms;
  --acme-delay-short: 50ms;
  --acme-delay-long: 150ms;
}
```

<!-- level: team personas=3,4 -->
## Team

The theme names what a duration or a curve is for, a mixin eases a hover, and one switch gives less motion to the visitors who ask for it.

### Roles and delays

A role points at a step with `ref()`: `enter` is the base duration and `exit` is the fast one, so a change of mind is one line and everything that reads the role follows. The same works for easings. A delay may read a duration. The `base` of a group is its own value, `--acme-duration`, which an animation with no `duration` of its own uses.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: {
      base: 200,
      fast: 120,
      enter: ref("animation.duration"),
      exit: ref("animation.duration.fast"),
    },
    easing: {
      base: "cubic-bezier(0.2, 0, 0, 1)",
      out: "ease-out",
      in: "ease-in",
      // things arrive slowing down and leave speeding up
      enter: ref("animation.easing.out"),
      exit: ref("animation.easing.in"),
    },
    delay: { short: 50, beat: ref("animation.duration.fast") },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-duration: 200ms;
  --acme-duration-fast: 120ms;
  --acme-duration-enter: var(--acme-duration);
  --acme-duration-exit: var(--acme-duration-fast);
  --acme-ease: cubic-bezier(0.2, 0, 0, 1);
  --acme-ease-out: ease-out;
  --acme-ease-in: ease-in;
  --acme-ease-enter: var(--acme-ease-out);
  --acme-ease-exit: var(--acme-ease-in);
  --acme-delay-short: 50ms;
  --acme-delay-beat: var(--acme-duration-fast);
}
```

### A mixin that eases a hover

A [mixin](../start/glossary.md#rule-glossary-mixin) under `animation.mixins` bundles declarations for any part. A transition reads the duration and the easing by `ref()`. Here `dim` fades back slowly and dims quickly on hover, because the hover rule has its own transition: the browser runs the transition of the state it is entering. A part pulls the mixin in with `use`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  effects: { opacity: { muted: 0.6 } },
  animation: {
    duration: { base: 200, fast: 120 },
    easing: { base: "cubic-bezier(0.2, 0, 0, 1)", out: "ease-out" },
    transitions: {
      fade: { property: "opacity", duration: ref("animation.duration"), timingFunction: ref("animation.easing") },
      quick: { property: "opacity", duration: ref("animation.duration.fast"), timingFunction: ref("animation.easing.out") },
    },
    mixins: {
      dim: {
        css: { transition: ref("animation.transitions.fade") },
        states: {
          hover: { css: { opacity: ref("effects.opacity.muted"), transition: ref("animation.transitions.quick") } },
        },
      },
    },
  },
  components: { thumbnail: { use: ["animation.mixins.dim"] } },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-opacity-muted: 0.6;
  --acme-duration: 200ms;
  --acme-duration-fast: 120ms;
  --acme-ease: cubic-bezier(0.2, 0, 0, 1);
  --acme-ease-out: ease-out;
  --acme-transition-fade: opacity var(--acme-duration) var(--acme-ease);
  --acme-transition-quick: opacity var(--acme-duration-fast) var(--acme-ease-out);
}
```

```css output
.acme-thumbnail {
  transition: var(--acme-transition-fade);
}
```

The hover rule prints where the interactive states do:

```css output
@media (hover: hover) {
  .acme-thumbnail:where(:hover) {
    opacity: var(--acme-opacity-muted);
    transition: var(--acme-transition-quick);
  }
}
```

```html
<img class="acme-thumbnail" src="photo.jpg" alt="">
```

### Less motion for everyone who asks

Some visitors set their system to reduce motion. `globals.reducedMotion: true` prints one rule for them that takes every animation and transition to almost nothing, so no animation has to write its own. It is a floor, not an override: it prints without `!important`, so a part can still refine it (see [Advanced](#one-part-under-reduced-motion)). It slows the rules of Refract's layers, and any CSS of yours in those layers or before them; your own unlayered CSS and inline `style` are not touched, so write a `@media (prefers-reduced-motion: reduce)` rule there yourself. The [starter](../start/glossary.md#rule-glossary-starter) has the floor on, so a theme that extends it has it too.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 200, spin: 800 },
    easing: { linear: "linear" },
    keyframes: {
      spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(360deg)" } },
    },
    animations: {
      spin: { keyframes: "spin", duration: ref("animation.duration.spin"), timingFunction: ref("animation.easing.linear"), iterationCount: "infinite" },
    },
  },
  globals: { reducedMotion: true },
  components: { spinner: { css: { animation: ref("animation.animations.spin") } } },
} satisfies RawThemeInput;
```

```css output
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after {
    animation-duration: 0.01ms;
    animation-iteration-count: 1;
    transition-duration: 0.01ms;
    scroll-behavior: auto;
  }
}
```

<!-- level: advanced personas=5,6 -->
## Advanced

A part can refine the floor, durations can follow the OS, a brand can move faster, and a curve can be more than a cubic.

### One part under reduced motion

A part's `env` entry sits after the floor, so it wins over it. A spinner frozen at almost nothing would be worse than a gentle fade, so under reduced motion this one swaps the spin for a fade. `motion-safe` is the opposite environment: the dot pulses only when the visitor has not asked for less motion.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 200, spin: 800, pulse: 1200 },
    easing: { linear: "linear" },
    keyframes: {
      "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
      spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(360deg)" } },
      pulse: { "0%, 100%": { transform: "scale(1)" }, "50%": { transform: "scale(1.06)" } },
    },
    animations: {
      "fade-in": { keyframes: "fade-in" },
      spin: { keyframes: "spin", duration: ref("animation.duration.spin"), timingFunction: ref("animation.easing.linear"), iterationCount: "infinite" },
      pulse: { keyframes: "pulse", duration: ref("animation.duration.pulse"), iterationCount: "infinite" },
    },
  },
  globals: { reducedMotion: true },
  components: {
    spinner: {
      css: { animation: ref("animation.animations.spin") },
      when: [{ if: { env: "reduced-motion" }, css: { animation: ref("animation.animations.fade-in") } }],
    },
    dot: {
      when: [{ if: { env: "motion-safe" }, css: { animation: ref("animation.animations.pulse") } }],
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (prefers-reduced-motion: reduce) {
  .acme-spinner {
    animation: var(--acme-animate-fade-in);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .acme-dot {
    animation: var(--acme-animate-pulse);
  }
}
```

```html
<span class="acme-spinner"></span>
<span class="acme-dot"></span>
```

### Durations that follow the OS

A [mode](../start/glossary.md#rule-glossary-mode) of your own can be bound to the reduced-motion setting, and a duration then holds a value for each of its values. Here every animation that reads `animation.duration` or `slow` gets shorter while the OS asks for less motion, and markup can still choose with an attribute. This is the route for values theme-wide; the floor is for everything, and an `env` entry is for one part. The output repeats the values for the OS rule and for each attribute. The `--acme-motion-full` and `--acme-motion-reduced` lines and the `--acme-_pad-…` line are [mode switches](../adapters/css/your-css.md#the-mode-switches) and [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds; you never write them.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { motion: { values: ["full", "reduced"], bind: { reduced: "(prefers-reduced-motion: reduce)" } } },
  animation: {
    duration: {
      base: 200,
      modes: { motion: { reduced: 50 } },
      slow: { base: 320, modes: { motion: { reduced: 80 } } },
    },
    keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } },
    animations: { "fade-in-slow": { keyframes: "fade-in", duration: ref("animation.duration.slow") } },
  },
  components: { toast: { css: { animation: ref("animation.animations.fade-in-slow") } } },
} satisfies RawThemeInput;
```

The OS rule holds the reduced values:

```css output
@media (prefers-reduced-motion: reduce) {
  :root:not(:where([data-acme-motion])) {
    --acme-duration: 50ms;
    --acme-duration-slow: 80ms;
    --acme-animate-fade-in-slow: var(--acme-duration-slow) acme-fade-in;
    --acme-motion-full: var(--_,);
    --acme-motion-reduced: initial;
    /* padding: unread on purpose, see refract docs "Mode padding" */
    --acme-_pad-motion-1: 0;
  }
}
```

### A faster brand

A [brand](brands.md) sets values only. `snappy` shortens the durations, and every animation that reads them follows. An animation is a whole value that a brand replaces, so `fade-in-slow` is written out again with its own duration. A keyframes token cannot be set in a brand.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 200, fast: 120, slow: 320 },
    keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } },
    animations: {
      "fade-in": { keyframes: "fade-in" },
      "fade-in-slow": { keyframes: "fade-in", duration: ref("animation.duration.slow") },
    },
  },
  brands: {
    snappy: {
      animation: {
        duration: { base: 140, fast: 80, slow: 220 },
        animations: { "fade-in-slow": { keyframes: "fade-in", duration: 180 } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="snappy"] {
  --acme-duration: 140ms;
  --acme-duration-fast: 80ms;
  --acme-duration-slow: 220ms;
  --acme-animate-fade-in: var(--acme-duration) acme-fade-in;
  --acme-animate-fade-in-slow: 180ms acme-fade-in;
}
```

```html
<section data-acme-brand="snappy">Everything here moves faster.</section>
```

### Curves of your own

An easing may be any CSS timing function: `linear()` with a list of points makes a spring, and `steps()` makes a ticking movement. An animation may also repeat, run back and forth, hold its end frame, or wait: `iterationCount`, `direction`, `fillMode` and `delay`. Each one reads a token or a plain value.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 400 },
    easing: {
      spring: "linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1)",
      tick: "steps(4, jump-end)",
    },
    delay: { long: 150 },
    keyframes: {
      slide: { from: { transform: "translateX(-1rem)" }, to: { transform: "translateX(0)" } },
    },
    animations: {
      "slide-in": { keyframes: "slide", timingFunction: ref("animation.easing.spring"), fillMode: "both" },
      pulse: { keyframes: "slide", iterationCount: 3, direction: "alternate" },
      late: { keyframes: "slide", delay: ref("animation.delay.long") },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-duration: 400ms;
  --acme-ease-spring: linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1);
  --acme-ease-tick: steps(4, jump-end);
  --acme-delay-long: 150ms;
  --acme-animate-slide-in: var(--acme-duration) var(--acme-ease-spring) acme-slide both;
  --acme-animate-pulse: var(--acme-duration) acme-slide 3 alternate;
  --acme-animate-late: var(--acme-duration) var(--acme-delay-long) acme-slide;
}
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes these tokens; a `linear()` spring and `steps()` have no standard DTCG form, so the plain DTCG output leaves them out, and the adapter written as `{ use: "dtcg", profile: true }` keeps them in Refract's own profile. A [child theme](child-themes.md) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- A keyframes step that reads a token: `transform: tokens`translateY(${ref("layout.spacing.md")})``, so the frames follow modes and brands.
- A step that shares offsets, `"0%, 100%": { … }`, which prints as one block.
- A delay that is negative (`stagger: -100`), to start an animation part-way through.
- The `reducedMotion: "scoped"` form, which prints the floor only inside the theme's own root, for a theme added to an existing app ([Globals](globals.md)).
- Animations for a library's exit, which unmounts an element only after its animation ends ([Presets](presets.md)).
