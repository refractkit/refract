// What each named value of the theme means, one line each: the text of the docs' Values page (`docs/reference/values.md`, written by `scripts/values-docs.mjs`; `pnpm docs:values`).
// Like `core/config/docs.ts` this is read by a script and by no runtime code: the build never imports it, so no bundle grows by a word of it.
//
// The script walks the one theme schema (`RawTheme`) and fails when
//   - a key of the schema takes a fixed set of values (`oneOf`, a literal, a TypeScript union of names) that no entry here has, or one value has no text;
//   - an entry lists a key path the schema does not have there, or values the schema does not have.
// So a new value in the schema makes `pnpm docs:check` fail until its line is written here.
//
// `source` marks a set whose text comes from a table of the library (the state names with their selectors, the named scale ratios with their numbers, the `bind` features); the entry then holds the
// words of the set, not of each value.

export type ValueGroup =
  | "Typography"
  | "Colors"
  | "Layout"
  | "Borders"
  | "Effects"
  | "Animation"
  | "Breakpoints and containers"
  | "Modes"
  | "States"
  | "Globals"
  | "Utilities"
  | "Brands"
  | "Mixins and conditions"
  | "The theme file";

export interface ValueSetDoc {
  /** The `###` heading's words (a key name); the anchor is `values-<id>`. */
  readonly name: string;
  /** The anchor, without `values-`: the canonical key path with `.` as `-`. */
  readonly id: string;
  readonly group: ValueGroup;
  /** The key paths the set belongs to as the theme writes them (`<…>` is a name you choose). The first is the canonical one; each is a path of the schema (checked), unless `elsewhere`. */
  readonly keys: readonly string[];
  /** What each value does. Empty when `source` gives the values. */
  readonly values: Readonly<Record<string, string>>;
  /** Where the values come from when a library table holds them. */
  readonly source?: "scale-ratios" | "states" | "bind" | "use" | "skip";
  /** Written as the cell of the Default column, when the key has one. */
  readonly defaults?: string;
  /** The keys of an object form, with what each takes and does. */
  readonly fields?: readonly { readonly key: string; readonly takes: string; readonly text: string }[];
  /** The key takes no named values, a number or a text of a pattern (`aspectRatio`): the index says what it takes, `other` the rest, and the entry has no table. */
  readonly free?: string;
  /** The other forms the key takes, in a sentence (a number, an object). */
  readonly other?: string;
  /** The key is a theme-level feature that is not built yet: its row of `core/messages/not-yet.ts`. */
  readonly notYet?: "utilities" | "stateGuard" | "baked";
  /** The docs-check rule (a page that writes one of the values lists them or links this entry) matches the key's last name wherever it is written (an option of a function). */
  readonly anywhere?: true;
  /** The docs-check rule leaves this set alone: the value is written in every file of the kind (the `format` of a JSON theme). */
  readonly unchecked?: true;
  /** Not a path of the theme schema (a config key, a command-line flag): checked by its own walk. */
  readonly elsewhere?: "config" | "cli";
}

const KEYWORDS = "prints as written";

export const VALUE_DOCS: readonly ValueSetDoc[] = [
  // ------------------------------------------------------------------------------------------------ typography
  {
    name: "scale",
    id: "typography-fontSize-scale",
    group: "Typography",
    anywhere: true,
    keys: [
      "typography.fontSize.scale",
      "layout.spacing.scale",
      "layout.gutters.scale",
      "layout.sizes.scale",
      "borders.radius.scale",
      "borders.width.scale",
      "borders.offset.scale",
      "effects.blur.scale",
      "effects.opacity.scale",
      "effects.zIndex.scale",
      "animation.duration.scale",
      "animation.delay.scale",
      "typography.fontSize.scale.ratio",
      "typography.fontSize.fluid.ratio",
      "<group>.<slot>.scale.ratio",
      "<group>.<slot>.fluid.ratio",
    ],
    source: "scale-ratios",
    values: {},
    defaults: "none: a scale is optional",
    other:
      "A number above 1 is the ratio itself (`scale: 1.2`). A map of steps to factors, `{ sm: 2, md: 4 }`, makes each step the base times its factor. Each step is the ratio times the one before. The object form takes the keys below (one at least: an empty object is an error). A ratio on `opacity` needs steps of its own: with the default six, a step passes 1 and the build stops.",
    fields: [
      { key: "curve", takes: "`\"modular\"` or `\"multiples\"`", text: "how a step is made from the base: see `scale.curve`; with a `ratio` the curve is `modular`, with `factors` it is `multiples`" },
      { key: "ratio", takes: "a number above 1, or a name of the table above", text: "how much bigger each step is than the one below (`modular`)" },
      { key: "steps", takes: "a list of step names", text: "the names of the steps (`modular`); default `[\"xs\", \"sm\", \"md\", \"lg\", \"xl\", \"2xl\"]`" },
      { key: "anchor", takes: "one of the `steps`", text: "the step that equals the base (`modular`); default `\"md\"`" },
      { key: "factors", takes: "a map of step to number", text: "each step is the base times its factor (`multiples`)" },
      { key: "precision", takes: "a whole number, 0 to 4", text: "the decimal places of a length's px value (a length scale only); default 0 for `modular`, 4 for `multiples`" },
      { key: "at", takes: "a map of step to value, or `null`", text: "pins a step to a value (a number, or a px, rem or em length for a length scale); the scale does not move it; `null` takes a parent's pin away" },
    ],
  },
  {
    name: "scale.curve",
    id: "typography-fontSize-scale-curve",
    group: "Typography",
    anywhere: true,
    keys: [
      "typography.fontSize.scale.curve",
      "layout.spacing.scale.curve",
      "layout.gutters.scale.curve",
      "layout.sizes.scale.curve",
      "borders.radius.scale.curve",
      "borders.width.scale.curve",
      "borders.offset.scale.curve",
      "effects.blur.scale.curve",
      "effects.opacity.scale.curve",
      "effects.zIndex.scale.curve",
      "animation.duration.scale.curve",
      "animation.delay.scale.curve",
    ],
    values: {
      modular: "each step is the base times the ratio to a power: `ratio`, `steps` and `anchor` go with it. A named ratio or a number as `scale` is this curve",
      multiples: "each step is the base times a factor you write: `factors` goes with it. A map of steps to factors as `scale` is this curve",
    },
    defaults: "`modular` with a `ratio`, `multiples` with `factors`",
  },
  {
    name: "unit",
    id: "typography-fontSize-unit",
    group: "Typography",
    keys: [
      "typography.fontSize.unit",
      "layout.spacing.unit",
      "layout.gutters.unit",
      "layout.sizes.unit",
      "borders.radius.unit",
      "borders.width.unit",
      "borders.offset.unit",
      "effects.blur.unit",
    ],
    values: {
      px: "prints the length in pixels",
      rem: "prints the length in rem: the pixels divided by `rootSize` (16 unless you write it)",
    },
    defaults: "`rem` for `typography.fontSize`, `px` for every other length",
  },
  {
    name: "letterSpacing.unit",
    id: "typography-letterSpacing-unit",
    group: "Typography",
    keys: ["typography.letterSpacing.unit"],
    values: {
      em: "prints the spacing in em, relative to the text's own size",
      px: "prints the spacing in pixels",
    },
    defaults: "`em`",
  },
  {
    name: "fluid.follow",
    id: "typography-fontSize-fluid-follow",
    group: "Typography",
    anywhere: true,
    keys: ["typography.fontSize.fluid.follow", "<group>.<slot>.fluid.follow"],
    values: {
      viewport: "the size grows with the width of the viewport",
      container: "the size grows with the width of the nearest container",
    },
    defaults: "`\"viewport\"`",
  },
  {
    name: "fontWeight",
    id: "typography-fontWeight",
    group: "Typography",
    keys: ["typography.fontWeight.<name>"],
    values: {
      normal: "regular weight (the same as 400)",
      bold: "bold weight (the same as 700)",
      lighter: "one step lighter than the parent's weight",
      bolder: "one step bolder than the parent's weight",
    },
    other: `A number from 1 to 1000 (\`600\`) ${KEYWORDS} as that weight.`,
  },
  {
    name: "lineHeight",
    id: "typography-lineHeight",
    group: "Typography",
    keys: ["typography.lineHeight.<name>"],
    values: { normal: "the font's own line height" },
    other: "A number (`1.5`) is a multiple of the text's size; a length or another text prints as written.",
  },
  {
    name: "aspectRatio",
    id: "layout-aspectRatio",
    group: "Layout",
    keys: ["layout.aspectRatio.<name>"],
    values: {},
    free: 'a number above 0, or a text `"w / h"`',
    other: 'A number above 0 (`1.5`) is the ratio of width to height; a text of two numbers around a slash (`"16 / 9"`) is the same ratio written out. A token holds nothing else; the `apply` words `aspect-auto`, `aspect-square` and `aspect-video` are the catalogue\'s own.',
  },
  {
    name: "textTransform",
    id: "typography-textTransform",
    group: "Typography",
    keys: ["typography.textTransform.<name>"],
    values: {
      none: "no change of case",
      capitalize: "the first letter of each word in capitals",
      uppercase: "every letter in capitals",
      lowercase: "every letter in small letters",
      "full-width": "characters written full width (for East Asian text)",
      "full-size-kana": "small kana written as full-size kana",
    },
  },
  {
    name: "fontFaces display",
    id: "typography-fontFaces-display",
    group: "Typography",
    keys: ["typography.fontFaces.<family>.display", "typography.fontFaces.<family>.faces.display"],
    values: {
      auto: "the browser decides",
      block: "text is invisible until the font loads",
      swap: "text shows at once in a fallback font and swaps when the font loads",
      fallback: "a very short invisible period, then a fallback font; the swap happens only if the font loads soon",
      optional: "a very short invisible period; the font is used only if it is already there, else the fallback stays",
    },
    defaults: "`swap`",
  },

  // ------------------------------------------------------------------------------------------------ colors
  {
    name: "harmony",
    id: "colors-harmony",
    group: "Colors",
    keys: ["colors.<name>.harmony"],
    values: {
      complement: "one palette, the hue turned 180 degrees: `<name>-complement`",
      analogous: "two palettes, the hue turned -30 and +30 degrees: `<name>-analogous1`, `<name>-analogous2`",
      "split-complement": "two palettes, turned 150 and 210 degrees: `<name>-split1`, `<name>-split2`",
      triadic: "two palettes, turned 120 and 240 degrees: `<name>-triadic1`, `<name>-triadic2`",
      tetradic: "three palettes, turned 90, 180 and 270 degrees: `<name>-tetradic1`, `<name>-complement`, `<name>-tetradic2`",
    },
    other: "An object with the scheme as its key and a list of your own names, `{ triadic: [\"accent\", \"warm\"] }`, names the new palettes.",
  },
  {
    name: "ladder.curve",
    id: "colors-ladder-curve",
    group: "Colors",
    keys: ["colors.<name>.ladder.curve"],
    values: {
      table: "the shades 50 to 950 of the Refract table: lightness and chroma follow a fixed curve",
      linear: "shades set evenly apart in lightness (labels 0 to 1000, with `lightness` to set the ends): the older ladder",
    },
    defaults: "`table`",
  },
  {
    name: "ladder.anchor",
    id: "colors-ladder-anchor",
    group: "Colors",
    keys: ["colors.<name>.ladder.anchor"],
    values: {
      "50": "the seed is the shade 50 (the lightest)",
      "100": "the seed is the shade 100",
      "200": "the seed is the shade 200",
      "300": "the seed is the shade 300",
      "400": "the seed is the shade 400",
      "500": "the seed is the shade 500: the middle",
      "600": "the seed is the shade 600",
      "700": "the seed is the shade 700",
      "800": "the seed is the shade 800",
      "900": "the seed is the shade 900",
      "950": "the seed is the shade 950 (the darkest)",
    },
    defaults: "the shade nearest the seed's lightness",
    other: "Only with `curve: \"table\"`: the linear curve has no anchor.",
  },
  {
    name: "contrast method",
    id: "contrast-method",
    group: "Colors",
    keys: ["contrast.method"],
    anywhere: true,
    values: {
      wcag2: "the WCAG 2 contrast ratio (4.5 for body text at level AA)",
      apca: "the APCA lightness contrast `Lc` (60 for body text)",
    },
    defaults: "`wcag2`",
  },
  {
    name: "effects colour keywords",
    id: "effects-color-keywords",
    group: "Effects",
    keys: ["effects.shadow.<name>.color", "effects.gradient.<name>.stops.color"],
    values: {
      transparent: "no colour",
      currentColor: "the element's own text colour",
    },
    other:
      "Both print as written, under `effects.shadow` and in a gradient stop. `inherit` is refused there (`shape.wrong-form`): it is a CSS-wide keyword, not a colour. Any other colour is a reference to a colour token, not a literal colour.",
  },

  // ------------------------------------------------------------------------------------------------ layout
  {
    name: "layout direction",
    id: "layout-stacks-direction",
    group: "Layout",
    keys: ["layout.stacks.<name>.direction", "layout.container.direction", "layout.container.<name>.direction"],
    values: {
      row: "children side by side (`flex-direction: row`)",
      column: "children one under the other (`flex-direction: column`)",
    },
    defaults: "`column` for a stack",
  },
  {
    name: "container.base",
    id: "layout-container-base",
    group: "Layout",
    keys: ["layout.container.base", "layout.container.<name>.base"],
    values: {
      fixed: "the container's width steps through the breakpoint widths: one `max-inline-size` per breakpoint",
      fluid: "the container is the full width, up to `maxWidth`",
    },
    defaults: "required: the container needs a `base`",
  },
  {
    name: "length keywords",
    id: "layout-spacing-keywords",
    group: "Layout",
    keys: [
      "layout.spacing.<name>",
      "layout.gutters.<name>",
      "layout.sizes.<name>",
      "typography.fontSize.<name>",
      "typography.letterSpacing.<name>",
      "borders.radius.<name>",
      "borders.width.<name>",
      "borders.offset.<name>",
      "effects.blur.<name>",
      "effects.shadow.<name>.blur",
      "effects.shadow.<name>.offsetX",
      "effects.shadow.<name>.offsetY",
      "effects.shadow.<name>.spread",
    ],
    values: {
      auto: "the browser works the length out",
      none: "no length",
      normal: "the property's normal value",
      stretch: "fills the available space",
      thin: "the border-width keyword for a thin line",
      medium: "the border-width keyword for a medium line",
      thick: "the border-width keyword for a thick line",
      "fit-content": "as wide as the content, up to the space there is",
      "min-content": "as narrow as the content can be",
      "max-content": "as wide as the content wants to be",
      inherit: "the parent's value",
      initial: "the property's starting value",
      unset: "the inherited value if the property inherits, else its starting value",
      revert: "the value the browser's own styles give",
      "revert-layer": "the value the layer below gives",
    },
    other: `A number is px (or rem with \`unit\`); a length string such as \`"2.5rem"\` and any other CSS text ${KEYWORDS}. A keyword is a CSS value, so the property it prints in decides whether it is valid.`,
  },

  // ------------------------------------------------------------------------------------------------ borders
  {
    name: "borders.style",
    id: "borders-style",
    group: "Borders",
    keys: ["borders.style.<name>"],
    values: {
      none: "no line",
      hidden: "no line; in a table, it wins over a neighbouring line",
      dotted: "a row of dots",
      dashed: "a row of dashes",
      solid: "a continuous line",
      double: "two lines with a gap",
      groove: "an engraved look",
      ridge: "a raised look",
      inset: "the box looks pressed in",
      outset: "the box looks raised",
    },
  },

  // ------------------------------------------------------------------------------------------------ effects
  {
    name: "gradient.type",
    id: "effects-gradient-type",
    group: "Effects",
    keys: ["effects.gradient.<name>.type"],
    values: {
      linear: "prints `linear-gradient(…)`; `angle` turns it",
      radial: "prints `radial-gradient(…)`; `shape` sets its form",
      conic: "prints `conic-gradient(…)`: the colours run round a point",
    },
    defaults: "`linear`",
  },
  {
    name: "gradient.shape",
    id: "effects-gradient-shape",
    group: "Effects",
    keys: ["effects.gradient.<name>.shape"],
    values: {
      circle: "a radial gradient that is a circle",
      ellipse: "a radial gradient that is an ellipse, as wide and as high as the box",
    },
    defaults: "not written: the CSS default, `ellipse`",
  },
  {
    name: "none (effects)",
    id: "effects-none",
    group: "Effects",
    keys: ["effects.shadow.<name>", "effects.gradient.<name>", "animation.animations.<name>", "animation.transitions.<name>"],
    values: { none: "the whole value is the CSS keyword `none`: nothing is drawn, no gradient, no animation, no transition" },
    other: "Any other value is the object or list the key takes.",
  },

  // ------------------------------------------------------------------------------------------------ animation
  {
    name: "easing",
    id: "animation-easing",
    group: "Animation",
    keys: ["animation.easing.<name>", "animation.animations.<name>.timingFunction", "animation.transitions.<name>.timingFunction"],
    values: {
      linear: "a constant speed",
      ease: "starts slowly, speeds up, ends slowly (the CSS default)",
      "ease-in": "starts slowly",
      "ease-out": "ends slowly",
      "ease-in-out": "starts and ends slowly",
      "step-start": "jumps to the end value at the start",
      "step-end": "jumps to the end value at the end",
    },
    other: "A curve such as `cubic-bezier(0.2, 0, 0, 1)` or a `linear(…)` list prints as written.",
  },
  {
    name: "animation direction",
    id: "animation-animations-direction",
    group: "Animation",
    keys: ["animation.animations.<name>.direction"],
    values: {
      normal: "forwards each time",
      reverse: "backwards each time",
      alternate: "forwards, then backwards, in turn",
      "alternate-reverse": "backwards, then forwards, in turn",
    },
    defaults: "not written: the CSS default, `normal`",
  },
  {
    name: "animation fillMode",
    id: "animation-animations-fillMode",
    group: "Animation",
    keys: ["animation.animations.<name>.fillMode"],
    values: {
      none: "the element has its own style before and after the animation",
      forwards: "the element keeps the last frame after the animation",
      backwards: "the element takes the first frame during the delay",
      both: "forwards and backwards together",
    },
    defaults: "not written: the CSS default, `none`",
  },
  {
    name: "animation iterationCount",
    id: "animation-animations-iterationCount",
    group: "Animation",
    keys: ["animation.animations.<name>.iterationCount"],
    values: { infinite: "the animation repeats without end" },
    defaults: "not written: the CSS default, `1`",
    other: "A number (`3`) plays that many times.",
  },
  {
    name: "animation playState",
    id: "animation-animations-playState",
    group: "Animation",
    keys: ["animation.animations.<name>.playState"],
    values: {
      running: "the animation plays",
      paused: "the animation is stopped where it is",
    },
    defaults: "not written: the CSS default, `running`",
  },

  // ------------------------------------------------------------------------------------------------ breakpoints and containers
  {
    name: "queryUnit",
    id: "queryUnit",
    group: "Breakpoints and containers",
    keys: ["queryUnit"],
    values: {
      px: "media queries print their widths in pixels",
      em: "media queries print their widths in em (16 px to the unit, whatever `rootSize` says)",
      rem: "media queries print their widths in rem (16 px to the unit)",
    },
    defaults: "`px`",
  },
  {
    name: "containers.type",
    id: "containers-type",
    group: "Breakpoints and containers",
    keys: ["containers.<name>.type"],
    values: {
      "inline-size": "the container is measured by its width (`container-type: inline-size`)",
      size: "the container is measured by its width and height (`container-type: size`); the part needs a height of its own",
    },
    defaults: "`inline-size`",
  },

  // ------------------------------------------------------------------------------------------------ modes
  {
    name: "modes scheme",
    id: "modes-scheme",
    group: "Modes",
    keys: ["modes.<mode>.scheme.<value>"],
    values: {
      light: "the value is a light one: the browser paints its own controls light (`color-scheme: light`)",
      dark: "the value is a dark one: the browser paints its own controls dark (`color-scheme: dark`)",
    },
  },
  {
    name: "modes bind",
    id: "modes-bind",
    group: "Modes",
    keys: ["modes.<mode>.bind"],
    source: "bind",
    values: {
      "prefers-color-scheme": "the visitor's light or dark setting",
      "prefers-contrast": "the visitor's request for more or less contrast",
      "prefers-reduced-motion": "the visitor's request for less motion",
      "prefers-reduced-transparency": "the visitor's request for less transparency",
      "forced-colors": "the system replaces the page's colours with its own",
    },
    other: "A `bind` entry is a value of the mode and the query it follows, written as one feature in parentheses: `bind: { dark: \"(prefers-color-scheme: dark)\" }`. `bind: false` follows nothing.",
  },

  // ------------------------------------------------------------------------------------------------ brands
  {
    name: "brands route",
    id: "route",
    group: "Brands",
    keys: ["brands.<name>.route"],
    values: { island: "the brand prints into a file of its own, `scopes/<name>.css`, and never holds a rule" },
    other: "Without `route` a brand prints in the main sheet. The same key on a theme entry of the config also takes `\"mode\"` ([Config](#values-themes-route)).",
  },

  // ------------------------------------------------------------------------------------------------ states
  {
    name: "state names",
    id: "states-names",
    group: "States",
    anywhere: true,
    keys: ["states.<name>.as", "states.<name>.state", "components.<name>.axes.states", "if.state", "has.state", "within.state", "states"],
    source: "states",
    values: {},
    other: "These are the names Refract knows: `states:` on a part, a mixin or a component, `if: { state }` and `as` take them. A state of your own (`busy`) joins them, and `as` names the one it ranks like.",
  },
  {
    name: "states native",
    id: "states-native",
    group: "States",
    keys: ["states.<name>.native", "presets.states.<name>.native"],
    values: { outside: "the state's native pseudo-class applies outside the component too, not only on the part" },
    notYet: "stateGuard",
  },

  // ------------------------------------------------------------------------------------------------ globals
  {
    name: "globals.reset",
    id: "globals-reset",
    group: "Globals",
    keys: ["globals.reset"],
    values: {
      reset: "a classic reset: `box-sizing: border-box`, and margin, padding, border and font reset on every element, lists without markers, images as blocks that fit their box",
      normalize: "a light touch: `box-sizing: border-box`, no margin on `body`, headings at weight 700, images that fit their box",
      preflight: "a fuller reset: a solid zero-width border on every element, no margins on the text blocks, headings at the text size, links and form controls that inherit colour and font, lists without markers, images as blocks",
    },
    other: "`true` is `\"reset\"`; `false` prints none.",
  },
  {
    name: "globals.reducedMotion",
    id: "globals-reducedMotion",
    group: "Globals",
    keys: ["globals.reducedMotion"],
    values: { scoped: "the reduced-motion rule applies to the theme root and what is inside it, not to the whole page" },
    other: "`true` prints the rule for every element of the page; `false` prints none.",
  },

  // ------------------------------------------------------------------------------------------------ mixins and conditions
  {
    name: "env (when.if.env)",
    id: "colors-mixins-when-if-env",
    group: "Mixins and conditions",
    anywhere: true,
    keys: ["colors.mixins.<name>.when.if.env", "when.if.env"],
    values: {
      "reduced-motion": "the visitor asks for less motion (`prefers-reduced-motion: reduce`)",
      "motion-safe": "the visitor has not asked for less motion (`prefers-reduced-motion: no-preference`)",
      "forced-colors": "the system replaces the page's colours (`forced-colors: active`)",
      "more-contrast": "the visitor asks for more contrast (`prefers-contrast: more`)",
      print: "the page is printed (`@media print`)",
    },
    other: "`{ dir: \"rtl\" }` or `{ dir: \"ltr\" }` is the text direction; a list of any of these is all of them at once.",
  },
  {
    name: "env.dir (when.if.env.dir)",
    id: "colors-mixins-when-if-env-dir",
    group: "Mixins and conditions",
    anywhere: true,
    keys: ["colors.mixins.<name>.when.if.env.dir", "when.if.env.dir"],
    values: {
      rtl: "right-to-left text (`:dir(rtl)`)",
      ltr: "left-to-right text (`:dir(ltr)`)",
    },
  },

  // ------------------------------------------------------------------------------------------------ utilities
  {
    name: "utilities env",
    id: "utilities-spacing-env",
    group: "Utilities",
    keys: [
      "utilities.spacing.env",
      "utilities.colors.env",
      "utilities.typography.env",
      "utilities.borders.env",
      "utilities.sizing.env",
      "utilities.layout.env",
      "utilities.radii.env",
      "utilities.shadows.env",
      "utilities.filters.env",
      "utilities.opacity.env",
      "utilities.motion.env",
      "utilities.interaction.env",
      "utilities.scroll.env",
      "utilities.borderColors.env",
    ],
    values: {
      "reduced-motion": "a prefix class for visitors who ask for less motion",
      "forced-colors": "a prefix class for forced-colors mode",
      "more-contrast": "a prefix class for visitors who ask for more contrast",
      print: "a prefix class for printing",
      rtl: "a prefix class for right-to-left text",
      ltr: "a prefix class for left-to-right text",
    },
  },

  // ------------------------------------------------------------------------------------------------ the theme file
  {
    name: "theme format",
    id: "format",
    group: "The theme file",
    keys: ["format", "extends.format"],
    unchecked: true,
    values: { "2": "the format of 0.2, the only one this release reads" },
    defaults: "a JSON theme must write it; a TypeScript theme may leave it out",
  },

  // ------------------------------------------------------------------------------------------------ the config
  {
    name: "config strategy",
    id: "strategy",
    group: "The theme file",
    keys: ["strategy"],
    values: {
      composed: "one class per part, with every declaration of the part",
      atomic: "each part's own class and shared classes of one declaration each (experimental)",
    },
    defaults: "`composed`",
    elsewhere: "config",
  },
  {
    name: "config additions",
    id: "additions",
    group: "The theme file",
    keys: ["additions", "themes.additions"],
    values: {
      note: "an addition of a child theme that is not marked `$new: true` is a note",
      error: "such an addition is an error",
    },
    defaults: "`note`",
    elsewhere: "config",
  },
  {
    name: "config brands",
    id: "brands",
    group: "The theme file",
    keys: ["brands", "themes.brands"],
    values: {
      mode: "the brands print as a mode in the main sheet",
      island: "every brand prints as an island, a file of its own",
    },
    defaults: "`mode`",
    elsewhere: "config",
  },
  {
    name: "themes route",
    id: "themes-route",
    group: "The theme file",
    keys: ["themes.route"],
    values: {
      island: "the scoped child prints into a file of its own",
      mode: "the scoped child prints inside the main sheet, under `selector`",
    },
    defaults: "none: a child with no `route` is a theme of its own",
    elsewhere: "config",
  },
  {
    name: "config messages",
    id: "messages",
    group: "The theme file",
    keys: ["messages.<code>", "themes.messages.<code>"],
    values: {
      off: "the message is not printed",
      note: "the message is a note",
      warning: "the message is a warning",
      error: "the message is an error: the build fails",
    },
    other: "A message that is an error cannot be lowered.",
    elsewhere: "config",
  },
  {
    name: "adapters.use",
    id: "adapters-use",
    group: "The theme file",
    keys: ["adapters.use", "adapters"],
    source: "use",
    values: {
      css: "custom properties and rules in CSS files (the default)",
      scss: "SCSS variables and mixins",
      "styled-components": "a theme object and components for styled-components",
      json: "the tokens as one JSON file",
      dtcg: "a DTCG 2025.10 file set for a design tool",
      "react-native": "style objects for React Native",
      swift: "Swift constants",
      kotlin: "Kotlin constants",
    },
    other: "A package name or a path (`\"@acme/refract-adapter\"`, `\"./my-adapter.ts\"`) is an adapter of your own. The string form, `adapters: [\"css\"]`, takes the same words.",
    elsewhere: "config",
  },
  {
    name: "adapters.skip",
    id: "adapters-skip",
    group: "The theme file",
    keys: ["adapters.skip"],
    source: "skip",
    values: {},
    other: "A token kind skips the tokens of that kind (`time` the durations and delays, `length` spacing, sizes, radii and widths); a condition kind skips the rules under that condition (`at` the breakpoints, `env` the visitor's settings, `axis` the values of a component's axes); `rules` skips every rule, so only tokens print. An adapter's own token kinds (and the kinds of your tokens) are accepted too. Any other name is `adapter.skip-unknown`, which lists the names.",
    elsewhere: "config",
  },
  {
    name: "adapters.for",
    id: "adapters-for",
    group: "The theme file",
    keys: ["adapters.for"],
    values: { figma: "dtcg: prints the files Figma's variables import takes, a complete file per mode, into `./figma/`" },
    defaults: "plain DTCG 2025.10",
    elsewhere: "config",
  },
  {
    name: "adapters.tokens",
    id: "adapters-tokens",
    group: "The theme file",
    keys: ["adapters.tokens"],
    values: {
      used: "prints the tokens a rule, an alias, a structure or a scanned file reads, and what they read",
      all: "prints every token",
    },
    other: "`{ keep: [paths or globs] }` is `used` plus every token the entries match.",
    defaults: "`used` in an app build with `content`, `all` with `package` or `link` or with no content",
    elsewhere: "config",
  },
  {
    name: "adapters.files",
    id: "adapters-files",
    group: "The theme file",
    keys: ["adapters.files"],
    values: { components: "also prints a file for each component" },
    elsewhere: "config",
  },
  {
    name: "adapters.values",
    id: "adapters-values",
    group: "The theme file",
    keys: ["adapters.values"],
    values: { baked: "will print literal values resolved at the defaults" },
    other: "`{ baked: { <mode>: <value> } }` bakes one combination of modes.",
    notYet: "baked",
    elsewhere: "config",
  },
  {
    name: "adapters.shadow",
    id: "adapters-isolation",
    group: "The theme file",
    keys: ["adapters.shadow"],
    values: {
      inherit: "prints the theme's sheet for shadow roots of its own page: no values on a root, they reach in from the page",
      isolated: "prints a sheet rooted at `:host`",
    },
    elsewhere: "config",
  },
  {
    name: "config link",
    id: "link",
    group: "The theme file",
    keys: ["link"],
    values: { true: "writes the output as a linked package named `@refractkit/manifest`" },
    other: "A string is the linked package's own name.",
    elsewhere: "config",
  },

  // ------------------------------------------------------------------------------------------------ the command line
  {
    name: "--list",
    id: "cli-check-list",
    group: "The theme file",
    keys: ["refract check --list"],
    values: {
      modes: "each mode, its values with the default first, and `flips` when visitors may flip it",
      seeds: "the generator inputs: a ladder's seed, a scale's base and ratio",
      tokens: "every token path with its value per mode and its CSS variable",
      mapped: "each colour that was lowered into sRGB, with the source it reads",
      variables: "every variable name an app may read, with what it names",
      breakpoints: "each breakpoint with its width, smallest first; only when asked for by name",
      containers: "each container size with its width in px, smallest first; only when asked for by name",
      trimmed: "the tokens a `tokens: \"used\"` instance left out; only when asked for by name",
      utilities: "the utility classes the theme makes, by family and property, with which are used and the bytes; the path argument lists those that start so, such as p-; only when asked for by name",
      strategies: "what the theme's CSS and class strings weigh as `composed` and as `atomic`; builds the theme once more; only when asked for by name",
    },
    defaults: "every section but `breakpoints`, `containers`, `trimmed`, `utilities` and `strategies`",
    elsewhere: "cli",
  },
  {
    name: "--format",
    id: "cli-import-format",
    group: "The theme file",
    keys: ["refract import --format", "refract migrate --format"],
    values: {
      json: "writes the theme as `theme.json`",
      ts: "writes the theme as `theme.ts`",
    },
    defaults: "the extension of `--out`, else `json`",
    elsewhere: "cli",
  },
  {
    name: "--adapter",
    id: "cli-init-adapter",
    group: "The theme file",
    keys: ["refract init --adapter"],
    values: {
      css: "installs the CSS adapter: `@refractkit/css`",
      scss: "installs the SCSS adapter, `@refractkit/scss`, and `sass` when the project has none",
      "styled-components": "installs the styled-components adapter, `@refractkit/styled-components`, and `styled-components` when the project has none, and wires a Vite or Next.js app",
      json: "installs the JSON adapter: `@refractkit/json`",
      dtcg: "installs the DTCG adapter: `@refractkit/dtcg`",
    },
    defaults: "`css`",
    other: "Every chosen adapter is installed and listed in the config; repeat the flag or separate the names with commas (`--adapter css,scss`). The other adapters are not built yet: the command stops with exit code 2.",
    elsewhere: "cli",
  },
  {
    name: "--with",
    id: "cli-import-with",
    group: "The theme file",
    keys: ["refract import --with"],
    values: { dtcg: "reads a DTCG token file with `@refractkit/dtcg-import`" },
    other: "The kind is the name of an installed importer package; the command names the installed ones when yours is not one of them.",
    elsewhere: "cli",
  },
] as const;
