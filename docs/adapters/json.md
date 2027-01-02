# JSON
<!-- template: guide -->

The JSON adapter prints the built theme as data, `refract/theme.json`.

Use it from a script, a design-token pipeline or any tool that wants your values without parsing CSS. The file says `version: 1`, and a script written against it keeps working on every later 0.2.x release ([what stays the same](#rule-json-stable)).

## Quick start

<a id="rule-json-install"></a>
It is its own package. Install it and add `"json"` to the adapters of `refract.config.ts`, beside `"css"`:

```sh
npm install -D @refractkit/json
```

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", "json"],
} satisfies RefractConfig;
```

With `json` in the list ([the adapter names](../reference/values.md#values-adapters-use)), `refract build` now also writes `theme.json` into `./refract/`. The Theme pages show it too: the JSON tab under each theme example is this file's token part.

<a id="rule-json-prints"></a>
It prints `theme.json` in the folder of the build (`refract/`). A second JSON instance prints into `<name>/` (`refract/j2/theme.json`), or into the folder its `out` names (`refract/data/theme.json`). With `brands: "island"` ([Values](../reference/values.md#values-brands)) each island also gets `scopes/<name>.json` with only what it changes (its keys are `version`, `route`, `name`, `depth`, `rootSize`, `modes`, `tokens` and, when it changes a declaration of a component, a mixin or a global element, `rules`: no `registry`), and a second instance has its own `scopes/`. It writes no CSS, no helpers and no class names; a build with only this adapter still writes `manifest.json` and `diagnostics.json` ([What every build writes](every-build.md)).

## What is in it

<a id="rule-json-keys"></a>
One object with up to eight keys (`fonts` is there only when the theme has font faces, `options` only when an option that changes the shape is on). The picture shows the five main ones; the table lists all of them, in this order:

<!-- diagram: json-shape -->

What each holds:

| Key | Holds |
| --- | --- |
| `version` | the format version of the file, `1` |
| `rootSize` | the root font size in px, which `rem` values are measured against |
| `modes` | each mode with its `values` and its `default` |
| `options` | the adapter options that printed the file: `{ "meta": true }`, `{ "modes": true }` or both; absent when neither is on (the default shape) |
| `registry` | the query unit, the breakpoints, containers, states and axes, in the order the build uses them |
| `fonts` | each font family with its faces |
| `tokens` | every token, by its path in the theme (`"colors.brand"`, `"layout.spacing.sm"`) |
| `rules` | every owner's rules (a component's parts, the globals) as data: conditions, declarations and the token each one reads; a utility rule also has its class |

<a id="rule-json-tokens"></a>
A token prints its default value and nothing else (a token with values per width also lists them in `responsive`, [below](#rule-json-responsive)), in the shapes of DTCG 2025.10: a colour is `{ colorSpace, components, alpha, hex }`, a length is `{ value, unit }`. For a theme with `colors: { brand: "#3b5bdb" }` and `layout: { spacing: { sm: 8 } }`, the `tokens` key is:

```json
{
  "colors.brand": {
    "value": { "colorSpace": "srgb", "components": [0.2314, 0.3569, 0.8588], "alpha": 1, "hex": "#3b5bdb" }
  },
  "layout.spacing.sm": {
    "value": { "value": 8, "unit": "px" }
  }
}
```

(The file itself is indented one value to a line; the lists are folded here.)

<a id="rule-json-shapes"></a>
What a `value` is depends on the token's kind:

| Kind | `value` |
| --- | --- |
| `color` | `{ colorSpace, components, alpha, hex }` |
| `length` | `{ value, unit }`, or a CSS keyword as text (`"auto"`, `"normal"`) |
| `time` | `{ value, unit }` |
| `number`, `integer`, `opacity`, `lineHeight`, `fontWeight`, `ratio` | a number, or text (`"normal"`, `"bolder"`, `"16/9"`) |
| `string`, `textTransform`, `strokeStyle` | text |
| `fontFamily` | a list of family names |
| `easing` | four numbers, or text for a curve four numbers cannot say (`"steps(4, end)"`) |
| `shadow`, `transition`, `gradient`, `animation` | a list of layers, or `"none"`. In a layer a length or a time is `{ value, unit }`, a colour is as above (or `"currentColor"` as text) and a timing function is as an `easing` token's |
| `keyframes` | a list of frames, `{ selector, declarations }` ([below](#rule-json-keyframes)) |

A step of a `live` scale prints as the length the CSS resolves to, in the slot's unit, as a `{ value, unit }` length like the base: px, or rem in a rem slot such as a font size.

A size that [grows with the window](../theme/typography.md#sizes-that-grow-with-the-window) has its small end as `value`, and `fluid` beside it, so a script that reads only `value` gets the size of a small window:

```json
"typography.fontSize.md": {
  "value": { "value": 1, "unit": "rem" },
  "fluid": {
    "min": { "value": 1, "unit": "rem" },
    "max": { "value": 1.25, "unit": "rem" },
    "from": 320,
    "to": 1280,
    "follow": "viewport",
    "value": "clamp(1rem, 0.9167rem + 0.4167vw, 1.25rem)"
  }
}
```

The size is `min` up to a width of `from` px and `max` past `to` px (`max` is the smaller one in a size that shrinks); `value` inside `fluid` is the same as CSS. An entry of `responsive` or `values` has a `fluid` of its own when its value grows.

<a id="rule-json-responsive"></a>
A token with a breakpoint entry, or one made from such a token, lists its values per width in `responsive`, as `[{ condition, value }]`, each value resolved like the default. `condition.at` is the range (`min` and `max` are breakpoint names or px, `max` not included), and `condition.mode`, when there is one, names the modes the entry is for. The list goes from wide to narrow. For a width and a combination of modes, take the entries whose range and modes both hold: the one that names more modes wins, then the last. An entry that names no mode does not replace a value found in `values`. Where that would not be enough, as for a value written for a mode's default value, the token has an entry for each combination of its modes. A token that a brand changes has one only for the combinations that need it, and leaves out an entry that says what you would read without it. [Read it from code](#read-it-from-code) has the rule as a function.

<a id="rule-json-keyframes"></a>
A keyframes block travels as data: its value is the list of frames, `[{ "selector": "to", "declarations": [{ "transform": { "css": "rotate(45deg)" } }] }]`, a number or a colour as any token prints it and a CSS text as `{ "css": "<text as written>" }`. It is known, so it gets no `adapter.unknowable` warning. The DTCG adapter has no type for keyframes and leaves them out of its token files with a `dtcg.left-out` note ([DTCG export](dtcg/export.md)); read them from `theme.json`.

<a id="rule-json-unknown"></a>
A token whose value the build cannot work out has no value to print. It prints `unknown`, which says why, in place of `value`:

| Written | Prints |
| --- | --- |
| `{ var: "--host-fg" }` | `{ "unknown": "var", "var": "--host-fg" }` |
| `{ external: "…" }` | `{ "unknown": "external" }` |
| CSS text the build does not read (`"calc(100% - 2px)"`) | `{ "unknown": "css", "css": "calc(100% - 2px)" }` |
| the colour `"currentColor"` | `{ "unknown": "keyword", "keyword": "currentColor" }` |

`var`, `css` and `keyword` are there when the token is that thing or a plain alias of it. A value that is derived from one (an `alpha` over a variable) or holds one (a shadow with a `calc()` length) prints only `unknown`. The build warns with `adapter.unknowable`, naming the token and the instance; `currentColor` is the exception and raises no warning, for CSS reads it as written. To silence the warning, set `messages: { "adapter.unknowable": "off" }` in the config ([Config](../reference/config.md#rule-config-messages)) or write a literal; `skip` is not a way to quiet it, because it leaves out every token of the kind, the known ones too.

<a id="rule-json-brand-mode"></a>
A brand that switches like a mode (the default) is a mode named `brand`, with the values `default` and the brand names, so with `modes: true` a token a brand changes lists its value per brand:

```json
"modes": { "theme": { "values": ["light", "dark"], "default": "light" }, "brand": { "values": ["default", "ocean", "forest"], "default": "default" } }
```

```json
"values": [{ "value": { "…": "…", "hex": "#0b7285" }, "in": [{ "brand": "ocean" }] }, { "value": { "…": "…", "hex": "#2b8a3e" }, "in": [{ "brand": "forest" }] }]
```

## What stays the same

<a id="rule-json-stable"></a>
Within 0.2.x no field of `theme.json` or of an island's file changes its meaning, goes away or changes type. A later release may add new fields, new condition keys, and new values of `kind`, `fn`, `struct`, `unknown` and `env`. The other fixed lists (`band`, `route`, `queryUnit`, a container's `type`, `read.form`) don't grow. What narrows a rule is always in its `condition`: no new field beside it will. A token that prints `unknown` today may print a `value` once the build can work it out.

The promise is about the file, not about your theme: a theme that starts to use a feature of a later release can print what your script has not met yet, and the rules below keep it safe.

<a id="rule-json-reader"></a>
So a reader has four things to do:

- Ignore a field it does not know.
- Skip a rule or an entry whose condition has a key that is not in [the table](#rule-json-conditions), a bound other than `min`, `max` and `only`, or an `env` value it does not know. Read as if it were not there, it would apply a style or a value where it should not. The names under `axis`, `mode`, `container`, `data` and `aria` are your theme's own.
- Leave out a declaration or a token whose value has an `fn` or a `struct` it does not know.
- Validate with the schema of the version it has installed, because the schema refuses fields it does not list.

What is not promised: the order of an object's keys beyond the order this page states, whitespace, the `source` and `key` texts, and the numbers of `order` and of a state's `position` (only the order they give).

## Read it from code

<a id="rule-json-read"></a>
A native app, a build script or a design pipeline reads `theme.json` as plain JSON. A token's value for a combination of modes is the entry of `values` whose `in` holds that combination, else `value`; at a width, an entry of `responsive` may replace it. Print the file with `modes: true` to read anything but the default of each mode. `styleOf` reads a part's rules for its axis values:

<!-- docs-check: skip plain JavaScript run by node, outside the project's theme files -->
```js
import theme from "./refract/theme.json" with { type: "json" };

const widths = theme.registry.breakpoints;
const px = (bound, none) => (bound === undefined ? none : (widths.find((b) => b.name === bound)?.px ?? parseFloat(bound)));
const next = (name) => widths[widths.findIndex((b) => b.name === name) + 1]?.px ?? Infinity; // `only` ends at the next breakpoint
const holds = (at, width) => width >= px(at.min ?? at.only, 0) && width < (at.only ? next(at.only) : px(at.max, Infinity));
// whether this code reads a condition: it has only the keys named, and a range only the bounds known here; a later release may add others
const reads = (condition, keys) => Object.keys(condition).every((k) => keys.includes(k)) && Object.keys(condition.at ?? {}).every((k) => ["min", "max", "only"].includes(k));

export function tokenAt(path, combo = {}, width = 0) {
  const t = theme.tokens[path];
  const modes = { ...Object.fromEntries(Object.entries(theme.modes).map(([m, info]) => [m, info.default])), ...combo };
  const named = (c = {}) => (Object.entries(c).every(([m, v]) => modes[m] === v) ? Object.keys(c).length : -1);
  const hit = (t.values ?? []).find((v) => v.in.some((c) => named(c) >= 0));
  let [cell, most] = hit ? [hit, 1] : [t, 0]; // a value of a mode is not replaced by an entry that names none
  for (const r of t.responsive ?? []) {
    const n = named(r.condition.mode);
    if (reads(r.condition, ["mode", "at"]) && n >= most && r.condition.at && holds(r.condition.at, width)) [cell, most] = [r, n];
  }
  if (cell.unknown === "var" && cell.var) return `var(${cell.var})`; // a value the build cannot know: the variable it is
  return cell.value ?? cell.css ?? cell.keyword; // else the CSS text or the keyword, when that is what the token is
}

export function styleOf(owner, part, axes = {}) {
  const style = {};
  for (const rule of theme.rules[owner].parts[part]) { // in cascade order: the later wins
    if (!reads(rule.condition, ["axis"])) continue; // the base and the axis rules; hover, widths and the rest are left out
    if (!Object.entries(rule.condition.axis ?? {}).every(([axis, value]) => axes[axis] === value)) continue;
    for (const d of rule.declarations) if ("value" in d) style[d.property] = d.value; // a literal, or { ref } to a token
  }
  return style;
}

console.log(tokenAt("colors.surface", { theme: "dark" }).hex); // "#0e1117"
console.log(tokenAt("colors.surface").hex); // "#ffffff", the default
```

With `modes: true`, the surface of the Quick start theme (`["#ffffff", "#0e1117"]`) is `{ "value": { …"#ffffff" }, "values": [{ "value": { …"#0e1117" }, "in": [{ "theme": "dark" }] }] }`. The default of each mode is in `modes.<name>.default`. A colour is `{ colorSpace, components, alpha, hex }`, a length `{ value, unit }`; a native app takes `hex` or `components` and the number of `unit`.

<a id="rule-json-rules"></a>
`rules` is for a tool that wants the styles as data. This sample is the `button` of [the CLI page](../reference/cli.md) (written with `css` and `ref()`). It holds each owner (`components.button`), its parts, and for each part its rules in cascade order: the condition (`{}` for the base, `{ "axis": { "kind": "soft" } }`), its `band` and `order`, and the declarations, each with the property, the value (a literal, or `{ "ref": "layout.spacing.sm" }` for a token) and the `source` path in your theme:

```json
"rules": {
  "components.button": {
    "kind": "component",
    "parts": {
      "root": [
        { "key": "base", "condition": {}, "band": "base", "order": 0, "declarations": [{ "property": "paddingBlock", "value": { "ref": "layout.spacing.sm" }, "source": "components.button.css.paddingBlock" }], "source": "components.button" },
        { "key": "kind=soft", "condition": { "axis": { "kind": "soft" } }, "band": "base", "order": 1, "declarations": [{ "property": "background", "value": { "ref": "colors.surface" }, "source": "components.button.axes.kind.soft.css.background" }], "source": "components.button.axes.kind.soft" }
      ]
    }
  }
}
```

(Trimmed to two rules.) A part's rule has no class name or selector. The other fields a rule can have:

| Field | Holds |
| --- | --- |
| `key` | the condition as short text, for messages |
| `use` | the mixins whose declarations are already in `declarations` |
| `sets` | the modes the rule sets for the element and what is in it (`{ "tone": "danger" }`) |
| `negatesDisabled` | `true`: the rule's `hover` and `active` don't count while the element is disabled |
| `read` | how the `within` ancestor is found: `form` is `plain` (any ancestor that is that part) or `chain` (nested children of the same component, up to `depth`); with `excludeDisabled` the ancestor's `hover` and `active` don't count while it is disabled |

A declaration that depends on a mode has `modes` (their names) and `values`, one entry per combination: `{ "modes": { "theme": "dark" }, "value": … }`. Its `value` is the one at the defaults. `"set": false` in place of a `value` means nothing is declared there: leave the property as it was.

A component's `instances` names its parts that are another component (`{ "item": "button" }`); their rules are under the component that has the part.

<a id="rule-json-conditions"></a>
A condition holds when each of its keys does:

| Key | Holds |
| --- | --- |
| `state` | states by name: all of `all`, and one of `any`. What a state is in a browser is in `registry.states` |
| `axis`, `mode`, `data`, `aria` | names of your theme or of attributes, each with its value |
| `at` | the viewport: `min` (from), `max` (below) or `only`, as breakpoint names |
| `container` | the same bounds, under a container's name |
| `env` | what the user's system says, every one of a list: `"reduced-motion"`, `{ "dir": "rtl" }` ([the values](../reference/values.md#values-colors-mixins-when-if-env-dir)) |
| `within`, `has` | a `part` around this one, or inside it, and its own `state`, `axis`, `aria` |
| `pseudo` | the pseudo-element the rule styles |

<a id="rule-json-cascade"></a>
Several rules can set one property. The later one wins, by this order:

1. The rules with an `env` come after all the others.
2. `band`: `base`, `interactive`, `selected`, `invalid-disabled`. The globals come before every band.
3. Inside a band: a part's own rules, then its rules as another component's instance, then an island's (in the same two steps), then the utilities.
4. `order`: it ranks the rules of one part, and the utilities of every family among themselves.

With the [`utilities` key](../theme/utility-classes.md#switch-the-families-on) each family is an owner (`utilities.spacing`, `"kind": "utility"`) with a flat `rules` list, one rule per class. The mixins' classes are under `utilities.mixins`, where a class has a rule for each condition of its mixin, all with the same `name`. Such a rule also has `name`, the class as markup writes it (`acme-md:p-md`), and `selector`, the class escaped (`.acme-md\:p-md`). Its `order` ranks it among the utilities of every family.

<a id="rule-json-schema"></a>
`@refractkit/json/theme.schema.json` (also `theme.v1.schema.json`) is the JSON Schema of the file, theme file and island file alike, with a line on each field, for validation in a pipeline or types in a generator.

### What is not in the file

<a id="rule-json-not-yet"></a>
`minify` and `banner` change nothing: the file is always indented and JSON has no comments.

## Options

<a id="rule-json-options"></a>
Write the adapter as `{ use: "json", … }` to add what a tool may need. The keys every adapter takes are in the [config reference](../reference/config.md#keys-of-every-adapter); `minify` and `banner` change nothing here, because the file is always written indented and JSON has no comments. The JSON adapter's own options:

<!-- config-docs: adapter:json -->
| Key | Values | Default | What it does |
| --- | --- | --- | --- |
| `meta` | `boolean` | `false` (the value only) | Print each token's kind, description, extensions, source, alias and derivation beside its value. |
| `modes` | `boolean` | `false` | Print each token's per-mode values (`values`: one entry per distinct non-default value, with the combinations `in` that hold it). |
<!-- /config-docs -->

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "json", modes: true }],
} satisfies RefractConfig;
```

With `modes: true`, a surface written `["#ffffff", "#0e1117"]` prints its light value as `value` and the dark one as `values: [{ value: { … "hex": "#0e1117" }, in: [{ theme: "dark" }] }]`. `meta: true` adds each token's kind, description, extensions, source path, the token it aliases and how it was derived.

## Not the same as DTCG

<a id="rule-json-vs-dtcg"></a>
`theme.json` is Refract's own data: it keeps the registry and the rules, and nothing in it is meant for a design tool. To hand your tokens to Figma or another tool that reads the DTCG standard, use [DTCG](dtcg/export.md). To read a design tool's file back, [DTCG import](dtcg/import.md) has `refract import`.

## Messages

<a id="rule-json-messages"></a>
The JSON adapter gives [`adapter.unknowable`](../reference/messages.md#adapter.unknowable) (a warning, one per token with a value the build cannot know; [above](#rule-json-unknown)), [`adapter.capability`](../reference/messages.md#adapter.capability) (an error, when the theme has a kind the adapter does not print) and [`adapter.skipped`](../reference/messages.md#adapter.skipped) (a note, when `skip` left something out). The others of the `adapters` list are in [Configure adapters](configure-adapters.md#rule-adapters-messages).

## Common mistakes

### Adding `json` without installing it

The config is `adapters: ["css", "json"]` with `@refractkit/json` missing. The other instances still print and the build exits 1.

```txt
error[adapter.not-installed] adapters[1]: the adapter "json" is not installed (the package is @refractkit/json, looked for in /work/app/node_modules, /work/node_modules, /node_modules): the instance json writes nothing; install it: npm install -D @refractkit/json; or remove the instance
```

## Next steps

- [DTCG export](dtcg/export.md): The same tokens in the standard design tools read.
- [What every build writes](every-build.md): The files of a build.
- [Write an adapter](custom/write-an-adapter.md): A format of your own.
- [Config](../reference/config.md#json): Every option.
