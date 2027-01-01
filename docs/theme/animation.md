# Animation
<!-- template: concept -->

The motion of your theme, as CSS [variables](../start/glossary.md#rule-glossary-token) and `@keyframes`: durations, delays, easings, transitions and animations.

Name a speed once and every fade, spinner and eased hover that reads it follows, and one line, `reducedMotion`, gives less motion to every visitor who asks their system for it. A brand can move faster, and a duration can follow the OS, by changing values, not rules.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses)

## Quick start

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { normal: 200 },
    easing: { out: "ease-out" },
    keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } },
    animations: {
      "fade-in": {
        keyframes: "fade-in",
        duration: ref("animation.duration.normal"),
        timingFunction: ref("animation.easing.out"),
        iterationCount: "infinite",
        direction: "alternate",
      },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the fade-in animation, looping"
<div style="padding:16px">
  <div style="width:120px; height:56px; border-radius:8px; background:#6d28d9; color:#ffffff; font:12px system-ui; padding:6px; box-sizing:border-box; animation:var(--acme-animate-fade-in)">fade-in</div>
</div>
```

The preview loops because the animation sets [`iterationCount: "infinite"`](../reference/values.md#values-animation-animations-iterationCount). Put each example in your `theme.ts`; the CSS under it is what the build prints. Read a value in your own CSS by its variable: `transition: transform var(--acme-duration-normal)` or `animation: var(--acme-animate-fade-in)`.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.


## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `duration`, `delay` | [times in ms, written or from a base and a scale, named for their use](#durations-and-delays) | Start |
| `easing` | [the speed curve as you wrote it: a keyword, a cubic-bezier, a spring](#easings) | Start |
| `transitions`, `mixins` | [a whole `transition` value in one variable, and a mixin that eases a hover](#transitions) | Start |
| `keyframes`, `animations` | [`@keyframes` rules and a whole `animation` value](#keyframes-and-animations) | Start |
| `animationName`, `animationDuration`, a list in `animation` | [one animation property from a token, or several animations on a part](#set-one-animation-property-from-a-token) | Start |
| `"none"`, `modes: { motion: { reduced: "none" } }` | [an animation or a transition switched off, or off for reduced motion](#switch-an-animation-off) | Team |
| `reducedMotion`, `env`, `modes` | [less motion for visitors who ask, for all of the page, one part or a duration](#reduced-motion) | Team |
| `brands` | [a faster brand, and values a child theme or your CSS can change](#brands-and-overrides) | Advanced |

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

**Also works here:**

- Functions: [`multiply`](../reference/functions.md#multiply) and [`round`](../reference/functions.md#round) on a duration or a delay (`slow: multiply("animation.duration", 3)` prints `calc(var(--acme-duration) * 3)`); none on an easing.
- Forms of a value ([the list](anatomy.md#the-forms-of-a-value)): ``tokens`…` ``, `{ var }` and `{ literal }` on a duration, a delay or an easing (`{ literal }` skips the easing check).
- Modes and widths: a light and dark pair on a duration, a delay or an easing; a [`modes` table](modes.md) on any token here, an animation included (`calm` in [Switch an animation off](#switch-an-animation-off)); an [`at` entry](breakpoints.md#change-a-token-at-a-width) on a duration, a delay or an easing.
- [Mixins](#ease-a-hover-with-a-mixin), and `when` on a part that reads a token.
- Notes: `$description` on a token ([Add a note to a token](anatomy.md#add-a-note-to-a-token)); on an animation or a transition it needs the base form (see [Write keyframes and an animation](#write-keyframes-and-an-animation)).

<!-- level: start personas=1 -->
## Durations and delays

A duration is a number of milliseconds and prints with `ms`; a delay is the same kind of value, a wait before something starts. Both are groups of names you pick. A time may also be a string with a unit, `"0.2s"` (it prints `200ms`), or a function such as `"calc(100ms * 2)"` or `"clamp(100ms, 2vw, 300ms)"`, which prints as written. A duration cannot be negative, and a delay may be: a negative delay starts the animation part-way through. A scale of durations rounds each step to a whole millisecond.

### Write durations and delays

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { fast: 120, normal: 200, slow: 320 },
    delay: { short: 50, long: 150 },
  },
} satisfies RawThemeInput;
```

```html preview caption="the same slide at the fast, normal and slow durations"
<style>
  @keyframes slide { from { transform: translateX(0) } to { transform: translateX(180px) } }
  i { display:block; width:20px; height:20px; border-radius:50%; background:#6d28d9; animation:slide var(--d) ease-in-out infinite alternate }
  b { width:56px; font-weight:500 }
</style>
<div style="padding:12px 16px; background:#f3f4f6; font:12px system-ui; color:#374151">
  <div style="display:flex; align-items:center; gap:12px; margin:8px 0"><b>fast</b><i style="--d:var(--acme-duration-fast)"></i></div>
  <div style="display:flex; align-items:center; gap:12px; margin:8px 0"><b>normal</b><i style="--d:var(--acme-duration-normal)"></i></div>
  <div style="display:flex; align-items:center; gap:12px; margin:8px 0"><b>slow</b><i style="--d:var(--acme-duration-slow)"></i></div>
</div>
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

A delay may be negative (`stagger: -100`), which starts an animation part-way through.

### Generate a scale of durations and delays

A group's own value is its `base`, and `scale` gives each step as a factor of it (`scale` also takes a named ratio or the object form: [Values](../reference/values.md#values-typography-fontSize-scale)). Each step is the base times its factor, rounded to a whole millisecond, so a change of the base moves every step. Delays work the same way.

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

Also: `live: true` beside `base` and `scale` prints each step as an expression over the base (`round(calc(var(--acme-duration) * 0.5), 1ms)`), so setting the base in CSS moves every step; it raises the browser floor to Chrome 125 and Firefox 118 (see [live](../start/glossary.md#rule-glossary-live)). A token here takes `at` and a pair like any other.

The same with words: `apply: "duration-fast delay-short ease-out transition-fade"` and `animate-fade-in` ([the words](../reference/values.md#the-apply-words)).

### Name a duration for its use

A role points at a step with `ref()`: `enter` is the base duration and `exit` is the fast one, so a change of mind is one line and everything that reads the role follows. A delay may read a duration. The `base` of a group is its own value, `--acme-duration`, which an animation with no `duration` of its own uses.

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
  --acme-delay-short: 50ms;
  --acme-delay-beat: var(--acme-duration-fast);
}
```

<!-- level: start personas=1 -->
## Easings

An easing is the shape of the speed. It is a string and prints as you wrote it, as `--acme-ease-…`: a CSS keyword such as `ease-out` (the [Quick start](#quick-start)), or a curve such as `cubic-bezier(0.2, 0, 0, 1)`. The keywords:

| Keyword | The speed |
| --- | --- |
| `"linear"` | constant |
| `"ease"` | starts slowly, speeds up, ends slowly (the CSS default) |
| `"ease-in"` | starts slowly |
| `"ease-out"` | ends slowly |
| `"ease-in-out"` | starts and ends slowly |
| `"step-start"`, `"step-end"` | jumps to the end value at the start, or at the end |

They are also in [Values](../reference/values.md#values-animation-easing).

### Name an easing for its use

Roles work as they do for durations: things arrive slowing down and leave speeding up, so `enter` reads `out` and `exit` reads `in`. The `base` of the group is its own value, `--acme-ease`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    easing: {
      base: "cubic-bezier(0.2, 0, 0, 1)",
      out: "ease-out",
      in: "ease-in",
      enter: ref("animation.easing.out"),
      exit: ref("animation.easing.in"),
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-ease: cubic-bezier(0.2, 0, 0, 1);
  --acme-ease-out: ease-out;
  --acme-ease-in: ease-in;
  --acme-ease-enter: var(--acme-ease-out);
  --acme-ease-exit: var(--acme-ease-in);
}
```

### Use a spring or a ticking curve

An easing may be a CSS timing function: `linear()` with a list of points makes a spring, and `steps()` makes a ticking movement. The build checks the curve it can read: a `cubic-bezier()` has its x values from 0 to 1 (only the y values may go beyond, for an overshoot), `steps()` has a whole number from 1, and a word that is no easing, such as `"easy"`, is an error that names the closest keyword. To print a text the check does not know, write `{ literal: "…" }`: `{ literal: "foo-bar" }` prints `foo-bar`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    easing: {
      spring: "linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1)",
      tick: "steps(4, jump-end)",
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-ease-spring: linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1);
  --acme-ease-tick: steps(4, jump-end);
}
```

A `linear()` spring and `steps()` have no standard DTCG form, so the plain [DTCG output](../adapters/dtcg/export.md) leaves them out; the adapter written as `{ use: "dtcg", profile: true }` keeps them in Refract's own profile. ([Values](../reference/values.md#values-adapters-use))

<!-- level: start personas=1 -->
## Transitions

### Write a transition

A transition names a whole `transition` value: which property, how long, which easing. Write it as its parts. A list makes several transitions on one element, and `"none"` is a transition that switches them off. Read one as `transition: var(--acme-transition-fade)`.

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

A whole value of `none` is in [Values](../reference/values.md#values-effects-shadow).

The keys of a transition:

| Key | Takes | What it does |
| --- | --- | --- |
| `property` | a camelCase property (`"boxShadow"`), `"all"`, a list of them, or a custom property (`"--x"`); left out, it is every property | what changes; a list prints one transition per property with the same times, and a kebab-case name is an error (`name.kebab-property`) |
| `duration` | a time, or a `ref()` | how long; required |
| `timingFunction` | an easing, or a `ref()` | the curve; left out, the CSS default |
| `delay` | a time, or a `ref()` | the wait before it starts |

`{ property: ["opacity", "boxShadow"], duration: 200, timingFunction: "ease-out", delay: 50 }` prints `opacity 200ms ease-out 50ms, box-shadow 200ms ease-out 50ms`. A keyword such as `"unset"` or `"inherit"` is not a property: browsers drop a transition that names one, so the build warns.

```css output
:root {
  --acme-transition-fade: opacity 200ms ease-out;
  --acme-transition-grow: transform 200ms ease-out, opacity 120ms ease-out;
  --acme-transition-still: none;
}
```

### Ease a hover with a mixin

A [mixin](../start/glossary.md#rule-glossary-mixin) under `animation.mixins` bundles declarations for any part. A transition reads the duration and the easing by `ref()`. Here `dim` fades back slowly and dims quickly on hover, because the hover rule has its own transition: the browser runs the transition of the state it is entering. A part pulls the mixin in with `use` (`<img class="acme-thumbnail">`).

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

<!-- level: start personas=1 -->
## Keyframes and animations

Keyframes are the frames of a movement, named by their key. They print as an `@keyframes` rule with the prefix on its name (`acme-fade-in` in the [Quick start](#quick-start)).

### Write keyframes and an animation

An animation says how to play keyframes: for how long, with which easing. It prints as the whole `animation` value in one variable, `--acme-animate-fade-in: var(--acme-duration-normal) var(--acme-ease-out) acme-fade-in infinite alternate` in the [Quick start](#quick-start), read as `animation: var(--acme-animate-fade-in)`. An animation with no `duration` uses the group's own value, `animation.duration` (see [Name a duration for its use](#name-a-duration-for-its-use)), and is an error when the group has none. A step that shares offsets, `"0%, 100%": { … }`, prints as one block. With no `timingFunction` an animation uses the `base` of `animation.easing` when the theme has one (and the CSS default, `ease`, when it has not), so adding an easing `base` changes every animation that names none. An animation is one object, never a list; each one has its own name. To run two on one part, write a list of them in the part's `css` ([below](#set-one-animation-property-from-a-token)); a note on one, `$description`, goes beside its `base`: `fade: { base: { keyframes: "fade-in", duration: 200 }, $description: "The entrance" }`, and `{ base: { property: "opacity", duration: 200 }, $description: … }` for a transition. Written beside the keys it is `shape.unknown-key`.

### Repeat, hold or wait

An animation may repeat or run back and forth (`iterationCount` and `direction`, as in the [Quick start](#quick-start)), hold its end frame, or wait: `fillMode` and `delay`. Each one reads a token or a plain value; `iterationCount: 3` plays three times. The words:

| Key | Takes | What it does |
| --- | --- | --- |
| `iterationCount` | a number, or `"infinite"` | how many times it plays; not written: once |
| `direction` | `"normal"`, `"reverse"`, `"alternate"` or `"alternate-reverse"` | forwards, backwards, forwards then backwards, backwards then forwards; not written: `normal` |
| `fillMode` | `"none"`, `"forwards"`, `"backwards"` or `"both"` | keeps the last frame after it, takes the first frame during the delay, both, or neither; not written: `none` |
| `playState` | `"running"` or `"paused"` | plays, or stops where it is; not written: `running` |

Each is in [Values](../reference/values.md#values-animation-animations-direction). A keyframes step may read a token too, with `tokens`: the frames then follow modes and brands.

```ts theme
import { ref, tokens } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: { spacing: { md: 16 } },
  animation: {
    duration: { base: 400 },
    delay: { long: 150 },
    easing: { spring: "linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1)" },
    keyframes: {
      slide: { from: { transform: "translateX(-1rem)" }, to: { transform: "translateX(0)" } },
      bob: {
        "0%, 100%": { transform: tokens`translateY(${ref("layout.spacing.md")})` },
        "50%": { transform: "translateY(0)" },
      },
    },
    animations: {
      "slide-in": { keyframes: "slide", timingFunction: ref("animation.easing.spring"), fillMode: "both" },
      late: { keyframes: "slide", delay: ref("animation.delay.long") },
      bob: { keyframes: "bob", iterationCount: 3, direction: "alternate" },
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-spacing-md: 16px;
  --acme-duration: 400ms;
  --acme-delay-long: 150ms;
  --acme-ease-spring: linear(0, 0.4 8%, 0.95 18%, 1.06 30%, 1 45%, 1);
  --acme-animate-slide-in: var(--acme-duration) var(--acme-ease-spring) acme-slide both;
  --acme-animate-late: var(--acme-duration) var(--acme-delay-long) acme-slide;
  --acme-animate-bob: var(--acme-duration) acme-bob 3 alternate;
}
```

### Set one animation property from a token

<a id="read-one-part-of-an-animation-on-a-part"></a>

A part's `css` may set one longhand of an animation and read a token for it: `animationName` reads a keyframes token and prints its prefixed name, and `animationDuration`, `animationDelay` and `animationTimingFunction` read a duration, a delay and an easing. A list in `animation` (or in `transition`) runs several tokens together, printed as one comma-separated value.

An animation token may name its keyframes with `ref()` instead of a name: `keyframes: ref("animation.keyframes.spin")`, as `spin` does here.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 200, slow: 400 },
    delay: { short: 50 },
    easing: { out: "ease-out" },
    keyframes: {
      spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(360deg)" } },
      fade: { from: { opacity: 0 }, to: { opacity: 1 } },
    },
    animations: {
      spin: { keyframes: ref("animation.keyframes.spin"), duration: 800, iterationCount: "infinite" },
      fade: { keyframes: "fade", duration: 200 },
    },
  },
  components: {
    spinner: {
      css: {
        animationName: ref("animation.keyframes.spin"),
        animationDuration: ref("animation.duration.slow"),
        animationDelay: ref("animation.delay.short"),
        animationTimingFunction: ref("animation.easing.out"),
      },
    },
    both: { css: { animation: [ref("animation.animations.spin"), ref("animation.animations.fade")] } },
  },
} satisfies RawThemeInput;
```

```css output
.acme-spinner {
  animation-name: acme-spin;
  animation-duration: var(--acme-duration-slow);
  animation-delay: var(--acme-delay-short);
  animation-timing-function: var(--acme-ease-out);
}

.acme-both {
  animation: var(--acme-animate-spin), var(--acme-animate-fade);
}
```

### Switch an animation off

`"none"` is an animation (and a transition) that plays nothing, so `animations: { off: "none" }` prints `--acme-animate-off: none`. In a part, `animation: "none"` and `transition: "none"` do the same, and so do the words `animate-none` and `transition-none` in `apply`. A mode may switch one off for its value, so an animation stops while a visitor asks for less motion: write `none` as the value for that mode. Here the `calm` animation plays unless the visitor's system asks for reduced motion.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  modes: { motion: { values: ["full", "reduced"], bind: { reduced: "(prefers-reduced-motion: reduce)" } } },
  animation: {
    keyframes: { spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(360deg)" } } },
    animations: {
      calm: { base: { keyframes: "spin", duration: 800 }, modes: { motion: { reduced: "none" } } },
    },
  },
  components: {
    loader: { css: { animation: ref("animation.animations.calm") } },
    still: { apply: "animate-none transition-none" },
  },
} satisfies RawThemeInput;
```

The `--acme-motion-…` lines and the `--acme-_pad-…` line are [mode switches](../adapters/css/your-css.md#the-mode-switches) and [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds. The OS rule holds the value for reduced motion:

```css output
@media (prefers-reduced-motion: reduce) {
  :root:not(:where([data-acme-motion])) {
    --acme-animate-calm: none;
    --acme-motion-full: var(--_,);
    --acme-motion-reduced: initial;
    /* padding: unread on purpose, see the Refract docs, CSS page "Your CSS and the theme", section "Mode padding" */
    --acme-_pad-motion-1: 0;
  }
}
```

The parts print:

```css output
.acme-loader {
  animation: var(--acme-animate-calm);
}

.acme-still {
  animation: none;
  transition: none;
}
```

> **Good to know:** Some libraries remove a closing element only when an animation ends, so an exit is an animation on a state; see [An exit that plays](presets.md#an-exit-that-plays).

<!-- level: team personas=3,4 -->
## Reduced motion

### Less motion for everyone who asks

Some visitors set their system to reduce motion. `globals.reducedMotion: true` prints one rule for them that takes every animation and transition to almost nothing, so no animation has to write its own. It is a floor, not an override: it prints without `!important`, so a part can still refine it (see [One part under reduced motion](#one-part-under-reduced-motion)). It slows the rules of Refract's layers, and any CSS of yours in those layers or before them; your own unlayered CSS and inline `style` are not touched, so write a `@media (prefers-reduced-motion: reduce)` rule there yourself. The [starter](../start/glossary.md#rule-glossary-starter) has the floor on, so a theme that extends it has it too. For a theme added to an existing app, `reducedMotion: "scoped"` prints the floor only inside the theme's own root ([Globals](globals.md)). It needs the `root` option of the config set to that root (`root: ".app"`): with the default root, `:root`, the floor reaches the whole page and the build says so with `build.scoped-root` ("the root is :root, so it reaches the whole page"). ([Values](../reference/values.md#values-globals-reducedMotion))

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  globals: { reducedMotion: true },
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

### One part under reduced motion

A part's [`env`](../reference/values.md#values-colors-mixins-when-if-env) entry sits after the floor, so it wins over it. A spinner frozen at almost nothing would be worse than a gentle fade, so under reduced motion this one swaps the spin for a fade. `motion-safe` is the opposite environment: the dot pulses only when the visitor has not asked for less motion.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    keyframes: {
      "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } },
      spin: { from: { transform: "rotate(0deg)" }, to: { transform: "rotate(360deg)" } },
      pulse: { "0%, 100%": { transform: "scale(1)" }, "50%": { transform: "scale(1.06)" } },
    },
    animations: {
      "fade-in": { keyframes: "fade-in", duration: 200 },
      spin: { keyframes: "spin", duration: 800, iterationCount: "infinite" },
      pulse: { keyframes: "pulse", duration: 1200, iterationCount: "infinite" },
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

### Durations that follow the OS

A [mode](../start/glossary.md#rule-glossary-mode) of your own can be [bound](../reference/values.md#values-modes-bind) to the reduced-motion setting, and a duration then holds a value for each of its values. Here every animation that reads `animation.duration` or `slow` gets shorter while the OS asks for less motion, and markup can still choose with an attribute. This is the route for values theme-wide; the floor is for everything, and an `env` entry is for one part. The output repeats the values for the OS rule and for each attribute. The `--acme-motion-full` and `--acme-motion-reduced` lines and the `--acme-_pad-…` line are [mode switches](../adapters/css/your-css.md#the-mode-switches) and [mode padding](../adapters/css/your-css.md#mode-padding) that Refract adds; you never write them.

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
    /* padding: unread on purpose, see the Refract docs, CSS page "Your CSS and the theme", section "Mode padding" */
    --acme-_pad-motion-1: 0;
  }
}
```

<!-- level: advanced personas=5,6 -->
## Brands and overrides

### Make a brand faster

A [brand](brands.md) sets values only. `snappy` shortens the durations, and every animation that reads them follows. An animation is a whole value that a brand replaces, so `fade-in-slow` is written out again with its own duration. A keyframes block is written once, so it cannot be set in a brand or a mode (`build.name-kind-revalued`): to make frames differ, have a step read a token ([Repeat, hold or wait](#repeat-hold-or-wait)) and change the token. Set `data-acme-brand="snappy"` on any element to use the brand there.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  animation: {
    duration: { base: 200, slow: 320 },
    keyframes: { "fade-in": { from: { opacity: 0 }, to: { opacity: 1 } } },
    animations: {
      "fade-in": { keyframes: "fade-in" },
      "fade-in-slow": { keyframes: "fade-in", duration: ref("animation.duration.slow") },
    },
  },
  brands: {
    snappy: {
      animation: {
        duration: { base: 140, slow: 220 },
        animations: { "fade-in-slow": { keyframes: "fade-in", duration: 180 } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
[data-acme-brand="snappy"] {
  --acme-duration: 140ms;
  --acme-duration-slow: 220ms;
  --acme-animate-fade-in: var(--acme-duration) acme-fade-in;
  --acme-animate-fade-in-slow: 180ms acme-fade-in;
}
```

A [child theme](child-themes.md) states only the values it changes, and every variable on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### An easing that is a number

```ts theme fails
export default {
  animation: { easing: { out: 300 } },
};
```

```txt
theme.ts: error[shape.no-branch] animation.easing.out: expected a value or a child token, got 300; write an easing as a string ("ease-out", "cubic-bezier(0.2, 0, 0, 1)")
```

### An easing curve outside its range

```ts theme fails
export default {
  animation: { easing: { x: "cubic-bezier(2, 0, 0, 1)" } },
};
```

```txt
theme.ts: error[shape.pattern] animation.easing.x: "cubic-bezier(2, 0, 0, 1)" has an x outside 0–1: the x of a cubic-bezier is from 0 to 1; write x1 and x2 from 0 to 1 (only the y values may go beyond, for an overshoot)
```

### A transition time that is a word

```ts theme fails
export default {
  animation: { transitions: { fade: { property: "opacity", duration: "slow" } } },
};
```

```txt
theme.ts: error[shape.pattern] animation.transitions.fade.duration: "slow" is not a time; write a number with a unit (ms s), a function (calc(), clamp(), min(), max(), var(), env(), any name(…)) or write { literal: "slow" } to print it as written
```

### An animation that names keyframes that do not exist

```ts theme fails
export default {
  animation: {
    keyframes: { fade: { from: { opacity: 0 }, to: { opacity: 1 } } },
    animations: { fade: { keyframes: "fad", duration: 200 } },
  },
};
```

```txt
theme.ts: error[ref.unknown-token] animation.animations.fade.keyframes: unknown token "animation.keyframes.fad"; did you mean "animation.keyframes.fade"?
```

## Next steps

- [Effects](effects.md): Add the transition that makes a card lift smoothly.
- [Modes](modes.md): Give a duration another value for a mode of your own.
- [Globals](globals.md): Scope the reduced-motion floor to your theme's own root.
- [Components](components.md): Put an animation on a part, and on a state of it.

### Reference

- [CLI › check](../reference/cli.md#refract-check): `refract check --list=tokens animation` lists every duration, easing and animation with its value and its variable.
- [Glossary](../start/glossary.md): Mixin, mode, brand and the other words this page uses.
