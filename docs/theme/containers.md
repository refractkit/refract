# Containers

A container is a part that other parts size themselves against, in place of the screen. A card in a narrow sidebar and the same card in a wide column can then look right in both, whatever the window is. You declare each container once under `containers`, with the widths that matter, and a part names it. Each container prints a CSS `container` rule, and each rule that reads it prints an `@container` query. You need this page when a part should change with the room it has, not with the page. The examples are for an app named `acme-web`, so every name starts with the [prefix](../start/glossary.md#rule-glossary-prefix) `acme`.

Containers are not the page container of [Layout](layout.md#the-page-container), which centres your content at a maximum width. They are also not [breakpoints](breakpoints.md), which read the window; a part may read both.

| Level | For | You get |
| --- | --- | --- |
| [Start](#start) | [you, writing a theme by hand](../start/who-is-it-for.md#writing-a-theme-by-hand) | one container with shared sizes, and a container with sizes of its own |
| Generated | [you, starting from a few colours and sizes](../start/who-is-it-for.md#starting-from-a-few-colours-and-sizes) | none: a size is a width you choose |
| [Team](#team) | [a team sharing one theme](../start/who-is-it-for.md#a-small-team) | a container read from another component, ranges of sizes, a part that reads a container and a breakpoint |
| [Advanced](#advanced) | [a design-system or UI-library team](../start/who-is-it-for.md#a-design-system-team) | a container that also contains height, the anchor class for hand-written markup, sizes in rem |

Read down to the level that fits and stop there; [Which level is mine?](../start/who-is-it-for.md) says which that is. Each level builds on the one before. Put the code of a step in your `theme.ts` ([Getting started](../start/getting-started.md)); the CSS under it is what the build prints. The output sits in CSS layers, so your own unlayered CSS always wins over it.

<!-- level: start personas=1 -->
## Start

You write the widths. The spacing steps in the examples come from a seed ([Layout](layout.md#generate-a-scale-from-one-seed)); written by hand they work the same.

### One container

`$sizes` is a scale of widths that every container shares: here `sm` is 280 px, `md` is 440 px and `lg` is 640 px. `card: {}` declares a container named `card` that takes it. A part becomes that container with `container: true` (it takes the name of its component), and another part reads it with a key in `at`: `"@card/md"` holds from `md` up, when the card is at least 440 px wide.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: { $sizes: { sm: 280, md: 440, lg: 640 }, card: {} },
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    card: {
      parts: {
        root: { container: true, css: { background: ref("colors.surface"), color: ref("colors.ink") } },
        body: {
          css: { padding: ref("layout.spacing.sm") },
          at: { "@card/md": { css: { padding: ref("layout.spacing.lg") } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

The card part is the container, and the body reads it. A container does not size itself to its content, so give it a width, or put it in a parent that does. The `.acme-cq-card` rule is the container's anchor class: it makes any element a container, for markup the theme does not own (see [Advanced](#the-anchor-class)). You can ignore it here.

```css output
.acme-cq-card {
  container: acme-card / inline-size;
}

.acme-card {
  container: acme-card / inline-size;
  background: var(--acme-color-surface);
  color: var(--acme-color-ink);
}

.acme-card-body {
  padding: var(--acme-spacing-sm);
}

@container acme-card (width >= 440px) {
  .acme-card-body {
    padding: var(--acme-spacing-lg);
  }
}
```

```html
<div class="acme-card">
  <div class="acme-card-body">Roomy when the card is 440px wide or more.</div>
</div>
```

### A container with its own sizes

A container with `sizes` of its own does not use `$sizes`. When the component and the container have different names, the part writes the container's name: `container: "gallery"`. The part reads it as `"@gallery/md"`, which is 360 px here, not 440.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: {
    $sizes: { sm: 280, md: 440, lg: 640 },
    gallery: { sizes: { sm: 200, md: 360 } },
  },
  colors: { surface: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    photos: {
      parts: {
        root: { container: "gallery", css: { background: ref("colors.surface") } },
        item: {
          css: { display: "block", padding: ref("layout.spacing.sm") },
          at: { "@gallery/md": { css: { display: "inline-block", padding: ref("layout.spacing.lg") } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-cq-gallery {
  container: acme-gallery / inline-size;
}

.acme-photos {
  container: acme-gallery / inline-size;
  background: var(--acme-color-surface);
}

.acme-photos-item {
  display: block;
  padding: var(--acme-spacing-sm);
}

@container acme-gallery (width >= 360px) {
  .acme-photos-item {
    display: inline-block;
    padding: var(--acme-spacing-lg);
  }
}
```

<!-- level: team personas=3,4 -->
## Team

The theme says which container a part reads, across components, in ranges, and next to a breakpoint.

### A part reads a container of another component

A part may read any container above it, not only its own component's. Here `shell` is the `page` container, with sizes of its own (720 and 960 px), and the card reads it: the card's root caps its width from `@page/md`, and its body reads the card itself and the page, each for a different property. A read resolves to the nearest container of that name above the element, as CSS does.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: { $sizes: { sm: 280, md: 440, lg: 640 }, page: { sizes: { md: 720, lg: 960 } }, card: {} },
  colors: { surface: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    shell: { container: "page", css: { background: ref("colors.surface") } },
    card: {
      parts: {
        root: { container: true, css: { maxInlineSize: "100%" }, at: { "@page/md": { css: { maxInlineSize: "30rem" } } } },
        body: {
          css: { padding: ref("layout.spacing.sm"), gap: ref("layout.spacing.sm") },
          at: {
            "@card/md": { css: { padding: ref("layout.spacing.lg") } },
            "@page/lg": { css: { gap: ref("layout.spacing.lg") } },
          },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

The queries print in the order of the containers, then by size:

```css output
@container acme-page (width >= 720px) {
  .acme-card {
    max-inline-size: 30rem;
  }
}

@container acme-page (width >= 960px) {
  .acme-card-body {
    gap: var(--acme-spacing-lg);
  }
}

@container acme-card (width >= 440px) {
  .acme-card-body {
    padding: var(--acme-spacing-lg);
  }
}
```

An element never matches its own container. A part that reads the container it establishes, such as the card's root with `"@card/md"`, reads the card around it, and the build warns of that.

```html
<div class="acme-shell">
  <div class="acme-card">
    <div class="acme-card-body">Reads the card and the page.</div>
  </div>
</div>
```

### Below a size, and ranges

A size name alone is a minimum: from that size up. The longer forms are for the rest, and a part lists them in `when`, with the container in the condition. `{ max: "md" }` is below `md`, `{ only: "sm" }` is from `sm` up to the next size, and `{ min: "md", max: "lg" }` is a range, narrow to wide. Two entries that set one property are an error when they cover widths that partly overlap, such as `"md"` and `{ max: "lg" }`. Entries that share no width, `"md"` against `{ max: "md" }`, split one property between narrow and wide, and a range inside another is fine: the narrower one comes last and wins where both hold. The entries here set different properties.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: { $sizes: { sm: 280, md: 440, lg: 640 }, card: {} },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    card: {
      parts: {
        root: { container: true },
        body: {
          css: { display: "grid", textAlign: "start", gap: ref("layout.spacing.sm") },
          when: [
            { if: { container: { card: "md" } }, css: { gridTemplateColumns: "1fr 1fr" } },
            { if: { container: { card: { max: "md" } } }, css: { gridTemplateColumns: "1fr", textAlign: "center" } },
            { if: { container: { card: { only: "sm" } } }, css: { paddingBlock: ref("layout.spacing.md") } },
            { if: { container: { card: { min: "md", max: "lg" } } }, css: { gap: ref("layout.spacing.md") } },
          ],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
@container acme-card (width < 440px) {
  .acme-card-body {
    grid-template-columns: 1fr;
    text-align: center;
  }
}

@container acme-card (width >= 440px) {
  .acme-card-body {
    grid-template-columns: 1fr 1fr;
  }
}

@container acme-card (440px <= width < 640px) {
  .acme-card-body {
    gap: var(--acme-spacing-md);
  }
}

@container acme-card (280px <= width < 440px) {
  .acme-card-body {
    padding-block: var(--acme-spacing-md);
  }
}
```

### A container and a breakpoint together

A part may read the window and a container for one property. The container query sorts after the breakpoint, so where both hold, the container wins. Here the body is `lg` of padding from the `md` breakpoint up, and `xl` once the card is at least `md` wide.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768, lg: 1024 },
  containers: { $sizes: { sm: 280, md: 440 }, card: {} },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6, xl: 8 } } },
  components: {
    feature: {
      parts: {
        root: { container: "card" },
        body: {
          css: { paddingBlock: ref("layout.spacing.sm") },
          when: [
            { if: { at: "md" }, css: { paddingBlock: ref("layout.spacing.lg") } },
            { if: { container: { card: "md" } }, css: { paddingBlock: ref("layout.spacing.xl") } },
          ],
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (width >= 768px) {
  .acme-feature-body {
    padding-block: var(--acme-spacing-lg);
  }
}

@container acme-card (width >= 440px) {
  .acme-feature-body {
    padding-block: var(--acme-spacing-xl);
  }
}
```

<!-- level: advanced personas=5,6 -->
## Advanced

A container can also contain height, markup you write can become a container, and sizes can be written in rem.

### A container that contains height

`type` is `"inline-size"` unless you say otherwise: the container is measured by its width. `type: "size"` measures width and height, which has a cost: the part collapses to no height unless it sets one, and the build warns when it does not. In return the part's children can use container-height units such as `cqb`, written as plain CSS. No condition reads height; a condition names a size of a container and nothing else.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: {
    $sizes: { sm: 280, md: 440, lg: 640 },
    card: {},
    panel: { type: "size", sizes: { sm: 320, md: 640 } },
  },
  colors: { surface: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    panel: {
      parts: {
        root: { container: true, css: { background: ref("colors.surface"), blockSize: "20rem" } },
        content: { css: { paddingBlock: "5cqb" }, at: { "@panel/md": { css: { paddingInline: ref("layout.spacing.lg") } } } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-cq-card {
  container: acme-card / inline-size;
}

.acme-cq-panel {
  container: acme-panel / size;
}

.acme-panel {
  container: acme-panel / size;
  background: var(--acme-color-surface);
  block-size: 20rem;
}

.acme-panel-content {
  padding-block: 5cqb;
}
```

### The anchor class

Every container prints a class named `<prefix>-cq-<name>` that makes any element that container. Use it in markup you write by hand, and a part's rule reads the container it establishes. Here the `note` part names no container, and the page puts the card's anchor class on a wrapper.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: { $sizes: { sm: 280, md: 440, lg: 640 }, card: {} },
  colors: { surface: "#ffffff" },
  layout: { spacing: { base: 4, scale: { sm: 2, md: 4, lg: 6 } } },
  components: {
    note: {
      parts: {
        root: { css: { background: ref("colors.surface") } },
        body: { css: { padding: ref("layout.spacing.sm") }, at: { "@card/md": { css: { padding: ref("layout.spacing.lg") } } } },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
.acme-cq-card {
  container: acme-card / inline-size;
}
```

```html
<div class="acme-cq-card">
  <div class="acme-note-body">Wider than 440px: more padding.</div>
</div>
```

### Sizes in rem

A size is a number of px, or a length string in `px` or `rem`. Every container threshold prints in px, so `"44rem"` is read at the theme's `rootSize`, which is what `1rem` is on your page in px (10 here, so 440 px). An `em` size is an error, since in a container query an `em` is the container's own font size, not a fixed length. The `queryUnit` setting changes the unit of the media queries only: the breakpoint prints in `em`, and the container prints in `px`.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  rootSize: 10,
  queryUnit: "em",
  breakpoints: { wide: 1024 },
  containers: { card: { sizes: { sm: 280, md: "44rem", lg: "640px" } } },
  layout: { spacing: { base: 4, scale: { sm: 2, lg: 6 } } },
  components: {
    card: {
      parts: {
        root: { container: true },
        body: {
          css: { padding: ref("layout.spacing.sm") },
          at: { "@card/md": { css: { padding: ref("layout.spacing.lg") } }, wide: { css: { margin: ref("layout.spacing.sm") } } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```

```css output
@media (width >= 64em) {
  .acme-card-body {
    margin: var(--acme-spacing-sm);
  }
}

@container acme-card (width >= 440px) {
  .acme-card-body {
    padding: var(--acme-spacing-lg);
  }
}
```

Moving from a design tool or another system? [DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens; the DTCG output does not carry a container's sizes, so they stay in your theme. A [child theme](child-themes.md) states only the values it changes. Every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

## More

What this page leaves out:

- Container classes for utilities, `@card/md:p-lg` ([Utilities](utilities.md); not built in this release).
- A container condition on a stack or a grid: the `when` of a structure reads breakpoints only ([Layout](layout.md)).
- Two different containers read for one property: the one later in `containers` wins, and the build notes it.
- A [brand](brands.md#what-a-brand-may-hold) or an island that changes a container size: not allowed, because a threshold cannot read a variable. A theme of its own, a [child theme](child-themes.md) with no `route`, may change a size value.
