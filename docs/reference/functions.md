# Functions
<!-- template: reference -->
<!-- docs-check: values-ok a state name and an environment name as helper arguments -->

Every function and helper a theme can call, with what it takes, the range of each option, an example, what it prints and how it is written in a JSON theme.

A function makes a value from another token, so a change to the source reaches every value made from it at the next build. Import the ones you use from `@refractkit/core`; the first argument is a token path, or another function's result.

```ts theme
import { alpha, adjust } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    // a calmer brand colour at 12 % opacity, made from the brand colour
    wash: alpha(adjust("colors.brand", { c: 0.4 }), 0.12),
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-wash: oklch(0.4907 0.0965 292.5809 / 0.12);
}
```

| Function | Works on | Takes | Gives |
| --- | --- | --- | --- |
| [`ref`](#ref) | any token | a token path | the token, by reference |
| [`alpha`](#alpha) | colours | opacity, 0 to 1 | the colour at that opacity |
| [`shift`](#shift) | colours | lightness points, -100 to 100 | a lighter or darker colour |
| [`adjust`](#adjust) | colours | `l`, `c` and `h` | the colour with its lightness, chroma or hue changed |
| [`contrast`](#contrast) | colours | two or more candidates | the candidate that reads best on the colour |
| [`multiply`](#multiply) | numbers, lengths, times | a number | the value times it |
| [`add`](#add) | numbers, lengths, times | a number, a length or a time | the value plus it |
| [`pow`](#pow) | numbers | an exponent | the value to that power |
| [`round`](#round) | numbers, lengths, times | a step above 0 | the value to the nearest step |
| [`tokens`](#tokens) | any value | text with `ref()` parts | a value that mixes text and tokens (`calc()`, `color-mix()`) |
| [`local`](#local) | a component's `css` | a variable's name | a read of the component's own variable |
| [Condition helpers](#condition-helpers) | `when` and `if` | a state, a width, an axis … | the condition as data, checked by your editor |

The functions chain: the result of one is the source of the next, as in the example, and they run in the order written. A value out of its range stops the build with a message that names the key and the range (`shape.out-of-range`). In a JSON theme each function is an entry of `modifiers`, as each entry below shows. `tokens`, `local` and the condition helpers are not chained: they build a value or a condition, and each has its own JSON form.

## Find a function by task

| You want to | Use | Entry |
| --- | --- | --- |
| read another token, so a change to it follows | `ref` | [`ref`](#ref) |
| a translucent version of a colour | `alpha` | [`alpha`](#alpha) |
| a lighter or darker colour | `shift` | [`shift`](#shift) |
| change one of lightness, chroma or hue | `adjust` | [`adjust`](#adjust) |
| a text colour that reads on a background | `contrast` | [`contrast`](#contrast) |
| scale a number or a length | `multiply` | [`multiply`](#multiply) |
| add to a number or a length | `add` | [`add`](#add) |
| raise a number to a power (a scale of opacities) | `pow` | [`pow`](#pow) |
| snap a value to a grid step | `round` | [`round`](#round) |
| mix a colour with `color-mix()`, or put a token inside `calc()` | `tokens` | [`tokens`](#tokens) |
| read a variable of the component in its own `css` | `local` | [`local`](#local) |
| write a condition with names your editor completes | `state`, `at`, `axis` … | [Condition helpers](#condition-helpers) |

## `ref`

Reads another token. The result follows the source: change the source and it changes with it, and in a theme with modes it has the source's value for each mode.

```txt
ref(path)
```

| Argument | Takes |
| --- | --- |
| `path` | the path of a token (`"colors.violet.700"`); a shade of a palette is a token too. With `<theme>.tokens.d.ts` built, a path that is not a token is a type error in your editor |

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    violet: { 500: "#8b5cf6", 700: "#6d28d9" },
    link: ref("colors.violet.700"), // a shade
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-violet-500: oklch(0.6056 0.2189 292.7172);
  --acme-color-violet-700: oklch(0.4907 0.2412 292.5809);
  --acme-color-link: var(--acme-color-violet-700);
}
```

In JSON the reference is the string `"{colors.violet.700}"`:

```json
"link": "{colors.violet.700}"
```

## `alpha`

Sets the opacity of a colour, keeping its lightness, chroma and hue.

```txt
alpha(source, opacity)
```

| Argument | Takes | Range |
| --- | --- | --- |
| `source` | a colour token, or another function's result | |
| `opacity` | a number, or a `ref()` to an opacity token | 0 (clear) to 1 (opaque) |

```ts theme
import { alpha } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    ink: "#0a0a0a",
    overlay: alpha("colors.ink", 0.5), // 50 % opaque
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-ink: oklch(0.1448 0 0);
  --acme-color-overlay: oklch(0.1448 0 0 / 0.5);
}
```

```json
"overlay": { "ref": "colors.ink", "modifiers": [{ "alpha": 0.5 }] }
```

To keep the opacity in one place, read it from a token: `alpha("colors.ink", ref("effects.opacity.mid"))` prints the same line while `effects.opacity.mid` is `0.5`, and a change to that token reaches every colour made from it. `shift` reads a number token the same way. `adjust` takes plain numbers only.

## `shift`

Moves the lightness of a colour by points on the 0 to 100 scale, a positive number lighter and a negative one darker. Chroma and hue stay.

```txt
shift(source, points)
```

| Argument | Takes | Range |
| --- | --- | --- |
| `source` | a colour token, or another function's result | |
| `points` | a number, or a `ref()` to a number token | -100 to 100; the result stops at 0 (black) and 100 (white) |

```ts theme
import { shift } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    "brand-deep": shift("colors.brand", -12), // 12 lightness points darker
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-deep: oklch(0.3707 0.2065 292.5809);
}
```

```json
"brand-deep": { "ref": "colors.brand", "modifiers": [{ "shift": -12 }] }
```

## `adjust`

Changes one or more of the three parts of a colour: lightness `l`, chroma `c` and hue `h`. Each key means something different, so read the table before you write the number.

```txt
adjust(source, { l?, c?, h? })
```

| Key | Does | Range |
| --- | --- | --- |
| `l` | sets the lightness, in points | 0 (black) to 100 (white) |
| `c` | multiplies the chroma: `0.4` keeps 40 % of it, `1.5` adds half again, `0` makes a grey | 0 or more |
| `h` | adds degrees to the hue; it wraps around the wheel and a negative number turns back | any number |

An `adjust` takes numbers only, not references. A key other than `l`, `c` and `h` stops the build (`shape.unknown-key`).

```ts theme
import { adjust } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    "brand-muted": adjust("colors.brand", { c: 0.4 }), // 40 % of the chroma
    "brand-light": adjust("colors.brand", { l: 85 }), // lightness 85
    "brand-turned": adjust("colors.brand", { h: 30 }), // hue turned 30 degrees
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-muted: oklch(0.4907 0.0965 292.5809);
  --acme-color-brand-light: oklch(0.85 0.0812 292.5809);
  --acme-color-brand-turned: oklch(0.4907 0.2323 322.5809);
}
```

```json
"brand-muted": { "ref": "colors.brand", "modifiers": [{ "adjust": { "c": 0.4 } }] }
```

A palette can start from the result: `ladder: adjust("colors.primary", { c: 0.3 })` makes a second palette with less chroma, and it follows the source's [light and dark values](../theme/colors.md#a-palette-from-a-seed).

## `contrast`

Picks the candidate that reads best on the colour, so a text colour on a role is chosen by the build and not by eye. The source is the background.

```txt
contrast(source, candidates)
contrast(source, { candidates, method?, over? })
contrast([source, …more], …)
```

| Argument | Takes | Range |
| --- | --- | --- |
| `source` | the background: a colour token, or a list of tokens | a list is judged on every one |
| `candidates` | the colours to choose from, each a `ref()` or a colour | 2 or more |
| `method` | how the contrast is scored | `"wcag2"` (default, a ratio) or `"apca"` (an `Lc` score) ([Values](values.md#values-contrast-method)) |
| `over` | more backgrounds, each a `ref()` | one or more; the pick is judged on them and the source together |

A candidate that reaches AA on the source (4.5:1, or Lc 60) beats one that does not; among the rest the best worst score wins, and a tie keeps the first. In a theme with modes the pick is made for each mode, so the text colour can differ in dark. The build notes a pick that no candidate makes readable (`value.contrast-low`) and a pick that a small change to the seed could flip (`value.contrast-near-tie`). Contrast is judged without opacity.

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    white: "#ffffff",
    ink: "#0a0a0a",
    brand: "#6d28d9",
    "on-brand": contrast("colors.brand", [ref("colors.white"), ref("colors.ink")]),
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-white: oklch(1 0 0);
  --acme-color-ink: oklch(0.1448 0 0);
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-on-brand: oklch(1 0 0);
}
```

```json
"on-brand": { "ref": "colors.brand", "modifiers": [{ "contrast": ["{colors.white}", "{colors.ink}"] }] }
```

To judge one pick on several backgrounds, list them as the source, or name the others in `over`; the first of the list is the source.

```ts theme
import { ref, contrast } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    white: "#ffffff",
    ink: "#0a0a0a",
    brand: "#6d28d9",
    "brand-hover": "#5b21b6",
    // the text must read on the role and on its hover, scored with APCA
    "on-brand": contrast(["colors.brand", "colors.brand-hover"], {
      candidates: [ref("colors.white"), ref("colors.ink")],
      method: "apca",
    }),
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-white: oklch(1 0 0);
  --acme-color-ink: oklch(0.1448 0 0);
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-brand-hover: oklch(0.432 0.2106 292.7591);
  --acme-color-on-brand: oklch(1 0 0);
}
```

```json
"on-brand": {
  "ref": "colors.brand",
  "modifiers": [{
    "contrast": {
      "candidates": ["{colors.white}", "{colors.ink}"],
      "method": "apca",
      "over": [{ "ref": "colors.brand-hover" }]
    }
  }]
}
```

## `multiply`

Multiplies a number, a time or a length by a number. A length times a length is not defined.

```txt
multiply(source, factor)
```

| Argument | Takes |
| --- | --- |
| `source` | a number or a length token, or another function's result |
| `factor` | a number, or a `ref()` to a number token (also on a length) |

```ts theme
import { multiply } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    sizes: {
      card: "20rem",
      wide: multiply("layout.sizes.card", 1.5), // 30rem
    },
  },
  effects: {
    opacity: {
      mid: 0.5,
      half: multiply("effects.opacity.mid", 0.5), // 0.25
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-sizes-card: 20rem;
  --acme-sizes-wide: calc(var(--acme-sizes-card) * 1.5);
  --acme-opacity-mid: 0.5;
  --acme-opacity-half: calc(var(--acme-opacity-mid) * 0.5);
}
```

```json
"wide": { "ref": "layout.sizes.card", "modifiers": [{ "multiply": 1.5 }] }
```

## `add`

Adds to a number, a length or a time.

```txt
add(source, term)
```

| Argument | Takes |
| --- | --- |
| `source` | a number, length or time token, or another function's result |
| `term` | a number for a number token, a length string (`"2rem"`) for a length, a time string (`"50ms"`, `"0.1s"`) for a time, or a `ref()` to a token of the same kind |

> **Warning:** Add a length to a length written with its unit, `"4px"`. A bare number added to a length, `add("layout.sizes.card", 4)`, is an error (`value.function-kind`) and nothing is written; so is a bare number added to a time (`add("animation.duration", 50)`): write `"50ms"`.

```ts theme
import { add } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    sizes: {
      card: "20rem",
      padded: add("layout.sizes.card", "2rem"), // 22rem: a length takes a length
    },
  },
  effects: {
    opacity: {
      mid: 0.5,
      more: add("effects.opacity.mid", 0.25), // 0.75: a number takes a number
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-sizes-card: 20rem;
  --acme-sizes-padded: calc(var(--acme-sizes-card) + 2rem);
  --acme-opacity-mid: 0.5;
  --acme-opacity-more: calc(var(--acme-opacity-mid) + 0.25);
}
```

```json
"padded": { "ref": "layout.sizes.card", "modifiers": [{ "add": "2rem" }] }
```

## `pow`

Raises a number to a power. A length cannot be raised: take the exponent of a number token, then multiply the length by it.

```txt
pow(source, exponent)
```

| Argument | Takes |
| --- | --- |
| `source` | a number token |
| `exponent` | a number, or a `ref()` to a number token |

```ts theme
import { pow } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  effects: {
    opacity: {
      mid: 0.5,
      faint: pow("effects.opacity.mid", 2), // 0.25
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-opacity-mid: 0.5;
  --acme-opacity-faint: pow(var(--acme-opacity-mid), 2);
}
```

```json
"faint": { "ref": "effects.opacity.mid", "modifiers": [{ "pow": 2 }] }
```

## `round`

Rounds to the nearest multiple of a step; a time rounds in milliseconds.

```txt
round(source, step)
```

| Argument | Takes | Range |
| --- | --- | --- |
| `source` | a number or a length token, or another function's result | |
| `step` | a plain number, in px for a length (never a length string) | above 0 |

```ts theme
import { multiply, round } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  layout: {
    sizes: {
      card: "20rem",
      snapped: round(multiply("layout.sizes.card", 1.37), 4), // to whole 4px
    },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-sizes-card: 20rem;
  --acme-sizes-snapped: round(calc(var(--acme-sizes-card) * 1.37), 0.25rem);
}
```

```json
"snapped": {
  "ref": "layout.sizes.card",
  "modifiers": [{ "multiply": 1.37 }, { "round": 4 }]
}
```

The four number functions print as CSS the browser calculates, so a change to the source still reaches the result.

> **Note:** `round()` and `pow()` are newer than `calc()`: a build that uses them lifts the browser floor it reports (`refract check` prints it).

## `tokens`

Writes a value that is part text and part tokens, where a plain string cannot hold a token: a `color-mix()` over a palette colour, or a `calc()` over a spacing step. Each `${…}` is a `ref()` (or an `{ external }` or `{ var }`); the text around it prints as written, and the result still follows the tokens it reads.

```txt
tokens`text ${ref("path")} text`
```

```ts theme
import { ref, tokens } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: {
    brand: "#6d28d9",
    soft: tokens`color-mix(in oklch, ${ref("colors.brand")}, white)`, // a colour made by the browser
  },
  layout: { spacing: { sm: 8 } },
  components: {
    card: { css: { marginInlineStart: tokens`calc(-1 * ${ref("layout.spacing.sm")})` } },
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-color-brand: oklch(0.4907 0.2412 292.5809);
  --acme-color-soft: color-mix(in oklch, var(--acme-color-brand), white);
  --acme-spacing-sm: 8px;
}
```

A colour written this way is read by the browser, not by the build, so the build cannot judge its contrast: `contrast` over it leaves the token out with `css.no-form`. `alpha` and `shift` over it are printed as relative colours, which raise the browser floor. In a JSON theme the same value is a `join`: `{ "join": ["color-mix(in oklch, ", { "ref": "colors.brand" }, ", white)"] }`. A string with `var(` in it is not a way to do this: it is an error, `ref.literal-var` ([Messages](messages.md#ref.literal-var)).

## `local`

Reads a variable the component sets in a part's `vars`. It is written inside a component's `css` (and in a `tokens` text there); anywhere else it is an error (`value.local-place`); a name that no part of the component sets is `ref.local-unset`.

```txt
local(name)
```

| Argument | Takes |
| --- | --- |
| `name` | the key of a `vars` entry of the same component (`"gap"`) |

```ts theme
import { local } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  components: {
    stack: {
      parts: {
        root: { vars: { gap: "12px" }, css: { display: "grid", gap: local("gap") } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-stack {
  --acme-stack-gap: 12px;
  display: grid;
  gap: var(--acme-stack-gap);
}
```

In JSON the read is `{ "local": "gap" }`. [Components](../theme/components.md#share-a-variable-between-the-parts-of-a-component) teaches variables.

## Condition helpers

`state`, `aria`, `axis`, `mode`, `at`, `env`, `has`, `within` and `and` build the condition of a `when` entry as the plain data it would be in JSON, with names your editor completes. They change no output: a helper's result is the object you could have written.

| Helper | Gives | JSON |
| --- | --- | --- |
| `state("hover")` | a core state or one of your own | `{ "state": "hover" }` |
| `aria("busy")` | an `aria-` attribute (a name, a list or name to value) | `{ "aria": "busy" }` |
| `axis({ tone: "bold" })` | a value of a component's axis | `{ "axis": { "tone": "bold" } }` |
| `mode({ theme: "dark" })` | a value of a mode | `{ "mode": { "theme": "dark" } }` |
| `at("md")` or `at({ max: "md" })` | a width: a breakpoint name or a range | `{ "at": "md" }` |
| `env("print")` | an environment condition | `{ "env": "print" }` |
| `has("icon", { state: "hover" })` | a part inside this one | `{ "has": { "part": "icon", "state": "hover" } }` |
| `within("root", { state: "hover" }, { depth: 1 })` | a part this one is inside; options `depth`, `disabled` | `{ "within": { "part": "root", "state": "hover", "depth": 1 } }` |
| `and(a, b)` | several conditions as one | the keys of all of them in one object |

`has` and `within` take the part first, then the condition, then (for `within`) the options: `within({ part, state })` is wrong, because the part is not a key of the condition here. `and` joins the same key where both can hold (two states become a list) and throws where they cannot (two different widths).

```ts theme
import { and, at, ref, state } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9" },
  breakpoints: { md: 768 },
  components: {
    link: {
      when: [{ if: and(state("hover"), at({ max: "md" })), css: { color: ref("colors.brand") } }],
    },
  },
} satisfies RawThemeInput;
```

```css output
@layer refract.interactive.parts {
  @media (hover: hover) {
    @media (width < 768px) {
      .acme-link:where(:hover) {
        color: var(--acme-color-brand);
      }
    }
  }
}
```

[States](../theme/states.md#style-two-states-together) and [Components](../theme/components.md#read-a-part-inside-or-above) teach each condition.

## Common mistakes

The ranges are checked at the build. Each line shows the message the build prints, without the theme's name.

### An opacity above 1

```ts theme fails
import { alpha } from "@refractkit/core";

export default {
  colors: { ink: "#0a0a0a", overlay: alpha("colors.ink", 50) },
};
```

```txt
theme.ts: error[shape.out-of-range] colors.overlay.modifiers[0].alpha: 50 is outside 0–1; use a value from 0 to 1
```

### A lightness above 100 in `adjust`

```ts theme fails
import { adjust } from "@refractkit/core";

export default {
  colors: { brand: "#6d28d9", pale: adjust("colors.brand", { l: 120 }) },
};
```

```txt
theme.ts: error[shape.out-of-range] colors.pale.modifiers[0].adjust.l: 120 is outside 0–100; use a value from 0 to 100
```

## Next steps

- [Colors](../theme/colors.md#colours-from-colours): Where the colour functions are used, with the roles that read them.
- [Anatomy of a theme](../theme/anatomy.md): How one value reads another.
- [CLI › check](cli.md#refract-check): List every value a build made, and the notes about contrast.
