# Composed and atomic
<!-- template: guide -->

`strategy` in `refract.config.ts` picks how components print. With `composed`, each part has one class that holds all its declarations. With `atomic`, a part keeps that class, and most of its token and keyword values move into shared classes of one declaration each (also called atoms), which the element carries beside it.

`composed` is the default and stays right for most projects. `atomic` is experimental: a 0.2.x patch may change the class names and which declarations are shared. It can make the CSS file smaller, and it makes the HTML bigger. With the typed helpers, CSS and JavaScript together can get bigger too ([numbers](#css-and-javascript-together)).

## Quick start

Set the [strategy](../reference/values.md#values-strategy) in the config:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  strategy: "atomic",
} satisfies RefractConfig;
```

Then build:

```sh
npx refract build
```

Here is a small card to compare the two:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" },
  layout: { spacing: { md: 16 } },
  components: {
    card: {
      css: { display: "flex", width: "36px", padding: ref("layout.spacing.md"), background: ref("colors.surface"), color: ref("colors.text") },
      states: { hover: { css: { color: ref("colors.brand") } } },
    },
  },
} satisfies RawThemeInput;
```

As `composed`, the card is one class with two rules:

```css output
.acme-card {
  display: flex;
  width: 36px;
  padding: var(--acme-spacing-md);
  background: var(--acme-color-surface);
  color: var(--acme-color-text);
}

@media (hover: hover) {
  .acme-card:where(:hover) {
    color: var(--acme-color-brand);
  }
}
```

```txt
acme-card
```

As `atomic`, the tokens and the keyword are shared classes. The `36px` is a value written in the component, so it stays on the card's own class. This is the component part of `refract/theme.css`, without the variables and the layer order:

```css
@layer refract.base.parts {
  .acme-card {
    width: 36px;
  }

  .acme_background-surface {
    background: var(--acme-color-surface);
  }

  .acme_flex {
    display: flex;
  }

  .acme_p-md {
    padding: var(--acme-spacing-md);
  }

  .acme_text-text {
    color: var(--acme-color-text);
  }
}

@layer refract.interactive.parts {
  @media (hover: hover) {
    .acme_hover\:text-brand:where(:hover) {
      color: var(--acme-color-brand);
    }
  }
}
```

The element carries the card's own class first, then the shared ones:

```txt
acme-card acme_background-surface acme_flex acme_p-md acme_text-text acme_hover:text-brand
```

## Should you use it?

| | `composed` | `atomic` |
| --- | --- | --- |
| CSS file | each part prints all its declarations | smaller when many parts repeat the same tokens; a small theme can get bigger |
| HTML size | one class per part | a longer class string, repeated on every element |
| Number of CSS rules | 3 for the card above, with the variables' rule | 7 for the same card |
| Classes in devtools | one class, with the part's styles together | the part's class and readable shared ones, with the styles spread over several rules |
| A CSS file per component | yes, with [`files: "components"`](../reference/values.md#values-adapters-files) | no |

Two large projects, to give an idea. The CSS is not minified, and the class strings are each part's string counted once:

| Project | CSS, `composed` to `atomic` | Class strings, `composed` to `atomic` |
| --- | --- | --- |
| A site with about 750 parts | 242.6 to 135.3 kB (18.5 to 14.9 kB gzip) | 21.2 to 68.4 kB |
| A large design system with about 400 parts | 165.6 to 163.8 kB gzip | 6.7 to 40.4 kB |

The design system barely gains: most of its CSS is utility classes, which are shared already. The CSS file is downloaded once and cached, while the class strings come with the HTML of every page. On the site, a page with 300 elements would carry about 27 kB of class strings instead of 8, before compression.

Measure your own theme:

```sh
npx refract check --list=strategies
```

It builds the theme both ways and marks the one your config has. For the card, the small theme where `atomic` prints more:

```txt
strategies
  composed          1.5 kB, 457 B gzip  class strings 9 B: 1 class per part
  atomic (yours)    1.6 kB, 490 B gzip  class strings 90 B: 1 class and 5 shared per part (median), 5 shared at most
  an element repeats its part's class string, so HTML grows with atomic and here the CSS file grows too
```

The [CLI reference](../reference/cli.md#rule-check-list-strategies) says what each number counts.

## CSS and JavaScript together

`atomic` makes the CSS smaller and can make CSS and JavaScript together larger. The [typed helpers](css/helpers.md) carry each part's class string, so their code grows with it.

A made-up benchmark shows it: 300 components of 3 parts, each with an axis of three values, hover, focus, a breakpoint, and light and dark. One set repeats 12 designs, the other varies its values. The component names are long and numbered, so names weigh more here than in most themes. Measured on 0.2.9, in kB gzip. JavaScript is what the helpers add to the app's bundle, and HTML is every part of 900 component instances:

| Theme | CSS | JavaScript | CSS + JavaScript | HTML |
| --- | --- | --- | --- | --- |
| varied, `composed` | 51.5 | 13.3 | 64.8 | 7.7 |
| varied, `atomic` | 42.1 | 25.9 | 68.0 | 19.1 |
| repetitive, `composed` | 28.8 | 13.1 | 41.9 | 7.7 |
| repetitive, `atomic` | 24.2 | 19.4 | 43.6 | 12.1 |

Your numbers will differ. To measure your own app:

1. Set `strategy: "composed"`, run `npx refract build`, then your app's production build.
2. Compress each CSS and JavaScript file it wrote and add up the bytes, for example `cat dist/assets/*.css | gzip -9 | wc -c` and the same for `*.js`. Use your bundler's output folder.
3. Do the same with `strategy: "atomic"`, and compare the sums.

## What is shared

A declaration is shared when its value is one token, or a keyword with a utility class name, such as `display: flex`. A state, a width from a breakpoint and the like can be shared too, and the class name says so, as `hover:` does above.

These stay on the part's own class:

- a value written in the component, such as `36px` or `#123456`;
- a value set by an axis;
- a property that a mode changes;
- two declarations that overlap, such as `padding` and `paddingInline`;
- a rule that reads `has` or `within`;
- a `::before`, `::after` or other pseudo-element;
- a hover on a part that also styles `disabled`, because its selector skips disabled elements;
- anything else a shared class could not print without changing which declaration wins.

Every element looks the same with either strategy.

## What changes for you

- **Class strings.** Take them from the [helpers](css/helpers.md) or from `manifest.json`. They change when the theme does, so don't write one by hand.
- **Class strings already in your files.** An element with `class="acme-card"` alone loses the styles of the shared classes. `refract check` finds these in `class` attributes and in calls such as `clsx("acme-card", x)`, and prints the whole string
  ([`check.shared-classes`](../reference/messages.md#check.shared-classes)). It also names a shared class the part no longer has; a class of your own is left alone when a rule in your files defines it. It helps you move over, but it can't see every place: it does not find a string you keep in a variable first
  (`const cls = "acme-card"`), one branch of a choice whose other branch is right, or `setAttribute("class", …)`. To turn it off, set it to `"off"` in the config's [`messages`](../reference/config.md#rule-config-messages).
- **Your own CSS.** Keep targeting the part's own class, such as `.acme-card`. It is always first in the string, even when it has no rule of its own.
- **A file per component.** `files: "components"` is not available, and the config check refuses it ([`config.atomic-files`](../reference/messages.md#config.atomic-files)).
- **Sass.** There is no `scss/components/<name>`: loading the theme gives you every component's rules and the shared classes. A part's mixin still writes the part's whole CSS.
- **styled-components.** It has no atomic form, so it prints each part's whole CSS, as with `composed`, and the build says so with the note [`adapter.composed`](../reference/messages.md#adapter.composed).
- **Names.** When two tokens could have the same class name, for example a colour `sm` and a font size `sm` (both `text-sm`), neither is shared.

## Keep class strings short

A part that sets many tokens in many states carries many shared classes. Set [`budget.classAtoms`](../theme/build-config.md#set-a-size-budget) to the most one part may carry:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  strategy: "atomic",
  budget: { classAtoms: 30 },
} satisfies RefractConfig;
```

A part over it gives a warning that names the parts with the most. Split the part, or use `composed`.

Every `atomic` build with the CSS or SCSS adapter also prints a line about the class strings:

```txt
shared classes: 5 (0 on two or more parts), 5 per part (median), 5 at most (card.root)
```

For the details, open `classStrings` in `refract/diagnostics.json`. It has the totals and the parts with the most shared classes.

## Next steps

- [Build config](../theme/build-config.md): The other choices about how a theme is printed, with size budgets.
- [CSS: Helpers and switching themes](css/helpers.md): The typed helpers that give you each part's class string.
- [CLI reference](../reference/cli.md): Every `refract` command and what `check --list` shows.
