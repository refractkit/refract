# Containers
<!-- template: concept -->

Parts that size themselves against the room they are in, not against the window.

A card in a narrow sidebar and the same card in a wide column look right in both, whatever the window is. Declare each container once, with the widths that matter, and a part names it: the build prints the CSS `container` rule and every `@container` query that reads it.

**Read first:** [Getting started](../start/getting-started.md) (the `theme.ts` file and the [prefix](../start/glossary.md#rule-glossary-prefix) `acme` that every example here uses). Containers are not the page container of [Layout](layout.md#the-page-container), which centres your content at a maximum width. They are also not [breakpoints](breakpoints.md), which read the window; a part may read both.

## Quick start

`$sizes` is a scale of widths that every container shares: here `sm` is 280 px, `md` is 440 px and `lg` is 640 px.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  containers: { $sizes: { sm: 280, md: 440, lg: 640 }, card: {} },
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { sm: 8, md: 16, lg: 24 } },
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

```html preview caption="the same card in a narrow and a wide place: more padding from 440px"
<div style="padding:12px; background:#e5e7eb; font:13px system-ui">
  <div class="acme-card" style="width:300px; margin-bottom:12px"><div class="acme-card-body">Narrow: 300px, small padding.</div></div>
  <div class="acme-card" style="width:500px"><div class="acme-card-body">Wide: 500px, roomy padding.</div></div>
</div>
```

A part becomes a container with `container: true`: it is named after its component (`card`) and takes the shared `$sizes`, with no entry of its own. Write `card: {}` (or `card: { sizes }`) only to give it sizes or a `type` of its own, or to use the `cq-` class without a part. Another part reads the container with a key in `at`: `"@card/md"` holds from `md` up, when the card is at least 440 px wide. A container does not size itself to its content, so give it a width, or put it in a parent that does. A card 300px wide keeps `padding: var(--acme-spacing-sm)` on its body; a card 500px wide matches `@container acme-card (width >= 440px)` and gets `var(--acme-spacing-lg)`.

<!-- diagram: containers -->

> **Good to know:** A container query lifts the browser floor the build reports to Safari 16 (Chrome and Firefox already read it).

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

The `.acme-cq-card` rule is the container's anchor class, for markup the theme does not own (see [Make hand-written markup a container](#make-hand-written-markup-a-container)). You can ignore it here.

> **Good to know:** The output sits in CSS layers, so your own unlayered CSS always wins over it.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `containers: { card: {} }`, `container: true`, `"@card/md"`, `sizes`, `"44rem"` | [a part that changes with the room its container has: shared sizes, sizes of its own, sizes in rem](#container-sizes) | Start |
| `container: "page"`, `when` with `container` | [a part that reads another component's container, below a size, in a range, or beside a breakpoint](#reading-a-container) | Team |
| `type: "size"`, the `cq-` class | [a container that contains height, and hand-written markup that becomes one](#making-an-element-a-container) | Advanced |

**Also works here:** a note, `$description`, on a container (`card: { $description: "the card's box" }`) and a breakpoint beside a container in one part's `at` ([below](#read-a-container-and-a-breakpoint-together)). A container's sizes are numbers or `px` and `rem` strings: no function, mode or `at` changes them.

Each section has a small badge for the level it suits; [Who is Refract for?](../start/who-is-it-for.md) says which that is. The sections do not depend on one another unless they say so.

<!-- level: start personas=1 -->
## Container sizes

A size is a width you choose; nothing is generated. `$sizes` is the scale every container shares, and a container written `card: {}` takes it.

### Give a container sizes of its own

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

```html preview caption="the same item in a narrow and a wide gallery: roomier from 360px"
<div style="padding:12px; background:#e5e7eb; color:#1f2937; font:13px system-ui; overflow-x:auto">
  <div class="acme-photos" style="width:300px; margin-bottom:12px"><div class="acme-photos-item" style="background:#fff">Narrow: 300px</div></div>
  <div class="acme-photos" style="width:420px"><div class="acme-photos-item" style="background:#fff">Wide: 420px</div></div>
</div>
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

### Write a size in rem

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

[DTCG import and export](../adapters/dtcg/export.md) reads and writes the tokens; the DTCG output does not carry a container's sizes, so they stay in your theme.

> **Warning:** A [brand](brands.md#what-a-brand-may-hold) or an island cannot change a container size, because a threshold cannot read a variable. A theme of its own, a [child theme](child-themes.md) with no `route`, may change a size value; it states only the values it changes, and every variable shown on this page is the override surface: your app's CSS can set any `--acme-…` variable to change it.

<!-- level: team personas=3,4 -->
## Reading a container

The theme says which container a part reads, across components, in ranges, and next to a breakpoint.

### Read a container of another component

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

An element never matches its own container. A part that reads the container it establishes, such as the card's root with `"@card/md"`, reads the card around it, and the build warns of that (`cascade.own-container`: "query it from a part inside root, or establish it on an outer part"). When a part reads two different containers for one property, the one later in `containers` wins, and the build notes it (`cascade.container-order`: "set gap in only one of them, or add the entry @card/md:@page/md setting it, or reorder containers").

### Read below a size, or a range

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

### Read a container and a breakpoint together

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

> **Not built yet:** A container condition on a stack or a grid: the `when` of a structure reads breakpoints only ([Layout](layout.md)). Container prefixes on generated utility classes (`utilities`) are not built; the `@card/md:` prefix in a part's `apply` works today ([Utilities](utilities.md)).

<!-- level: advanced personas=5,6 -->
## Making an element a container

A part becomes a container with `container: true` (the component's name) or `container: "gallery"` (another name); the two ways below are for height and for markup the theme does not own.

### Contain height too

`type` is `"inline-size"` unless you say otherwise: the container is measured by its width. `type: "size"` measures width and height ([Values](../reference/values.md#values-containers-type)), which has a cost: the part collapses to no height unless it sets one, and the build warns when it does not (`cascade.container-height`; to silence it, set a height on the part, use the `inline-size` type, or silence the code with [`messages`](../reference/config.md#rule-config-messages) in the config). In return the part's children can use container-height units such as `cqb`, written as plain CSS. No condition reads height; a condition names a size of a container and nothing else.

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

### Make hand-written markup a container

Every container prints a class named `<prefix>-cq-<name>` that makes any element that container. Use it in markup you write by hand, and a part's rule reads the container it establishes.

A `note` part with no `container` of its own can read the card by `at: { "@card/md": { css: { padding: ref("layout.spacing.lg") } } }`; the build then prints only the `@container acme-card (width >= 440px)` rule, and the container itself is the markup: `<div class="acme-cq-card"><div class="acme-note-body">…</div></div>`.

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each line shows the message the build prints, without the theme's name.

### A size the container does not have

```ts theme fails
export default {
  containers: { $sizes: { sm: 280, md: 440 }, card: {} },
  components: {
    card: {
      parts: {
        root: { container: true },
        body: { css: { display: "block" }, at: { "@card/huge": { css: { display: "grid" } } } },
      },
    },
  },
};
```

```txt
theme.ts: error[build.container-unknown] components.card.parts.body.at.@card/huge: the container "card" has no size "huge" ("sm", "md"); use one of its sizes, or add "huge" to containers.$sizes (also: containers.card)
```

### A container that is not declared

```ts theme fails
export default {
  containers: { $sizes: { sm: 280, md: 440 }, card: {} },
  components: {
    card: {
      parts: {
        root: { css: { display: "block" } },
        body: { css: { display: "block" }, at: { "@crad/md": { css: { display: "grid" } } } },
      },
    },
  },
};
```

```txt
theme.ts: error[build.container-unknown] components.card.parts.body.at.@crad/md: the container "crad" is not declared: a container is never implied, its sizes would be unknown; did you mean "card"? Or declare it (containers: { crad: { sizes: { sm: 280, md: 440 } } })
```

### A size in em

```ts theme fails
export default {
  containers: { card: { sizes: { sm: 280, md: "30em" } } },
};
```

```txt
theme.ts: error[shape.pattern] containers.card.sizes.md: "30em" is in em; write px or rem: in @container, em reads the container's own font size, so the threshold would not be a fixed width ("30rem" reads the root's)
```

## Next steps

- [Breakpoints](breakpoints.md): Change a rule at a window width, where a container is not the right tool.
- [Layout](layout.md): Set the page container, columns and stacks that sit around your containers.
- [Components](components.md): Put the parts that become and read a container into a component.
- [Child themes](child-themes.md): Change a container size for one app without touching the parent.

### Reference

- [Glossary](../start/glossary.md): Container, breakpoint and the other words this page uses.
