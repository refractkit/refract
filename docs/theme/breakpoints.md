# Breakpoints
<!-- template: concept -->

Names for the widths where your design changes, so a part says `md` and the build prints the media query.

Declare the widths once and write every rule by name: no `768px` is repeated in your CSS, a change of width is one edit, and containers, column spans and a script all read the same list.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses). A [breakpoint](../start/glossary.md#rule-glossary-breakpoint) is a minimum width.

## Quick start

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: true, // sm 640, md 768, lg 1024, xl 1280, 2xl 1536 (px)
  layout: { spacing: { md: 16, lg: 24 } },
  components: {
    hero: {
      css: { paddingBlock: ref("layout.spacing.md") },
      at: { md: { css: { paddingBlock: ref("layout.spacing.lg") } } },
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the standard widths, drawn to scale"
<div style="padding:12px; background:#f3f4f6; color:#374151; font:12px system-ui">
  <div style="width:41.7%; background:#6d28d9; color:#ffffff; padding:2px 8px; margin:3px 0; border-radius:4px; white-space:nowrap">sm 640</div>
  <div style="width:50.0%; background:#6d28d9; color:#ffffff; padding:2px 8px; margin:3px 0; border-radius:4px; white-space:nowrap">md 768</div>
  <div style="width:66.7%; background:#6d28d9; color:#ffffff; padding:2px 8px; margin:3px 0; border-radius:4px; white-space:nowrap">lg 1024</div>
  <div style="width:83.3%; background:#6d28d9; color:#ffffff; padding:2px 8px; margin:3px 0; border-radius:4px; white-space:nowrap">xl 1280</div>
  <div style="width:100.0%; background:#6d28d9; color:#ffffff; padding:2px 8px; margin:3px 0; border-radius:4px; white-space:nowrap">2xl 1536</div>
</div>
```

```css output
.acme-hero {
  padding-block: var(--acme-spacing-md);
}

@media (width >= 768px) {
  .acme-hero {
    padding-block: var(--acme-spacing-lg);
  }
}
```

Put each example in your `theme.ts`; the CSS under it is what the build prints. A part's `at` map gives it other rules from a width up: this hero pads `lg` of space from `md` (768 px) up.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

> **Good to know:** A width query is written as a range (`width >= 768px`), which lifts the browser floor the build reports to Safari 16.4 (Chrome 111 and Firefox 113 already read it). `refract check` prints the floor, and so does every build.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `breakpoints: true`, `{ sm: 600, md: 768 }`, `"36rem"`, `queryUnit` | [the standard widths, widths of your own, length strings and queries in em](#the-widths) | Start |
| `at: { md: … }`, `at: { "700px": … }`, `"max-md"`, `{ max: "md" }`, `{ only }`, `{ min, max }`, `$responsive: true` | [a part that changes from a width up, below one, in a band, and an axis set per width](#a-part-at-a-width) | Start |
| `container`, `columns`, `at` on a token | [a container, column spans and tokens that follow the widths](#layout-and-tokens-at-a-width) | Generated |
| the manifest | [the widths in a script](#the-widths-in-a-script-and-other-tools) | Advanced |

**Also works here:** a breakpoint's name is a key wherever a width is read: `at` and `when` on a part, an axis value or a state ([Components](components.md)), `at` on a token ([Change a token at a width](#change-a-token-at-a-width)), the `md:` prefix of [`apply`](utilities.md), and the structures of [Layout](layout.md) (columns, stacks, grids and the container). The widths have no `$description`, no function and no `modes` of their own: they are numbers or length strings.

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## The widths

A breakpoint is a minimum width, and it is a name you pick.

### Use the standard widths

`breakpoints: true` declares `sm` 640, `md` 768, `lg` 1024, `xl` 1280 and `2xl` 1536 (px), as in the [Quick start](#quick-start). A theme that writes no `breakpoints` and names one in `at` gets the same set, and the build says so in a note; writing `true` makes a reader see it.

### Declare your own widths

Write a name and a width in px for each. A name is letters, digits, `-` and `_`, and does not look like a width (`"700px"`). Refract orders them by width, not by the order you wrote them, and a name that something else in the theme already uses, such as the state `hover`, is an error, as are two names with one width; a width of 0 only warns (`build.breakpoint-zero`). Declaring `breakpoints` replaces the standard set, so a name outside your list is an error too.

Five names are reserved for breakpoints in every build: `up`, `down`, `between`, `only` and `widths` (the [reserved words](anatomy.md#avoid-the-reserved-words)). Write `tablet` or `md`.

Each entry prints a `@media (width >= …px)` rule like the one in the Quick start, in the order of the widths. For `breakpoints: { sm: 600, md: 768, lg: 1024 }` a part with `at: { md: … , lg: … }` prints one rule at 768px and one at 1024px.

### Write a width as a length and print the query in em

A width may be a px number or a length string: `"36rem"` and `"48em"` convert at 16 px per unit, whatever `rootSize` says, because a media query reads the browser's own size. `queryUnit` says what the thresholds print in: `"px"` (the default), `"em"` or `"rem"` ([Values](../reference/values.md#values-queryUnit)).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: "36rem", md: "48em", lg: "1024px" }, // 576, 768 and 1024 px
  queryUnit: "em", // print the queries in em
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    hero: {
      css: { paddingBlock: ref("layout.spacing.sm") },
      at: { md: { css: { paddingBlock: ref("layout.spacing.md") } } },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-hero {
  padding-block: var(--acme-spacing-sm);
}

@media (width >= 48em) {
  .acme-hero {
    padding-block: var(--acme-spacing-md);
  }
}
```

<!-- level: start personas=1 -->
## A part at a width

`at: { md: … }` is the short form of `when: [{ if: { at: "md" }, css: … }]`; they are one entry. A breakpoint reads the width of the window; to read the room a part is in instead, use a [container](containers.md). A hero with `at: { md: … }` prints `@media (width >= 768px)` and follows the window; a card whose body has `"@card/md"` prints `@container acme-card (width >= 440px)` and follows the width of the card.

<!-- diagram: breakpoints-containers -->

A width with no name works too, for a rule that needs one odd width: `at: { "700px": { css: { … } } }` prints `@media (width >= 700px)`. The literal may be in `px`, `rem` or `em` (`"40em"`, and `"max-[30rem]"` in the short key), and `rem` and `em` count 16 px each, as in [a width as a length](#write-a-width-as-a-length-and-print-the-query-in-em). Two notes guard it. A literal that is the width of a breakpoint (`"768px"` with `md` at 768) says to write the name (`condition.literal-width-is-breakpoint`), and a literal of 0 as a minimum holds at every width, so the note says to write the declarations in `css` instead (`condition.literal-width-zero`).

### Change a rule below a width

A name is a minimum, so a rule for small screens is written `{ max }`: below that width. `{ max: "md" }` is below `md` and `"md"` begins at `md`, so no width matches both and they never overlap. In an `at` group the short forms are the keys `"max-md"` and `"max-[700px]"` (a literal width in brackets): `at: { "max-md": { css: { … } } }` prints `@media (width < 768px)` with the default `md`. The example below sets `md` to 600 px so the preview can show both layouts.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 600 },
  components: {
    banner: {
      css: { display: "grid", gridTemplateColumns: "1fr 1fr" },
      when: [
        // below md: one column, centred
        { if: { at: { max: "md" } }, css: { gridTemplateColumns: "1fr", textAlign: "center" } },
      ],
    },
  },
} satisfies RawThemeInput;
```

```html preview caption="the banner: two columns from md (600 px here) up, one centred column below it"
<div class="acme-banner" style="background:#fff; font:13px system-ui; color:#374151">
  <div style="padding:12px; background:#ede9fe">One</div>
  <div style="padding:12px; background:#ddd6fe">Two</div>
</div>
```

```css output
.acme-banner {
  display: grid;
  grid-template-columns: 1fr 1fr;
}

@media (width < 600px) {
  .acme-banner {
    grid-template-columns: 1fr;
    text-align: center;
  }
}
```

### Limit a rule to one band or a range

`{ only: "sm" }` is `sm` up to the next breakpoint. `{ min: "md", max: "lg" }` is a range from one breakpoint up to but not including another. A range may use a literal bound too, `{ min: "700px", max: "lg" }`. A narrower range wins over a wider one it sits inside. Two ranges that cross (a name, which is a minimum, against a `max`) and set the same property are an error, and the message names the entry to add (see [Common mistakes](#common-mistakes)).

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  layout: { spacing: { sm: 8, md: 16 } },
  components: {
    banner: {
      css: { paddingBlock: ref("layout.spacing.sm"), gap: ref("layout.spacing.sm") },
      when: [
        { if: { at: { only: "sm" } }, css: { paddingBlock: ref("layout.spacing.md") } },
        { if: { at: { min: "md", max: "lg" } }, css: { gap: ref("layout.spacing.md") } },
      ],
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (768px <= width < 1024px) {
  .acme-banner {
    gap: var(--acme-spacing-md);
  }
}

@media (640px <= width < 768px) {
  .acme-banner {
    padding-block: var(--acme-spacing-md);
  }
}
```

### Change an axis by width

An [axis](../start/glossary.md#rule-glossary-axis) is a choice a component offers. Write `$responsive: true` on it and markup can set it per breakpoint, with the attribute and a width suffix: `data-acme-actions-direction="column"` at every width and `data-acme-actions-direction-md="row"` from `md` up. Without `$responsive` the axis has one attribute.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { spacing: { md: 16 } },
  components: {
    actions: {
      css: { display: "flex", gap: ref("layout.spacing.md") },
      axes: {
        direction: {
          $responsive: true,
          column: { css: { flexDirection: "column" } },
          row: { css: { flexDirection: "row" } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

The attribute rules, from `md` up:

```css output
@media (width >= 768px) {
  .acme-actions:where([data-acme-actions-direction-md="column"]) {
    flex-direction: column;
  }

  .acme-actions:where([data-acme-actions-direction-md="row"]) {
    flex-direction: row;
  }
}
```

<!-- level: generated personas=2 -->
## Layout and tokens at a width

What Refract generates reads the widths you declared.

### Step a container with the widths

A container of `base: "fixed"` is as wide as each breakpoint from there up, capped by `maxWidth`, a breakpoint name or a px number; `base: "fluid"` is the full width up to `maxWidth` ([Values](../reference/values.md#values-layout-container-base)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 576, md: 768, lg: 1024 },
  layout: {
    container: { base: "fixed", maxWidth: "lg" }, // never wider than the lg breakpoint
  },
} satisfies RawThemeInput;
```

```css output
.acme-container {
  box-sizing: border-box;
  inline-size: 100%;
  margin-inline: auto;
}

@media (width >= 576px) {
  .acme-container {
    max-inline-size: 576px;
  }
}
```

The next widths (`768px`, `1024px`) print the same rule with their own `max-inline-size`.

### Column spans from a width

A column grid makes a span attribute for each breakpoint. `data-acme-col-span` holds at every width, and `data-acme-col-span-md` from `md` up; an offset of 0 resets a smaller breakpoint's offset. A column written `data-acme-col-span="4" data-acme-col-span-md="2"` is full width on small screens and half from `md` up. Stacks and grids that change at a width take the same names: `when: [{ if: { at: "md" }, direction: "row" }]` (see [Layout](layout.md)).

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { columns: 4 },
} satisfies RawThemeInput;
```

The rules from `md` up, the first two:

```css output
@media (width >= 768px) {
  .acme-col:where([data-acme-col-span-md="1"]) {
    grid-column-end: span 1;
  }

  .acme-col:where([data-acme-col-span-md="2"]) {
    grid-column-end: span 2;
  }
}
```

### Change a token at a width

A token takes an `at` map too. `gutters: { base: 16, at: { md: 24 } }` prints a `@media (width >= 768px)` block after the token's default, so `--acme-gutter` is 24px from `md` up (`when: [{ if: { at: "md" }, value: 24 }]` is the long form): `breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } }` prints `--acme-gutter: 16px` on `:root` and `24px` inside `@media (width >= 768px)`.

A token's `at` key is a breakpoint name, never a literal width: `at: { "700px": 24 }` on a token is an error (`name.invalid`), so declare the width as a name first (a literal width is for a part). To change a token below a width, or in a band, write the long form with a range, the same `at` conditions a part takes:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  layout: { gutters: { base: 24, when: [{ if: { at: { max: "md" } }, value: 12 }] } },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-gutter: 24px;
}

@media (width < 768px) {
  :root {
    --acme-gutter: 12px;
  }
}
```

Two entries whose widths overlap, with neither inside the other, are an error (`build.token-width-tie`), and a group with `at` and no `base` is one too (`build.token-base-missing`).

A mode's own value holds at every width; a mode value that changes by width writes its own `at`. Combinations follow the same rule: a token that depends on two modes (or on a brand and a mode) has the value of each combination at each width, so `compact` with `dark` gets the combination's own cell if it writes one, else the single-mode cell, whatever the attributes' elements (both on one element or split across `html` and a `div`).

> **Not built yet:** Utilities across widths, `utilities: { spacing: { at: ["md", "lg"] } }` (classes such as `md:p-lg`): the build warns and skips the `utilities` key. The `md:` prefix of [`apply`](../start/first-hour.md#widths-the-standard-set-and-md) works today.

<!-- level: advanced personas=5,6 -->
## The widths in a script and other tools

### Read the widths in a script

The manifest lists every breakpoint with its px width and a query string ready for `matchMedia`, so a script reads the widths the theme declared and none is written twice.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { sm: 640, md: 768 },
  colors: { ink: "#0e1117" },
} satisfies RawThemeInput;
```

The `breakpoints` entry of `refract/manifest.json` for this theme:

```json
{
  "breakpoints": {
    "sm": { "px": 640, "query": "(width >= 640px)" },
    "md": { "px": 768, "query": "(width >= 768px)" }
  }
}
```

> **Not built yet:** Media helpers for styled-components (`media.up("md")`) arrive with that adapter; the manifest above works today.

[DTCG import and export](../adapters/dtcg/export.md) reads and writes your tokens. A [child theme](child-themes.md) states only what it changes, and every variable the build prints is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A width name a state already uses

```ts theme fails
export default {
  breakpoints: { sm: 600, hover: 900 },
};
```

```txt
theme.ts: error[name.clash] breakpoints.hover: the breakpoint "hover" is also the core state "hover": a prefix such as hover: would read two things (breakpoint, container, alias, state, env and mode-value names share one namespace); rename the breakpoint
```

### A rule at a width that is not declared

```ts theme fails
export default {
  breakpoints: { sm: 600, md: 768 },
  components: {
    hero: { css: { display: "block" }, at: { tablet: { css: { display: "grid" } } } },
  },
};
```

```txt
theme.ts: error[build.breakpoint-unknown] components.hero.at.tablet: the breakpoint "tablet" is not one of the theme's breakpoints (sm, md); use a breakpoint (sm, md) or a width ("700px"), or add it: breakpoints: { tablet: <min width in px>, … } (also: breakpoints)
```

### Two rules for one property that cross

```ts theme fails
export default {
  breakpoints: { sm: 640, md: 768, lg: 1024 },
  components: {
    banner: {
      css: { gap: "4px" },
      when: [
        { if: { at: "md" }, css: { gap: "8px" } },
        { if: { at: { max: "lg" } }, css: { gap: "12px" } },
      ],
    },
  },
};
```

```txt
theme.ts: error[cascade.overlap] components.banner.when[0]: md and max-lg (components.banner.when[1]) both set gap on banner.root to different values, and neither sorts after the other; add the entry only-md setting gap, or set gap in only one of them (also: components.banner.when[1])
```

### Two names for one width

```ts theme fails
export default {
  breakpoints: { md: 768, tablet: 768 },
};
```

```txt
theme.ts: error[name.clash] breakpoints.tablet: breakpoints "md" and "tablet" have the same width (768px); give each its own width, or remove "tablet"
```

## Next steps

- [Containers](containers.md): Size a part by the room it has, not by the window.
- [Layout](layout.md): Make columns, stacks and a container that follow these widths.
- [Components](components.md): Put a part, an axis and a state under each width.
- [Modes](modes.md): Change a token's value by a mode, and by width inside it.

### Reference

- [Glossary](../start/glossary.md): Breakpoint, axis and the other words this page uses.
