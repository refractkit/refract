# Utility classes
<!-- template: concept -->

Put a small class such as `acme-p-md` on your own markup, or give a component one property from outside, and the build checks each name against your tokens.

A utility class does one thing and reads one token. An app's CSS holds only the classes its files use, so you can switch whole families on and pay for what you write.

**Read first:** [Utility words](utilities.md) (the words, such as `p-md` and `bg-ink`, that the classes are named by)

## Quick start

The `utilities` key lists the families you want classes for. Here: spacing, and the colours, the colours also under `hover`.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff" },
  layout: { spacing: { md: 16, lg: 24 } },
  utilities: { spacing: true, colors: { states: ["hover"] } },
} satisfies RawThemeInput;
```

```txt preview=bars caption="the spacing steps the classes read"
--acme-spacing-*
```

```css output
.acme-p-md {
  padding: var(--acme-spacing-md);
}
```

`hover:bg-ink`, a class under a [state](../reference/values.md#values-states-as), sits under the hover media query:

```css output
@media (hover: hover) {
  .acme-hover\:bg-ink:where(:hover) {
    background-color: var(--acme-color-ink);
  }
}
```

In your markup: `class="acme-p-md acme-hover:bg-ink"`. The starter theme already has `utilities: true`, so with it you only write the class.

## At a glance

| You write | You get | Level |
| --- | --- | --- |
| `utilities: { spacing: true }` | [classes for a family](#switch-the-families-on) | Start |
| `class="acme-md:p-md"` | [a class under a state, a width or a mode](#write-a-class) | Start |
| `button({}, { padding: "lg" })` | [a class on one part, typed](#override-one-part-from-markup) | Team |
| `utilities: { mixins: […] }` | [a mixin as one class](#a-mixin-as-a-class) | Advanced |
| `keep`, `content`, `tokens: "all"` | [what the build prints](#what-is-printed) | Team |
| the build line `css utilities: …` | [what the classes cost](#what-it-costs) | Team |

<!-- level: start personas=1 -->
## Switch the families on

A family is a group of classes. It is `true`, or an object that limits it. The families, what each holds and how many classes it prints are in [Utility names](../reference/utility-names.md#families).

`utilities: true` is the starter set: the `spacing` family, and the background, text and border colours (`bg-`, `text-`, `border-`) with `hover` and `focusVisible`. The other colour shorts (`fill-`, `outline-`, `accent-` and more) come by listing the `colors` family.

The key is checked, so a mistake in it can fail the build: a mode value that no mode has is `build.mode-value-unknown`, two classes with one name are `name.clash`, a bare mode value that is also another name of the prefixes is `name.clash`, a breakpoint, container size or mode name that reads as a prefix is `name.reserved`, and a `data-` or `aria-` prefix that a state holds, or `aria-x` beside `aria-x=true`, is `condition.one-spelling`.

### Limit a family, and add prefixes

| Key of a family | What it does |
| --- | --- |
| `include` | a list of token paths, or `{ properties, tokens }` |
| `exclude` | a list of token paths |
| `states` | prefixes for a state such as `hover`, or a library's attribute written `data-open`, `data-state=open` or `aria-busy`; `group-` before any of them reads an element you mark with the attribute `data-acme-group` (not with a class `group`) |
| `at` | prefixes for widths |
| `containers` | prefixes for [container](containers.md) sizes, written `"card/md"` |
| `env` | prefixes for the visitor's setting: `reduced-motion`, `forced-colors`, `more-contrast`, `print`, `rtl` or `ltr` ([Values](../reference/values.md#values-utilities-spacing-env)) |
| `modes` | a list of mode values (`dark`, or `theme=dark` when the value is also a breakpoint's name) |

`include.properties` takes CSS properties in camelCase, or a short with no dash: `borderBottomColor` for `border-b-…`, `columnGap` for `gap-x-…`, `bg` or `backgroundColor`. A name there that is neither prints nothing and is a warning (`value.utility-keep-unknown`) that names the nearest ones. `include.tokens` and `exclude` narrow tokens, never keywords: `bg-current` prints with `tokens: ["brand"]`. A `tokens` map keyed by a domain (`sizes`) or a slot name (`fontSize`) lists tokens of that domain only.

Two more keys of `utilities` are not families: `keep`, a list of classes to print though no file has them ([below](#a-class-is-missing)), and `mixins`, a list of mixins to [print as one class each](#a-mixin-as-a-class).

### Change the set of a parent theme

In a [child theme](child-themes.md) an object adds to the parent's `utilities`, also when the parent says `true`, as the starter does. Name only what you add or change:

```ts theme
import type { RawThemeInput } from "@refractkit/core";
import starter from "@refractkit/starter";

export default {
  format: 2,
  extends: starter,
  utilities: {
    radii: true, // one family more
    colors: { states: ["hover", "focusVisible", "active"] }, // the starter's two states, and one more
    keep: ["p-lg"],
  },
} satisfies RawThemeInput;
```

A family you name keeps the parent's settings that you don't write. A list you write (`states`, `include.properties`) replaces the parent's list; `include: ["ink"]` is a list of tokens, so the parent's `properties` stay. `keep` and `mixins` add to the parent's lists. A family of `null` goes, and `utilities: null` removes every class. `true` starts over: `colors: true` is the whole family with no prefixes, and `utilities: true` is the starter set and nothing else.

### Scroll and side colours

Two families are not in the starter set and no other family prints them: `scroll` (the `scroll-m…` and `scroll-p…` words) and `borderColors` (the colour of one side of a border). List them to get the classes and the overrides. A side colour is mostly wanted in a few colours, so list those tokens:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  format: 2,
  colors: { ink: "#0e1117", brand: "#6d28d9" },
  utilities: {
    scroll: true,
    borderColors: { include: ["brand"] }, // border-t-brand, border-s-brand and the other sides
  },
} satisfies RawThemeInput;
```

<!-- level: start personas=1 -->
## Write a class

A class is the theme prefix, then the word: `acme-p-md`, `acme-bg-ink`, `acme--mt-md`. A spacing class names its step. The base spacing value has no class (no `p`, `m` or `gap`), because a word that short stands in any text; in `apply` the bare words work.

### Under a state, a width or a mode

A prefix with a colon comes after the theme prefix: `acme-md:hover:bg-ink`. The family must list each prefix, and the order is fixed: `md:hover:`, not `hover:md:` ([How the prefixes are named](../reference/utility-names.md#how-the-prefixes-are-named)).

### What a mode or group prefix matches

These prefixes read an element around the class, for markup you write by hand. `acme` is the theme prefix.

| Prefix | The class holds |
| --- | --- |
| `dark:` | on or below an element with `data-acme-theme="dark"`, and on or below a part whose [`sets`](modes.md) fixes that value (a `sets` under a condition only while its condition holds) |
| `dark:`, a mode bound to the visitor's setting | also under that setting's media query, while the root element has no `data-acme-theme`. An attribute on the root switches this off; one lower down does not, so on a page that is dark by the setting `dark:` holds inside a `light` section too |
| `size=md:`, a mode with no binding | under the attribute and `sets` only |
| `group-hover:`, `group-busy:` | below an element you mark with `data-acme-group`, while that element is in the state. `group-hover:` prints in the hover media query, as `hover:` does |
| `group-data-state=open:`, `group-aria-sort=ascending:` | below a marked element that has the attribute |

- **Any element around the class counts, not the nearest.** Inside a `light` section of a `dark` page both `dark:` and `light:` hold, and so for two marked groups, one in the other.
- **In `apply`, `dark:` follows the nearest mode.** There it is a [switched value](utilities.md#write-a-word-for-dark), not a selector: in a `light` section of a `dark` page a button with `apply: "dark:bg-brand-500"` is light, and an element with the class `acme-dark:bg-brand-500` is still dark. For a look that follows the section, use `apply`, or a token that has both values.
- **A mode's default value needs the attribute.** `light:` holds where `data-acme-theme="light"` is written, not on a page with no attribute. Write the plain class for the default and `dark:` for the change.
- **A colour written as a pair needs no `dark:`.** With `surface: ["#ffffff", "#0b1020"]`, `bg-surface` is already light and dark. `dark:` is for a value the token does not change by itself, such as `dark:bg-brand-900`.
- **A group's own element does not match**, only what is below it. The mark is an attribute with no value, `<a data-acme-group>`; it is not a component's part, so a part named `group` is something else, and no mode can be named `group`.
- **Not there:** named groups, a `peer-` prefix, a prefix for an on/off mode that is off, and a prefix for a [brand](brands.md) (change a token in the brand). Several prefixes on one class, such as `dark:hover:`, print where [a file or `keep` has them](#what-is-printed).

### Which class wins

- **A class beats the part it sits on** in its own [band of states](states.md) and loses to the part in a later band: `bg-ink` on a button replaces its background and keeps its hover.
- **Two classes under the same condition** go shorthand first, then by name: in `class="p-md px-lg"`, `px-lg` keeps its inline padding whatever order you write them in.
- **Under different conditions, the condition decides.** A state beats a width, so `hover:` beats `md:`.
- **A `hover:` class also holds on a disabled element.** In `apply`, `hover:` on a part that styles `disabled` skips a disabled button; the class `hover:bg-ink` does not. A disabled button keeps its disabled look only for the properties its disabled rule sets, since that rule is later: where it sets no background, `hover:bg-ink` still changes it on hover. The way out is a `disabled:` class on the same property, such as `disabled:bg-surface`, which comes after `hover:`.

The whole order is in [Where a class sits in the cascade](../reference/utility-names.md#where-a-class-sits-in-the-cascade).

<!-- level: team personas=3,4 -->
## Override one part from markup

A component's helper takes utility classes as a second argument, written as CSS properties. With this theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { ink: "#0e1117", surface: "#ffffff", brand: { ladder: "#6d28d9" } },
  layout: { spacing: { md: 16, lg: 24 } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"] } },
  components: {
    button: {
      css: { padding: ref("layout.spacing.md") },
      axes: { kind: { solid: { css: { color: ref("colors.surface") } }, soft: { css: { color: ref("colors.brand") } } } },
    },
  },
} satisfies RawThemeInput;
```

```tsx
import button from "@refract-theme/components/button";

export const Save = () => (
  <button {...button({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" } })}>Save</button>
);
```

```txt
{"className":"acme-button acme-p-lg acme-text-ink acme-hover:text-brand-600","data-acme-button-kind":"soft"}
```

Each property adds its class after the part's own, in the order you write them; which one wins is decided by [the cascade](#which-class-wins), not by that order. The editor offers the values. A value the theme has no class for is a type error, and so is a property of a family that `utilities` does not list. In development the helper also warns, with the right spelling or the values, and names the family to list. A value that can be no class name (an empty string, one with a space, a boolean, an array) writes nothing.

### Spell a value and a condition

**Write what stands in the class**, the condition before its colon and the value after the property.

| You write | The class |
| --- | --- |
| `padding: "lg"` | `p-lg` |
| `marginTop: "-md"` | `-mt-md` |
| `color: { base: "ink", "focus-visible": "brand-600" }` | `text-ink focus-visible:text-brand-600` |
| `width: { base: "full", "@card/md": "layout.spacing.md" }` | `w-full @card/md:w-layout-spacing-md` |

- **`base` is no condition.** A mode value, a breakpoint or a state that is itself named `base` says what it is: `"size=base"`, `"at=base"`, `"state=base"`.
- **A full path, with its dots,** is for a token outside the domain that the property reads first (`width` reads `layout.sizes`), and for that domain's own root token (`borderRadius: "borders.radius"` is `rounded`; the base spacing has no class, so no override). A token inside the domain has the one spelling above: `"brand.600"` is refused, and the message says `"brand-600"`.
- **A keyword that is a whole class** drops the start that the property's keywords share: `alignItems: "center"` is `items-center`, `display: "hidden"` is `hidden`.
- **`filter` takes a full path** (`"effects.blur.md"`, `"effects.shadow.md"`), because `blur-` and `drop-shadow-` both set it.
- **One property each:** a class that sets two (`size-md`, `rounded-t-md`) has no override. Write both properties: `{ width: "md", height: "md" }`.
- **One value, one class:** a token named like a keyword of its property with another value (`borders.style.dashed` that is `solid`) is the error `name.clash`.

### What an override needs

- **The classes must be printed.** The types follow the theme's `utilities`; a CSS instance with `skip: ["utilities"]` prints no rule for them.
- **What it costs:** in an app, nothing until the build finds the words of an override in your files, such as `padding` and `lg`. Then the component modules import the code for overrides and the table of that family: about 0.5 kB gzipped once, and a little more for each other family you override. It finds them as it finds [a class](#what-is-printed), so ordinary code such as `<Stack gap="md">` can load it too; `refract check --list=utilities` says which families are loaded, and one place that caused each. For an override it can't see, the helper says so in development: name its class in `keep`, or its file in `content`.
- **`createHelpers`** reads the families from the manifest, which has all of them, so it adds the class where a component module adds none.
- **A theme you publish,** and a build that prints every class, carries every family the theme lists: about 0.5 kB with `utilities: true`, and about 1.3 kB with all of them.

### What an override replaces

`color: "ink"` is one value for the whole part, so it also takes the place of the values that the part has under other conditions. In development the helper says so, once for each part, property and set of values it replaces. The button above changes its colour by `kind`, so `button({}, { color: "ink" })` logs:

```txt
[refract] button.root: color "ink" now shows for every kind; to use it again, add a value to kind in the theme
```

`button({ kind: "soft" }, { color: "ink" })` names the kind, so it is meant and logs nothing. Another condition is named with what keeps it:

```txt
[refract] button.root: backgroundColor "surface" also replaces the part's own at data-state=open; to keep it, write backgroundColor: { "base": "surface", "data-state=open": ... }
```

| The part sets the property | An override with no condition |
| --- | --- |
| under `hover`, `active`, `pressed`, `disabled` and the other later [states](states.md) | keeps it, with no message |
| under a `data-` or `aria-` attribute, or a state such as `first` or `required` | replaces it |
| from a breakpoint or a container size, in a mode, in print or one direction | replaces it |
| by an axis | replaces it for every value of the axis |
| from a variable (`vars`) that any state, width or axis sets, `hover` included | replaces it: the variable is no longer read |

An override under a condition replaces the part's values while its condition holds, and logs nothing. A part that has one value for the property loses nothing, so padding, size, radius and type are quiet in most parts. The message is about the part you call: for an [instance part](components.md#make-a-part-out-of-another-component) it does not look at the component that the part sits on. Helpers from `createHelpers` do not give it, since the manifest does not hold what a part loses.

### A component with its own defaults

Give your defaults first and the caller's overrides after them. Only the part's own props go into the helper; an `onClick` or a `ref` goes on the element:

```tsx
import button, { type ButtonOverrides, type ButtonRootProps } from "@refract-theme/components/button";

const defaults = { padding: "lg" } satisfies ButtonOverrides;

export const SaveButton = ({ overrides, onClick, ...props }: ButtonRootProps & { overrides?: ButtonOverrides; onClick?: () => void }) => (
  <button onClick={onClick} {...button(props, { ...defaults, ...overrides })}>Save</button>
);
```

- **A caller's property replaces your default whole.** `{ padding: { md: "md" } }` has no `base`, so `lg` is gone at every width. To keep it, the caller writes `{ padding: { base: "lg", md: "md" } }`.
- **A shorthand and a longhand are both written, and the longhand wins its sides,** whoever wrote it. A caller's `paddingInline` beats your `padding`; your `paddingInline` also beats a caller's `padding`. So give a default as the shorthand.
- **`padding: undefined` drops the default too.** To keep it, write `{ ...overrides, padding: overrides?.padding ?? defaults.padding }`.
- **Your default can log [the message above](#what-an-override-replaces).** On a button that sets padding by `size`, `{ padding: "lg" }` does. Where you mean it, name the axis in the call: `button({ size: "md", ...props }, …)`.
- **A class by hand does what the override does,** with no message: `className="acme-p-lg"` shows the same as `{ padding: "lg" }`. Don't use both for one property: the later name in the sheet wins, so `acme-p-md` beats `{ padding: "lg" }`, and `acme-p-lg` loses to `{ padding: "md" }`. A caller changes a default through `overrides`.

<!-- level: advanced personas=5,6 -->
## A mixin as a class

`mixins` prints a [mixin](anatomy.md#mixins-how-a-foundation-reaches-a-component) as one class, for a look you want on elements of your own markup. List a mixin when the look is a set of rules and nothing more. Write a [component](components.md) when it has parts, choices such as a size or a tone, or a helper that sets its attributes.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: {
    ink: "#0e1117",
    surface: "#ffffff",
    brand: "#6d28d9",
    mixins: {
      control: {
        css: { color: ref("colors.ink"), backgroundColor: ref("colors.surface") },
        states: { hover: { css: { backgroundColor: ref("colors.brand") } } },
        at: { md: { css: { padding: "12px" } } },
      },
    },
  },
  utilities: { mixins: ["colors.mixins.control"] },
} satisfies RawThemeInput;
```

```css output
.acme-colors-control {
  color: var(--acme-color-ink);
  background-color: var(--acme-color-surface);
}

@media (width >= 768px) {
  .acme-colors-control {
    padding: 12px;
  }
}
```

```css output
@media (hover: hover) {
  .acme-colors-control:where(:hover) {
    background-color: var(--acme-color-brand);
  }
}
```

In your markup: `class="acme-colors-control"`.

### Name it and list it

- **The name** is the mixin's path without `mixins`: `typography.mixins.text.label` is `typography-text-label`, and `components.mixins.control-box` is `components-control-box`.
- **A group lists every mixin below it:** `typography.mixins.text`, not a whole `typography.mixins`. A path that names no mixin is an error with the nearest name.
- **In a child theme,** `utilities: { mixins: [...] }` is enough: it adds to what the parent has, also to the starter's `utilities: true`. `mixins: null` in the child removes them all. A mixin the child removes from the theme leaves the list, with the note `merge.removed-condition`. A theme that says `true` itself needs the object form, because `true` holds no list: write the families beside `mixins`, with `spacing: true` and `colors: { include: { properties: ["bg", "text", "border"] }, states: ["hover", "focusVisible"] }` for the starter set.
- **Two classes with one name** are the error `name.clash`, for example a mixin `colors.mixins.control` and a component `colors` with a part `control`.

### What a mixin class does

- **The whole mixin prints:** its `css`, `states`, `at`, `when`, pseudo-elements, variables and the mixins it uses. Each rule goes with its state, so the class beats a part under the same state and loses to a later one, as [every class does](#which-class-wins).
- **A property class beside it wins:** `class="acme-colors-control acme-bg-ink"` has the `ink` background, but the hover above still shows. Of two mixin classes, the later one wins in this order: `colors`, `typography`, `layout`, `borders`, `effects`, `animation`, then `components`. Inside one of these, it is the order you write the mixins in, a child theme's new ones last. The order of the theme's keys, of the list and of the names in `class` changes nothing.
- **It takes no prefix:** there is no `md:colors-control`. Put the condition in the mixin.
- **A mode in it** (`if: { mode: { theme: "dark" } }`) matches as [the prefix `dark:` does](#what-a-mode-or-group-prefix-matches): any element around the class with that attribute counts. A token with a value per mode follows the nearest.
- **A mixin made for one component can't be a class:** one that reads an axis or a part by its short name is an error, because a class belongs to no component. Name the component too: `within: { part: "card.root" }`.
- **It costs CSS:** the mixin's rules print again for the class, beside those of each component that uses it. An app prints only the classes it uses, and `keep` takes their names, as whole class names without the theme prefix (`colors-control`), not a group or a path. A published theme prints all of them, so there a group prints every mixin below it.
- **A [component's helper](#override-one-part-from-markup) takes properties only,** no mixins.

<!-- level: team personas=3,4 -->
## What is printed

The build of an app reads your project's files and prints the utility classes it finds. It finds:

- **A class**, written whole with the theme's prefix: `acme-p-lg`. It counts in any file and any text, such as a `class`, a string or `@apply`.
- **An override** in a component call: `button({}, { padding: "lg" })` prints `acme-p-lg`. The build looks for the words `padding` and `lg`, and they may be in two files. So it also prints some classes you don't use. A property written only with a value it doesn't take (`padding: 8`, `padding: "8px 12px"`) doesn't count, and neither does a `.json` file.
- **Several prefixes** on one class: `acme-md:hover:bg-ink`.

The build line counts them: `utility classes: 16 of 893 printed`; with none used there is no such line. `refract check --list=utilities` lists the classes the theme makes and which your files use.

Until a file has a class of the theme (a component's counts: `acme-button`), a variable or an import of it, **every class prints**, and the build line says why. That is so in a new project. If it stays so in your app, the build looks in the wrong folder: name the app's files in [`content`](build-config.md). A theme you publish (`package` or `link`) always prints them all, and so do the manifest and the types.

The variables are apart from this: the build leaves out unused ones only once a file reads a variable by its whole name ([build config](build-config.md)).

The classes are always in `theme.css`, with [`files: "components"`](../reference/values.md#values-adapters-files) too, because they belong to no component. An instance with `skip: ["utilities"]` prints none, with a note. The [JSON adapter](../adapters/json.md) lists the classes too.

### A class is missing

Try these in order:

1. Write the name out whole. `"acme-p-" + size` is not found; `size === "lg" ? "acme-p-lg" : "acme-p-sm"` is.
2. Name it in `keep`, without the prefix: `utilities: { spacing: true, keep: ["p-lg"] }`. This is for a name from a database or a CMS, and for one built from parts. An override whose property or value is built from parts (`` [`padding${side}`] ``) needs it too: `keep: ["pt-lg", "pb-lg"]`. So does one whose value comes from an API, and one written in a file that your theme imports.
3. Add the file to [`content`](build-config.md) in `refract.config.ts`: `content: ["../ui/src", "node_modules/@acme/ui/dist"]`. The build does not read a sibling package, `node_modules`, a file git ignores or one over 1 MB by itself.
4. Print them all: set [`tokens: "all"`](../reference/values.md#values-adapters-tokens) on the CSS adapter, or `content: []`.

`keep` only adds classes. A name in it that is no class is the warning `value.utility-keep-unknown`.

### Warnings about a class

The build warns about a class that starts as a utility of the theme does and is none (`value.utility-class-unknown`): a typo, `acme-hover:md:p-lg` in the wrong order, `acme-p` with no size, or `"acme-p-" + size`, once a file.

- **A family the theme does not list,** such as `acme-w-full` with the starter, gets one warning for the family, with the line to add: `utilities: { sizing: true }`.
- **Where it looks:** only where a class stands, that is a `class` or `className`, a call such as `cn()` or `classList.add()`, and `@apply`.
- **It stays silent when in doubt,** so it does not catch every mistake. A single word (`acme-flex`) may be a class of your own, so it gets none. With `prefix: ""` it reports only a typo of a token's name of four letters or more, and a prefix on a mixin's class.
- **A class your own stylesheet defines** is never reported. For a name from a library that is reported by mistake, add the library's CSS to [`content`](build-config.md).
- **Turn it off** or make it an error with `messages: { "value.utility-class-unknown": "off" }` or `"error"` in the config. `--strict` leaves it a warning.

<!-- level: team personas=3,4 -->
## What it costs

An app pays for the classes its files use. A published theme prints every class the key lists, so there list only the families and prefixes its users write.

For scale, take the [starter theme](../start/first-hour.md#5-with-the-starter). It sets `utilities: true`, 893 classes. With all of them printed, its minified `theme.css` grows from 11.2 kB (1.7 kB gzipped) to 75.8 kB (7.6 kB gzipped).

After a build, the summary says what the classes cost and which family to cut first. For the starter theme, not minified: `css utilities: 893 classes, 78.4 kB, 6.0 kB gzip, largest family colors (55.1 kB, 396 of 594 classes prefixed)`. [`diagnostics.json`](../adapters/every-build.md#rule-file-diagnostics) has the figures per family. The code that overrides load is [counted above](#what-an-override-needs).

## Common mistakes

The build stops with a message that names the key and says what to write instead. Each block shows the message the build prints, without the theme's name.

### A mode value that no mode has

```ts theme fails
export default {
  colors: { brand: "#6d28d9" },
  utilities: { colors: { modes: ["dark"] } },
};
```

```txt
theme.ts: error[build.mode-value-unknown] utilities.colors.modes[0]: "dark" is not a value of any mode; declare the value in a token's modes table, or list it in a modes entry
```

### Two classes with one name

`text` is the short of both the colour and the font size, so a colour `sm` and a font size `sm` would both print `text-sm`. A component's class can clash too: a component `text-muted` in a theme with the colour `muted`, or a component `p` with a part `md`. Rename it, or leave the token out: `utilities: { colors: { exclude: ["muted"] } }`.

```ts theme fails
export default {
  colors: { ink: "#0e1117", sm: "#6b7280" },
  typography: { fontSize: { sm: 14, md: 16 } },
  utilities: { colors: true, typography: true },
};
```

```txt
theme.ts: error[name.clash] utilities.typography: the utility class "acme-text-sm" would be printed for two tokens, colors.sm (color) and typography.fontSize.sm (font-size); rename one of the two tokens, or leave one out of its family with exclude
```

## Next steps

- [Utility words](utilities.md): Write the same words on a part, in the theme.
- [Components](components.md): The parts that take an override.
- [Build config](build-config.md): Name the files the build reads, with `content`.
- [Child themes](child-themes.md): Add to the utility classes of a parent theme.

### Reference

- [Utility names](../reference/utility-names.md): Families, the catalogue, names, prefixes and the cascade order.
