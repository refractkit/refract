# @refractkit/dtcg

The **DTCG adapter** for refract, 0.2, token part (experimental until M2.1). It prints a theme as a
[DTCG 2025.10](https://www.designtokens.org/) resolver document plus token files, written against
`@theme-registry/refract/adapter` only (the npm scope changes with the rename step).

```ts
// refract.config.ts
export default { adapters: [{ use: "dtcg" }] };
```

**Plain by default.** With no option the files are plain DTCG 2025.10: no `com.refractkit.profile` key on any token, group or the resolver (what the theme wrote in `$extensions` stays, and a Figma id under `com.refractkit.figma`),
a `$type` on a group when every token below it shares one (the tokens then leave theirs out), and no `alpha` on a colour that is opaque (DTCG's default). It is near 0.1's standard export in size. `{ use: "dtcg", profile: true }` adds the
profile, so an import gives back the same raw theme. There is no CLI flag: `refract export dtcg` builds the project's dtcg instance, so `profile: true` is set in the config. The profile sections below describe what `profile: true` adds.

`refract build` writes `<out>/dtcg/` (the package's `./dtcg/*`; a second instance writes under its own name); `refract export dtcg` is the same as `refract build --only dtcg`, and `refract import <out>/dtcg/resolver.json` (with `@refractkit/dtcg-import`) reads it back to a raw theme:

- `resolver.json`: `{ version: "2025.10", sets: { base }, modifiers, resolutionOrder }`. Each registry mode is a modifier, in registry
  order: its values are the contexts, its `default` is the modifier's `default` (an on/off mode has the contexts `"false"` and `"true"`),
  and, with `profile: true`, `$extensions["com.refractkit.profile"]` names the mode, its `contexts` (the values the export wrote, so a context a tool adds or renames is noticed) and its OS binding (`theme` is `prefers-color-scheme`), and says `generated: true` on the `brand` modifier the build makes for brand-mode brands (their values are in the root's `owners.brands`). The root's profile
  key holds `{ version: 2, prefix, extends?, extendsImported?, own?, partial?, children?, registry?, leftOut?, owners?, settings?, order? }` (see "The profile" and "Brands, islands and child themes").
- `tokens.json`: the base set, every token at its default values.
- `<mode>.<value>.json` (`theme.dark.json`, `tone.danger.json`, `brand.ocean.json`): one file per mode value that changes a token, holding only those
  tokens, each with its value in that single mode. A mode value that changes nothing has an empty context in the resolver.

## Tokens

- Every token has a real `$value` and a `$type` (its own, or its group's: a group whose tokens share one holds it): colours are DTCG 2025.10 colour objects (`{ colorSpace: "srgb", components, alpha?, hex }`, the `alpha` only when it is not 1),
  lengths `dimension`, times `duration`, and so on. The value shapes are the JSON adapter's (`dtcgValue`), so the two outputs agree.
- An alias stays an alias: `{colors.brand.600}`, in every file it appears in.
- A token that is also the parent of other tokens (`colors.accent` and `colors.accent.hover`) is written at its group's `$root`, and
  an alias to it reads `{colors.accent.$root}`.
- `$description` is DTCG's own key. With `profile: true`, names and source ids travel under `$extensions["com.refractkit.profile"]` (`{ source?, name?, ids? }`; `source` only when it is not the token's path); a Figma id is also
  written under `com.refractkit.figma`, profile or not.
- A token the build can't compute (over `{ external }` or `{ var }` in any cell), every token that reads it, and a token with any cell DTCG 2025.10
  has no type for or that is invalid for its type (a `%` or `em` dimension, a keyword colour, a shadow with a keyword colour, a weight outside
  DTCG's list) is left out of the token files whole. Each gets one `dtcg.left-out` note
  (path and reason: `external`, `var`, `reads <path>`, `no $type`, `invalid <type>`), and one `dtcg.left-out-count` note gives the total.
- The value shapes (`dtcgValue`, `dtcgShape`) live in this package, and the JSON adapter follows them.

## Which kinds have a DTCG type

| Refract kind | DTCG `$type` | Notes |
|---|---|---|
| `color` | `color` | colour object, hex from core's mapped value |
| `length`, a length-slot `number` with a unit | `dimension` | `px` and `rem` only; `%`, `em`, `ch`… are left out (`invalid dimension`) |
| `number`, `opacity`, `lineHeight` | `number` | |
| `fontFamily`, `fontWeight` | `fontFamily`, `fontWeight` | weight names from DTCG's list only |
| `time` (`animation.duration`, `animation.delay`) | `duration` | `{ value, unit: "ms" }`: the model holds the time in ms (`"0.2s"` is 200) |
| `easing` | `cubicBezier` | a cubic-bezier, or a keyword with a curve (`ease`, `ease-in`, `ease-out`, `ease-in-out`, `linear`); `steps()`, `linear()` stops and `step-start`/`step-end` are left out (`no $type`) |
| `shadow` | `shadow` | one layer or a list; `offsetX` and `spread` 0 and `inset` false are written when absent, a colour that reads a token is its alias |
| `strokeStyle` | `strokeStyle` | `solid dashed dotted double groove ridge outset inset`; `none`, `hidden`, `auto` are left out (`no $type`) |
| `transition` (one layer) | `transition` | `{ duration, delay, timingFunction }`: delay 0 ms and the curve `ease` when absent, a field that reads a token is its alias; `property` in the profile; a list is left out (`no $type`) |
| `gradient` (one layer) | `gradient` | `[{ color, position }]`, position 0 to 1 (a stop with none is spread evenly between its neighbours, as CSS does), colours as aliases; `type`, `angle`, `shape`, `position` in the profile; a list of layers and `"none"` are left out (`no $type`) |
| `animation`, `keyframes`, `ratio`, `string`, `integer`, `textTransform`, any other kind | none | left out (`no $type`) |

**Composites.** A foundation mixin whose `css` properties are exactly a composite's fields, on the one unconditioned entry with no `use`, exports one more token at the
mixin's path (`typography.mixins.body`): `typography` (`fontFamily`, `fontSize`, `fontWeight`, `lineHeight`, `letterSpacing`) or `border` (`borderColor`, `borderWidth`,
`borderStyle`, all sides). Each member is an alias to the token the mixin reads, or the literal value (a hex or `rgb()` colour, a `px` or `rem` length). With `profile: true` the token's profile is
`{ origin: "composite", written }`, so an importer does not create it twice. A typography mixin without `letterSpacing` exports with `{ value: 0, unit: "px" }` filled, and the profile
lists `filled: ["letterSpacing"]` so import does not write it. A mixin with a side, an outline, a radius, or two fields exports nothing; one with three or four of the
typography fields that lacks another gets a `dtcg.near-composite` note naming what is missing. A composite that has its shape and cannot be written (a member reads a token left out, or holds
a value DTCG has no type for: a named colour, an `em` length) is left out with a `dtcg.left-out` note naming the member (`invalid typography.letterSpacing`) and counts in `left-out-count`.
The mixin's own `$description` and `$extensions` are not carried: the model does not expose them.

**Every kind.** The adapter declares every kind, so no token kind (`integer`, `textTransform`, a kind another package registers) fails the build: one with no DTCG type is left out with `no $type`.

**The way back.** `fromDTCGValue({ $type, $value, $extensions? })` gives `{ value, extensions?, notes? }` where `value` is the raw-theme value an importer writes: `"#336699"`,
`"1.5rem"`, `200` or `"0.2s"`, `"cubic-bezier(0.2, 0, 0, 1)"` or a keyword, `{ ref: "colors.x" }` for an alias (`{a.b}` or `{ $ref }`), a shadow layer `{ offsetY: 2, blur: 4, color: { ref } }`,
a transition, a gradient, and for a composite the mixin `{ css: { … } }`. Or `{ value: undefined, reason }` where the reason names the member (`invalid typography.fontSize`). It is lenient as DTCG
tools are: a family as one string, a stroke style object (checked, imports as `dashed`, the object kept in `extensions`), gradient positions clamped to 0 to 1 with a note, a composite with members missing.
A colour in another space comes back in its own CSS form (`oklch(…)`, `color(display-p3 …)`), never as sRGB. A zero `offsetX` or `spread`, a false `inset`, a zero `delay`, the curve `ease`
and a `linear` gradient are the grammar's defaults and come back left out.

## The profile

With `profile: true`, everything DTCG cannot say rides under `$extensions["com.refractkit.profile"]`, in the raw theme's own words (ADR 0002's grammar, no second one to learn). The adapter reads the raw theme from `ctx.raw`:
the theme as authored, merged with `extends` and before `apply` expands, one frozen object for the whole build.

**Where a fact lives.** Each entry of the raw theme is written once, verbatim, on the outermost node it belongs to, and never again: a group entry with `base` and children (`typography.fontSize`, a ladder, a
scale, a harmony with its `harmony` key) sits on its group, whole, and the tokens under it carry no `raw` of their own; a token's entry sits on the token; an owner (`components`, a `mixins` group, `presets`)
sits at the root in `owners`; a token left out sits in `leftOut` unless a node already holds its entry (a left-out composite is listed by path, `null`, its data being in `owners`). A token carries `raw` only when
re-parsing its `$value` would not give back what was written: a non-hex colour (`oklch()`, `hsl()`, a keyword), a number the slot converts (`unit: "rem"`) or the grammar reads differently, a mode entry equal to the
base that no file can show, any alias, derivation, combination, `when` or `at`, a px length or ms time written as a string (`"12px"`: import reads a px
length and a ms time back as a number, the grammar's own form), a leaf written `{ base: v }` alone (import writes a leaf with no modes bare),
and an entry whose keys are not in the order import writes them (`base`, `modes`, `$description`, `$extensions`; the modes in registry order,
each mode's values in its order). A struct (a shadow, a transition, a gradient) carries `raw` only for what its `$value` and the kind's profile keys do not say.

On a **token or a group**, next to `{ source?, name?, ids? }` (`source` only when it differs from the node's own path; a node with nothing to say has no profile):

- `raw`: the entry, as above.
- `origin`: `"ladder"`, `"scale"`, `"derived"` or `"composite"`: this `$value` was made, not written. Import rebuilds it from the nearest `raw`.
- `written`: on a token import does not read from its `$value` (a made token, a token that carries `raw`, a member of a group that carries it, and every token of a child theme), the value exported in the cells a file prints: `default` and each single-mode context that has the token in its file (`theme=dark`, in registry order), the full `$value`
  (a colour is the DTCG colour object). It is for edit detection: a made token, a token that carries `raw` and a member of a group that carries it are rebuilt from the raw theme, and a child theme imports from `own`, so their `$value`
  says nothing; import compares a cell's `$value` against it, within the kind's tolerance, and reports an edit. A plain token has no `written`: its `$value` is what import reads, so an edit to it is applied and not listed as an `import.edited`. A combination (`theme=dark,tone=danger`) is in no file, so no tool can edit it and it is not written.
- A group also carries its `$description` (DTCG's own key) and `$extensions` as written, and in the profile its `settings`: the slot settings
  written beside its tokens that are no token (`unit: "rem"`), when no `raw` on it holds them already. A group no file has a node for (all
  its tokens left out) keeps its head too: a domain's goes into `owners`, a deeper group goes into `leftOut` whole, in its members' place.

At the **root** of `resolver.json`, beside `version: 2` and `prefix` (a key is left out when it would be empty):

- `registry`: `modes`, `breakpoints`, `containers`, `states`, `aliases`, `rootSize` and `queryUnit` as the raw theme writes them.
- `owners`: `<domain>.mixins` (`typography: { mixins }`), the layout's structure settings, `components`, `globals`, `utilities`, `presets` and `brands` (by name).
- `settings`: every other top-level key that is not a token domain (`format`, `external`, `$description`, `$extensions`, any key a later version adds): a deny-list, so nothing is lost by not being named here.
- `leftOut`: the tokens left out of the token files, by raw path.
- `order`: the key order import needs (key order means something in a raw theme): `""` the raw theme's top-level keys, each token domain's keys
  (its tokens interleave with its owners and left-out entries), and any group below a domain whose order import would not give back. Import
  writes a group's `$description`, `$extensions` and settings, then its `base`, then its keys in the files' order, the left-out ones in
  `leftOut` order, the rest as written, and its own `modes` last; a group whose written order differs is listed with that order.

A reader that ignores the profile sees each token's value at the default of every modifier and each single-mode context's value; the profile never changes a token's `$type` or `$value`.

## Brands, islands and child themes

**Brand-mode brands** (a `brands` entry, or a `themes` entry with `route: "mode"`) are the contexts of one more modifier, `brand`, after the registry's: `default` is the base theme, each brand a context with a file
`brand.<name>.json` of the tokens that brand changes (values only), so a DTCG reader switches brands as it switches modes. The modifier's profile is `{ mode: "brand" }` (the registry cannot declare one). A brand's raw is
data like any owner: the raw theme's `brands` key is in the root's `owners.brands`, by name, verbatim (a seed's form, a `modes` table inside a brand entry, an island's `route`), so a pair a brand and a mode both write
(`brand=ocean,theme=dark`) is there, and the `dtcg.combination` note says so. A raw `brands` entry has no other record. A brand has three homes by origin: a raw `brands` entry in `owners.brands`, a `themes` child in `children.<name>`, and a child theme's own `brands` in `own.brands`.

**Islands** (`route: "island"`) are sets of their own, namespaced so no island or mode name can collide with `base` or a mode file: `sets["island.<name>"]` with the file `island.<name>.tokens.json`, every token of the theme at the
island's values, not a context and not in `resolutionOrder`. Their tokens carry the profile of a token (`source`, names, ids) and no `raw`, `origin`, `written` or `from`.

**A scoped `themes` child** (an entry of the config with `route: "mode"` or `"island"`: a file of its own) rides in its parent's export. Its contexts or set are the files above, and the root profile's
`children.<name>` is `{ route, selector?, extends?, extendsImported?, own }`, in config order: `own` is the child's own layer verbatim (a component it changes is there), `extends` its parent as it wrote it (`extendsImported: true` for an object). Restoring it is `{ ...own, extends }`.

**A child theme** (`extends`) exports merged: the token files are the whole theme. The root profile carries:

- `extends`: the parent as written: a path (relative to the theme file it was written in) or a package such as `"@diffract/theme/raw"`. `extendsImported: true` instead when the parent was imported as an object and has no specifier.
- `own`: **the child's own layer, verbatim**, as its file wrote it and without the parent: what it set, its `null`s (a removed token, owner, preset, brand or declaration), its `remove: true` entries, its `$replace` and `$new`
  markers, a mode-only cell, a brand cell, a `$description`. Nothing is flagged and nothing is summarised, so what the child wrote below any granularity is in it, and `{ ...own, extends }` is the child as it was authored (a chain
  records the last layer only; the layers below are the parent's). It carries no `format` the build added.
- On every token, `from: "parent" | "child"`: `child` means the child's layer wrote the token's entry (or its generator's), `parent` that it did not, for a reader that does not read `own`. The layer reached the token, for a reader that does not read `own`. it does not say what: a mode-only or a `$description` change marks the whole token; a
  made step follows its generator's group (a child that writes the seed, a bare colour on the ladder's group, owns every step; a token the parent wrote beside the ladder, `colors.brand.on`, is not the child's for that). The key
  is `from` because a token's `origin` already says how its value was made (ladder, scale, derived, composite).
- A theme that extends nothing has none of these keys.

**`partial: true`** is an option of the instance (`{ use: "dtcg", partial: true }`; it applies to a child theme, and on any other theme it says so with a `dtcg.partial-no-parent` note and writes everything). It is an
**overlay on the parent's export**: lay each partial file over the parent's file of the same name, token by token with `$value` replaced, and the result is the child's full export. The files hold:

- the tokens with `from: "child"`, and the tokens whose value derives from one (a colour with an alpha over a token the child set: it would be stale otherwise), marked `from: "parent"`; an alias of a child token is not
  included, it follows by name;
- in a **brand file** and an **island file**, the cells the child wrote for that brand or island (even on a parent's token) and the tokens that derive from them there; an island the child's layer names is written whole, since
  the parent's export may not have the set;
- in a mode file, an explicit cell for a token the child replaced (`$replace`), even one equal to its base: the parent's file may have a cell the child dropped.

A mode file is written only if it has a token, and the root profile carries `partial: true` and `extends` (or `extendsImported`); its `registry`, `owners` and `own` stay whole. Two cases the token files cannot carry:

- a child that changes a registry or settings key that moves values (`rootSize`, `queryUnit`, `modes`, `breakpoints`, a slot `unit`) writes every token, with a `dtcg.partial-registry` note naming the keys; the tokens keep `from` by the entry rule;
- a removed token has no form in a token file: a `dtcg.partial-removed` note lists the paths, and an overlay reader takes removals from `own` (the `null` entries).

## Combinations

DTCG has no value for a pair of modes. A token that two modes change prints its single-mode values; a resolver reader that selects both gets the
later modifier's file for the pair, which may differ from the build. Each such token gets a `dtcg.combination` note naming the pairs. The pair
values travel in Refract's profile: the token's `raw` holds its `modes` table (`{ base, modes: { theme: { dark: { base, modes: { tone: { danger } } } } } }`), so a profile reader restores the pair, and `written` holds the value of the
`theme=dark,tone=danger` cell. A reader without the profile can read the pair from `theme.json` printed with `modes: true`, or you can flatten the pair into one mode.

## Which tools read it

- Tools that implement the 2025.10 resolver (Terrazzo 2.x loads `resolver.json` natively) read it as is: the modes become modifiers.
- Style Dictionary has no resolver support: build one platform per permutation from `tokens.json` plus the mode files that apply
  (`theme.dark.json`, then `tone.danger.json`), later files winning, and write the aliases as references.
- Tokens Studio does not read this layout directly.
- A token that is also a parent (`colors.accent` with `colors.accent.hover`) sits at `$root` of its group, as 2025.10 specifies.

