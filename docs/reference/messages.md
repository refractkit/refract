# Messages
<!-- template: reference -->
<!-- docs-check: values-ok the fix texts name values of keys that their own pages list -->

Every code the build, the checks and the command line print, when it appears, how to fix it, and the page that teaches the feature.

A message prints as `theme.ts: error[shape.unknown-key] colour: …`: the file, the level, the code in brackets, the place, the problem, and a fix after a semicolon. This page lists all 359 codes: 254 of the core and 105 of the adapter and importer packages.

A code is stable: write it in a test or a search. The `messages` key of the config changes the level of the codes of the core, and of the codes an installed adapter or importer declares: an error stays an error (a message an adapter reports as one too, whatever level it declared), a misspelling gets the nearest code, and the codes marked † are refused. A package's code is settable once that package is installed and declares it ([Write an adapter](../adapters/custom/write-an-adapter.md#declare-your-message-codes)); until then a line for it is `config.message-package`, and it prints at its own level. Of the packages below, `css`, `scss`, `dtcg` and `import` declare theirs; `migrate` does not.

```ts theme fails
export default {
  colour: { brand: "#6d28d9" },
};
```

```txt
theme.ts: error[shape.unknown-key] colour: unknown key in the top level; did you mean "colors"?
```

Generated from the library's code registry, the packages' declarations and the tools' sources. A `+fix` mark means the command can write the fix itself.

## Find it by task

| You want to | Go to |
| --- | --- |
| Find the code of a message you saw | [The areas](#the-areas) and the code in brackets |
| Change how serious a code is | [Key](#key), then [Config](config.md#change-a-messages-level) |
| Have the command fix it | [the `+fix` mark in the Level column](#key) |

## Key

| Column | Meaning |
| --- | --- |
| Code | the area, a dot and the name; the area says which part of the build found it |
| Level | `error` stops the build, `warning` and `note` do not; a `+fix` mark means `refract check --fix` writes the fix; two levels (`warning or note`) mean the code is printed at both, by the case the next column names; † means the `messages` key cannot set the level of the code |
| When it appears | the case that prints it |
| The fix | what to write instead |
| Learn it | the page that teaches the feature |

## The areas

| Area | What it covers | Codes |
| --- | --- | --- |
| [shape](#shape-the-form-of-a-key-or-a-value) | The form of a key or a value | 18 |
| [ref](#ref-references-between-tokens) | References between tokens | 13 |
| [name](#name-names) | Names | 13 |
| [condition](#condition-conditions) | Conditions | 10 |
| [cascade](#cascade-which-rule-wins) | Which rule wins | 14 |
| [value](#value-values-and-functions) | Values and functions | 36 |
| [merge](#merge-child-themes) | Child themes | 18 |
| [build](#build-the-build-of-a-whole-theme) | The build of a whole theme | 50 |
| [adapter](#adapter-adapters) | Adapters | 12 |
| [config](#config-the-config-file-and-the-theme-list) | The config file and the theme list | 30 |
| [project](#project-the-committed-output) | The committed output | 7 |
| [check](#check-the-check-command) | The check command | 5 |
| [cli](#cli-the-command-line) | The command line | 21 |
| [css](#css-the-css-adapter) | The CSS adapter (`@refractkit/css`) | 6 |
| [scss](#scss-the-scss-adapter) | The SCSS adapter (`@refractkit/scss`) | 5 |
| [styled-components](#styled-components-the-styled-components-adapter) | The styled-components adapter (`@refractkit/styled-components`) | 6 |
| [dtcg](#dtcg-the-dtcg-export) | The DTCG export (`@refractkit/dtcg`) | 15 |
| [import](#import-the-dtcg-import) | The DTCG import (`@refractkit/dtcg-import`) | 59 |
| [migrate](#migrate-refract-migrate) | refract migrate (`@refractkit/migrate`) | 21 |

`@refractkit/json` declares no code, so it has no area here.

## shape: The form of a key or a value

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="shape.wrong-form"></a>`shape.wrong-form` | error | a value has the wrong form for its place: a string where an object goes, a literal colour in a structured field, a list where one value goes | write the form the message names | [anatomy](../theme/anatomy.md) |
| <a id="shape.missing-key"></a>`shape.missing-key` | error +fix | a required key is missing, such as `format: 2` in a JSON theme | add the key (`--fix` writes `format`) | [anatomy](../theme/anatomy.md#a-theme-in-json) |
| <a id="shape.unknown-key"></a>`shape.unknown-key` | error | a key the place does not have, such as `color` for `colors` | write the key the message suggests | [anatomy](../theme/anatomy.md) |
| <a id="shape.near-key"></a>`shape.near-key` | warning | a key is spelled like a key it could be | rename it to the one the message names | [anatomy](../theme/anatomy.md) |
| <a id="shape.out-of-range"></a>`shape.out-of-range` | error | a number is outside what the key takes (an opacity above 1, a lightness above 100) or a colour syntax is not read | write a value in the range the message gives | [functions](../reference/functions.md) |
| <a id="shape.pattern"></a>`shape.pattern` | error | a string does not have the form the key takes (a length with no unit, a state name, a bind query) | write the form the message lists | [anatomy](../theme/anatomy.md) |
| <a id="shape.function-value"></a>`shape.function-value` | error | a JavaScript function is written where theme data goes | write a registered function by name with its parameters | [functions](../reference/functions.md) |
| <a id="shape.no-branch"></a>`shape.no-branch` | error | a value matches none of the forms the key takes (a list where one object goes, a word where a count goes) | write one of the forms the message lists | [anatomy](../theme/anatomy.md#the-forms-of-a-value) |
| <a id="shape.not-json"></a>`shape.not-json` | error | a theme holds a value JSON cannot (`undefined`, a bigint, a symbol, `NaN`) | write a string, number, boolean, `null`, list or object, or remove it | [anatomy](../theme/anatomy.md#a-theme-in-json) |
| <a id="shape.json-syntax"></a>`shape.json-syntax` | error | a JSON theme or config does not parse | fix the syntax at the line and column given | [anatomy](../theme/anatomy.md#a-theme-in-json) |
| <a id="shape.duplicate-key"></a>`shape.duplicate-key` | warning | a JSON file writes one key twice; the first is dropped | keep one of them | [anatomy](../theme/anatomy.md#a-theme-in-json) |
| <a id="shape.old-spelling"></a>`shape.old-spelling` | error | a key or value is written the 0.1 way, such as a CSS string for a shadow | write the 0.2 form the message gives (`refract migrate` converts a 0.1 theme) | [migrate](../reference/migrate.md) |
| <a id="shape.empty"></a>`shape.empty` | error | an empty `use` list, an axis with no values, a brand, a part or a block | write what it holds, or remove it | [brands](../theme/brands.md) |
| <a id="shape.selector"></a>`shape.selector` | error | a key of `globals.elements` is not a selector (unbalanced brackets, a `{`, `}` or `;`) | write the selector only; declarations go in `css` | [globals](../theme/globals.md) |
| <a id="shape.selector-state"></a>`shape.selector-state` | warning | a selector key holds a pseudo-class such as `:hover` that the element's states say | write the state under the element and leave the pseudo-class out of the key | [globals](../theme/globals.md) |
| <a id="shape.mode-pair"></a>`shape.mode-pair` | warning | a colour group has children named like a mode's values (`light`, `dark`) that look like shades | write a pair `[light, dark]`, or rename the children if they are shades | [colors](../theme/colors.md) |
| <a id="shape.too-deep"></a>`shape.too-deep` | error | a child has children of its own (depth is token, then child) | write them on the token as `name-child`, or give the child a `base` | [anatomy](../theme/anatomy.md) |
| <a id="shape.face-placement"></a>`shape.face-placement` | error | `fontFaces` is written in a brand or a mode | write `typography.fontFaces` once, at the theme root | [typography](../theme/typography.md#host-static-files-one-per-weight) |

## ref: References between tokens

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="ref.alias-in-ts"></a>`ref.alias-in-ts` | error | a TypeScript theme writes a JSON alias string (`"{colors.brand}"`) | write `ref("colors.brand")` | [anatomy](../theme/anatomy.md#a-theme-in-json) |
| <a id="ref.alias-form"></a>`ref.alias-form` | error | a string written as an alias is not a token path | write a path of names joined by dots, or `{ literal }` for the text | [anatomy](../theme/anatomy.md#the-forms-of-a-value) |
| <a id="ref.unknown-token"></a>`ref.unknown-token` | error | a reference names a token the theme does not have | write the token the message suggests | [anatomy](../theme/anatomy.md) |
| <a id="ref.literal-path"></a>`ref.literal-path` | error +fix | a token path is written as a plain string where a value goes | write `ref("colors.brand")`; `--fix` does it | [anatomy](../theme/anatomy.md) |
| <a id="ref.literal-var"></a>`ref.literal-var` | error +fix | a string holds `var(`; a literal prints as written and would not follow the theme | write `{ var: "--name" }` inside a `tokens` text, or `ref()` for a token | [anatomy](../theme/anatomy.md#the-forms-of-a-value) |
| <a id="ref.literal-braced"></a>`ref.literal-braced` | warning +fix | a literal holds `{path}` text that prints with its braces | write the reference as a join of the text and the parts | [anatomy](../theme/anatomy.md#the-forms-of-a-value) |
| <a id="ref.relative"></a>`ref.relative` | error | a reference is a relative path (a 0.1 form) | write the full path (`colors.neutral.900`) | [migrate](../reference/migrate.md) |
| <a id="ref.group"></a>`ref.group` | error | a reference names a group with no value of its own | read one of its children, or give the group a `base` | [anatomy](../theme/anatomy.md) |
| <a id="ref.unknown-mixin"></a>`ref.unknown-mixin` | error | `use` names a mixin the theme does not have | write the path of a mixin (`colors.mixins.solid`) | [components](../theme/components.md#share-rules-from-a-foundation) |
| <a id="ref.unknown-state"></a>`ref.unknown-state` | error | a part uses a state that is neither core nor declared | declare it under `states`, or write a core state | [states](../theme/states.md#states-of-your-own) |
| <a id="ref.local-unset"></a>`ref.local-unset` | error | a component reads a `local()` variable that none of its parts sets | set it in a part's `vars` | [functions](../reference/functions.md#local) |
| <a id="ref.unknown-variable"></a>`ref.unknown-variable` | error | a mixin variable is read by a path the mixin does not have | write the full path of a variable the mixin reads | [components](../theme/components.md#share-a-variable-between-the-parts-of-a-component) |
| <a id="ref.cycle"></a>`ref.cycle` | error | tokens read each other in a ring | break the ring: one of them must stop reading the next | [anatomy](../theme/anatomy.md) |

## name: Names

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="name.reserved"></a>`name.reserved` | error | a name is a word the grammar keeps for that place (`default`, `base`, an axis named `style`, a mode named `brand`) | name it for what it is | [anatomy](../theme/anatomy.md#names) |
| <a id="name.invalid"></a>`name.invalid` | error | a name has a dot or looks like a width, or prints as something a page would read as another thing | write a name of letters, digits, `-` and `_` | [anatomy](../theme/anatomy.md#names) |
| <a id="name.clash"></a>`name.clash` | error | two names print the same CSS name (`brandHover` and `brand.hover`; two breakpoints with one width) | rename one of them | [anatomy](../theme/anatomy.md#names) |
| <a id="name.class-twice"></a>`name.class-twice` | warning | a part prints the class of another component's part, of a component (`card` with the part `title`, and `card-title`) or of a structure | rename one of the two | [anatomy](../theme/anatomy.md#names) |
| <a id="name.attribute-twice"></a>`name.attribute-twice` | warning | two names print one `data-<prefix>-…` attribute, compared as printed: a mode, a component's or a global element's axis, a responsive axis at a breakpoint, a column's span or offset, the container's variants or `retheme`'s mark. Setting the attribute for one sets the other; it is an error from 0.3 | rename one of the two | [anatomy](../theme/anatomy.md#names) |
| <a id="name.class-not-made"></a>`name.class-not-made` | warning | a utility family would make a class whose name a token, a keyword or a component's class already has: that one keeps the name and the other class is not made | rename one of the two to have both, or turn the message off | [utility names](../reference/utility-names.md#names-a-theme-already-uses) |
| <a id="name.hash-collision"></a>`name.hash-collision` | error | two selectors of `globals.elements` hash to the same 12 characters | change one selector by a harmless difference | [globals](../theme/globals.md) |
| <a id="name.hash-lengthened"></a>`name.hash-lengthened` | note | a global element's mode variable takes a longer hash because another selector's hash starts the same | nothing: it is a note | [globals](../theme/globals.md) |
| <a id="name.kebab-property"></a>`name.kebab-property` | error +fix | a `css` key is written in kebab-case (`padding-top`) | write it in camelCase (`paddingTop`); `--fix` renames it | [components](../theme/components.md#write-the-value-of-a-declaration) |
| <a id="name.css-case"></a>`name.css-case` | error | a `css` key starts with a capital that is not a vendor prefix | start it in lower case, or use `Webkit`, `Moz`, `O`, `ms` | [components](../theme/components.md#write-the-value-of-a-declaration) |
| <a id="name.custom-property"></a>`name.custom-property` | error | a `css` key is a custom property (`--x`) | declare it under the part's `vars` and read it with `local()` | [components](../theme/components.md#write-the-value-of-a-declaration) |
| <a id="name.misspelled-property"></a>`name.misspelled-property` | error | a CSS property name is one or two letters from a real one (`colr`), or belongs to `@page` (`size`) | write the name the message suggests; a new property is listed in `refract.config.ts`: `cssProperties: ["itemFlow"]` | [components](../theme/components.md#write-the-value-of-a-declaration) |
| <a id="name.unknown-property"></a>`name.unknown-property` | warning | a CSS property name is none the build knows, and close to none; it prints as written | check the name, or list it in the config's `cssProperties` | [components](../theme/components.md#write-the-value-of-a-declaration) |

## condition: Conditions

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="condition.one-spelling"></a>`condition.one-spelling` | error | a state or condition is written in a way the grammar spells another way (`focus-visible` for `focusVisible`) | write the spelling the message gives | [states](../theme/states.md) |
| <a id="condition.place"></a>`condition.place` | error | a token's `when` entry holds a condition other than a width (`container`, `mode`, `state`), or `data` is read inside `has` or `within` | condition the part that reads the token, or write the value in the token's modes table | [components](../theme/components.md) |
| <a id="condition.repeated"></a>`condition.repeated` | error | the same condition is set twice on one path, or a second `within` is added to a block | move it to a `when` entry of the part with one `within` holding both reads | [components](../theme/components.md) |
| <a id="condition.contradicts"></a>`condition.contradicts` | error | a nested condition contradicts the one around it, so the entry never matches | drop the entry, or move it out of the enclosing condition | [components](../theme/components.md) |
| <a id="condition.nests-only"></a>`condition.nests-only` | error | `depth` is read in a component that is not `nests: true` | add `nests: true`, or drop `depth` | [components](../theme/components.md#nest-a-component-in-itself) |
| <a id="condition.use-merge"></a>`condition.use-merge` | error | `use` is written directly under `at`, where a mixin cannot merge | write `use` on the part, or inside the `at` entry's own block | [components](../theme/components.md#share-rules-from-a-foundation) |
| <a id="condition.duplicate"></a>`condition.duplicate` | error | one condition is written in two places (nested and in `when`, or `apply` and `css` setting one property) | merge the two where the message says | [states](../theme/states.md) |
| <a id="condition.literal-width-is-breakpoint"></a>`condition.literal-width-is-breakpoint` | note | a literal width in `at` equals a breakpoint | write the breakpoint's name | [breakpoints](../theme/breakpoints.md) |
| <a id="condition.literal-width-zero"></a>`condition.literal-width-zero` | note | a literal `"0px"` minimum matches every width | drop the condition | [breakpoints](../theme/breakpoints.md) |
| <a id="condition.range-empty"></a>`condition.range-empty` | error | a width range matches no width (`min` at or above `max`) | write a range with `min` below `max` | [breakpoints](../theme/breakpoints.md) |

## cascade: Which rule wins

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="cascade.axis-tie"></a>`cascade.axis-tie` | note | two axes set one property and neither sorts after the other; the later axis wins | add an entry for the pair, or reorder `axes` | [components](../theme/components.md#style-two-choices-together) |
| <a id="cascade.overlap"></a>`cascade.overlap` | error | two conditions of one place set one property to different values and neither sorts after the other | add the entry that names both, or set the property in one | [states](../theme/states.md) |
| <a id="cascade.container-order"></a>`cascade.container-order` | note | two container entries set one property and both can hold | the entry for the larger container size wins; add the entry that names both, or set the property once | [containers](../theme/containers.md) |
| <a id="cascade.own-container"></a>`cascade.own-container` | warning | a part establishes a container and queries it: an element never matches its own container, so the query reads the nearest outer one | query it from an inner part, or establish the container on an outer component | [containers](../theme/containers.md) |
| <a id="cascade.container-height"></a>`cascade.container-height` | warning | a part that establishes a `size` container gives it no height, so it may collapse | set a height on the part, or use the `inline-size` type | [containers](../theme/containers.md) |
| <a id="cascade.has-nesting"></a>`cascade.has-nesting` | note | a `has` read in a component that nests also matches through an inner instance | put the state on the part itself, or accept the leak | [components](../theme/components.md#nest-a-component-in-itself) |
| <a id="cascade.disabled-paint"></a>`cascade.disabled-paint` | warning | a state sets a property that `disabled` does not, so a disabled part still shows it | add the property to `disabled`, or the combined entry | [states](../theme/states.md#keep-a-disabled-part-looking-disabled) |
| <a id="cascade.value-state-paint"></a>`cascade.value-state-paint` | warning | an axis value sets a property outside a state that the part's state sets with no entry for the value | give the value its own entry for that state | [states](../theme/states.md#keep-a-disabled-part-looking-disabled) |
| <a id="cascade.hover-loses"></a>`cascade.hover-loses` | warning | an entry in the base band sets what hover also sets, so it never shows under hover | add the hover entry for the value | [states](../theme/states.md#keep-a-disabled-part-looking-disabled) |
| <a id="cascade.sets-conflict"></a>`cascade.sets-conflict` | error | two conditioned `sets` fix one mode to different values and both can hold | make the conditions exclusive, or fix the mode in one | [modes](../theme/modes.md) |
| <a id="cascade.mode-unlisted"></a>`cascade.mode-unlisted` | note | a part sets a property under some values of a mode only | set it on the part with no mode, or list every value | [modes](../theme/modes.md) |
| <a id="cascade.mode-hides"></a>`cascade.mode-hides` | warning | a part sets a property under some values of a mode, and under the others that hides what another rule of the part sets (a breakpoint, another axis, a shorthand) | set it there without a mode too, with the value it should have | [modes](../theme/modes.md) |
| <a id="cascade.mode-expression"></a>`cascade.mode-expression` | note | declarations that vary by mode print as toggle expressions the browser re-evaluates on a flip | nothing: it is a note of the cost | [modes](../theme/modes.md) |
| <a id="cascade.mode-name-clash"></a>`cascade.mode-name-clash` | error | two properties or conditions that vary by mode would generate one variable name | rename the component variable, or the breakpoint or axis value in the condition | [modes](../theme/modes.md) |

## value: Values and functions

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="value.kind-mismatch"></a>`value.kind-mismatch` | error | a number or token of one kind is used where another goes (a number for an angle, a colour for a length) | write the value in the kind the property takes | [components](../theme/components.md#write-the-value-of-a-declaration) |
| <a id="value.unitless-var"></a>`value.unitless-var` | error | a component variable is a bare number read by a length property | give the variable a unit (`"4px"`) | [components](../theme/components.md#write-the-value-of-a-declaration) |
| <a id="value.time-small"></a>`value.time-small` | note | a time number is below 10, so it reads as a few milliseconds | write seconds as a string (`"0.2s"`) or the milliseconds you mean | [animation](../theme/animation.md) |
| <a id="value.derivation-place"></a>`value.derivation-place` | error | a function such as `alpha` is written where only a reference goes | write it as a colour token and read that | [functions](../reference/functions.md) |
| <a id="value.colour-mapped"></a>`value.colour-mapped` | warning | a colour seed is outside sRGB; its chroma is lowered | write the value the message gives, or accept the lowered chroma | [colors](../theme/colors.md#write-a-colour-in-any-syntax) |
| <a id="value.function-unknown"></a>`value.function-unknown` | error | a function name is not one of the registered functions | write one of the names the message lists | [functions](../reference/functions.md) |
| <a id="value.function-entry"></a>`value.function-entry` | error | the entries of `modifiers` are not a list of one-function objects | write a list: `modifiers: [{ alpha: 0.5 }]` | [functions](../reference/functions.md) |
| <a id="value.function-argument"></a>`value.function-argument` | error | a function's argument is outside what it takes, or its result is not a number | write an argument in the range the function's entry gives | [functions](../reference/functions.md) |
| <a id="value.function-kind"></a>`value.function-kind` | error | a function is used on a kind it does not take (`add(length, 4)`, a bare number added to a length) | write the operand the function takes (`"4px"`) | [functions](../reference/functions.md) |
| <a id="value.function-live"></a>`value.function-live` | error | a function that needs the computed colours (`contrast`) reads a live seed | drop `live` from the seed, or write the pick as a fixed colour | [colors](../theme/colors.md#a-seed-the-page-changes) |
| <a id="value.fluid-range"></a>`value.fluid-range` | note | a `fluid` names no `from` or no `to`, so the theme's first or last breakpoint is used | fine as it is; write both to keep the range when a breakpoint is added | [typography](../theme/typography.md#sizes-that-grow-with-the-window) |
| <a id="value.fluid-shrinks"></a>`value.fluid-shrinks` | note | a fluid size is larger at its small end than at its large end | raise the large end, if the size should grow | [typography](../theme/typography.md#sizes-that-grow-with-the-window) |
| <a id="value.fluid-zoom"></a>`value.fluid-zoom` | warning | the two ends of a fluid font size are more than 2.5 times apart, so a reader who zooms in can't reach 200% | bring the ends closer | [typography](../theme/typography.md#sizes-that-grow-with-the-window) |
| <a id="value.mapped-srgb"></a>`value.mapped-srgb` | note | a related colour had its chroma lowered to fit sRGB | fine if intended; lower the source's chroma to keep it | [colors](../theme/colors.md#related-hues) |
| <a id="value.mapped-count"></a>`value.mapped-count` | note | a build lowered the chroma of some colours of a ladder to fit sRGB | nothing: expected for a ladder's lightest and darkest steps (`refract check --list=mapped` shows them) | [colors](../theme/colors.md) |
| <a id="value.live-drift"></a>`value.live-drift` | warning | a live seed's tree has colours outside sRGB, which the browser clips rather than maps | keep the results inside sRGB, or drop `live` from the seed | [colors](../theme/colors.md#a-seed-the-page-changes) |
| <a id="value.live-table"></a>`value.live-table` | error | a live seed has a pair or a table on a mode a visitor flips | set the seed per brand, drop `live`, or drop the table | [colors](../theme/colors.md#a-seed-the-page-changes) |
| <a id="value.live-not-literal"></a>`value.live-not-literal` | error | `live` is on a token that reads another token | put `live` on the literal seed | [colors](../theme/colors.md#a-seed-the-page-changes) |
| <a id="value.external-no-prefix"></a>`value.external-no-prefix` | error | `{ external }` is used and the theme sets no `external.prefix` | set `external: { prefix: "…" }` in the theme | [child themes](../theme/child-themes.md#read-another-systems-variables) |
| <a id="value.alternatives"></a>`value.alternatives` | warning | a token prints more alternatives in one mode block than the limit (one for each combination of the values of the other modes) | make it depend on fewer modes, or fewer values | [utilities](../theme/utilities.md) |
| <a id="value.far-seed"></a>`value.far-seed` | warning or note | a seed for a mode or brand is far from the lightness of the step it replaces | write `ladder: { anchor: … }` for the step the seed should be | [colors](../theme/colors.md#control-the-steps) |
| <a id="value.shadow-pair"></a>`value.shadow-pair` | warning | a shadow written as two layers that differ only in colour (a list draws both) | write a colour pair or a `theme` table | [effects](../theme/effects.md#name-a-shadow-for-its-use-and-darken-it-in-dark) |
| <a id="value.unprintable"></a>`value.unprintable` | error | a property reads a shadow or gradient in a place it cannot be printed (a shadow with a spread in a `filter`) | read a shadow without that field, or write the declaration by hand | [effects](../theme/effects.md) |
| <a id="value.utility-unprintable"></a>`value.utility-unprintable` | note | a utility family has a token whose property cannot print it (a list of shadows under `filter`), so that class is not made | change the token so that property prints it (a shadow of one layer with no spread or inset), or name the properties you want in the family's `include.properties` | [utility names](../reference/utility-names.md#a-token-a-property-cant-print) |
| <a id="value.utility-keep-unknown"></a>`value.utility-keep-unknown` | warning | a name in `utilities.keep` is no class the theme can make (or one in `include.properties` no property): a typo, a family or a prefix the list does not have, or prefixes in another order | write the class the message suggests, or remove the name | [utility classes](../theme/utility-classes.md#a-class-is-missing) |
| <a id="value.utility-class-unknown"></a>`value.utility-class-unknown` | warning | a class in a file of your app starts as a utility class of the theme does and is none: a typo, prefixes in another order, a value or a prefix the family does not list, a family the theme does not list, or a name built from parts. With no theme prefix only a typo of a token's name; `--strict` does not make it an error | write the class the message suggests, add what it names to `utilities`, or write the name whole or list it in `utilities.keep` | [utility classes](../theme/utility-classes.md#warnings-about-a-class) |
| <a id="value.animation-default-missing"></a>`value.animation-default-missing` | error | an animation names no `duration` and `animation.duration` has no `base` | write a `duration` on the animation or a `base` on the group | [animation](../theme/animation.md#write-keyframes-and-an-animation) |
| <a id="value.contrast-near-tie"></a>`value.contrast-near-tie` | note | two candidates of `contrast` read almost equally well | nothing, or choose the pick yourself | [functions](../reference/functions.md#contrast) |
| <a id="value.contrast-low"></a>`value.contrast-low` | note | no candidate of `contrast` reaches the target ratio | add a candidate that reaches it, or change the background | [functions](../reference/functions.md#contrast) |
| <a id="value.contrast-alpha"></a>`value.contrast-alpha` | note | `contrast` judges a colour with alpha, which depends on what is behind it | judge an opaque colour | [functions](../reference/functions.md#contrast) |
| <a id="value.face-unnamed"></a>`value.face-unnamed` | warning | a family in `fontFaces` is named by no `fontFamily` token | name it in a font stack, or remove the faces | [typography](../theme/typography.md#fonts-you-host) |
| <a id="value.weight-outside-face"></a>`value.weight-outside-face` | warning | a `fontWeight` is used with a hosted family whose faces do not cover it | give the face its `weight` range, or add the file | [typography](../theme/typography.md#fonts-you-host) |
| <a id="value.relative-src"></a>`value.relative-src` | error | a font file path has no leading slash | write a path from the root (`/fonts/inter.woff2`) or a full URL | [typography](../theme/typography.md#fonts-you-host) |
| <a id="value.local-place"></a>`value.local-place` | error | `local()` is written outside a component's declarations (a token, a global) | write it inside a part's `css`; a token reads another token with `ref()` | [functions](../reference/functions.md#local) |
| <a id="value.two-meanings"></a>`value.two-meanings` | warning | an `apply` word means two things in this theme (`rounded-s` is the radius token `s` on every corner, and the base radius on the start side): the message says which one is used | write the full-path word the message gives for the one you mean | [utilities](../theme/utilities.md#a-word-that-means-two-things) |
| <a id="value.unknown-utility"></a>`value.unknown-utility` | error | an `apply` word names nothing the theme has | write a word of the list, or the token the message suggests | [values](../reference/values.md#the-apply-words) |

## merge: Child themes

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="merge.face-replaced"></a>`merge.face-replaced` | error | a child writes a family's faces in a way that replaces the parent's | write the faces whole, or leave the family out | [typography](../theme/typography.md#fonts-you-host) |
| <a id="merge.format-changed"></a>`merge.format-changed` | error | a child writes a different `format` than its parent | write the parent's format, or leave it out | [child themes](../theme/child-themes.md#name-the-parent-by-path-or-package) |
| <a id="merge.external-changed"></a>`merge.external-changed` | error | a child changes the `external` settings its parent sets | remove `external` from the child | [child themes](../theme/child-themes.md#name-the-parent-by-path-or-package) |
| <a id="merge.extends-cycle"></a>`merge.extends-cycle` | error | `extends` loops back to a theme already in the chain | remove one `extends` | [child themes](../theme/child-themes.md#name-the-parent-by-path-or-package) |
| <a id="merge.extends-unresolved"></a>`merge.extends-unresolved` | error | `extends` names a path or package that cannot be read | check the path or install the package | [child themes](../theme/child-themes.md#name-the-parent-by-path-or-package) |
| <a id="merge.removed-read"></a>`merge.removed-read` | error | a child removes a token another rule still reads | keep the token, or change the reader | [child themes](../theme/child-themes.md#what-the-merge-does) |
| <a id="merge.removed-condition"></a>`merge.removed-condition` | note | a state block or entry read something the child removes, so it is dropped | keep the removed thing in the child, or write the block again for another | [child themes](../theme/child-themes.md#remove-a-component-part-axis-or-value) |
| <a id="merge.additions"></a>`merge.additions` | note | a child adds paths its parent lacks (the count) | nothing: it is a note | [child themes](../theme/child-themes.md#add-remove-and-replace) |
| <a id="merge.addition"></a>`merge.addition` | note | a child adds one token its parent lacks | write `$new: true` to say so on purpose | [child themes](../theme/child-themes.md#add-remove-and-replace) |
| <a id="merge.hidden-base"></a>`merge.hidden-base` | warning | a child writes a bare value over a parent's pair or table, hiding the other values | write what the base hid again beside it: the pair `[light, dark]`, the entries it names (at a width or a mode), or the kept literals it lists | [child themes](../theme/child-themes.md#what-the-merge-does) |
| <a id="merge.container-size"></a>`merge.container-size` | error | a scoped child changes the sizes of the shared containers | change the sizes in the parent | [child themes](../theme/child-themes.md#what-a-scoped-child-may-change) |
| <a id="merge.replace-nothing"></a>`merge.replace-nothing` | note | `$replace` is written where the parent has nothing | drop `$replace` | [child themes](../theme/child-themes.md#add-remove-and-replace) |
| <a id="merge.scoped-structure"></a>`merge.scoped-structure` | error | a scoped child (an island or a brand-mode child) changes what every scope shares: a structure, a part, an axis, a condition of a part; or an island removes a declaration | move it to the parent, or make it an unscoped child | [child themes](../theme/child-themes.md#what-a-scoped-child-may-change) |
| <a id="merge.scoped-shared"></a>`merge.scoped-shared` | warning | a scoped child changes what stays the parent's in every scope: the utility list, a mixin's utility class, presets, an accessibility entry | change it in the parent, or make it an unscoped child | [child themes](../theme/child-themes.md#what-a-scoped-child-may-change) |
| <a id="merge.scoped-brands"></a>`merge.scoped-brands` | error | a scoped child writes `brands` | write the brands in the parent | [child themes](../theme/child-themes.md#what-a-scoped-child-may-change) |
| <a id="merge.ratio-over-factors"></a>`merge.ratio-over-factors` | error | a mode or brand writes a ratio over a scale of factors | write new factors or a new `base` | [layout](../theme/layout.md) |
| <a id="merge.null-missing"></a>`merge.null-missing` | warning | a child writes `null` for a token the parent lacks | remove the line | [child themes](../theme/child-themes.md#add-remove-and-replace) |
| <a id="merge.remove-missing"></a>`merge.remove-missing` | warning | a child writes `remove: true` for a member the parent lacks | remove the line | [child themes](../theme/child-themes.md#add-remove-and-replace) |

## build: The build of a whole theme

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="build.scoped-root"></a>`build.scoped-root` | note | `reducedMotion: "scoped"` limits the floor to the root, and the root is `:root` | set `root` in the config to the theme's own root, or write `reducedMotion: true` | [globals](../theme/globals.md) |
| <a id="build.pseudo-key"></a>`build.pseudo-key` | error | an element key already ends in a pseudo-element and a `pseudo` block is written too | write it in the key or in `pseudo`, not both | [components](../theme/components.md#add-a-pseudo-element) |
| <a id="build.reset-headings"></a>`build.reset-headings` | warning | the reset has no heading sizes because the theme has no font size steps | give `fontSize` a scale, or map the headings with `globals.elements` | [globals](../theme/globals.md) |
| <a id="build.part-unknown"></a>`build.part-unknown` | error | a condition or `$part` names a part the component does not have, or an `instance` names a component the theme does not have | write a part the component declares, or remove the instance part (or keep the component) | [components](../theme/components.md) |
| <a id="build.mixin-cycle"></a>`build.mixin-cycle` | error | mixins `use` each other in a ring | break the ring | [components](../theme/components.md#share-rules-from-a-foundation) |
| <a id="build.axis-unknown"></a>`build.axis-unknown` | error | a condition reads an axis the component does not have | write an axis of the component | [components](../theme/components.md#choose-the-form-of-an-axis) |
| <a id="build.axis-not-carried"></a>`build.axis-not-carried` | warning | a part reads an axis, with `if: { axis }` or through `within` or `has`, that another part carries, so the rule never matches | read it through `within` on the carrier, or make the part the carrier with `$part` (`part` in the long form) | [components](../theme/components.md#read-a-part-inside-or-above) |
| <a id="build.pseudo-content"></a>`build.pseudo-content` | error | a `before` or `after` pseudo-element sets no `content` | write `content: '""'` for a decorative box | [components](../theme/components.md#add-a-pseudo-element) |
| <a id="build.mode-bind-default"></a>`build.mode-bind-default` | error | a mode's `default` is a value that `bind` also selects | choose one of them | [modes](../theme/modes.md#set-the-keys-of-a-mode) |
| <a id="build.mode-bind-overlap"></a>`build.mode-bind-overlap` | note | two values of a mode are bound to the same query; the later one in `values` wins | bind one of them to another query, or reorder `values` | [modes](../theme/modes.md#bind-a-mode-to-a-media-query) |
| <a id="build.mode-bind-query"></a>`build.mode-bind-query` | error | a `bind` query is not one the grammar supports | write one of the five features | [modes](../theme/modes.md#bind-a-mode-to-a-media-query) |
| <a id="build.mode-default-unknown"></a>`build.mode-default-unknown` | error | a mode's `default` is not one of its values | write one of the values | [modes](../theme/modes.md#set-the-keys-of-a-mode) |
| <a id="build.mode-on-off-mixed"></a>`build.mode-on-off-mixed` | error | `true` is mixed with value names in one mode | write `values: [true]` alone, or name every value | [modes](../theme/modes.md#make-a-mode-that-is-on-or-off) |
| <a id="build.mode-scheme-twice"></a>`build.mode-scheme-twice` | error | two modes both declare `scheme`, and only one can be the theme mode | keep `scheme` on one mode and remove it from the other | [modes](../theme/modes.md#name-the-theme-mode-yourself) |
| <a id="build.mode-scheme-value"></a>`build.mode-scheme-value` | error | a value of the theme mode (the mode named `theme`, or the one that declares `scheme`) other than `light` and `dark` has no `scheme` | write `scheme: { dim: "dark" }` | [modes](../theme/modes.md) |
| <a id="build.mode-values-missing"></a>`build.mode-values-missing` | error | a mode entry has no `values` | write the values list | [modes](../theme/modes.md#set-the-keys-of-a-mode) |
| <a id="build.mode-on-off-key"></a>`build.mode-on-off-key` | error | an on/off mode has a `scheme` key, or a `default` key that is not a value name; both are for a mode with named values | remove the key, or name the mode's values (a `default: true` is `shape.wrong-form`) | [modes](../theme/modes.md#make-a-mode-that-is-on-or-off) |
| <a id="build.mode-pad-theme"></a>`build.mode-pad-theme` | error | `pad: true` is written on the `theme` mode, which is never padded | remove `pad` from it | [modes](../theme/modes.md#set-the-keys-of-a-mode) |
| <a id="build.state-member"></a>`build.state-member` | error | a member of a state is neither a core state nor an alias | name a core state or an alias declared in `states` | [states](../theme/states.md#states-of-your-own) |
| <a id="build.state-cycle"></a>`build.state-cycle` | error | states are made of each other in a ring | break the ring | [states](../theme/states.md#states-of-your-own) |
| <a id="build.mode-value-unknown"></a>`build.mode-value-unknown` | error | a table names a value the mode does not declare | write one of the mode's values, or add the value to `modes` | [modes](../theme/modes.md) |
| <a id="build.breakpoint-zero"></a>`build.breakpoint-zero` | warning | a breakpoint is 0, which matches every width | write the width where the change begins | [breakpoints](../theme/breakpoints.md#the-widths) |
| <a id="build.breakpoint-unknown"></a>`build.breakpoint-unknown` | error | a part or token names a breakpoint the theme does not declare | declare it under `breakpoints` | [breakpoints](../theme/breakpoints.md) |
| <a id="build.container-unknown"></a>`build.container-unknown` | error | a part reads a container the theme does not declare | declare it under `containers`, or use `container: true` on a part | [containers](../theme/containers.md) |
| <a id="build.implied"></a>`build.implied` | note | the build supplied something you did not write (the standard breakpoints, the `theme` mode) | declare it to change it | [breakpoints](../theme/breakpoints.md) |
| <a id="build.state-core"></a>`build.state-core` | error | a state of your own has the name of a core state but is not written as an extension | write it with `as`, or choose another name | [states](../theme/states.md#rank-and-extend-core-states) |
| <a id="build.state-as"></a>`build.state-as` | error | `as` is on a core state, or names something that is neither a core state nor an alias | remove `as` from a core state; write a core state or an alias declared in `states` | [states](../theme/states.md#rank-and-extend-core-states) |
| <a id="build.mode-unknown"></a>`build.mode-unknown` | error | a condition or table names a mode the theme does not declare | declare it under `modes` | [modes](../theme/modes.md) |
| <a id="build.brand-count"></a>`build.brand-count` | warning | the main sheet holds more than four brands | give some brands `route: "island"` | [brands](../theme/brands.md#print-a-brand-in-its-own-file) |
| <a id="build.derivation-missing"></a>`build.derivation-missing` | error | a function's derivation is not available to the build | write the function again; the message names the token | [every build](../adapters/every-build.md) |
| <a id="build.derivation-source-missing"></a>`build.derivation-source-missing` | error | a colour the page can recompute uses a function that has no JavaScript text to carry to the page | write the colour without that function, or give the function a `source` | [functions](../reference/functions.md) |
| <a id="build.scope-empty"></a>`build.scope-empty` | warning | an island brand changes nothing, so no file is printed | write a value that differs, or remove the brand | [brands](../theme/brands.md#print-a-brand-in-its-own-file) |
| <a id="build.token-base-missing"></a>`build.token-base-missing` | error | a token with a table or generator has no `base` | write the `base` | [breakpoints](../theme/breakpoints.md#change-a-token-at-a-width) |
| <a id="build.token-cell-twice"></a>`build.token-cell-twice` | error | one cell of a mode table is written twice | write it once | [modes](../theme/modes.md#combine-two-modes) |
| <a id="build.token-combination"></a>`build.token-combination` | error | two modes have values and none for both together | write the combination under either entry | [modes](../theme/modes.md#combine-two-modes) |
| <a id="build.token-mode-adds"></a>`build.token-mode-adds` | error | a mode writes a child the token does not have | add the child to the token itself first | [layout](../theme/layout.md#add-a-density-mode) |
| <a id="build.token-pair"></a>`build.token-pair` | error | a `[light, dark]` pair has a number of values other than two | write exactly two | [colors](../theme/colors.md) |
| <a id="build.token-width-tie"></a>`build.token-width-tie` | error | two width entries of a token overlap with neither inside the other | make the ranges exclusive | [breakpoints](../theme/breakpoints.md#change-a-token-at-a-width) |
| <a id="build.package-json-kept"></a>`build.package-json-kept` | note | the out folder already holds a `package.json` the build did not write, without `"type": "module"` or without `"sideEffects"`; the build leaves it | add what the note names, or pick another `out` | [every build](../adapters/every-build.md) |
| <a id="build.not-yet"></a>`build.not-yet` | warning | a key is accepted but not built (`presets`) | remove it; the page of the key says what to use today | [anatomy](../theme/anatomy.md) |
| <a id="build.name-kind-revalued"></a>`build.name-kind-revalued` | error | keyframes or another kind that cannot change by mode or brand is written in a mode, a brand or `at` | have a step read a token, and change the token | [animation](../theme/animation.md#write-keyframes-and-an-animation) |
| <a id="build.unit-small"></a>`build.unit-small` | warning | a base under 4 in a rem slot prints a size below what a page can read | write the base in px or a larger number | [typography](../theme/typography.md) |
| <a id="build.structure-max-width"></a>`build.structure-max-width` | error | a fixed container's `maxWidth` is a token, or a name that is both a breakpoint and a size; or a fluid container's `maxWidth` word is no breakpoint, length or keyword | write a breakpoint name or a px width, or make the container fluid | [layout](../theme/layout.md#the-page-container) |
| <a id="build.hook-failed"></a>`build.hook-failed` | error | a build hook threw | fix the hook; the message names it | [build config](../theme/build-config.md) |
| <a id="build.gzip-size-failed"></a>`build.gzip-size-failed` | warning | the build could not measure the gzip size | run again, or remove the budget | [build config](../theme/build-config.md) |
| <a id="build.floor-failed"></a>`build.floor-failed` | warning | the build could not work out the browser floor | run again; report it if it repeats | [cli](../reference/cli.md#refract-build) |
| <a id="build.no-generator"></a>`build.no-generator` | error | a token writes a key (such as `ladder`) that no foundation has a generator for | remove the key, or write it under a foundation that has that generator (a ladder is a `colors` key, a scale a key of the foundation that lists it) | [anatomy](../theme/anatomy.md#foundations) |
| <a id="build.generator-invalid"></a>`build.generator-invalid` | error | a generator's input is wrong: a scale's `base` is text, not a number or a length; a generator key and `base` both give the value; a generator key (a `ladder`, a `scale`) is written in a mode entry that cannot read it; a ladder label is not in its curve and has no pin; or a token the generator made writes its own key | write the base as a number (`base: 200`) or a reference to one; write the generator key alone, or `base` with the key set to `true`; write the key on the token itself, not in the mode entry; pin the label in `at`, or use `curve: "linear"` | [anatomy](../theme/anatomy.md) |
| <a id="build.budget"></a>`build.budget` | warning | the output is over the size budget | raise the budget, or print less | [build config](../theme/build-config.md) |
| <a id="build.budget-unused"></a>`build.budget-unused` | note | `budget.classAtoms` is set, and no adapter prints `strategy: "atomic"`, so there is nothing to count | set the strategy, or remove the budget | [build config](../theme/build-config.md) |

## adapter: Adapters

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="adapter.not-yet"></a>`adapter.not-yet` | error | an adapter or option is not built yet (`values: "baked"`) | use the adapter or option that is built | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.not-installed"></a>`adapter.not-installed` | error | a configured adapter's package is not installed | install it (`npm install -D @refractkit/css`), or remove the instance | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.failed"></a>`adapter.failed` | error | an adapter could not be loaded or threw | fix the adapter; the message gives its error | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.capability"></a>`adapter.capability` | error | a theme needs something the adapter cannot print | use another adapter, or remove the feature | [contract](../adapters/custom/contract.md) |
| <a id="adapter.unknowable"></a>`adapter.unknowable` | warning | a fact about the adapter's output cannot be known at build time, so a check is skipped | nothing to do: the message says what was not checked | [how adapters work](../adapters/how-adapters-work.md) |
| <a id="adapter.skip-supported"></a>`adapter.skip-supported` | warning | `skip` names something the adapter prints | remove it from `skip`, or leave it if the gap is intended | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.skip-unknown"></a>`adapter.skip-unknown` | error | `skip` names no token kind, condition kind or feature | write a name the message lists | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.skipped"></a>`adapter.skipped` | note | an instance leaves out what its `skip` names | nothing: it is a note of what was left | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.composed"></a>`adapter.composed` | note | `strategy: "atomic"` is set, and a class-based adapter does not print it: its output holds each part's whole CSS | nothing: the pages look the same, and only the size differs | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.level"></a>`adapter.level` | note | The adapter is written for an older level of the contract, and the theme has sizes that grow with the window: the adapter prints their small ends | update the adapter; its author states `api: 2` once it prints them | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.unknown-capability"></a>`adapter.unknown-capability` | note | The adapter states a capability this version of the core does not know | update `@refractkit/core`; an adapter's author removes it or fixes its spelling | [configure adapters](../adapters/configure-adapters.md) |
| <a id="adapter.peer-clash"></a>`adapter.peer-clash` | error | The adapters need one package, and no version of it suits them all | update one of the adapters, or build them for separate projects | [configure adapters](../adapters/configure-adapters.md) |

## config: The config file and the theme list

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="config.tokens-used-without-scan"></a>`config.tokens-used-without-scan` | note | an instance prints only the tokens something reads and the build had no scan of the content files | give the instance `content`, or use `tokens: "all"` | [configure adapters](../adapters/configure-adapters.md) |
| <a id="config.tokens-keep-unmatched"></a>`config.tokens-keep-unmatched` | warning | a `keep` entry of an instance matches no token | write a token path that exists | [configure adapters](../adapters/configure-adapters.md) |
| <a id="config.no-config"></a>`config.no-config` | note | no config file was found; the defaults are used | nothing, or run `refract init` | [config](../reference/config.md) |
| <a id="config.two-files"></a>`config.two-files` | error | two config files, or two theme files, sit in one folder | keep one of them | [config](../reference/config.md) |
| <a id="config.load-failed"></a>`config.load-failed` | error | a config or theme file could not be loaded | fix the error in the file (a TypeScript file needs Node 22.18 or later) | [config](../reference/config.md) |
| <a id="config.adapter-option"></a>`config.adapter-option` | error | an adapter instance has an option the theme owns (`strategy`) | write it at the theme level | [config](../reference/config.md) |
| <a id="config.adapter-unchecked"></a>`config.adapter-unchecked` | note | an adapter's options are not checked because it has no options schema | nothing: it is a note | [contract](../adapters/custom/contract.md) |
| <a id="config.adapters-empty"></a>`config.adapters-empty` | note | `adapters` is an empty list, so only the raw files are written | add an adapter, or leave it | [configure adapters](../adapters/configure-adapters.md) |
| <a id="config.selector"></a>`config.selector` | error | a `selector` is set for something that is not a brand-mode brand | name a brand that is a value of the brand mode | [build config](../theme/build-config.md) |
| <a id="config.shadow-prefix"></a>`config.shadow-prefix` | warning | an instance's `prefix` doesn't fit what the build prints: an isolated sheet under the page's prefix, where the page's sheet reaches the host; an `inherit` sheet under another prefix, where the page's values don't arrive; or no sheet with the prefix the helpers write | give an isolated sheet beside the page's its own `prefix`; leave it out with `inherit`; write a build's only prefix at the top of the config | [options](../adapters/css/options.md) |
| <a id="config.link-package"></a>`config.link-package` | error | `link` and `package` are both set | keep one | [build config](../theme/build-config.md) |
| <a id="config.atomic-files"></a>`config.atomic-files` | error | an atomic instance is given a per-component `files` option | remove `files` | [configure adapters](../adapters/configure-adapters.md) |
| <a id="config.unknown-theme"></a>`config.unknown-theme` | error | an instance names a theme the config does not list | write a name from `themes` | [build config](../theme/build-config.md) |
| <a id="config.message-code"></a>`config.message-code` | error | the part before the dot in `messages` is neither a core area nor the area of an installed adapter or importer that declares codes | write a code of an area: shape, ref, name, condition, cascade, value, merge, build, adapter, config, project, check, lint, cli, import, or of an installed package's | [build config](../theme/build-config.md#checks-in-ci) |
| <a id="config.message-level"></a>`config.message-level` | error | `messages` lowers a code that is registered (or a package declares) as an error | remove the entry, or write error | [build config](../theme/build-config.md#checks-in-ci) |
| <a id="config.message-package"></a>`config.message-package` | note | `messages` names a code in a package's area (css, dtcg, import, migrate) that no installed package declares: the package is not installed, or does not declare its codes yet; or the run loads no adapter (`loadProject`) and could not check an adapter's code | install the package that declares it, or remove the line; until then the message prints at its own level. For a code that was not checked, run `refract check` | [build config](../theme/build-config.md#checks-in-ci) |
| <a id="config.message-unknown"></a>`config.message-unknown` | warning | `messages` names a code of a known area that this version, or the package that declares the area's codes, does not have | write the code the message suggests | [build config](../theme/build-config.md#checks-in-ci) |
| <a id="config.prefix-fallback"></a>`config.prefix-fallback` | note | no prefix is set, so the build takes the package name | set `prefix` in the config | [build config](../theme/build-config.md) |
| <a id="config.prefix-needed"></a>`config.prefix-needed` | error | the package name is not a usable prefix | write `prefix` in the config | [build config](../theme/build-config.md) |
| <a id="config.theme-name-needed"></a>`config.theme-name-needed` | error | a theme given as an object has no name | write the long form with `name` | [build config](../theme/build-config.md) |
| <a id="config.scoped-output"></a>`config.scoped-output` | error | an option is set on a scoped theme that cannot take it | move it to the theme that prints | [build config](../theme/build-config.md) |
| <a id="config.shared-output"></a>`config.shared-output` | error | two themes write the same output folder | give each its own `out` | [build config](../theme/build-config.md) |
| <a id="config.shared-alias"></a>`config.shared-alias` | error | two themes share an import name | give each its own `alias` | [build config](../theme/build-config.md) |
| <a id="config.alias-with-link"></a>`config.alias-with-link` | warning | `alias` is set with `link` | remove `alias`: the import name is the linked package's | [build config](../theme/build-config.md) |
| <a id="config.unknown-only"></a>`config.unknown-only` | error | `--only` names no instance or theme | write a name the message lists | [cli](../reference/cli.md) |
| <a id="config.legacy-option"></a>`config.legacy-option` | error | a config key from 0.1 is used | write the 0.2 key the message gives | [migrate](../reference/migrate.md) |
| <a id="config.out-project-root"></a>`config.out-project-root` | error | `out` is the project folder itself (`"."`) | write a folder inside the project, such as `"refract"` | [config](../reference/config.md) |
| <a id="config.include-shape"></a>`config.include-shape` | error | an included partial has a key that is not a name | rename the key | [build config](../theme/build-config.md) |
| <a id="config.include-duplicate"></a>`config.include-duplicate` | error | two partials write one key | keep it in one file | [build config](../theme/build-config.md) |
| <a id="config.include-no-match"></a>`config.include-no-match` | note | an `include` entry matches no file | check the glob | [build config](../theme/build-config.md) |

## project: The committed output

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="project.stale"></a>`project.stale` | error | the committed output differs from what a build writes | run `refract build` and commit the folder | [build config](../theme/build-config.md#checks-in-ci) |
| <a id="project.folder-missing"></a>`project.folder-missing` | error or warning | the output folder is not there | run `refract build` and commit it | [monorepo deploy docker](../guides/monorepo-deploy-docker.md) |
| <a id="project.folder-ignored"></a>`project.folder-ignored` | error | git ignores the output folder, so a clone has no output to check | stop ignoring it | [monorepo deploy docker](../guides/monorepo-deploy-docker.md) |
| <a id="project.dockerignore"></a>`project.dockerignore` | warning | a `.dockerignore` pattern hides the output from an image | remove the pattern | [monorepo deploy docker](../guides/monorepo-deploy-docker.md) |
| <a id="project.line-endings"></a>`project.line-endings` | error | output files have CRLF where the build writes LF | set `.gitattributes` to keep LF | [monorepo deploy docker](../guides/monorepo-deploy-docker.md) |
| <a id="project.peer-copies"></a>`project.peer-copies` | warning | two copies of a package that must be one are installed | dedupe the install | [monorepo deploy docker](../guides/monorepo-deploy-docker.md) |
| <a id="project.scss-unlayered"></a>`project.scss-unlayered` | warning | an SCSS include prints a part outside the layers | remove `$unlayered`, or accept that it beats the layers | [your css](../adapters/css/your-css.md) |

## check: The check command

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="check.unknown-variable"></a>`check.unknown-variable` | warning | your CSS reads a variable the build did not print | write a variable the build prints (`refract check --list=variables`) | [cli](../reference/cli.md) |
| <a id="check.unknown-variable-skipped"></a>`check.unknown-variable-skipped` | note | the scan for unknown variables stopped before the end | nothing: it is a note | [cli](../reference/cli.md) |
| <a id="check.shared-classes"></a>`check.shared-classes` | warning | under `strategy: "atomic"`, a class string in a file of your app holds a part's own class and not the shared classes the part has now, so the element loses those styles | take the class string from the component's helper, or copy it whole from the manifest again | [strategies](../adapters/strategies.md) |
| <a id="check.state-list-both"></a>`check.state-list-both` | warning | a list of states in a condition means both together | for either, write `{ any: [...] }`; for both, silence the code | [states](../theme/states.md) |
| <a id="check.unknown-name"></a>`check.unknown-name` | warning | markup in a file of your app writes a component class, a `data-<prefix>-…` attribute or a value that no theme has | write the name the message gives; a name of your own: select it in a stylesheet of yours | [cli](../reference/cli.md) |

## cli: The command line

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="cli.content-partial-name"></a>`cli.content-partial-name` | warning or note | a file holds text that ends like a variable name but is cut short | write the full variable name | [cli](../reference/cli.md) |
| <a id="cli.content-unknown-var"></a>`cli.content-unknown-var` | warning | a content file reads a variable the build did not print | write a variable the build prints | [cli](../reference/cli.md) |
| <a id="cli.content-no-files"></a>`cli.content-no-files` | warning | `content` globs match no files | check the globs | [configure adapters](../adapters/configure-adapters.md) |
| <a id="cli.content-no-match"></a>`cli.content-no-match` | warning | one content glob matches no file | check the glob | [configure adapters](../adapters/configure-adapters.md) |
| <a id="cli.usage"></a>`cli.usage` | error | a command line is wrong | run `refract --help` | [cli](../reference/cli.md) |
| <a id="cli.write-failed"></a>`cli.write-failed` | error | an output file could not be written | check the folder and its permissions | [cli](../reference/cli.md) |
| <a id="cli.package-version"></a>`cli.package-version` | warning | the CLI and a package it loads are different versions | install matching versions | [monorepo deploy docker](../guides/monorepo-deploy-docker.md) |
| <a id="cli.internal"></a>`cli.internal` | error | the CLI hit a fault of its own | report it with the message | [cli](../reference/cli.md) |
| <a id="cli.fix-diverged"></a>`cli.fix-diverged` | error | `--fix` did not reach a stable result, so nothing was written | fix the messages by hand | [cli](../reference/cli.md) |
| <a id="cli.not-yet"></a>`cli.not-yet` | error | a command or flag is not built yet | use what is built | [cli](../reference/cli.md) |
| <a id="cli.init-no-package"></a>`cli.init-no-package` | error | `init` found a `package.json` that is not an object | fix the file | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-exists"></a>`cli.init-exists` | error | another theme file exists next to the one `init` writes | remove it, or run without `--force` | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-adapter"></a>`cli.init-adapter` | error | `init --adapter` names an adapter with no package yet | run without `--adapter` | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-install-failed"></a>`cli.init-install-failed` | error | the install `init` ran failed | run the install by hand, then `init` again | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-workspace-root"></a>`cli.init-workspace-root` | error | `init` was pointed at a workspace root | name a package of the workspace | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-write-failed"></a>`cli.init-write-failed` | error | `init` could not write a file | check the folder | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-starter-missing"></a>`cli.init-starter-missing` | error | `init --starter` cannot find the starter package | install it, then run again | [cli](../reference/cli.md#refract-init) |
| <a id="cli.fonts-import-kept"></a>`cli.fonts-import-kept` | note | a font import the theme already has was kept | nothing to do | [typography](../theme/typography.md#fonts-you-host) |
| <a id="cli.init-different-drives"></a>`cli.init-different-drives` | error | `refract init` cannot write a relative path between two drives | put the theme and the app on one drive | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-no-theme-package"></a>`cli.init-no-theme-package` | error | `refract init --app` names no theme package | name the package that holds the theme | [cli](../reference/cli.md#refract-init) |
| <a id="cli.init-not-in-workspace"></a>`cli.init-not-in-workspace` | error | `refract init` was pointed at a folder that is not a package of the workspace | name a package of the workspace | [cli](../reference/cli.md#refract-init) |

## css: The CSS adapter

Printed by `@refractkit/css`. The package declares them, so `messages` in the config can set them while it is installed and listed in `adapters`.

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="css.brand-selector"></a>`css.brand-selector` | note | a brand also prints as its own rule (it has a `selector`), repeating its block in theme.css | nothing to do; remove the `selector` to apply the brand by its attribute only | [start](../adapters/css/start.md) |
| <a id="css.fonts-base-doubled"></a>`css.fonts-base-doubled` | warning | a font `src` repeats a folder that `fontsBase` already names | drop the folder from `fontsBase` or from the `src` | [loading less](../adapters/css/loading-less.md#load-the-fonts) |
| <a id="css.no-derivations"></a>`css.no-derivations` | note | `derivations.js` is not written for a sheet in a shadow root: `retheme()` changes the page's root | write `derivations: false` to silence it | [options](../adapters/css/options.md) |
| <a id="css.no-form"></a>`css.no-form` | warning | a token uses a function or expression the CSS printer has no form for, so it is left out of the file | give it a value the adapter can write, or remove the token | [options](../adapters/css/options.md) |
| <a id="css.not-yet"></a>`css.not-yet` | warning | a token kind or a rule the CSS adapter does not print yet is left out | write what the adapter prints, or remove the item to silence it | [start](../adapters/css/start.md) |
| <a id="css.shadow-outside"></a>`css.shadow-outside` | warning | a sheet with `shadow: "inherit"` can't see an attribute outside the shadow root: a utility class with a mode (`dark:…`) doesn't follow the page's, and an island around it reaches in with its variables only | set the attribute inside the shadow root, or use a value that changes with the mode | [options](../adapters/css/options.md) |

## scss: The SCSS adapter

Printed by `@refractkit/scss`. The package declares them, so `messages` in the config can set them while it is installed and listed in `adapters`.

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="scss.brand-selector"></a>`scss.brand-selector` | note | a brand also prints as its own rule (it has a `selector`), repeating its block in `scss/_root.scss` | nothing to do; remove the `selector` to apply the brand by its attribute only | [reference](../adapters/scss/reference.md) |
| <a id="scss.fonts-base-doubled"></a>`scss.fonts-base-doubled` | warning | a font `src` repeats a folder that `fontsBase` already names (`scss/_fonts.scss`) | drop the folder from `fontsBase` or from the `src` | [reference](../adapters/scss/reference.md) |
| <a id="scss.no-derivations"></a>`scss.no-derivations` | note | `derivations.js` is not written for a sheet in a shadow root: `retheme()` changes the page's root | write `derivations: false` to silence it | [reference](../adapters/scss/reference.md) |
| <a id="scss.no-form"></a>`scss.no-form` | warning | a token or a rule has nothing the SCSS adapter can write, so it is left out of its file | give it a value the adapter can write, or remove the token or rule | [reference](../adapters/scss/reference.md) |
| <a id="scss.unknown-value"></a>`scss.unknown-value` | note | the build can't know a token's value (`currentColor`, a host's variable), so `$tokens-static` and `$scopes-static` leave it out; `$tokens` and the variables keep it | nothing to do, unless a stylesheet needs the value while compiling: then give the token a value of its own | [reference](../adapters/scss/reference.md) |

## styled-components: The styled-components adapter

Printed by `@refractkit/styled-components`. The package declares them, so `messages` in the config can set them while it is installed and listed in `adapters`.

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="styled-components.brand-selector"></a>`styled-components.brand-selector` | note | a brand also prints as its own rule (it has a `selector`), repeating its block in `GlobalStyle` | nothing to do; remove the `selector` to apply the brand by its attribute only | [reference](../adapters/styled-components/reference.md) |
| <a id="styled-components.breakpoint-prop"></a>`styled-components.breakpoint-prop` | note | a breakpoint is named like a structure's setting or like a prop every structure has, so the structure has no prop for that breakpoint | write it inside the setting, `span={{ span: 4 }}`, or rename the breakpoint | [reference](../adapters/styled-components/reference.md) |
| <a id="styled-components.fonts-base-doubled"></a>`styled-components.fonts-base-doubled` | warning | a font `src` repeats a folder that `fontsBase` already names (`styled/fonts.css`) | drop the folder from `fontsBase` or from the `src` | [reference](../adapters/styled-components/reference.md) |
| <a id="styled-components.library-element"></a>`styled-components.library-element` | warning | a part's `element` names a library component by something a printed module can't import (an app path or alias, a name no module can export), so the component renders a `div` | name the package that has the component, or pass the component with `as` | [reference](../adapters/styled-components/reference.md) |
| <a id="styled-components.no-form"></a>`styled-components.no-form` | warning | a token, a rule or a declaration has nothing the styled-components adapter can write (also `//` outside quotes, which styled-components reads as a comment), so it is left out | give it a value the adapter can write, or remove it | [reference](../adapters/styled-components/reference.md) |
| <a id="styled-components.unknown-value"></a>`styled-components.unknown-value` | note | the build can't know a token's value (`currentColor`, a host's variable), so `theme` leaves it out; `vars` and the variables keep it | nothing to do, unless code needs the value as text: then give the token a value of its own | [reference](../adapters/styled-components/reference.md) |

## dtcg: The DTCG export

Printed by `@refractkit/dtcg`. The package declares them, so `messages` in the config can set them while it is installed and listed in `adapters`.

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="dtcg.combination"></a>`dtcg.combination` | note | a token has a value for a combination of modes that a resolver reader does not see | export with `profile: true` so a profile reader restores it, or read it from the raw theme | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.field-dropped"></a>`dtcg.field-dropped` | note | a plain DTCG file leaves out a field its type cannot carry (a gradient's type, angle, shape or position, a transition's property, the large end of a size that grows with the width) | export with `profile: true` so the profile carries it, or leave it if what the file holds is enough | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.figma-alias"></a>`dtcg.figma-alias` | note | an alias is written as its value in the Figma files, because the token it reads is not in the same file with the same type | nothing to do; in Figma it does not follow the token it read | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.figma-font"></a>`dtcg.figma-font` | note | a font list is cut to one name in the Figma files, which take one | nothing to do; put the font you design with first | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.figma-islands"></a>`dtcg.figma-islands` | note | an island is not in the Figma files | build it as a theme of its own, or make it a brand (`route: "mode"`) | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.figma-left-out"></a>`dtcg.figma-left-out` | note | the tokens Figma has no variable for (a shadow, an easing, a text style, a length in em or %) are left out of every Figma file | nothing to do; for a unit with no px, write the token in px or rem | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.figma-two-modes"></a>`dtcg.figma-two-modes` | note | a token two modes change shows one of them in Figma, whose variable has the modes of one collection | nothing to do; to show the other mode, change a token under one of them only | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.figma-width"></a>`dtcg.figma-width` | note | a token has values per width, and the Figma files hold the narrowest only | nothing to do | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.left-out"></a>`dtcg.left-out` | note | a token has no DTCG form and is left out of the token files | nothing to do; the message names the reason and the fix per token | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.left-out-count"></a>`dtcg.left-out-count` | note | the total of the tokens left out of the files (each is listed as `dtcg.left-out`) | nothing to do | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.near-composite"></a>`dtcg.near-composite` | note | a token sets part of a composite (a shadow, a border) and lacks a member, so it is not exported as one | set the missing members to export it as a DTCG composite | [export](../adapters/dtcg/export.md#read-the-adapters-messages) |
| <a id="dtcg.partial-alias"></a>`dtcg.partial-alias` | note | a partial export keeps an alias to a token the files do not hold | read the files on top of the parent's export, or export without `partial` | [export](../adapters/dtcg/export.md#export-a-child-theme) |
| <a id="dtcg.partial-no-parent"></a>`dtcg.partial-no-parent` | note | `partial: true` on a theme that extends nothing, so every token is written | remove `partial`, or use it on a child theme | [export](../adapters/dtcg/export.md#export-a-child-theme) |
| <a id="dtcg.partial-registry"></a>`dtcg.partial-registry` | note | a child's layer moves values the token files do not show, so every token is written | read the root's registry for what changed | [export](../adapters/dtcg/export.md#export-a-child-theme) |
| <a id="dtcg.partial-removed"></a>`dtcg.partial-removed` | note | a child removes a token, which a token file cannot say | an overlay reader takes removals from the root's own entry | [export](../adapters/dtcg/export.md#export-a-child-theme) |

## import: The DTCG import

Printed by `@refractkit/dtcg-import` and by the command `refract import`. The package declares them, so `messages` in the config can set them while it is installed.

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="import.alias-cycle"></a>`import.alias-cycle` | warning | tokens alias each other in a cycle and are kept under `unplaced` | give one of them a value of its own | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.alias-inlined"></a>`import.alias-inlined` | note | a design tool replaced an alias with the value it resolves to | nothing to do; to detach a token from its alias, write the value in the raw theme | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.alias-unplaced"></a>`import.alias-unplaced` | warning | a token aliases a token that is not placed | place the target (see `import.unplaced`) | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.bad-file"></a>`import.bad-file` | error | a file is not a JSON object | pass a DTCG document: an object of groups and tokens | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.bad-json"></a>`import.bad-json` | error | a token file is not valid JSON | fix the JSON syntax at the place the message names | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.bad-path"></a>`import.bad-path` | error | a file or the profile names a path through `__proto__`, `constructor` or `prototype` | remove the key; the file was not written by Refract's exporter, or was edited | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.bad-result"></a>`import.bad-result` | error | an importer returned something other than `{ raw, messages }` | update the importer, or report it to its authors | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.brand-modes"></a>`import.brand-modes` | note | a brand sets a token that also has a mode value, and a plain export has no brand value for that mode | write the brand's value for the mode in the raw theme | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.brands"></a>`import.brands` | note | the brands a plain export's `brand` modifier holds were read as `brands` of the raw theme | nothing to do; a brand the files give no value for is left out (the model refuses an empty brand), add its values in the raw theme | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.colour-converted"></a>`import.colour-converted` | note | colours of a space the raw theme has no syntax for were converted to `oklch()`, without clipping | nothing to do; the note lists each token and its space | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.colour-lifted"></a>`import.colour-lifted` | note | a colour inside a shadow or gradient is written as a colour token | name the colour as its own token in the source to choose where it goes | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.composite-modes"></a>`import.composite-modes` | warning | a composite has a different value in a mode, which a mixin cannot hold | write the mixin's fields as tokens that have modes | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.context-only"></a>`import.context-only` | note | a token exists only in a context that is not the default, so it is the base | add it to the default context or a set | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.context-unmatched"></a>`import.context-unmatched` | warning | a modifier context is not one the profile wrote a value for, so its files are not compared | keep the names the export wrote, or add the values to the raw theme | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.deleted"></a>`import.deleted` | note | a token or a mode's value the profile lists is gone from the files: a generated one is rebuilt, a plain one leaves the theme | to remove a rebuilt token, remove it from the raw theme; to keep one that left, put it back in the token file | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.edit-unapplied"></a>`import.edit-unapplied` | warning | a value in the files differs from the profile (a design-tool edit) and the raw theme does not take it | change the raw theme where the message says | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.edited"></a>`import.edited` | note | a value in the files differs from the profile (a design-tool edit) and the raw theme takes it | nothing to do | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.edits"></a>`import.edits` | note | the count of edits found, applied and not applied | change the raw theme for each edit not applied | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.extends-imported"></a>`import.extends-imported` | warning | a theme extended an object, not a named theme or package: there is no `extends` to write, or a child written over the theme or its island does not build the values of its token file | add `extends` naming the parent's file or package, or write the listed values in the child's file | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.failed"></a>`import.failed` | error | an importer threw on a file, or the raw theme it returned fails the check | check the file, or run another importer with `--with` | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.field-unknown"></a>`import.field-unknown` | warning | a composite has a field DTCG does not give its type; it is kept with the token under `$extensions`, not read | write the field as a token of its own, or add it to the raw theme | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.font-var"></a>`import.font-var` | warning | a font list holds `var()`: the entry is read as its fallback, or left out | name the family itself in the token file | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.group-mapping"></a>`import.group-mapping` | warning | `groupMapping` names a slot the slots table does not have; the entry is ignored | use a slot the message lists | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.group-unplaced"></a>`import.group-unplaced` | warning | a group has a property the raw theme has no place for (it is kept under `$extensions`), or an `$extends` that cannot be followed (a circle, or no such group) | write the property on a group or token of the raw theme; name a group that is there in `$extends` | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.legacy-format"></a>`import.legacy-format` | warning | tokens written `{ value, type }` (an older format) are not read | write `$value` and `$type`, then import again | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.legacy-values"></a>`import.legacy-values` | note | values written as older DTCG drafts do (hex strings, `"16px"`) were read as 2025.10 values | write colours and dimensions as 2025.10 objects when you can | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.line-height-px"></a>`import.line-height-px` | note | a line height above 4 is read as px | write a dimension, or a ratio below 4 | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.missing-file"></a>`import.missing-file` | error | the resolver names a token file that is not there | put the file there, or correct the `$ref` that names it | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.no-base"></a>`import.no-base` | error | the resolver has no `sets.base` | pass the resolver Refract's export wrote | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.no-resolver"></a>`import.no-resolver` | error | the input has no resolver document | pass `theme.resolver.json` with its files, or one token file alone | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.no-source"></a>`import.no-source` | warning | a token sits under an entry the profile carries (a generator's group), which is rebuilt from that entry | add the value to the raw theme by hand, in the group's entry | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.no-tokens"></a>`import.no-tokens` | error | no token with a `$value` was found in the files | pass the DTCG token files (and the resolver that names them) | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.opacity-percent"></a>`import.opacity-percent` | note | opacities above 1 are read as percentages | write opacities as 0 to 1 | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.order-ignored"></a>`import.order-ignored` | note | the profile's `order` is neither a map nor a list, so keys keep the files' order | nothing to do unless the order matters | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.outside-project"></a>`import.outside-project` | note | `refract import --out` writes outside the project folder | nothing to do, or write inside the project | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.parent-taken"></a>`import.parent-taken` | note | a brand or island extended an imported object, which the files do not hold: the theme, or the island around it, is taken as its parent | nothing to do if it was; if it was another theme, add its mode values and component rules to the child, or point `extends` at its file | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.pin-replaced"></a>`import.pin-replaced` | warning | an edit was kept in the raw theme and replaced what was written there | the message gives the sentence that undoes it | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.pinned"></a>`import.pinned` | note | an edit was kept in the raw theme | the message gives the sentence that undoes it | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.prefix-dropped"></a>`import.prefix-dropped` | note | a prefix before the path hint was dropped | add a `groupMapping` entry to place the group under another name | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.prefix-kept"></a>`import.prefix-kept` | note | a prefix stays in the name because dropping it would clash with another token | add a `groupMapping` entry to choose the names | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.profile-version"></a>`import.profile-version` | error | the file carries a profile version this importer does not read | run `refract migrate <file>` on a version 1 file | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.ref-refused"></a>`import.ref-refused` | error | a token file's `$ref` is refused (it reaches outside the file's folder) | keep the referenced files beside the token file | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.renamed"></a>`import.renamed` | note | names were written as the name rule needs them | rename in the source, or add a `groupMapping` entry | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.resolver-beside"></a>`import.resolver-beside` | note | the file is a token file that a resolver beside it (`theme.resolver.json`) names, so only its own values are read | import the resolver: `refract import <folder>/theme.resolver.json` | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.resolver-skipped"></a>`import.resolver-skipped` | warning | a part of the resolver is not read | the message names it; write it as a set or a modifier | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.root-steps"></a>`import.root-steps` | note | a seed and its steps are written as the group's own value and literals; a plain file does not carry a scale or ladder that made them | with a Refract export, export with `profile: true` to restore it, or write it in the raw theme | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.scheme-guessed"></a>`import.scheme-guessed` | note | the theme mode needs a colour scheme for each value and the importer guessed it from the name | write `modes.theme.scheme.<value>` in the raw theme | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.stroke-dashed"></a>`import.stroke-dashed` | note | a stroke style written as an object is `dashed` in the raw theme; the object is kept with the token | write the pattern as CSS where it is used, if `dashed` is not close enough | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.summary"></a>`import.summary` | note | the counts: placed, unplaced, renamed | nothing to do unless a count is not what you expected | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.token-children"></a>`import.token-children` | note | a token has tokens under it, which DTCG 2025.10 does not allow: they are read beside it, and it is its group's own value | nothing to do; for other tools to read them, write the parent's value as a `$root` token of a group | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.tokens-studio"></a>`import.tokens-studio` | warning | tokens use Tokens Studio's own `$type`s, kept under `unplaced` | convert the file with `@tokens-studio/sd-transforms`, or write DTCG types | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.tokens-studio-sets"></a>`import.tokens-studio-sets` | warning | a Tokens Studio single-file export holds its sets as top-level keys, so aliases that name no set cannot resolve | export one file per set and name them in a resolver | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.too-big"></a>`import.too-big` | error | a token file is larger than 50 MB | split the tokens into smaller files | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.type-conflict"></a>`import.type-conflict` | warning | a token has one `$type` in one file and another in another: the later one counts, and a mode's value of the other type is left out | give the token one `$type` in every file, or give the two names of their own | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.unbuildable"></a>`import.unbuildable` | warning | the value of a token in the files does not build | write a value the build takes in the token file or the raw theme | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.unit-changed"></a>`import.unit-changed` | note | a length is written in rem for px, or px for rem | nothing to do for a generated value; for a plain one, check the value the raw theme took | [import](../adapters/dtcg/import.md#run-refract-import) |
| <a id="import.unplaced"></a>`import.unplaced` | warning | tokens are not placed in a slot and are kept under `unplaced` | add a `groupMapping` entry (the importer's option, not a flag of `refract import`) placing the prefix in a slot | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.value-adjusted"></a>`import.value-adjusted` | note | a value was changed to one the raw theme takes: a gradient stop position outside 0 to 1 is clamped | check the value, or write the one you want in the token file or the raw theme | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |
| <a id="import.value-unread"></a>`import.value-unread` | warning | a token's value, or a mode's value, could not be read | write the value as a DTCG 2025.10 value, or place it by hand | [import](../adapters/dtcg/import.md#import-a-file-from-a-design-tool) |

## migrate: refract migrate

Printed by `@refractkit/migrate`. `messages` in the config can set these codes once the package declares them; it does not yet, so a line for one is `config.message-package`.

| Code | Level | When it appears | The fix | Learn it |
| --- | --- | --- | --- | --- |
| <a id="migrate.axes-ambiguous-variant"></a>`migrate.axes-ambiguous-variant` | error | a variant name could mean two recipes | name the recipe too | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-axis-twice"></a>`migrate.axes-axis-twice` | error | an axis is written twice | write it once | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-default-in-axis"></a>`migrate.axes-default-in-axis` | error | the default is also written as an axis value | remove it from the axis values | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-default-not-in-axis"></a>`migrate.axes-default-not-in-axis` | error | the default is not one of the axis values | write a default that is one of the values | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-duplicate"></a>`migrate.axes-duplicate` | error | a recipe or a value appears twice in the map | write it once | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-modifier-role"></a>`migrate.axes-modifier-role` | error | a modifier is given a role it cannot have | write the role the message lists | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-needs-default"></a>`migrate.axes-needs-default` | error | an axis has no default value | write a default | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-reserved"></a>`migrate.axes-reserved` | error | an axis name is a word 0.2 keeps | name the axis for what it is | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-root-and-axis"></a>`migrate.axes-root-and-axis` | error | a recipe is both the component root and in an axis | put it in one place | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-shape"></a>`migrate.axes-shape` | error | the axis map has the wrong shape in some place | write the shape the message gives | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-two-parts"></a>`migrate.axes-two-parts` | error | one recipe is mapped to two parts | map it to one part | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-axis"></a>`migrate.axes-unknown-axis` | error | a condition names an axis the map does not have | write an axis of the map | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-child"></a>`migrate.axes-unknown-child` | error | a map entry names a child the recipe does not have | write a child of the recipe | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-component"></a>`migrate.axes-unknown-component` | error | the map names a component the 0.1 theme does not have | write a component of the theme | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-key"></a>`migrate.axes-unknown-key` | error | the map has a key it does not take | write a key the message lists | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-mode"></a>`migrate.axes-unknown-mode` | error | a map entry names a mode the 0.1 theme does not have | write a mode of the theme | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-recipe"></a>`migrate.axes-unknown-recipe` | error | a recipe named in the map is not in the 0.1 theme | write a recipe of the component | [migrate](../reference/migrate.md) |
| <a id="migrate.axes-unknown-variant"></a>`migrate.axes-unknown-variant` | error | an axis value names a variant the 0.1 theme does not have | write a variant of the recipe | [migrate](../reference/migrate.md) |
| <a id="migrate.check-failed"></a>`migrate.check-failed` | error | the converted theme fails the 0.2 build | report it with the file | [migrate](../reference/migrate.md#the-report) |
| <a id="migrate.outside-project"></a>`migrate.outside-project` | note | the output path is outside the project folder | nothing to do, or write inside the project | [migrate](../reference/migrate.md) |
| <a id="migrate.scan-empty"></a>`migrate.scan-empty` | warning | the call-site scan found no files | check the glob; it is read from the current folder | [migrate](../reference/migrate.md#the-report) |

## Next steps

- [Config](config.md): Change the level of a code in `messages`.
- [Command line](cli.md): Read the messages as lines or as JSON.
- [Anatomy](../theme/anatomy.md): The shape every theme has.
