# Utility names
<!-- template: reference -->

The families of utility classes, the catalogue of names, and the rules that make a class name, a prefix and the order in the cascade.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  breakpoints: { md: 768 },
  colors: { ink: "#0e1117" },
  layout: { spacing: { md: 16 } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"] } },
} satisfies RawThemeInput;
```

The `states` of a family take a state's name, such as `hover`, or one of your own ([what a state is](values.md#values-states-as)).

| Part of a name | Example |
| --- | --- |
| theme prefix | `acme-` |
| condition prefixes | `md:hover:` |
| the property's short | `p`, `bg`, `text` |
| the value: a keyword or a token's path | `md`, `full`, `brand-600` |

## Find it by task

| I want to… | Use | Where |
| --- | --- | --- |
| see which families there are | the family table | [Families](#families) |
| find the class for a CSS property | the catalogue table | [The catalogue table](#the-catalogue-table) |
| know the name of a token's class | the name rules | [How a class is named](#how-a-class-is-named) |
| write a prefix in the right order | the prefix table | [How the prefixes are named](#how-the-prefixes-are-named) |
| know which class wins | the order | [Where a class sits in the cascade](#where-a-class-sits-in-the-cascade) |
| know why a class is not made | unprintable tokens and older names | [A token a property can't print](#a-token-a-property-cant-print), [Names a theme already uses](#names-a-theme-already-uses) |
| derive names in a tool of your own | `catalogue.v1.json` and the model | [The catalogue is the contract](#the-catalogue-is-the-contract) |

## Families

List a family under [`utilities`](../theme/utility-classes.md#switch-the-families-on) to get its classes.

<!-- values-docs: families -->
| Family | What it holds | In `utilities: true` | Classes with the starter's tokens |
| --- | --- | --- | --- |
| `spacing` | padding, margin and gap | yes | 299 |
| `colors` | text, background, border, outline and other colours | `bg-`, `text-`, `border-` only, also with `hover:` and `focus-visible:` | 594 |
| `radii` | corner radius | no | 75 |
| `typography` | font family, size and weight, line height and other text settings | no | 56 |
| `borders` | width and style of borders and outlines | no | 37 |
| `shadows` | box, text and drop shadows | no | 7 |
| `filters` | blur and backdrop blur | no | 0 |
| `opacity` | opacity | no | 1 |
| `motion` | transitions, animations, time and easing | no | 2 |
| `sizing` | width, height and their limits | no | 169 |
| `layout` | display, flex, alignment, position, overflow and stacking | no | 295 |
| `interaction` | cursor, text selection and pointer events | no | 8 |
| `scroll` | scroll margin and scroll padding | no | 297 |
| `borderColors` | border colour of one side or a pair of sides | no | 660 |

The count is for a family set to `true`, with no prefixes. `utilities: true` prints 893 classes over the starter: 299 of `spacing` and 594 of `colors`, with the prefixes.
<!-- /values-docs -->

## The catalogue table

One row for each CSS property and short. Search the page for the CSS property's name; the name in brackets is the key that `css` and overrides use. A short of `none` means the keyword alone is the class, and a token's class starts with the CSS name. The example classes have no theme prefix; a token in them, such as `md`, stands for a token of your theme.

<!-- values-docs: catalogue -->
| CSS property | Short | Family | Reads | Example classes |
| --- | --- | --- | --- | --- |
| `column-gap` (`columnGap`) | `gap-x` | `spacing` | `layout.spacing` | `gap-x-md` |
| `gap` | `gap` | `spacing` | `layout.spacing` | `gap-md` |
| `margin` | `m` | `spacing` | `layout.spacing` | `m-md`, `m-auto` |
| `margin-block` (`marginBlock`) | `my` | `spacing` | `layout.spacing` | `my-md`, `my-auto` |
| `margin-block-end` (`marginBlockEnd`) | `mbe` | `spacing` | `layout.spacing` | `mbe-md`, `mbe-auto` |
| `margin-block-start` (`marginBlockStart`) | `mbs` | `spacing` | `layout.spacing` | `mbs-md`, `mbs-auto` |
| `margin-bottom` (`marginBottom`) | `mb` | `spacing` | `layout.spacing` | `mb-md`, `mb-auto` |
| `margin-inline` (`marginInline`) | `mx` | `spacing` | `layout.spacing` | `mx-md`, `mx-auto` |
| `margin-inline-end` (`marginInlineEnd`) | `me` | `spacing` | `layout.spacing` | `me-md`, `me-auto` |
| `margin-inline-start` (`marginInlineStart`) | `ms` | `spacing` | `layout.spacing` | `ms-md`, `ms-auto` |
| `margin-left` (`marginLeft`) | `ml` | `spacing` | `layout.spacing` | `ml-md`, `ml-auto` |
| `margin-right` (`marginRight`) | `mr` | `spacing` | `layout.spacing` | `mr-md`, `mr-auto` |
| `margin-top` (`marginTop`) | `mt` | `spacing` | `layout.spacing` | `mt-md`, `mt-auto` |
| `padding` | `p` | `spacing` | `layout.spacing` | `p-md` |
| `padding-block` (`paddingBlock`) | `py` | `spacing` | `layout.spacing` | `py-md` |
| `padding-block-end` (`paddingBlockEnd`) | `pbe` | `spacing` | `layout.spacing` | `pbe-md` |
| `padding-block-start` (`paddingBlockStart`) | `pbs` | `spacing` | `layout.spacing` | `pbs-md` |
| `padding-bottom` (`paddingBottom`) | `pb` | `spacing` | `layout.spacing` | `pb-md` |
| `padding-inline` (`paddingInline`) | `px` | `spacing` | `layout.spacing` | `px-md` |
| `padding-inline-end` (`paddingInlineEnd`) | `pe` | `spacing` | `layout.spacing` | `pe-md` |
| `padding-inline-start` (`paddingInlineStart`) | `ps` | `spacing` | `layout.spacing` | `ps-md` |
| `padding-left` (`paddingLeft`) | `pl` | `spacing` | `layout.spacing` | `pl-md` |
| `padding-right` (`paddingRight`) | `pr` | `spacing` | `layout.spacing` | `pr-md` |
| `padding-top` (`paddingTop`) | `pt` | `spacing` | `layout.spacing` | `pt-md` |
| `row-gap` (`rowGap`) | `gap-y` | `spacing` | `layout.spacing` | `gap-y-md` |
| `accent-color` (`accentColor`) | `accent` | `colors` | `colors` | `accent-brand-600`, `accent-current` |
| `background-color` (`backgroundColor`) | `bg` | `colors` | `colors` | `bg-brand-600`, `bg-current` |
| `border-color` (`borderColor`) | `border` | `colors` | `colors` | `border-brand-600`, `border-current` |
| `caret-color` (`caretColor`) | `caret` | `colors` | `colors` | `caret-brand-600`, `caret-current` |
| `color` | `text` | `colors` | `colors` | `text-brand-600`, `text-current` |
| `fill` | `fill` | `colors` | `colors` | `fill-brand-600`, `fill-current` |
| `outline-color` (`outlineColor`) | `outline` | `colors` | `colors` | `outline-brand-600`, `outline-current` |
| `stroke` | `stroke` | `colors` | `colors` | `stroke-brand-600`, `stroke-current` |
| `text-decoration-color` (`textDecorationColor`) | `decoration` | `colors` | `colors` | `decoration-brand-600`, `decoration-current` |
| `border-bottom-left-radius` (`borderBottomLeftRadius`) | `rounded-bl` | `radii` | `borders.radius` | `rounded-bl-md`, `rounded-bl-full` |
| `border-bottom-left-radius` (`borderBottomLeftRadius`) and `border-bottom-right-radius` (`borderBottomRightRadius`) | `rounded-b` | `radii` | `borders.radius` | `rounded-b-md`, `rounded-b-full` |
| `border-bottom-right-radius` (`borderBottomRightRadius`) | `rounded-br` | `radii` | `borders.radius` | `rounded-br-md`, `rounded-br-full` |
| `border-end-end-radius` (`borderEndEndRadius`) | `rounded-ee` | `radii` | `borders.radius` | `rounded-ee-md`, `rounded-ee-full` |
| `border-end-start-radius` (`borderEndStartRadius`) | `rounded-es` | `radii` | `borders.radius` | `rounded-es-md`, `rounded-es-full` |
| `border-radius` (`borderRadius`) | `rounded` | `radii` | `borders.radius` | `rounded-md`, `rounded-full` |
| `border-start-end-radius` (`borderStartEndRadius`) | `rounded-se` | `radii` | `borders.radius` | `rounded-se-md`, `rounded-se-full` |
| `border-start-end-radius` (`borderStartEndRadius`) and `border-end-end-radius` (`borderEndEndRadius`) | `rounded-e` | `radii` | `borders.radius` | `rounded-e-md`, `rounded-e-full` |
| `border-start-start-radius` (`borderStartStartRadius`) | `rounded-ss` | `radii` | `borders.radius` | `rounded-ss-md`, `rounded-ss-full` |
| `border-start-start-radius` (`borderStartStartRadius`) and `border-end-start-radius` (`borderEndStartRadius`) | `rounded-s` | `radii` | `borders.radius` | `rounded-s-md`, `rounded-s-full` |
| `border-top-left-radius` (`borderTopLeftRadius`) | `rounded-tl` | `radii` | `borders.radius` | `rounded-tl-md`, `rounded-tl-full` |
| `border-top-left-radius` (`borderTopLeftRadius`) and `border-top-right-radius` (`borderTopRightRadius`) | `rounded-t` | `radii` | `borders.radius` | `rounded-t-md`, `rounded-t-full` |
| `border-top-left-radius` (`borderTopLeftRadius`) and `border-bottom-left-radius` (`borderBottomLeftRadius`) | `rounded-l` | `radii` | `borders.radius` | `rounded-l-md`, `rounded-l-full` |
| `border-top-right-radius` (`borderTopRightRadius`) | `rounded-tr` | `radii` | `borders.radius` | `rounded-tr-md`, `rounded-tr-full` |
| `border-top-right-radius` (`borderTopRightRadius`) and `border-bottom-right-radius` (`borderBottomRightRadius`) | `rounded-r` | `radii` | `borders.radius` | `rounded-r-md`, `rounded-r-full` |
| `font-family` (`fontFamily`) | `font` | `typography` | `typography.fontFamily` | `font-body` |
| `font-size` (`fontSize`) | `text` | `typography` | `typography.fontSize` | `text-lg` |
| `font-style` (`fontStyle`) | none | `typography` | keywords only | `italic` |
| `font-weight` (`fontWeight`) | `font` | `typography` | `typography.fontWeight` | `font-bold` |
| `letter-spacing` (`letterSpacing`) | `tracking` | `typography` | `typography.letterSpacing` | `tracking-wide` |
| `line-height` (`lineHeight`) | `leading` | `typography` | `typography.lineHeight` | `leading-snug` |
| `text-align` (`textAlign`) | none | `typography` | keywords only | `text-center` |
| `text-decoration-line` (`textDecorationLine`) | none | `typography` | keywords only | `line-through` |
| `text-decoration-thickness` (`textDecorationThickness`) | `decoration` | `typography` | keywords only | `decoration-auto` |
| `text-indent` (`textIndent`) | `indent` | `typography` | `layout.spacing` | `indent-md` |
| `text-transform` (`textTransform`) | none | `typography` | `typography.textTransform` | `text-transform-heading`, `capitalize` |
| `text-underline-offset` (`textUnderlineOffset`) | `underline-offset` | `typography` | keywords only | `underline-offset-auto` |
| `white-space` (`whiteSpace`) | none | `typography` | keywords only | `whitespace-break-spaces` |
| `border-block-end-width` (`borderBlockEndWidth`) | `border-be` | `borders` | `borders.width` | `border-be-thick` |
| `border-block-start-width` (`borderBlockStartWidth`) | `border-bs` | `borders` | `borders.width` | `border-bs-thick` |
| `border-block-width` (`borderBlockWidth`) | `border-y` | `borders` | `borders.width` | `border-y-thick` |
| `border-bottom-width` (`borderBottomWidth`) | `border-b` | `borders` | `borders.width` | `border-b-thick` |
| `border-inline-end-width` (`borderInlineEndWidth`) | `border-e` | `borders` | `borders.width` | `border-e-thick` |
| `border-inline-start-width` (`borderInlineStartWidth`) | `border-s` | `borders` | `borders.width` | `border-s-thick` |
| `border-inline-width` (`borderInlineWidth`) | `border-x` | `borders` | `borders.width` | `border-x-thick` |
| `border-left-width` (`borderLeftWidth`) | `border-l` | `borders` | `borders.width` | `border-l-thick` |
| `border-right-width` (`borderRightWidth`) | `border-r` | `borders` | `borders.width` | `border-r-thick` |
| `border-style` (`borderStyle`) | none | `borders` | `borders.style` | `border-style-rule`, `border-dashed` |
| `border-top-width` (`borderTopWidth`) | `border-t` | `borders` | `borders.width` | `border-t-thick` |
| `border-width` (`borderWidth`) | `border` | `borders` | `borders.width` | `border-thick` |
| `outline-offset` (`outlineOffset`) | `outline-offset` | `borders` | `borders.offset` | `outline-offset-lg` |
| `outline-style` (`outlineStyle`) | none | `borders` | `borders.style` | `outline-style-rule`, `outline-dashed` |
| `outline-width` (`outlineWidth`) | `outline` | `borders` | `borders.width` | `outline-thick` |
| `box-shadow` (`boxShadow`) | `shadow` | `shadows` | `effects.shadow` | `shadow-md`, `shadow-none` |
| `filter` | `drop-shadow` | `shadows` | `effects.shadow` | `drop-shadow-md` |
| `text-shadow` (`textShadow`) | `text-shadow` | `shadows` | `effects.shadow` | `text-shadow-md`, `text-shadow-none` |
| `backdrop-filter` (`backdropFilter`) | `backdrop-blur` | `filters` | `effects.blur` | `backdrop-blur-md` |
| `filter` | `blur` | `filters` | `effects.blur` | `blur-md` |
| `opacity` | `opacity` | `opacity` | `effects.opacity` | `opacity-muted` |
| `animation` | `animate` | `motion` | `animation.animations` | `animate-spin`, `animate-none` |
| `transition` | `transition` | `motion` | `animation.transitions` | `transition-fade`, `transition-none` |
| `transition-delay` (`transitionDelay`) | `delay` | `motion` | `animation.delay` | `delay-short` |
| `transition-duration` (`transitionDuration`) | `duration` | `motion` | `animation.duration` | `duration-fast` |
| `transition-timing-function` (`transitionTimingFunction`) | `ease` | `motion` | `animation.easing` | `ease-standard` |
| `height` | `h` | `sizing` | `layout.sizes` or `layout.spacing` | `h-page`, `h-auto` |
| `max-block-size` (`maxBlockSize`) | `max-block` | `sizing` | `layout.sizes` or `layout.spacing` | `max-block-page`, `max-block-fit` |
| `max-height` (`maxHeight`) | `max-h` | `sizing` | `layout.sizes` or `layout.spacing` | `max-h-page`, `max-h-fit` |
| `max-inline-size` (`maxInlineSize`) | `max-inline` | `sizing` | `layout.sizes` or `layout.spacing` | `max-inline-page`, `max-inline-fit` |
| `max-width` (`maxWidth`) | `max-w` | `sizing` | `layout.sizes` or `layout.spacing` | `max-w-page`, `max-w-fit` |
| `min-block-size` (`minBlockSize`) | `min-block` | `sizing` | `layout.sizes` or `layout.spacing` | `min-block-page`, `min-block-auto` |
| `min-height` (`minHeight`) | `min-h` | `sizing` | `layout.sizes` or `layout.spacing` | `min-h-page`, `min-h-auto` |
| `min-inline-size` (`minInlineSize`) | `min-inline` | `sizing` | `layout.sizes` or `layout.spacing` | `min-inline-page`, `min-inline-auto` |
| `min-width` (`minWidth`) | `min-w` | `sizing` | `layout.sizes` or `layout.spacing` | `min-w-page`, `min-w-auto` |
| `width` | `w` | `sizing` | `layout.sizes` or `layout.spacing` | `w-page`, `w-1-2` |
| `width` and `height` | `size` | `sizing` | `layout.sizes` or `layout.spacing` | `size-page`, `size-auto` |
| `align-items` (`alignItems`) | none | `layout` | keywords only | `items-baseline` |
| `align-self` (`alignSelf`) | none | `layout` | keywords only | `self-auto` |
| `aspect-ratio` (`aspectRatio`) | `aspect` | `layout` | `layout.aspectRatio` | `aspect-video`, `aspect-auto` |
| `bottom` | `bottom` | `layout` | `layout.spacing` | `bottom-md`, `bottom-auto` |
| `display` | none | `layout` | keywords only | `block` |
| `flex` | none | `layout` | keywords only | `flex-1` |
| `flex-basis` (`flexBasis`) | `basis` | `layout` | `layout.sizes` or `layout.spacing` | `basis-page`, `basis-1-2` |
| `flex-direction` (`flexDirection`) | none | `layout` | keywords only | `flex-col` |
| `flex-grow` (`flexGrow`) | none | `layout` | keywords only | `grow` |
| `flex-shrink` (`flexShrink`) | none | `layout` | keywords only | `shrink-0` |
| `flex-wrap` (`flexWrap`) | none | `layout` | keywords only | `flex-nowrap` |
| `inset` | `inset` | `layout` | `layout.spacing` | `inset-md`, `inset-auto` |
| `inset-block` (`insetBlock`) | `inset-y` | `layout` | `layout.spacing` | `inset-y-md`, `inset-y-auto` |
| `inset-block-end` (`insetBlockEnd`) | `inset-be` | `layout` | `layout.spacing` | `inset-be-md`, `inset-be-auto` |
| `inset-block-start` (`insetBlockStart`) | `inset-bs` | `layout` | `layout.spacing` | `inset-bs-md`, `inset-bs-auto` |
| `inset-inline` (`insetInline`) | `inset-x` | `layout` | `layout.spacing` | `inset-x-md`, `inset-x-auto` |
| `inset-inline-end` (`insetInlineEnd`) | `end` | `layout` | `layout.spacing` | `end-md`, `end-auto` |
| `inset-inline-start` (`insetInlineStart`) | `start` | `layout` | `layout.spacing` | `start-md`, `start-auto` |
| `justify-content` (`justifyContent`) | none | `layout` | keywords only | `justify-around` |
| `left` | `left` | `layout` | `layout.spacing` | `left-md`, `left-auto` |
| `object-fit` (`objectFit`) | none | `layout` | keywords only | `object-contain` |
| `order` | `order` | `layout` | keywords only | `order-first` |
| `overflow` | `overflow` | `layout` | keywords only | `overflow-auto` |
| `overflow-x` (`overflowX`) | `overflow-x` | `layout` | keywords only | `overflow-x-auto` |
| `overflow-y` (`overflowY`) | `overflow-y` | `layout` | keywords only | `overflow-y-auto` |
| `position` | none | `layout` | keywords only | `absolute` |
| `right` | `right` | `layout` | `layout.spacing` | `right-md`, `right-auto` |
| `top` | `top` | `layout` | `layout.spacing` | `top-md`, `top-auto` |
| `visibility` | none | `layout` | keywords only | `collapse` |
| `z-index` (`zIndex`) | `z` | `layout` | `effects.zIndex` | `z-raised`, `z-auto` |
| `cursor` | `cursor` | `interaction` | keywords only | `cursor-default` |
| `pointer-events` (`pointerEvents`) | `pointer-events` | `interaction` | keywords only | `pointer-events-auto` |
| `user-select` (`userSelect`) | `select` | `interaction` | keywords only | `select-all` |
| `scroll-margin` (`scrollMargin`) | `scroll-m` | `scroll` | `layout.spacing` | `scroll-m-md` |
| `scroll-margin-block` (`scrollMarginBlock`) | `scroll-my` | `scroll` | `layout.spacing` | `scroll-my-md` |
| `scroll-margin-block-end` (`scrollMarginBlockEnd`) | `scroll-mbe` | `scroll` | `layout.spacing` | `scroll-mbe-md` |
| `scroll-margin-block-start` (`scrollMarginBlockStart`) | `scroll-mbs` | `scroll` | `layout.spacing` | `scroll-mbs-md` |
| `scroll-margin-bottom` (`scrollMarginBottom`) | `scroll-mb` | `scroll` | `layout.spacing` | `scroll-mb-md` |
| `scroll-margin-inline` (`scrollMarginInline`) | `scroll-mx` | `scroll` | `layout.spacing` | `scroll-mx-md` |
| `scroll-margin-inline-end` (`scrollMarginInlineEnd`) | `scroll-me` | `scroll` | `layout.spacing` | `scroll-me-md` |
| `scroll-margin-inline-start` (`scrollMarginInlineStart`) | `scroll-ms` | `scroll` | `layout.spacing` | `scroll-ms-md` |
| `scroll-margin-left` (`scrollMarginLeft`) | `scroll-ml` | `scroll` | `layout.spacing` | `scroll-ml-md` |
| `scroll-margin-right` (`scrollMarginRight`) | `scroll-mr` | `scroll` | `layout.spacing` | `scroll-mr-md` |
| `scroll-margin-top` (`scrollMarginTop`) | `scroll-mt` | `scroll` | `layout.spacing` | `scroll-mt-md` |
| `scroll-padding` (`scrollPadding`) | `scroll-p` | `scroll` | `layout.spacing` | `scroll-p-md` |
| `scroll-padding-block` (`scrollPaddingBlock`) | `scroll-py` | `scroll` | `layout.spacing` | `scroll-py-md` |
| `scroll-padding-block-end` (`scrollPaddingBlockEnd`) | `scroll-pbe` | `scroll` | `layout.spacing` | `scroll-pbe-md` |
| `scroll-padding-block-start` (`scrollPaddingBlockStart`) | `scroll-pbs` | `scroll` | `layout.spacing` | `scroll-pbs-md` |
| `scroll-padding-bottom` (`scrollPaddingBottom`) | `scroll-pb` | `scroll` | `layout.spacing` | `scroll-pb-md` |
| `scroll-padding-inline` (`scrollPaddingInline`) | `scroll-px` | `scroll` | `layout.spacing` | `scroll-px-md` |
| `scroll-padding-inline-end` (`scrollPaddingInlineEnd`) | `scroll-pe` | `scroll` | `layout.spacing` | `scroll-pe-md` |
| `scroll-padding-inline-start` (`scrollPaddingInlineStart`) | `scroll-ps` | `scroll` | `layout.spacing` | `scroll-ps-md` |
| `scroll-padding-left` (`scrollPaddingLeft`) | `scroll-pl` | `scroll` | `layout.spacing` | `scroll-pl-md` |
| `scroll-padding-right` (`scrollPaddingRight`) | `scroll-pr` | `scroll` | `layout.spacing` | `scroll-pr-md` |
| `scroll-padding-top` (`scrollPaddingTop`) | `scroll-pt` | `scroll` | `layout.spacing` | `scroll-pt-md` |
| `border-block-color` (`borderBlockColor`) | `border-y` | `borderColors` | `colors` | `border-y-brand-600`, `border-y-current` |
| `border-block-end-color` (`borderBlockEndColor`) | `border-be` | `borderColors` | `colors` | `border-be-brand-600`, `border-be-current` |
| `border-block-start-color` (`borderBlockStartColor`) | `border-bs` | `borderColors` | `colors` | `border-bs-brand-600`, `border-bs-current` |
| `border-bottom-color` (`borderBottomColor`) | `border-b` | `borderColors` | `colors` | `border-b-brand-600`, `border-b-current` |
| `border-inline-color` (`borderInlineColor`) | `border-x` | `borderColors` | `colors` | `border-x-brand-600`, `border-x-current` |
| `border-inline-end-color` (`borderInlineEndColor`) | `border-e` | `borderColors` | `colors` | `border-e-brand-600`, `border-e-current` |
| `border-inline-start-color` (`borderInlineStartColor`) | `border-s` | `borderColors` | `colors` | `border-s-brand-600`, `border-s-current` |
| `border-left-color` (`borderLeftColor`) | `border-l` | `borderColors` | `colors` | `border-l-brand-600`, `border-l-current` |
| `border-right-color` (`borderRightColor`) | `border-r` | `borderColors` | `colors` | `border-r-brand-600`, `border-r-current` |
| `border-top-color` (`borderTopColor`) | `border-t` | `borderColors` | `colors` | `border-t-brand-600`, `border-t-current` |
<!-- /values-docs -->

## How a class is named

A class is `<property>-<value>`: the property's short (`p`, `bg`, `text`), or its CSS name when it has none (`text-transform-heading` for the token `typography.textTransform.heading`). The value is the first of three forms that applies:

1. **A keyword:** the catalogue gives the whole name, `flex` for `display: flex`, `hidden` for `display: none`, `w-full` for `width: 100%`.
2. **A token in the short's domain** (the first domain the catalogue lists for it): the token's path inside that domain, segments joined by `-`, each in kebab case (`layout.spacing.md` is `p-md`, `colors.brand.600` is `bg-brand-600`, `colors.surface.raisedHigh` is `bg-surface-raised-high`). A token at the domain's root has no value part (`rounded`); in the `spacing` family it has no class. When several properties share the short, the catalogue marks the one that owns it, and only its root token prints the bare short: `border` is the width's, `font` the weight's, `text` the font size's and `outline` the width's. The others' roots print their CSS name (`border-color`, `font-family`). Adding a property to a short renames nothing: the owner keeps the bare short.
3. **Any other token:** its full path, such as `typography-font-size-sm`. `width` reads `layout.sizes` first, so the spacing token `md` is `w-layout-spacing-md`.

A short that several properties share is picked by the token's domain: `text-ink` is a colour, `text-sm` a font size, `font-bold` a weight, `border-thin` a width. A token named like a keyword of its short is an error naming both, unless the token's value is the keyword's: a radius token `full` of `9999px` and the keyword `rounded-full` are one class, `rounded-full`, and it reads the token. A radius `full` of `12px` is the error, and so is a token named like a keyword of another property (`text-left` is `text-align`'s, so a colour `left` clashes with it). A negative starts with `-` where the property takes one (`-m-md`). The theme prefix comes first on the printed class (`acme-p-md`), and so on a negative: `acme--m-md`.

Adding a token never renames a class: each name comes from its own token's path, so a new token only adds classes. Two classes that would print one name are an error that names both tokens, and nothing is renamed for you ([the mistake](../theme/utility-classes.md#two-classes-with-one-name)).

## How the prefixes are named

A class under a condition starts with its prefixes, each followed by `:` (`md:hover:p-md`), after the theme prefix (`acme-md:p-md`). The prefixes always come in this order, so one set of conditions has one name however you list them; several of one kind are in alphabetical order:

| Kind | Prefixes |
|---|---|
| width | `md` (from `md` up), `max-md` (below `md`), `only-md` (from `md` to the next breakpoint), `md-to-lg` |
| container | `@card/md`, `@card/max-md`, `@card/only-md`, `@card/sm-to-md` |
| `data` attribute | `data-state=open`; a name alone means the attribute is present: `data-loading` |
| `aria` attribute | `aria-sort=ascending`; a name alone means `="true"`: `aria-busy`. A form a state holds is written by the state's name: `pressed`, not `aria-pressed` |
| mode | `dark`, `compact`: the value alone. `size=sm` (the mode, `=`, the value) is needed when the value is also a breakpoint, a container size, a core state, an env value, `print`, `rtl`, `ltr` or another mode's value. Written where the bare value would clash with nothing, `size=sm` is accepted and prints the bare class (`sm:`): one condition has one name. An on/off mode prints its name (`dense:`), or `dense=on:` when that name clashes |
| group | `group-` before a state, an alias, a `data-` or an `aria-` form: `group-hover`, `group-busy`, `group-data-state=open`. Inside it the order is `data-`, then `aria-`, then states in state order (`group-data-side=top:group-aria-sort=ascending:group-hover:group-disabled`). Never before an env value or `print` |
| state or alias | `hover`, `focus-visible`, `disabled`: the state's name in kebab case. Several states come in state order (`hover:disabled`) |
| print and direction | `print`, `rtl`, `ltr`, with `print` first: `print:rtl` |
| env | `reduced-motion`, `forced-colors`, `more-contrast` |

So a class with every kind is `md:@card/md:data-side=top:aria-sort=ascending:dark:group-focus:hover:disabled:print:rtl:reduced-motion:p-md`. In markup you write the name as it is (`class="md:p-md"`); the stylesheet escapes it in its selector (`.md\:p-md`), as `CSS.escape` does.

Breakpoint, container, alias, state, env and mode-value names share these prefixes, so one name can't mean two things. A mode value that is also another name is written `name=value` (the class prints `tone-kind=sm:` for a mode `toneKind`, and the entry you write is `toneKind=sm`). A `data-` or `aria-` prefix that a state holds is written by the state's name: with `open` holding `data-state="open"`, write `open`, not `data-state=open`; `aria-busy` and `aria-busy=true` are one condition, write `aria-busy`. A value can't hold a colon. A breakpoint, container size, mode name or mode value can't start with `max-`, `only-`, `group-`, `data-` or `aria-`, or hold `-to-` (`max-md` the breakpoint would print like `max-md` the range), and the build says which condition it would be taken for. The Tailwind spellings `motion-reduce` and `contrast-more` are `reduced-motion` and `more-contrast` here.

Here `sm` is a value of the mode `size` and one of the standard breakpoints, so `sm:` would read two ways:

```ts theme fails
export default {
  colors: { surface: { base: "#ffffff", modes: { size: { sm: "#f4f4f5" } } } },
  utilities: { colors: { modes: ["sm"] } },
};
```

```txt
theme.ts: error[name.clash] utilities.colors.modes[0]: the mode value "sm" of size is also the breakpoint "sm", and they share one namespace; write "size=sm"
```

## Where a class sits in the cascade

A class sits with the state of its prefix: `bg-ink` with the base rules, `hover:bg-ink` with the hover rules, after the parts of the same state. So a class beats the part in its own [band of states](../theme/states.md) and loses to the part in a later band: `bg-ink` on a button replaces its background and keeps its hover, and `hover:bg-ink` replaces its hover. A width, a container, `print` or a direction keeps the class with the base rules (`md:p-md`); a state comes later, so `hover:` beats `md:`, where Tailwind has `md:` beat `hover:`. The visitor's settings (`reduced-motion:`, `forced-colors:`, `more-contrast:`) come after every state.

Two classes under the same condition (or none) go shorthand first, then by name: in `class="p-md px-lg"`, `px-lg` keeps its inline padding whatever order you write them in, as in Tailwind. For two classes on one element, the one for a side or a corner wins over the one for the whole (`border-s-thick` over `border-thin`, `rounded-ss-lg` over `rounded-s-md`). A logical and a physical class for one side are settled by the alphabet, not by which is logical: the later name wins, so `ps-md` beats `pl-md` but `border-r-thin` beats `border-e-thick`.

The class of [a mixin](../theme/utility-classes.md#a-mixin-as-a-class) comes before all property classes of the same state or setting, with its rules for a width, a container or a mode too: `p-md` beats a padding that the mixin sets from `md` up.

Under different conditions, the condition decides, whatever the properties: all classes of one condition come before all classes of the next, so `rtl:p-md` beats `lg:p-lg` and `rtl:px-md` beats `lg:px-lg` alike. A later line of this list wins; the order you write the classes, the families and their lists in changes nothing:

1. no prefix;
2. breakpoints (a wider one later: `md:p-sm lg:p-lg` gives `p-lg` from `lg` up), then `print:`, then `rtl:` and `ltr:`;
3. containers (a wider size later; of two containers, the one declared later);
4. modes (in the order the theme declares them and their values);
5. `data-` attributes, then `aria-` attributes;
6. states, in the [order of states](../theme/states.md);
7. the visitor's settings: `reduced-motion:`, then `forced-colors:`, then `more-contrast:`.

A `group-` class with a state sits just after the classes with that state on the element itself: `group-hover:` beats `hover:` and loses to `active:`. A `group-data-` or `group-aria-` class comes after everything up to line 5 and before the states, so `group-data-state=open:` beats `aria-busy:` and loses to `hover:`.

## A token a property can't print

A family makes no class where the property can't print the token's value, in any mode or brand: a shadow of several layers has no `drop-shadow-` class (`filter` takes one `drop-shadow()`), and a shadow with a spread or `inset: true` has neither a `drop-shadow-` nor a `text-shadow-` class. Its `shadow-` class stays. The build says it once per family, in the note `value.utility-unprintable`. To drop the note, name the properties you want, such as `shadows: { include: { properties: ["shadow"] } }`.

The numbers a live scale makes beside its steps (`ratio`, `px`) get no class either: you did not write them.

## Names a theme already uses

**A name the theme already uses keeps its meaning.** `scroll`, `borderColors`, the block start and end words, the logical sides and corners, `order`, `basis`, `indent`, `underline-offset`, the thickness in `decoration` and the logical sizes came after 0.2.2. Where one of them meets a token, a keyword or a component's class that a theme already had, the older one keeps the name:

| The theme has | The name | Is | For the other one, in `apply` |
|---|---|---|---|
| a radius `s` and a base radius | `rounded-s` | the radius `s`, on every corner | `rounded-s-borders-radius`, the base radius on the start side |
| a border width and a colour `strong` | `border-t-strong`, `border-s-strong` and every other side | the width | `border-t-colors-strong` |
| a colour `2` | `decoration-2` | the colour | `css: { textDecorationThickness: "2px" }` |
| a size `full` | `basis-full` | the keyword, `100%` | `basis-layout-sizes-full` |

The build warns once for the classes it leaves out (`name.class-not-made`), and `apply` warns when a word means two things (`value.two-meanings`), with a full-path word for each. To have both classes, rename the token. If one is enough, turn the message off in the config:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  messages: { "name.class-not-made": "off" },
} satisfies RefractConfig;
```

## The catalogue is the contract

Every class name comes from one table, the catalogue: for each CSS property its short name (`p`, `bg`, `rounded`), its keywords (`flex`, `w-full`), the token domains it reads in order (the first is the one whose tokens need no path) and its family. The package publishes it as data, [`@refractkit/core/catalogue.json`](https://unpkg.com/@refractkit/core/schema/catalogue.v1.json) (put `@<version>` after `core` in the link for the version you installed; `import catalogue from "@refractkit/core/catalogue.json" with { type: "json" }`, typed by `CatalogueData` of `@refractkit/core/query`, with no cast). With it and your theme, any tool derives the same utility names the build does. The exceptions: the build makes no class for the base token of the `spacing` family (no bare `p` or `gap`), for [a token the property can't print](#a-token-a-property-cant-print), or for a live scale's own `ratio` and `px`.

The file stays `catalogue.v1.json` while its JSON shape holds; it becomes `v2` only when the shape changes. An optional key added to the file is not a shape change: `starter` (the families `utilities: true` prints) and a short's `root` (the property that owns a shared short's bare name) were added in 0.2, `since` in 0.2.3. A change that renames a utility (a short added to a property that had none, so `scroll-margin-md` becomes `scroll-m-md`) is a listed change: the changeset names it as a rename, and the old class is what `migrate` and `check` are to report.

### Read the file

- Each key of `properties` is a CSS property in camelCase. An entry has its own `keywords`, `domains` and `family`, which serve `css` values and overrides; each of its `shorts` has its own copies, and those drive the names (`filter` has `family: null` and no domains at the entry, and `blur` and `drop-shadow` each their own). `kind` is the model's token kind of the value (`color`, `length`, `time`), or `null` when only keywords fit.
- When `shorts` is empty a keyword is a whole class name (`flex-col`), and a token's utility uses the CSS name; otherwise a keyword is the word after the short (`w` and `full` give `w-full`). A short that sets several properties (`size`, `rounded-t`) sits under one property only, so to list every short, flatten every entry's `shorts`.
- To derive a name: `paddingInline` has the short `px` and the domain `layout.spacing`, so the token `layout.spacing.md` is the class `px-md` (the short, a dash, the token's path inside the first domain). `margin` has `negative: true`, so the same token also gives `-m-md`. `outlineWidth` has `bare: "px"`, so `outline-2` is `2px`; `bare` is `"px"`, `"percent"` (`opacity-50` is `0.5`) or `"number"` (`font-600`), and an optional `bareRange` (`min`, `max`, `int`) bounds it. A bare `0` needs no flag: it is read wherever `kind` is `length`.
- When two things make one name, `since` says which has it: the release a property's names came with (`"0.2.3"`), or a short's own; without it, 0.2.0. The earlier release wins. Of two of one later release, the short's owner (`root`) wins, then a keyword over a token. Two of 0.2.0 are an error.

Filter functions with no token kind (`brightness`, `contrast`, `grayscale`, `saturate`) and `truncate` have no row; `filters` lists `blur`, `backdrop-blur` and `drop-shadow` only. Short names follow Tailwind v4's, logical ones included (`mbs`, `inset-bs`, `rounded-ss`, `max-inline`). Two differ: `start` and `end` keep their names where Tailwind now writes `inset-s` and `inset-e`, and `inlineSize` and `blockSize` have no short, because `inline` and `block` are classes of `display`.

### Read the classes from a model

An adapter of your own reads the classes from the model ([the contract](../adapters/custom/contract.md)): each has `owner.kind` `"utility"`, the class in `owner.name` and as a selector in `owner.selector`. An adapter whose capabilities say `utilities: false` gets none of them, with a warning.

## Next steps

- [Utility classes](../theme/utility-classes.md): Switch the families on and write a class.
- [Utility words](../theme/utilities.md): Write the words on a part.
- [Values](values.md#the-apply-words): Every word `apply` takes.
