# Switching themes

A mode, a brand and a seed are all changed after the build, with an attribute or a few lines of script; nothing is recompiled. This page is the app side of it. What a mode or a brand is, and how a theme declares one, is in [Modes](../theme/modes.md) and [Brands](../theme/brands.md). The examples are for an app named `acme-web` (prefix `acme`) with this theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#4c6ef5" }, text: "#1f2937", surface: ["#ffffff", "#0e1117"] },
  typography: { fontFamily: "system-ui, sans-serif", fontSize: 16 },
  layout: { spacing: 4 },
  components: {
    button: {
      css: { paddingBlock: ref("layout.spacing"), paddingInline: ref("layout.spacing"), border: "none" },
      axes: {
        kind: {
          solid: { css: { background: ref("colors.brand"), color: ref("colors.surface") } },
          soft: { css: { background: ref("colors.surface"), color: ref("colors.brand") } },
        },
      },
    },
  },
} satisfies RawThemeInput;
```


## Set a mode or a brand with `scope()`

<a id="rule-helper-scope"></a>
`scope({ … })` is the one helper for registry modes and brands, on any element. A mode value is always written, the default
included, so an explicit `light` wins over an inherited or OS `dark`; a missing key inherits. An on/off mode takes a
boolean: `true` writes the attribute with an empty value, `false` writes `"false"`, which turns it off inside an element
where an ancestor turned it on.

```tsx
import { scope } from "@refract-theme";

export const Dark = () => <main {...scope({ theme: "dark" })}>…</main>;
```

```txt
{"data-acme-theme":"dark"}
```

<a id="rule-helper-brand"></a>
`scope("blue")` is the shorthand for `scope({ brand: "blue" })`, and the brand key works the same for an island and a
brand-mode child.

<a id="rule-helper-elements"></a>
`elements.<name>(…)` writes the attributes of a global element that has some of its own, and `portalHost({ scope?, modes? })`
and `portalProps(trigger)` give portalled content the scope and modes of its trigger.

<a id="rule-switch-first-paint"></a>
**First paint.** A saved choice has to be on the element before the page paints, or the page flashes the other colours. The small script for that, and the three-way switch (light, dark, system), are in [Modes: a switch in your app](../theme/modes.md#a-switch-in-your-app). A brand set at build time, with no script, is in [Brands](../theme/brands.md#set-a-brand-from-your-app).

## Change a seed at run time: `retheme`

<a id="rule-retheme"></a>
`retheme(seeds, { selector? })`, from `@refract-theme/derivations`, re-declares seeds at runtime with no compiler. `seeds`
is a partial raw theme nested as a child theme writes it, and a path that is not a seed is an error that names `extends`
as the fix. It returns `{ css, vars }`: `css` is one `@layer refract.scopes.runtime` rule for the selector (the theme root
by default), which must load after `theme.css`, and `vars` holds the seeds marked `live: true`, for an inline `style`.

```ts
import { retheme } from "@refract-theme/derivations";

export const tenant = retheme({ colors: { brand: "#e8590c" } }, { selector: ".tenant" });
```

```txt
@layer refract.scopes.runtime {
  .tenant {
    --acme-color-brand: oklch(0.6442 0.1916 41.6866);
    --acme-color-brand-50: oklch(0.975 0.0129 41.6866);
```

<a id="rule-retheme-pair"></a>
A [pair](../start/glossary.md#rule-glossary-pair) is written as in the raw theme, `[default, other]`: the first value
belongs to the mode's default value, the second to its other value (`[light, dark]` for `theme`). One value replaces
both sides.

<a id="rule-retheme-apply"></a>
`retheme.apply(target, seeds)` writes the rule into a stylesheet the page adopts: the selector is `:root` when the target
is `document`, or the target element. It returns a function that removes the sheet. A second `apply` on one target
replaces the first, and it throws without a document.

```ts
import { retheme } from "@refract-theme/derivations";

const remove = retheme.apply(document, { colors: { surface: ["#fffaf0", "#1a1208"] } });
remove();
```

<a id="rule-retheme-server"></a>
For server rendering, print `retheme(seeds).css` in the page head.

<a id="rule-retheme-seed-error"></a>
A path that is not a seed throws, naming the path and `extends`:

```txt
retheme: "layout.nope" is not a seed of this theme: only a literal token or a scale's base or ratio moves at runtime: use a child theme (extends)
```

## Next

- [Modes](../theme/modes.md) and [Brands](../theme/brands.md): declaring what you switch.
- [The manifest](manifest.md): the helpers that write a part's class and attributes.
