# Values
<!-- template: reference -->

Every key of a theme, the config or the command line that takes a fixed set of values, with what each value does.

A key such as `scale: "major-third"` takes a name from a short list. The list is here, with the number or the CSS behind each name, so you never guess one; the page that teaches a key shows its values too, and links its entry here. The tables are generated from the theme's schema.

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  typography: {
    fontSize: { base: 16, scale: "perfect-fifth" }, // one of the eight named ratios, 1.5
  },
} satisfies RawThemeInput;
```

```css output
:root {
  --acme-text: 1rem;
  --acme-text-xs: 0.4375rem;
  --acme-text-sm: 0.6875rem;
  --acme-text-md: 1rem;
  --acme-text-lg: 1.5rem;
  --acme-text-xl: 2.25rem;
  --acme-text-2xl: 3.375rem;
}
```

<!-- values-docs: index -->
- [`scale`](#values-typography-fontSize-scale): `"minor-second"`, `"major-second"`, `"minor-third"`, `"major-third"` and 4 more. Key: `typography.fontSize.scale` and 15 more.
- [`scale.curve`](#values-typography-fontSize-scale-curve): `"modular"`, `"multiples"`. Key: `typography.fontSize.scale.curve` and 11 more.
- [`unit`](#values-typography-fontSize-unit): `"px"`, `"rem"`. Key: `typography.fontSize.unit` and 7 more.
- [`letterSpacing.unit`](#values-typography-letterSpacing-unit): `"em"`, `"px"`. Key: `typography.letterSpacing.unit`.
- [`fluid.follow`](#values-typography-fontSize-fluid-follow): `"viewport"`, `"container"`. Key: `typography.fontSize.fluid.follow` and 1 more.
- [`fontWeight`](#values-typography-fontWeight): `"normal"`, `"bold"`, `"lighter"`, `"bolder"`. Key: `typography.fontWeight.<name>`.
- [`lineHeight`](#values-typography-lineHeight): `"normal"`. Key: `typography.lineHeight.<name>`.
- [`textTransform`](#values-typography-textTransform): `"none"`, `"capitalize"`, `"uppercase"`, `"lowercase"`, `"full-width"`, `"full-size-kana"`. Key: `typography.textTransform.<name>`.
- [`fontFaces display`](#values-typography-fontFaces-display): `"auto"`, `"block"`, `"swap"`, `"fallback"`, `"optional"`. Key: `typography.fontFaces.<family>.display` and 1 more.
- [`harmony`](#values-colors-harmony): `"complement"`, `"analogous"`, `"split-complement"`, `"triadic"`, `"tetradic"`. Key: `colors.<name>.harmony`.
- [`ladder.curve`](#values-colors-ladder-curve): `"table"`, `"linear"`. Key: `colors.<name>.ladder.curve`.
- [`ladder.anchor`](#values-colors-ladder-anchor): `50`, `100`, `200`, `300` and 7 more. Key: `colors.<name>.ladder.anchor`.
- [`contrast method`](#values-contrast-method): `"wcag2"`, `"apca"`. Key: `contrast.method`.
- [`aspectRatio`](#values-layout-aspectRatio): a number above 0, or a text `"w / h"`. Key: `layout.aspectRatio.<name>`.
- [`layout direction`](#values-layout-stacks-direction): `"row"`, `"column"`. Key: `layout.stacks.<name>.direction` and 2 more.
- [`container.base`](#values-layout-container-base): `"fixed"`, `"fluid"`. Key: `layout.container.base` and 1 more.
- [`length keywords`](#values-layout-spacing): `"auto"`, `"none"`, `"normal"`, `"stretch"` and 11 more. Key: `layout.spacing.<name>` and 12 more.
- [`borders.style`](#values-borders-style): `"none"`, `"hidden"`, `"dotted"`, `"dashed"` and 6 more. Key: `borders.style.<name>`.
- [`effects colour keywords`](#values-effects-shadow-color): `"transparent"`, `"currentColor"`. Key: `effects.shadow.<name>.color` and 1 more.
- [`gradient.type`](#values-effects-gradient-type): `"linear"`, `"radial"`, `"conic"`. Key: `effects.gradient.<name>.type`.
- [`gradient.shape`](#values-effects-gradient-shape): `"circle"`, `"ellipse"`. Key: `effects.gradient.<name>.shape`.
- [`none (effects)`](#values-effects-shadow): `"none"`. Key: `effects.shadow.<name>` and 3 more.
- [`easing`](#values-animation-easing): `"linear"`, `"ease"`, `"ease-in"`, `"ease-out"` and 3 more. Key: `animation.easing.<name>` and 2 more.
- [`animation direction`](#values-animation-animations-direction): `"normal"`, `"reverse"`, `"alternate"`, `"alternate-reverse"`. Key: `animation.animations.<name>.direction`.
- [`animation fillMode`](#values-animation-animations-fillMode): `"none"`, `"forwards"`, `"backwards"`, `"both"`. Key: `animation.animations.<name>.fillMode`.
- [`animation iterationCount`](#values-animation-animations-iterationCount): `"infinite"`. Key: `animation.animations.<name>.iterationCount`.
- [`animation playState`](#values-animation-animations-playState): `"running"`, `"paused"`. Key: `animation.animations.<name>.playState`.
- [`queryUnit`](#values-queryUnit): `"px"`, `"em"`, `"rem"`. Key: `queryUnit`.
- [`containers.type`](#values-containers-type): `"inline-size"`, `"size"`. Key: `containers.<name>.type`.
- [`modes scheme`](#values-modes-scheme): `"light"`, `"dark"`. Key: `modes.<mode>.scheme.<value>`.
- [`modes bind`](#values-modes-bind): `"prefers-color-scheme"`, `"prefers-contrast"`, `"prefers-reduced-motion"`, `"prefers-reduced-transparency"`, `"forced-colors"`. Key: `modes.<mode>.bind`.
- [`state names`](#values-states-as): 29 state names. Key: `states.<name>.as` and 6 more.
- [`states native`](#values-states-native): `"outside"`. Key: `states.<name>.native` and 1 more.
- [`globals.reset`](#values-globals-reset): `"reset"`, `"normalize"`, `"preflight"`. Key: `globals.reset`.
- [`globals.reducedMotion`](#values-globals-reducedMotion): `"scoped"`. Key: `globals.reducedMotion`.
- [`utilities env`](#values-utilities-spacing-env): `"reduced-motion"`, `"forced-colors"`, `"more-contrast"`, `"print"`, `"rtl"`, `"ltr"`. Key: `utilities.spacing.env` and 13 more.
- [`brands route`](#values-brands-route): `"island"`. Key: `brands.<name>.route`.
- [`env (when.if.env)`](#values-colors-mixins-when-if-env): `"reduced-motion"`, `"motion-safe"`, `"forced-colors"`, `"more-contrast"`, `"print"`. Key: `colors.mixins.<name>.when.if.env` and 1 more.
- [`env.dir (when.if.env.dir)`](#values-colors-mixins-when-if-env-dir): `"rtl"`, `"ltr"`. Key: `colors.mixins.<name>.when.if.env.dir` and 1 more.
- [`theme format`](#values-format): `2`. Key: `format` and 1 more.
- [`config strategy`](#values-strategy): `"composed"`, `"atomic"`. Key: `strategy`.
- [`config additions`](#values-additions): `"note"`, `"error"`. Key: `additions` and 1 more.
- [`config brands`](#values-brands): `"mode"`, `"island"`. Key: `brands` and 1 more.
- [`themes route`](#values-themes-route): `"island"`, `"mode"`. Key: `themes.route`.
- [`config messages`](#values-messages): `"off"`, `"note"`, `"warning"`, `"error"`. Key: `messages.<code>` and 1 more.
- [`adapters.use`](#values-adapters-use): `"css"`, `"scss"`, `"styled-components"`, `"json"` and 4 more. Key: `adapters.use` and 1 more.
- [`adapters.skip`](#values-adapters-skip): `"color"`, `"length"`, `"number"`, `"string"` and 29 more. Key: `adapters.skip`.
- [`adapters.for`](#values-adapters-for): `"figma"`. Key: `adapters.for`.
- [`adapters.tokens`](#values-adapters-tokens): `"used"`, `"all"`. Key: `adapters.tokens`.
- [`adapters.files`](#values-adapters-files): `"components"`. Key: `adapters.files`.
- [`adapters.values`](#values-adapters-values): `"baked"`. Key: `adapters.values`.
- [`adapters.shadow`](#values-adapters-shadow): `"inherit"`, `"isolated"`. Key: `adapters.shadow`.
- [`config link`](#values-link): `true`. Key: `link`.
- [`--list`](#values-refract-check-list): `"modes"`, `"seeds"`, `"tokens"`, `"mapped"` and 6 more. Key: `refract check --list`.
- [`--format`](#values-refract-import-format): `"json"`, `"ts"`. Key: `refract import --format` and 1 more.
- [`--adapter`](#values-refract-init-adapter): `"css"`, `"scss"`, `"styled-components"`, `"json"`, `"dtcg"`. Key: `refract init --adapter`.
- [`--with`](#values-refract-import-with): `"dtcg"`. Key: `refract import --with`.
<!-- /values-docs -->

## Find it by task

| You want to | Look at |
| --- | --- |
| choose how fast sizes grow | [`scale`](#values-typography-fontSize-scale) and its [curve](#values-typography-fontSize-scale-curve) |
| choose pixels or rem | [`unit`](#values-typography-fontSize-unit) |
| add a second palette from a seed colour | [`harmony`](#values-colors-harmony) |
| set the shade a seed colour is | [`ladder.anchor`](#values-colors-ladder-anchor) |
| make a container fixed or fluid | [`container.base`](#values-layout-container-base) |
| pick a reset | [`globals.reset`](#values-globals-reset) |
| pick an easing | [`easing`](#values-animation-easing) |
| name a state | [state names](#values-states-names) |
| choose which tokens a build prints | [`adapters tokens`](#values-adapters-tokens) |
| choose what `check --list` prints | [`--list`](#values-cli-check-list) |

<!-- values-docs: entries -->
## Typography

Taught on [Typography](../theme/typography.md).

<a id="values-typography-fontSize-scale"></a><a id="values-layout-spacing-scale"></a><a id="values-layout-gutters-scale"></a><a id="values-layout-sizes-scale"></a><a id="values-borders-radius-scale"></a><a id="values-borders-width-scale"></a><a id="values-borders-offset-scale"></a><a id="values-effects-blur-scale"></a><a id="values-effects-opacity-scale"></a><a id="values-effects-zIndex-scale"></a><a id="values-animation-duration-scale"></a><a id="values-animation-delay-scale"></a><a id="values-typography-fontSize-scale-ratio"></a><a id="values-typography-fontSize-fluid-ratio"></a><a id="values-scale-ratio"></a><a id="values-fluid-ratio"></a>

### `scale`

Keys: `typography.fontSize.scale`, `layout.spacing.scale`, `layout.gutters.scale`, `layout.sizes.scale`, `borders.radius.scale`, `borders.width.scale`, `borders.offset.scale`, `effects.blur.scale`, `effects.opacity.scale`, `effects.zIndex.scale`, `animation.duration.scale`, `animation.delay.scale`, `typography.fontSize.scale.ratio`, `typography.fontSize.fluid.ratio`, `<group>.<slot>.scale.ratio`, `<group>.<slot>.fluid.ratio`.

| Value | Ratio |
| --- | --- |
| `"minor-second"` | `1.067` |
| `"major-second"` | `1.125` |
| `"minor-third"` | `1.2` |
| `"major-third"` | `1.25` |
| `"perfect-fourth"` | `1.333` |
| `"augmented-fourth"` | `1.414` |
| `"perfect-fifth"` | `1.5` |
| `"golden"` | `1.618` |

**Default:** none: a scale is optional.

A number above 1 is the ratio itself (`scale: 1.2`). A map of steps to factors, `{ sm: 2, md: 4 }`, makes each step the base times its factor. Each step is the ratio times the one before. The object form takes the keys below (one at least: an empty object is an error). A ratio on `opacity` needs steps of its own: with the default six, a step passes 1 and the build stops.

| Key | Takes | What it does |
| --- | --- | --- |
| `curve` | `"modular"` or `"multiples"` | how a step is made from the base: see `scale.curve`; with a `ratio` the curve is `modular`, with `factors` it is `multiples` |
| `ratio` | a number above 1, or a name of the table above | how much bigger each step is than the one below (`modular`) |
| `steps` | a list of step names | the names of the steps (`modular`); default `["xs", "sm", "md", "lg", "xl", "2xl"]` |
| `anchor` | one of the `steps` | the step that equals the base (`modular`); default `"md"` |
| `factors` | a map of step to number | each step is the base times its factor (`multiples`) |
| `precision` | a whole number, 0 to 4 | the decimal places of a length's px value (a length scale only); default 0 for `modular`, 4 for `multiples` |
| `at` | a map of step to value, or `null` | pins a step to a value (a number, or a px, rem or em length for a length scale); the scale does not move it; `null` takes a parent's pin away |

<a id="values-typography-fontSize-scale-curve"></a><a id="values-layout-spacing-scale-curve"></a><a id="values-layout-gutters-scale-curve"></a><a id="values-layout-sizes-scale-curve"></a><a id="values-borders-radius-scale-curve"></a><a id="values-borders-width-scale-curve"></a><a id="values-borders-offset-scale-curve"></a><a id="values-effects-blur-scale-curve"></a><a id="values-effects-opacity-scale-curve"></a><a id="values-effects-zIndex-scale-curve"></a><a id="values-animation-duration-scale-curve"></a><a id="values-animation-delay-scale-curve"></a>

### `scale.curve`

Keys: `typography.fontSize.scale.curve`, `layout.spacing.scale.curve`, `layout.gutters.scale.curve`, `layout.sizes.scale.curve`, `borders.radius.scale.curve`, `borders.width.scale.curve`, `borders.offset.scale.curve`, `effects.blur.scale.curve`, `effects.opacity.scale.curve`, `effects.zIndex.scale.curve`, `animation.duration.scale.curve`, `animation.delay.scale.curve`.

| Value | What it does |
| --- | --- |
| `"modular"` | each step is the base times the ratio to a power: `ratio`, `steps` and `anchor` go with it. A named ratio or a number as `scale` is this curve |
| `"multiples"` | each step is the base times a factor you write: `factors` goes with it. A map of steps to factors as `scale` is this curve |

**Default:** `modular` with a `ratio`, `multiples` with `factors`.

<a id="values-typography-fontSize-unit"></a><a id="values-layout-spacing-unit"></a><a id="values-layout-gutters-unit"></a><a id="values-layout-sizes-unit"></a><a id="values-borders-radius-unit"></a><a id="values-borders-width-unit"></a><a id="values-borders-offset-unit"></a><a id="values-effects-blur-unit"></a>

### `unit`

Keys: `typography.fontSize.unit`, `layout.spacing.unit`, `layout.gutters.unit`, `layout.sizes.unit`, `borders.radius.unit`, `borders.width.unit`, `borders.offset.unit`, `effects.blur.unit`.

| Value | What it does |
| --- | --- |
| `"px"` | prints the length in pixels |
| `"rem"` | prints the length in rem: the pixels divided by `rootSize` (16 unless you write it) |

**Default:** `rem` for `typography.fontSize`, `px` for every other length.

<a id="values-typography-letterSpacing-unit"></a>

### `letterSpacing.unit`

Keys: `typography.letterSpacing.unit`.

| Value | What it does |
| --- | --- |
| `"em"` | prints the spacing in em, relative to the text's own size |
| `"px"` | prints the spacing in pixels |

**Default:** `em`.

<a id="values-typography-fontSize-fluid-follow"></a><a id="values-fluid-follow"></a>

### `fluid.follow`

Keys: `typography.fontSize.fluid.follow`, `<group>.<slot>.fluid.follow`.

| Value | What it does |
| --- | --- |
| `"viewport"` | the size grows with the width of the viewport |
| `"container"` | the size grows with the width of the nearest container |

**Default:** `"viewport"`.

<a id="values-typography-fontWeight"></a>

### `fontWeight`

Keys: `typography.fontWeight.<name>`.

| Value | What it does |
| --- | --- |
| `"normal"` | regular weight (the same as 400) |
| `"bold"` | bold weight (the same as 700) |
| `"lighter"` | one step lighter than the parent's weight |
| `"bolder"` | one step bolder than the parent's weight |

A number from 1 to 1000 (`600`) prints as written as that weight.

<a id="values-typography-lineHeight"></a>

### `lineHeight`

Keys: `typography.lineHeight.<name>`.

| Value | What it does |
| --- | --- |
| `"normal"` | the font's own line height |

A number (`1.5`) is a multiple of the text's size; a length or another text prints as written.

<a id="values-typography-textTransform"></a>

### `textTransform`

Keys: `typography.textTransform.<name>`.

| Value | What it does |
| --- | --- |
| `"none"` | no change of case |
| `"capitalize"` | the first letter of each word in capitals |
| `"uppercase"` | every letter in capitals |
| `"lowercase"` | every letter in small letters |
| `"full-width"` | characters written full width (for East Asian text) |
| `"full-size-kana"` | small kana written as full-size kana |

<a id="values-typography-fontFaces-display"></a><a id="values-typography-fontFaces-faces-display"></a>

### `fontFaces display`

Keys: `typography.fontFaces.<family>.display`, `typography.fontFaces.<family>.faces.display`.

| Value | What it does |
| --- | --- |
| `"auto"` | the browser decides |
| `"block"` | text is invisible until the font loads |
| `"swap"` | text shows at once in a fallback font and swaps when the font loads |
| `"fallback"` | a very short invisible period, then a fallback font; the swap happens only if the font loads soon |
| `"optional"` | a very short invisible period; the font is used only if it is already there, else the fallback stays |

**Default:** `swap`.

## Colors

Taught on [Colors](../theme/colors.md).

<a id="values-colors-harmony"></a>

### `harmony`

Keys: `colors.<name>.harmony`.

| Value | What it does |
| --- | --- |
| `"complement"` | one palette, the hue turned 180 degrees: `<name>-complement` |
| `"analogous"` | two palettes, the hue turned -30 and +30 degrees: `<name>-analogous1`, `<name>-analogous2` |
| `"split-complement"` | two palettes, turned 150 and 210 degrees: `<name>-split1`, `<name>-split2` |
| `"triadic"` | two palettes, turned 120 and 240 degrees: `<name>-triadic1`, `<name>-triadic2` |
| `"tetradic"` | three palettes, turned 90, 180 and 270 degrees: `<name>-tetradic1`, `<name>-complement`, `<name>-tetradic2` |

An object with the scheme as its key and a list of your own names, `{ triadic: ["accent", "warm"] }`, names the new palettes.

<a id="values-colors-ladder-curve"></a>

### `ladder.curve`

Keys: `colors.<name>.ladder.curve`.

| Value | What it does |
| --- | --- |
| `"table"` | the shades 50 to 950 of the Refract table: lightness and chroma follow a fixed curve |
| `"linear"` | shades set evenly apart in lightness (labels 0 to 1000, with `lightness` to set the ends): the older ladder |

**Default:** `table`.

<a id="values-colors-ladder-anchor"></a>

### `ladder.anchor`

Keys: `colors.<name>.ladder.anchor`.

| Value | What it does |
| --- | --- |
| `50` | the seed is the shade 50 (the lightest) |
| `100` | the seed is the shade 100 |
| `200` | the seed is the shade 200 |
| `300` | the seed is the shade 300 |
| `400` | the seed is the shade 400 |
| `500` | the seed is the shade 500: the middle |
| `600` | the seed is the shade 600 |
| `700` | the seed is the shade 700 |
| `800` | the seed is the shade 800 |
| `900` | the seed is the shade 900 |
| `950` | the seed is the shade 950 (the darkest) |

**Default:** the shade nearest the seed's lightness.

Only with `curve: "table"`: the linear curve has no anchor.

<a id="values-contrast-method"></a>

### `contrast method`

Keys: `contrast.method`.

| Value | What it does |
| --- | --- |
| `"wcag2"` | the WCAG 2 contrast ratio (4.5 for body text at level AA) |
| `"apca"` | the APCA lightness contrast `Lc` (60 for body text) |

**Default:** `wcag2`.

## Layout

Taught on [Layout](../theme/layout.md).

<a id="values-layout-aspectRatio"></a>

### `aspectRatio`

Keys: `layout.aspectRatio.<name>`.

Takes a number above 0, or a text `"w / h"`.

A number above 0 (`1.5`) is the ratio of width to height; a text of two numbers around a slash (`"16 / 9"`) is the same ratio written out. A token holds nothing else; the `apply` words `aspect-auto`, `aspect-square` and `aspect-video` are the catalogue's own.

<a id="values-layout-stacks-direction"></a><a id="values-layout-container-direction"></a>

### `layout direction`

Keys: `layout.stacks.<name>.direction`, `layout.container.direction`, `layout.container.<name>.direction`.

| Value | What it does |
| --- | --- |
| `"row"` | children side by side (`flex-direction: row`) |
| `"column"` | children one under the other (`flex-direction: column`) |

**Default:** `column` for a stack.

<a id="values-layout-container-base"></a>

### `container.base`

Keys: `layout.container.base`, `layout.container.<name>.base`.

| Value | What it does |
| --- | --- |
| `"fixed"` | the container's width steps through the breakpoint widths: one `max-inline-size` per breakpoint |
| `"fluid"` | the container is the full width, up to `maxWidth` |

**Default:** required: the container needs a `base`.

<a id="values-layout-spacing"></a><a id="values-layout-gutters"></a><a id="values-layout-sizes"></a><a id="values-typography-fontSize"></a><a id="values-typography-letterSpacing"></a><a id="values-borders-radius"></a><a id="values-borders-width"></a><a id="values-borders-offset"></a><a id="values-effects-blur"></a><a id="values-effects-shadow-blur"></a><a id="values-effects-shadow-offsetX"></a><a id="values-effects-shadow-offsetY"></a><a id="values-effects-shadow-spread"></a><a id="values-layout-spacing-keywords"></a>

### `length keywords`

Keys: `layout.spacing.<name>`, `layout.gutters.<name>`, `layout.sizes.<name>`, `typography.fontSize.<name>`, `typography.letterSpacing.<name>`, `borders.radius.<name>`, `borders.width.<name>`, `borders.offset.<name>`, `effects.blur.<name>`, `effects.shadow.<name>.blur`, `effects.shadow.<name>.offsetX`, `effects.shadow.<name>.offsetY`, `effects.shadow.<name>.spread`.

| Value | What it does |
| --- | --- |
| `"auto"` | the browser works the length out |
| `"none"` | no length |
| `"normal"` | the property's normal value |
| `"stretch"` | fills the available space |
| `"thin"` | the border-width keyword for a thin line |
| `"medium"` | the border-width keyword for a medium line |
| `"thick"` | the border-width keyword for a thick line |
| `"fit-content"` | as wide as the content, up to the space there is |
| `"min-content"` | as narrow as the content can be |
| `"max-content"` | as wide as the content wants to be |
| `"inherit"` | the parent's value |
| `"initial"` | the property's starting value |
| `"unset"` | the inherited value if the property inherits, else its starting value |
| `"revert"` | the value the browser's own styles give |
| `"revert-layer"` | the value the layer below gives |

`"auto"`, `"none"`, `"normal"`, `"stretch"`, `"thin"`, `"medium"`, `"thick"`, `"fit-content"`, `"min-content"`, `"max-content"` are not taken on `borders.radius.<name>`, `borders.offset.<name>`: the property takes a length.

A number is px (or rem with `unit`); a length string such as `"2.5rem"` and any other CSS text prints as written. A keyword is a CSS value, so the property it prints in decides whether it is valid.

## Borders

Taught on [Borders](../theme/borders.md).

<a id="values-borders-style"></a>

### `borders.style`

Keys: `borders.style.<name>`.

| Value | What it does |
| --- | --- |
| `"none"` | no line |
| `"hidden"` | no line; in a table, it wins over a neighbouring line |
| `"dotted"` | a row of dots |
| `"dashed"` | a row of dashes |
| `"solid"` | a continuous line |
| `"double"` | two lines with a gap |
| `"groove"` | an engraved look |
| `"ridge"` | a raised look |
| `"inset"` | the box looks pressed in |
| `"outset"` | the box looks raised |

## Effects

Taught on [Effects](../theme/effects.md).

<a id="values-effects-shadow-color"></a><a id="values-effects-gradient-stops-color"></a><a id="values-effects-color-keywords"></a>

### `effects colour keywords`

Keys: `effects.shadow.<name>.color`, `effects.gradient.<name>.stops.color`.

| Value | What it does |
| --- | --- |
| `"transparent"` | no colour |
| `"currentColor"` | the element's own text colour |

Both print as written, under `effects.shadow` and in a gradient stop. `inherit` is refused there (`shape.wrong-form`): it is a CSS-wide keyword, not a colour. Any other colour is a reference to a colour token, not a literal colour.

<a id="values-effects-gradient-type"></a>

### `gradient.type`

Keys: `effects.gradient.<name>.type`.

| Value | What it does |
| --- | --- |
| `"linear"` | prints `linear-gradient(…)`; `angle` turns it |
| `"radial"` | prints `radial-gradient(…)`; `shape` sets its form |
| `"conic"` | prints `conic-gradient(…)`: the colours run round a point |

**Default:** `linear`.

<a id="values-effects-gradient-shape"></a>

### `gradient.shape`

Keys: `effects.gradient.<name>.shape`.

| Value | What it does |
| --- | --- |
| `"circle"` | a radial gradient that is a circle |
| `"ellipse"` | a radial gradient that is an ellipse, as wide and as high as the box |

**Default:** not written: the CSS default, `ellipse`.

<a id="values-effects-shadow"></a><a id="values-effects-gradient"></a><a id="values-animation-animations"></a><a id="values-animation-transitions"></a><a id="values-effects-none"></a>

### `none (effects)`

Keys: `effects.shadow.<name>`, `effects.gradient.<name>`, `animation.animations.<name>`, `animation.transitions.<name>`.

| Value | What it does |
| --- | --- |
| `"none"` | the whole value is the CSS keyword `none`: nothing is drawn, no gradient, no animation, no transition |

Any other value is the object or list the key takes.

## Animation

Taught on [Animation](../theme/animation.md).

<a id="values-animation-easing"></a><a id="values-animation-animations-timingFunction"></a><a id="values-animation-transitions-timingFunction"></a>

### `easing`

Keys: `animation.easing.<name>`, `animation.animations.<name>.timingFunction`, `animation.transitions.<name>.timingFunction`.

| Value | What it does |
| --- | --- |
| `"linear"` | a constant speed |
| `"ease"` | starts slowly, speeds up, ends slowly (the CSS default) |
| `"ease-in"` | starts slowly |
| `"ease-out"` | ends slowly |
| `"ease-in-out"` | starts and ends slowly |
| `"step-start"` | jumps to the end value at the start |
| `"step-end"` | jumps to the end value at the end |

A curve such as `cubic-bezier(0.2, 0, 0, 1)` or a `linear(…)` list prints as written.

<a id="values-animation-animations-direction"></a>

### `animation direction`

Keys: `animation.animations.<name>.direction`.

| Value | What it does |
| --- | --- |
| `"normal"` | forwards each time |
| `"reverse"` | backwards each time |
| `"alternate"` | forwards, then backwards, in turn |
| `"alternate-reverse"` | backwards, then forwards, in turn |

**Default:** not written: the CSS default, `normal`.

<a id="values-animation-animations-fillMode"></a>

### `animation fillMode`

Keys: `animation.animations.<name>.fillMode`.

| Value | What it does |
| --- | --- |
| `"none"` | the element has its own style before and after the animation |
| `"forwards"` | the element keeps the last frame after the animation |
| `"backwards"` | the element takes the first frame during the delay |
| `"both"` | forwards and backwards together |

**Default:** not written: the CSS default, `none`.

<a id="values-animation-animations-iterationCount"></a>

### `animation iterationCount`

Keys: `animation.animations.<name>.iterationCount`.

| Value | What it does |
| --- | --- |
| `"infinite"` | the animation repeats without end |

**Default:** not written: the CSS default, `1`.

A number (`3`) plays that many times.

<a id="values-animation-animations-playState"></a>

### `animation playState`

Keys: `animation.animations.<name>.playState`.

| Value | What it does |
| --- | --- |
| `"running"` | the animation plays |
| `"paused"` | the animation is stopped where it is |

**Default:** not written: the CSS default, `running`.

## Breakpoints and containers

Taught on [Breakpoints and containers](../theme/breakpoints.md).

<a id="values-queryUnit"></a>

### `queryUnit`

Keys: `queryUnit`.

| Value | What it does |
| --- | --- |
| `"px"` | media queries print their widths in pixels |
| `"em"` | media queries print their widths in em (16 px to the unit, whatever `rootSize` says) |
| `"rem"` | media queries print their widths in rem (16 px to the unit) |

**Default:** `px`.

<a id="values-containers-type"></a>

### `containers.type`

Keys: `containers.<name>.type`.

| Value | What it does |
| --- | --- |
| `"inline-size"` | the container is measured by its width (`container-type: inline-size`) |
| `"size"` | the container is measured by its width and height (`container-type: size`); the part needs a height of its own |

**Default:** `inline-size`.

## Modes

Taught on [Modes](../theme/modes.md).

<a id="values-modes-scheme"></a>

### `modes scheme`

Keys: `modes.<mode>.scheme.<value>`.

| Value | What it does |
| --- | --- |
| `"light"` | the value is a light one: the browser paints its own controls light (`color-scheme: light`) |
| `"dark"` | the value is a dark one: the browser paints its own controls dark (`color-scheme: dark`) |

<a id="values-modes-bind"></a>

### `modes bind`

Keys: `modes.<mode>.bind`.

| Feature | What it follows | Values |
| --- | --- | --- |
| `prefers-color-scheme` | the visitor's light or dark setting | `light`, `dark` |
| `prefers-contrast` | the visitor's request for more or less contrast | `more`, `less` |
| `prefers-reduced-motion` | the visitor's request for less motion | `reduce` |
| `prefers-reduced-transparency` | the visitor's request for less transparency | `reduce` |
| `forced-colors` | the system replaces the page's colours with its own | `active` |

A `bind` entry is a value of the mode and the query it follows, written as one feature in parentheses: `bind: { dark: "(prefers-color-scheme: dark)" }`. `bind: false` follows nothing.

## States

Taught on [States](../theme/states.md).

<a id="values-states-as"></a><a id="values-states-state"></a><a id="values-components-axes-states"></a><a id="values-if-state"></a><a id="values-has-state"></a><a id="values-within-state"></a><a id="values-states"></a><a id="values-states-names"></a>

### `state names`

Keys: `states.<name>.as`, `states.<name>.state`, `components.<name>.axes.states`, `if.state`, `has.state`, `within.state`, `states`.

| Value | What it matches |
| --- | --- |
| `"first"` | `:first-child` |
| `"last"` | `:last-child` |
| `"only"` | `:only-child` |
| `"odd"` | `:nth-child(odd)` |
| `"even"` | `:nth-child(even)` |
| `"empty"` | `:empty` |
| `"link"` | `:any-link` |
| `"visited"` | `:visited` |
| `"target"` | `:target` |
| `"placeholderShown"` | `:placeholder-shown` |
| `"required"` | `:required` or `[aria-required="true"]` |
| `"optional"` | `:optional` |
| `"autofill"` | `:autofill` |
| `"hover"` | `:hover` |
| `"focus"` | `:focus` |
| `"focusVisible"` | `:focus-visible` |
| `"focusWithin"` | `:focus-within` |
| `"active"` | `:active` |
| `"current"` | `[aria-current]:not([aria-current="false"])` |
| `"checked"` | `:checked` or `[aria-checked="true"]` |
| `"indeterminate"` | `:indeterminate` or `[aria-checked="mixed"]` |
| `"selected"` | `[aria-selected="true"]` or `option:checked` |
| `"expanded"` | `[aria-expanded="true"]` |
| `"open"` | `[open]` or `:popover-open` |
| `"pressed"` | `[aria-pressed="true"]` |
| `"invalid"` | `:invalid` or `[aria-invalid]:not([aria-invalid="false"])` |
| `"userInvalid"` | `:user-invalid` |
| `"readOnly"` | `[readonly]` or `[aria-readonly="true"]` |
| `"disabled"` | `:disabled` or `[disabled]` or `[aria-disabled="true"]` |

These are the names Refract knows: `states:` on a part, a mixin or a component, `if: { state }` and `as` take them. A state of your own (`busy`) joins them, and `as` names the one it ranks like.

<a id="values-states-native"></a><a id="values-presets-states-native"></a>

### `states native`

Keys: `states.<name>.native`, `presets.states.<name>.native`. **Not built yet:** the feature this key belongs to arrives in a later 0.2 release; the build warns and skips it.

| Value | What it does |
| --- | --- |
| `"outside"` | the state's native pseudo-class applies outside the component too, not only on the part |

## Globals

Taught on [Globals](../theme/globals.md).

<a id="values-globals-reset"></a>

### `globals.reset`

Keys: `globals.reset`.

| Value | What it does |
| --- | --- |
| `"reset"` | a classic reset: `box-sizing: border-box`, and margin, padding, border and font reset on every element, lists without markers, images as blocks that fit their box |
| `"normalize"` | a light touch: `box-sizing: border-box`, no margin on `body`, headings at weight 700, images that fit their box |
| `"preflight"` | a fuller reset: a solid zero-width border on every element, no margins on the text blocks, headings at the text size, links and form controls that inherit colour and font, lists without markers, images as blocks |

`true` is `"reset"`; `false` prints none.

<a id="values-globals-reducedMotion"></a>

### `globals.reducedMotion`

Keys: `globals.reducedMotion`.

| Value | What it does |
| --- | --- |
| `"scoped"` | the reduced-motion rule applies to the theme root and what is inside it, not to the whole page |

`true` prints the rule for every element of the page; `false` prints none.

## Utilities

Taught on [Utility classes](../theme/utility-classes.md).

<a id="values-utilities-spacing-env"></a><a id="values-utilities-colors-env"></a><a id="values-utilities-typography-env"></a><a id="values-utilities-borders-env"></a><a id="values-utilities-sizing-env"></a><a id="values-utilities-layout-env"></a><a id="values-utilities-radii-env"></a><a id="values-utilities-shadows-env"></a><a id="values-utilities-filters-env"></a><a id="values-utilities-opacity-env"></a><a id="values-utilities-motion-env"></a><a id="values-utilities-interaction-env"></a><a id="values-utilities-scroll-env"></a><a id="values-utilities-borderColors-env"></a>

### `utilities env`

Keys: `utilities.spacing.env`, `utilities.colors.env`, `utilities.typography.env`, `utilities.borders.env`, `utilities.sizing.env`, `utilities.layout.env`, `utilities.radii.env`, `utilities.shadows.env`, `utilities.filters.env`, `utilities.opacity.env`, `utilities.motion.env`, `utilities.interaction.env`, `utilities.scroll.env`, `utilities.borderColors.env`.

| Value | What it does |
| --- | --- |
| `"reduced-motion"` | a prefix class for visitors who ask for less motion |
| `"forced-colors"` | a prefix class for forced-colors mode |
| `"more-contrast"` | a prefix class for visitors who ask for more contrast |
| `"print"` | a prefix class for printing |
| `"rtl"` | a prefix class for right-to-left text |
| `"ltr"` | a prefix class for left-to-right text |

## Brands

Taught on [Brands](../theme/brands.md).

<a id="values-brands-route"></a><a id="values-route"></a>

### `brands route`

Keys: `brands.<name>.route`.

| Value | What it does |
| --- | --- |
| `"island"` | the brand prints into a file of its own, `scopes/<name>.css`, and never holds a rule |

Without `route` a brand prints in the main sheet. The same key on a theme entry of the config also takes `"mode"` ([Config](#values-themes-route)).

## Mixins and conditions

Taught on [Components](../theme/components.md).

<a id="values-colors-mixins-when-if-env"></a><a id="values-when-if-env"></a>

### `env (when.if.env)`

Keys: `colors.mixins.<name>.when.if.env`, `when.if.env`.

| Value | What it does |
| --- | --- |
| `"reduced-motion"` | the visitor asks for less motion (`prefers-reduced-motion: reduce`) |
| `"motion-safe"` | the visitor has not asked for less motion (`prefers-reduced-motion: no-preference`) |
| `"forced-colors"` | the system replaces the page's colours (`forced-colors: active`) |
| `"more-contrast"` | the visitor asks for more contrast (`prefers-contrast: more`) |
| `"print"` | the page is printed (`@media print`) |

`{ dir: "rtl" }` or `{ dir: "ltr" }` is the text direction; a list of any of these is all of them at once.

<a id="values-colors-mixins-when-if-env-dir"></a><a id="values-when-if-env-dir"></a>

### `env.dir (when.if.env.dir)`

Keys: `colors.mixins.<name>.when.if.env.dir`, `when.if.env.dir`.

| Value | What it does |
| --- | --- |
| `"rtl"` | right-to-left text (`:dir(rtl)`) |
| `"ltr"` | left-to-right text (`:dir(ltr)`) |

## The config, the theme file and the command line

The config keys are written in `refract.config.ts`, [`format`](#values-format) in the theme file, and the flags on the command line.

<a id="values-format"></a><a id="values-extends-format"></a>

### `theme format`

Keys: `format`, `extends.format`.

| Value | What it does |
| --- | --- |
| `2` | the format of 0.2, the only one this release reads |

**Default:** a JSON theme must write it; a TypeScript theme may leave it out.

<a id="values-strategy"></a>

### `config strategy`

Keys: `strategy`.

| Value | What it does |
| --- | --- |
| `"composed"` | one class per part, with every declaration of the part |
| `"atomic"` | each part's own class and shared classes of one declaration each (experimental) |

**Default:** `composed`.

<a id="values-additions"></a><a id="values-themes-additions"></a>

### `config additions`

Keys: `additions`, `themes.additions`.

| Value | What it does |
| --- | --- |
| `"note"` | an addition of a child theme that is not marked `$new: true` is a note |
| `"error"` | such an addition is an error |

**Default:** `note`.

<a id="values-brands"></a><a id="values-themes-brands"></a>

### `config brands`

Keys: `brands`, `themes.brands`.

| Value | What it does |
| --- | --- |
| `"mode"` | the brands print as a mode in the main sheet |
| `"island"` | every brand prints as an island, a file of its own |

**Default:** `mode`.

<a id="values-themes-route"></a>

### `themes route`

Keys: `themes.route`.

| Value | What it does |
| --- | --- |
| `"island"` | the scoped child prints into a file of its own |
| `"mode"` | the scoped child prints inside the main sheet, under `selector` |

**Default:** none: a child with no `route` is a theme of its own.

<a id="values-messages"></a><a id="values-themes-messages"></a>

### `config messages`

Keys: `messages.<code>`, `themes.messages.<code>`.

| Value | What it does |
| --- | --- |
| `"off"` | the message is not printed |
| `"note"` | the message is a note |
| `"warning"` | the message is a warning |
| `"error"` | the message is an error: the build fails |

A message that is an error cannot be lowered.

<a id="values-adapters-use"></a><a id="values-adapters"></a>

### `adapters.use`

Keys: `adapters.use`, `adapters`.

| Value | Built | What it does |
| --- | --- | --- |
| `"css"` | yes | custom properties and rules in CSS files (the default) |
| `"scss"` | yes | SCSS variables and mixins |
| `"styled-components"` | yes | a theme object and components for styled-components |
| `"json"` | yes | the tokens as one JSON file |
| `"dtcg"` | yes | a DTCG 2025.10 file set for a design tool |
| `"react-native"` | not yet (a later 0.2 release) | style objects for React Native |
| `"swift"` | not yet (a later release) | Swift constants |
| `"kotlin"` | not yet (a later release) | Kotlin constants |

A package name or a path (`"@acme/refract-adapter"`, `"./my-adapter.ts"`) is an adapter of your own. The string form, `adapters: ["css"]`, takes the same words.

<a id="values-adapters-skip"></a>

### `adapters.skip`

Keys: `adapters.skip`.

| Name | What it leaves out |
| --- | --- |
| `"color"` | a token kind: the tokens of this kind |
| `"length"` | a token kind: the tokens of this kind |
| `"number"` | a token kind: the tokens of this kind |
| `"string"` | a token kind: the tokens of this kind |
| `"shadow"` | a token kind: the tokens of this kind |
| `"transition"` | a token kind: the tokens of this kind |
| `"gradient"` | a token kind: the tokens of this kind |
| `"animation"` | a token kind: the tokens of this kind |
| `"keyframes"` | a token kind: the tokens of this kind |
| `"strokeStyle"` | a token kind: the tokens of this kind |
| `"ratio"` | a token kind: the tokens of this kind |
| `"fontFamily"` | a token kind: the tokens of this kind |
| `"fontWeight"` | a token kind: the tokens of this kind |
| `"lineHeight"` | a token kind: the tokens of this kind |
| `"textTransform"` | a token kind: the tokens of this kind |
| `"integer"` | a token kind: the tokens of this kind |
| `"opacity"` | a token kind: the tokens of this kind |
| `"time"` | a token kind: the tokens of this kind |
| `"easing"` | a token kind: the tokens of this kind |
| `"state"` | a condition kind: the rules under this condition |
| `"aria"` | a condition kind: the rules under this condition |
| `"axis"` | a condition kind: the rules under this condition |
| `"mode"` | a condition kind: the rules under this condition |
| `"at"` | a condition kind: the rules under this condition |
| `"container"` | a condition kind: the rules under this condition |
| `"data"` | a condition kind: the rules under this condition |
| `"env"` | a condition kind: the rules under this condition |
| `"has"` | a condition kind: the rules under this condition |
| `"within"` | a condition kind: the rules under this condition |
| `"pseudoElements"` | a feature: the rules on pseudo-elements |
| `"utilities"` | a feature: the utility classes |
| `"instanceParts"` | a feature: the files of a component's parts |
| `"rules"` | a feature: every rule: only the tokens print |

A token kind skips the tokens of that kind (`time` the durations and delays, `length` spacing, sizes, radii and widths); a condition kind skips the rules under that condition (`at` the breakpoints, `env` the visitor's settings, `axis` the values of a component's axes); `rules` skips every rule, so only tokens print. An adapter's own token kinds (and the kinds of your tokens) are accepted too. Any other name is `adapter.skip-unknown`, which lists the names.

<a id="values-adapters-for"></a>

### `adapters.for`

Keys: `adapters.for`.

| Value | What it does |
| --- | --- |
| `"figma"` | dtcg: prints the files Figma's variables import takes, a complete file per mode, into `./figma/` |

**Default:** plain DTCG 2025.10.

<a id="values-adapters-tokens"></a>

### `adapters.tokens`

Keys: `adapters.tokens`.

| Value | What it does |
| --- | --- |
| `"used"` | prints the tokens a rule, an alias, a structure or a scanned file reads, and what they read |
| `"all"` | prints every token |

**Default:** `used` in an app build with `content`, `all` with `package` or `link` or with no content.

`{ keep: [paths or globs] }` is `used` plus every token the entries match.

<a id="values-adapters-files"></a>

### `adapters.files`

Keys: `adapters.files`.

| Value | What it does |
| --- | --- |
| `"components"` | also prints a file for each component |

<a id="values-adapters-values"></a>

### `adapters.values`

Keys: `adapters.values`. **Not built yet:** the feature this key belongs to arrives in a later 0.2 release; the instance that sets it fails with `adapter.not-yet` and the build exits 1.

| Value | What it does |
| --- | --- |
| `"baked"` | will print literal values resolved at the defaults |

`{ baked: { <mode>: <value> } }` bakes one combination of modes.

<a id="values-adapters-shadow"></a><a id="values-adapters-isolation"></a>

### `adapters.shadow`

Keys: `adapters.shadow`.

| Value | What it does |
| --- | --- |
| `"inherit"` | prints the theme's sheet for shadow roots of its own page: no values on a root, they reach in from the page |
| `"isolated"` | prints a sheet rooted at `:host` |

<a id="values-link"></a>

### `config link`

Keys: `link`.

| Value | What it does |
| --- | --- |
| `true` | writes the output as a linked package named `@refractkit/manifest` |

A string is the linked package's own name.

<a id="values-refract-check-list"></a><a id="values-cli-check-list"></a>

### `--list`

Keys: `refract check --list`.

| Value | What it does |
| --- | --- |
| `"modes"` | each mode, its values with the default first, and `flips` when visitors may flip it |
| `"seeds"` | the generator inputs: a ladder's seed, a scale's base and ratio |
| `"tokens"` | every token path with its value per mode and its CSS variable |
| `"mapped"` | each colour that was lowered into sRGB, with the source it reads |
| `"variables"` | every variable name an app may read, with what it names |
| `"breakpoints"` | each breakpoint with its width, smallest first; only when asked for by name |
| `"containers"` | each container size with its width in px, smallest first; only when asked for by name |
| `"trimmed"` | the tokens a `tokens: "used"` instance left out; only when asked for by name |
| `"utilities"` | the utility classes the theme makes, by family and property, with which are used and the bytes; the path argument lists those that start so, such as p-; only when asked for by name |
| `"strategies"` | what the theme's CSS and class strings weigh as `composed` and as `atomic`; builds the theme once more; only when asked for by name |

**Default:** every section but `breakpoints`, `containers`, `trimmed`, `utilities` and `strategies`.

<a id="values-refract-import-format"></a><a id="values-refract-migrate-format"></a><a id="values-cli-import-format"></a>

### `--format`

Keys: `refract import --format`, `refract migrate --format`.

| Value | What it does |
| --- | --- |
| `"json"` | writes the theme as `theme.json` |
| `"ts"` | writes the theme as `theme.ts` |

**Default:** the extension of `--out`, else `json`.

<a id="values-refract-init-adapter"></a><a id="values-cli-init-adapter"></a>

### `--adapter`

Keys: `refract init --adapter`.

| Value | What it does |
| --- | --- |
| `"css"` | installs the CSS adapter: `@refractkit/css` |
| `"scss"` | installs the SCSS adapter, `@refractkit/scss`, and `sass` when the project has none |
| `"styled-components"` | installs the styled-components adapter, `@refractkit/styled-components`, and `styled-components` when the project has none, and wires a Vite or Next.js app |
| `"json"` | installs the JSON adapter: `@refractkit/json` |
| `"dtcg"` | installs the DTCG adapter: `@refractkit/dtcg` |

**Default:** `css`.

Every chosen adapter is installed and listed in the config; repeat the flag or separate the names with commas (`--adapter css,scss`). The other adapters are not built yet: the command stops with exit code 2.

<a id="values-refract-import-with"></a><a id="values-cli-import-with"></a>

### `--with`

Keys: `refract import --with`.

| Value | What it does |
| --- | --- |
| `"dtcg"` | reads a DTCG token file with `@refractkit/dtcg-import` |

The kind is the name of an installed importer package; the command names the installed ones when yours is not one of them.
<!-- /values-docs -->

## The `apply` words

`apply` on a part writes utility words, as in `apply: "p-sm rounded-md shadow-md text-brand"` ([Utility words](../theme/utilities.md)). The tables are written from the library's catalogue, so a word that works is in them and a word that is not (`p-4`, `w-12`, `bg-gradient-x`) is an error that names the closest. A token name after a short is a step or a key of the token's domain (`p-sm`, `border-thick`, `text-brand`); a keyword is only the ones listed. A prefix before a word puts it under a condition: see [Utility words](../theme/utilities.md#write-a-word-under-a-state-or-a-width). A short alone reads the token named `base` of its domain (`border`, `rounded` and `shadow` read `borders.width.base`, `borders.radius.base` and `effects.shadow.base`). The CSS property column shows the camelCase key you would write in `css`.

<!-- values-docs: apply -->
### Words that read a token

A word is the short, a `-`, then the name of a token (`p-sm` reads `layout.spacing.sm`), a keyword in the last column, or a value in brackets (`p-[10px]`, `bg-[var(--x)]`). After a short that reads a length, a bare `0` is a zero length (`p-0`, `inset-0`).

| Short | CSS property | Reads | Also takes |
| --- | --- | --- | --- |
| `overflow-…` | `overflow` | no token: keywords only | `auto`, `hidden`, `clip`, `visible`, `scroll` |
| `overflow-x-…` | `overflowX` | no token: keywords only | `auto`, `hidden`, `clip`, `visible`, `scroll` |
| `overflow-y-…` | `overflowY` | no token: keywords only | `auto`, `hidden`, `clip`, `visible`, `scroll` |
| `cursor-…` | `cursor` | no token: keywords only | `pointer`, `default`, `not-allowed` |
| `select-…` | `userSelect` | no token: keywords only | `none`, `text`, `all` |
| `pointer-events-…` | `pointerEvents` | no token: keywords only | `none`, `auto` |
| `p-…` | `padding` | `layout.spacing` |  |
| `px-…` | `paddingInline` | `layout.spacing` |  |
| `py-…` | `paddingBlock` | `layout.spacing` |  |
| `pt-…` | `paddingTop` | `layout.spacing` |  |
| `pr-…` | `paddingRight` | `layout.spacing` |  |
| `pb-…` | `paddingBottom` | `layout.spacing` |  |
| `pl-…` | `paddingLeft` | `layout.spacing` |  |
| `ps-…` | `paddingInlineStart` | `layout.spacing` |  |
| `pe-…` | `paddingInlineEnd` | `layout.spacing` |  |
| `gap-…` | `gap` | `layout.spacing` |  |
| `gap-x-…` | `columnGap` | `layout.spacing` |  |
| `gap-y-…` | `rowGap` | `layout.spacing` |  |
| `pbs-…` | `paddingBlockStart` | `layout.spacing` |  |
| `pbe-…` | `paddingBlockEnd` | `layout.spacing` |  |
| `m-…` | `margin` | `layout.spacing` | a leading `-`, `auto` |
| `mx-…` | `marginInline` | `layout.spacing` | a leading `-`, `auto` |
| `my-…` | `marginBlock` | `layout.spacing` | a leading `-`, `auto` |
| `mt-…` | `marginTop` | `layout.spacing` | a leading `-`, `auto` |
| `mr-…` | `marginRight` | `layout.spacing` | a leading `-`, `auto` |
| `mb-…` | `marginBottom` | `layout.spacing` | a leading `-`, `auto` |
| `ml-…` | `marginLeft` | `layout.spacing` | a leading `-`, `auto` |
| `ms-…` | `marginInlineStart` | `layout.spacing` | a leading `-`, `auto` |
| `me-…` | `marginInlineEnd` | `layout.spacing` | a leading `-`, `auto` |
| `mbs-…` | `marginBlockStart` | `layout.spacing` | a leading `-`, `auto` |
| `mbe-…` | `marginBlockEnd` | `layout.spacing` | a leading `-`, `auto` |
| `inset-…` | `inset` | `layout.spacing` | a leading `-`, `auto` |
| `inset-x-…` | `insetInline` | `layout.spacing` | a leading `-`, `auto` |
| `inset-y-…` | `insetBlock` | `layout.spacing` | a leading `-`, `auto` |
| `top-…` | `top` | `layout.spacing` | a leading `-`, `auto` |
| `right-…` | `right` | `layout.spacing` | a leading `-`, `auto` |
| `bottom-…` | `bottom` | `layout.spacing` | a leading `-`, `auto` |
| `left-…` | `left` | `layout.spacing` | a leading `-`, `auto` |
| `start-…` | `insetInlineStart` | `layout.spacing` | a leading `-`, `auto` |
| `end-…` | `insetInlineEnd` | `layout.spacing` | a leading `-`, `auto` |
| `inset-bs-…` | `insetBlockStart` | `layout.spacing` | a leading `-`, `auto` |
| `inset-be-…` | `insetBlockEnd` | `layout.spacing` | a leading `-`, `auto` |
| `scroll-m-…` | `scrollMargin` | `layout.spacing` | a leading `-` |
| `scroll-mx-…` | `scrollMarginInline` | `layout.spacing` | a leading `-` |
| `scroll-my-…` | `scrollMarginBlock` | `layout.spacing` | a leading `-` |
| `scroll-mt-…` | `scrollMarginTop` | `layout.spacing` | a leading `-` |
| `scroll-mr-…` | `scrollMarginRight` | `layout.spacing` | a leading `-` |
| `scroll-mb-…` | `scrollMarginBottom` | `layout.spacing` | a leading `-` |
| `scroll-ml-…` | `scrollMarginLeft` | `layout.spacing` | a leading `-` |
| `scroll-ms-…` | `scrollMarginInlineStart` | `layout.spacing` | a leading `-` |
| `scroll-me-…` | `scrollMarginInlineEnd` | `layout.spacing` | a leading `-` |
| `scroll-mbs-…` | `scrollMarginBlockStart` | `layout.spacing` | a leading `-` |
| `scroll-mbe-…` | `scrollMarginBlockEnd` | `layout.spacing` | a leading `-` |
| `scroll-p-…` | `scrollPadding` | `layout.spacing` |  |
| `scroll-px-…` | `scrollPaddingInline` | `layout.spacing` |  |
| `scroll-py-…` | `scrollPaddingBlock` | `layout.spacing` |  |
| `scroll-pt-…` | `scrollPaddingTop` | `layout.spacing` |  |
| `scroll-pr-…` | `scrollPaddingRight` | `layout.spacing` |  |
| `scroll-pb-…` | `scrollPaddingBottom` | `layout.spacing` |  |
| `scroll-pl-…` | `scrollPaddingLeft` | `layout.spacing` |  |
| `scroll-ps-…` | `scrollPaddingInlineStart` | `layout.spacing` |  |
| `scroll-pe-…` | `scrollPaddingInlineEnd` | `layout.spacing` |  |
| `scroll-pbs-…` | `scrollPaddingBlockStart` | `layout.spacing` |  |
| `scroll-pbe-…` | `scrollPaddingBlockEnd` | `layout.spacing` |  |
| `w-…` | `width` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto`, `1-2`, `1-3`, `2-3`, `1-4`, `3-4`, `screen` |
| `size-…` | `width` and `height` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto` |
| `h-…` | `height` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto`, `screen` |
| `min-w-…` | `minWidth` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto`, `screen` |
| `max-w-…` | `maxWidth` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `none`, `screen` |
| `min-h-…` | `minHeight` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto`, `screen` |
| `max-h-…` | `maxHeight` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `none`, `screen` |
| `min-inline-…` | `minInlineSize` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto`, `screen` |
| `max-inline-…` | `maxInlineSize` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `none`, `screen` |
| `min-block-…` | `minBlockSize` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `auto`, `screen` |
| `max-block-…` | `maxBlockSize` | `layout.sizes` or `layout.spacing` | `full`, `min`, `max`, `fit`, `none`, `screen` |
| `basis-…` | `flexBasis` | `layout.sizes` or `layout.spacing` | `auto`, `full`, `1-2`, `1-3`, `2-3`, `1-4`, `3-4` |
| `order-…` | `order` | no token: a number or a keyword | a leading `-`, a bare number (as it is, whole), `first`, `last` |
| `aspect-…` | `aspectRatio` | `layout.aspectRatio` | `auto`, `square`, `video` |
| `text-…` | `fontSize` | `typography.fontSize` |  |
| `font-…` | `fontFamily` | `typography.fontFamily` |  |
| `font-…` | `fontWeight` | `typography.fontWeight` | a bare number (as it is, whole, 1 to 1000) |
| `leading-…` | `lineHeight` | `typography.lineHeight` |  |
| `tracking-…` | `letterSpacing` | `typography.letterSpacing` | a leading `-` |
| `indent-…` | `textIndent` | `layout.spacing` | a leading `-` |
| `underline-offset-…` | `textUnderlineOffset` | no token: a number or a keyword | a leading `-`, a bare number (px), `auto` |
| `decoration-…` | `textDecorationThickness` | no token: a number or a keyword | a bare number (px, 0 or more), `auto`, `from-font` |
| `decoration-…` | `textDecorationColor` | `colors` | `current`, `transparent`, `inherit` |
| `text-…` | `color` | `colors` | `current`, `transparent`, `inherit` |
| `bg-…` | `backgroundColor` | `colors` | `current`, `transparent`, `inherit` |
| `fill-…` | `fill` | `colors` | `current`, `transparent`, `inherit` |
| `stroke-…` | `stroke` | `colors` | `current`, `transparent`, `inherit` |
| `accent-…` | `accentColor` | `colors` | `current`, `transparent`, `inherit` |
| `caret-…` | `caretColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-…` | `borderColor` | `colors` | `current`, `transparent`, `inherit` |
| `outline-…` | `outlineColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-…` | `borderWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-t-…` | `borderTopWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-r-…` | `borderRightWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-b-…` | `borderBottomWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-l-…` | `borderLeftWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-x-…` | `borderInlineWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-y-…` | `borderBlockWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-s-…` | `borderInlineStartWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-e-…` | `borderInlineEndWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-bs-…` | `borderBlockStartWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-be-…` | `borderBlockEndWidth` | `borders.width` | a bare number (px, 0 or more) |
| `border-t-…` | `borderTopColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-r-…` | `borderRightColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-b-…` | `borderBottomColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-l-…` | `borderLeftColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-x-…` | `borderInlineColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-y-…` | `borderBlockColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-s-…` | `borderInlineStartColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-e-…` | `borderInlineEndColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-bs-…` | `borderBlockStartColor` | `colors` | `current`, `transparent`, `inherit` |
| `border-be-…` | `borderBlockEndColor` | `colors` | `current`, `transparent`, `inherit` |
| `outline-…` | `outlineWidth` | `borders.width` | a bare number (px, 0 or more) |
| `outline-offset-…` | `outlineOffset` | `borders.offset` | a leading `-`, a bare number (px) |
| `rounded-…` | `borderRadius` | `borders.radius` | `none`, `full` |
| `rounded-tl-…` | `borderTopLeftRadius` | `borders.radius` | `none`, `full` |
| `rounded-t-…` | `borderTopLeftRadius` and `borderTopRightRadius` | `borders.radius` | `none`, `full` |
| `rounded-l-…` | `borderTopLeftRadius` and `borderBottomLeftRadius` | `borders.radius` | `none`, `full` |
| `rounded-tr-…` | `borderTopRightRadius` | `borders.radius` | `none`, `full` |
| `rounded-r-…` | `borderTopRightRadius` and `borderBottomRightRadius` | `borders.radius` | `none`, `full` |
| `rounded-br-…` | `borderBottomRightRadius` | `borders.radius` | `none`, `full` |
| `rounded-ss-…` | `borderStartStartRadius` | `borders.radius` | `none`, `full` |
| `rounded-s-…` | `borderStartStartRadius` and `borderEndStartRadius` | `borders.radius` | `none`, `full` |
| `rounded-se-…` | `borderStartEndRadius` | `borders.radius` | `none`, `full` |
| `rounded-e-…` | `borderStartEndRadius` and `borderEndEndRadius` | `borders.radius` | `none`, `full` |
| `rounded-es-…` | `borderEndStartRadius` | `borders.radius` | `none`, `full` |
| `rounded-ee-…` | `borderEndEndRadius` | `borders.radius` | `none`, `full` |
| `rounded-bl-…` | `borderBottomLeftRadius` | `borders.radius` | `none`, `full` |
| `rounded-b-…` | `borderBottomLeftRadius` and `borderBottomRightRadius` | `borders.radius` | `none`, `full` |
| `shadow-…` | `boxShadow` | `effects.shadow` | `none` |
| `text-shadow-…` | `textShadow` | `effects.shadow` | `none` |
| `drop-shadow-…` | `filter` | `effects.shadow` |  |
| `blur-…` | `filter` | `effects.blur` |  |
| `backdrop-blur-…` | `backdropFilter` | `effects.blur` |  |
| `opacity-…` | `opacity` | `effects.opacity` | a bare number (a percentage, 0 to 100) |
| `z-…` | `zIndex` | `effects.zIndex` | a leading `-`, a bare number (as it is, whole), `auto` |
| `duration-…` | `transitionDuration` | `animation.duration` |  |
| `delay-…` | `transitionDelay` | `animation.delay` |  |
| `ease-…` | `transitionTimingFunction` | `animation.easing` |  |
| `animate-…` | `animation` | `animation.animations` | `none` |
| `transition-…` | `transition` | `animation.transitions` | `none` |

### Words that are one keyword

These words take nothing after them: the word is the whole declaration.

| Word | Prints |
| --- | --- |
| `block` | `display`: `block` |
| `inline-block` | `display`: `inline-block` |
| `inline` | `display`: `inline` |
| `flex` | `display`: `flex` |
| `inline-flex` | `display`: `inline-flex` |
| `grid` | `display`: `grid` |
| `inline-grid` | `display`: `inline-grid` |
| `hidden` | `display`: `none` |
| `contents` | `display`: `contents` |
| `static` | `position`: `static` |
| `relative` | `position`: `relative` |
| `absolute` | `position`: `absolute` |
| `fixed` | `position`: `fixed` |
| `sticky` | `position`: `sticky` |
| `flex-row` | `flexDirection`: `row` |
| `flex-col` | `flexDirection`: `column` |
| `flex-row-reverse` | `flexDirection`: `row-reverse` |
| `flex-col-reverse` | `flexDirection`: `column-reverse` |
| `flex-wrap` | `flexWrap`: `wrap` |
| `flex-nowrap` | `flexWrap`: `nowrap` |
| `flex-1` | `flex`: `1 1 0%` |
| `flex-auto` | `flex`: `1 1 auto` |
| `flex-none` | `flex`: `none` |
| `grow` | `flexGrow`: `1` |
| `shrink-0` | `flexShrink`: `0` |
| `items-start` | `alignItems`: `flex-start` |
| `items-end` | `alignItems`: `flex-end` |
| `items-center` | `alignItems`: `center` |
| `items-baseline` | `alignItems`: `baseline` |
| `items-stretch` | `alignItems`: `stretch` |
| `justify-start` | `justifyContent`: `flex-start` |
| `justify-end` | `justifyContent`: `flex-end` |
| `justify-center` | `justifyContent`: `center` |
| `justify-between` | `justifyContent`: `space-between` |
| `justify-around` | `justifyContent`: `space-around` |
| `justify-evenly` | `justifyContent`: `space-evenly` |
| `self-auto` | `alignSelf`: `auto` |
| `self-start` | `alignSelf`: `flex-start` |
| `self-end` | `alignSelf`: `flex-end` |
| `self-center` | `alignSelf`: `center` |
| `self-stretch` | `alignSelf`: `stretch` |
| `visible` | `visibility`: `visible` |
| `invisible` | `visibility`: `hidden` |
| `collapse` | `visibility`: `collapse` |
| `object-contain` | `objectFit`: `contain` |
| `object-cover` | `objectFit`: `cover` |
| `object-fill` | `objectFit`: `fill` |
| `object-none` | `objectFit`: `none` |
| `object-scale-down` | `objectFit`: `scale-down` |
| `uppercase` | `textTransform`: `uppercase` |
| `lowercase` | `textTransform`: `lowercase` |
| `capitalize` | `textTransform`: `capitalize` |
| `normal-case` | `textTransform`: `none` |
| `text-left` | `textAlign`: `left` |
| `text-center` | `textAlign`: `center` |
| `text-right` | `textAlign`: `right` |
| `text-start` | `textAlign`: `start` |
| `text-end` | `textAlign`: `end` |
| `text-justify` | `textAlign`: `justify` |
| `italic` | `fontStyle`: `italic` |
| `not-italic` | `fontStyle`: `normal` |
| `underline` | `textDecorationLine`: `underline` |
| `overline` | `textDecorationLine`: `overline` |
| `line-through` | `textDecorationLine`: `line-through` |
| `no-underline` | `textDecorationLine`: `none` |
| `whitespace-normal` | `whiteSpace`: `normal` |
| `whitespace-nowrap` | `whiteSpace`: `nowrap` |
| `whitespace-pre` | `whiteSpace`: `pre` |
| `whitespace-pre-line` | `whiteSpace`: `pre-line` |
| `whitespace-pre-wrap` | `whiteSpace`: `pre-wrap` |
| `whitespace-break-spaces` | `whiteSpace`: `break-spaces` |
| `border-solid` | `borderStyle`: `solid` |
| `border-dashed` | `borderStyle`: `dashed` |
| `border-dotted` | `borderStyle`: `dotted` |
| `border-none` | `borderStyle`: `none` |
| `outline-solid` | `outlineStyle`: `solid` |
| `outline-dashed` | `outlineStyle`: `dashed` |
| `outline-dotted` | `outlineStyle`: `dotted` |
| `outline-double` | `outlineStyle`: `double` |
| `outline-none` | `outlineStyle`: `none` |
<!-- /values-docs -->

## Pseudo-element names

A part's `pseudo` block takes these names and no others, each as `pseudo: { before: { css: { … } } }` ([Components](../theme/components.md#add-a-pseudo-element)). A `before` or `after` block must set `content`, or the build stops with `build.pseudo-content`.

<!-- values-docs: pseudo -->
| Name | What it styles |
| --- | --- |
| `before` | a box before the part's content; it needs `content` |
| `after` | a box after the part's content; it needs `content` |
| `placeholder` | the hint text of an empty input |
| `selection` | the text a visitor has selected |
| `marker` | the bullet or number of a list item |
| `backdrop` | the layer behind a dialog or a full-screen element |
| `file-selector-button` | the button of a file input |
| `first-line` | the first line of a block of text |
| `first-letter` | the first letter of a block of text |
<!-- /values-docs -->

## Next steps

- [Typography](../theme/typography.md): See a scale used, with the steps it makes.
- [Config](config.md): The keys of `refract.config.ts` that take these values.
- [CLI](cli.md): The commands whose flags take values.
