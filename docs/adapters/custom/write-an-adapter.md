# Write an adapter
<!-- template: guide -->

An adapter prints the finished theme in a format of your own: a text list, a platform's token file, a style sheet for another toolkit.

It is a file or a package with the same contract the CSS, JSON and DTCG adapters are written against, so a format you need is a few lines and a config entry, not a fork. This page builds a small one, a few lines at a time, and runs it in a real build. The [contract](contract.md) is the reference for everything the walkthrough only touches, and [Test it](test-it.md) checks an adapter against the model.

<a id="rule-contract-status"></a>
The contract is **frozen** as contract level 1: what is stable in it changes only in a minor `0.x` release with a migration note (`0.3.0`, say), and the few experimental parts are [listed in the contract](contract.md#rule-contract-experimental). The keys of `defineAdapter` you can build on are `name`, `capabilities`, `print`, `options`, `defaults`, `exports`, `markup`, `codes`, `api` and `peers` ([the spec](contract.md#rule-spec-required)). An adapter states a peer range on `@refractkit/core`. The [glossary](../../start/glossary.md#rule-glossary-adapter) says what an adapter and an adapter instance are.

## Quick start

The walkthrough prints this theme, for an app named `acme-web`:

```ts theme
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", surface: ["#ffffff", "#0e1117"] },
  layout: { spacing: { sm: 8, md: 16 } },
} satisfies RawThemeInput;
```

### 1. One line for each token

Create `adapters/plain.ts` in the project. Everything an adapter needs comes from one entry of core, `@refractkit/core/adapter` ([the contract](contract.md#rule-contract-entry)). An adapter is the value `defineAdapter` returns. It needs a `name`, what it can print (`capabilities`) and a `print` function that receives the finished theme and returns the files to write:

```ts
import { defineAdapter, isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import type { EntryValue } from "@refractkit/core/adapter";

export const plain = defineAdapter({
  name: "plain",
  capabilities: { kinds: ["color", "length", "number", "string"], cascade: "tokens" },
  print(model, core) {
    const text = (v: EntryValue | undefined): string => {
      if (v === undefined) return "";
      if (isColor(v)) return core.spell(v, "hex");
      if (isLength(v)) return `${v.value}${v.unit}`;
      if (isNumber(v) || isString(v)) return String(v.value);
      return JSON.stringify(v);
    };
    const lines = core.values(model).map((t) => `${t.path} = ${text(t.value)}`);
    return [{ path: "tokens.txt", contents: `${lines.join("\n")}\n` }];
  },
});

export default plain;
```

<a id="rule-contract-minimal"></a>
`core.values(model)` lists every token with its path and its value at the defaults. A value is typed: a colour is its numbers, which `core.spell(value, "hex")` writes as text, and a length is a number with a unit. `kinds` says which kinds the adapter prints, and `cascade: "tokens"` says that the target has no cascade, so the adapter prints tokens and no rules. Both are checked before `print` runs.

### 2. Name it in the config and build

Name the file in `adapters` (a [path is a `use` value](../../reference/values.md#values-adapters-use)), with a `name` of its own. The first instance of an adapter writes at the top of the output folder:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["css", { use: "./adapters/plain.ts", name: "plain" }],
} satisfies RefractConfig;
```

<a id="rule-contract-minimal-output"></a>
`npx refract build` now also writes `refract/tokens.txt`, beside the CSS:

```txt
colors.brand = #3b5bdb
colors.surface = #ffffff
layout.spacing.sm = 8px
layout.spacing.md = 16px
```

When an instance of an adapter of your own carries any key besides `use` (the `name` above is one), the build prints two notes that it cannot check its options (`config.adapter-unchecked`, one from the config and one from the adapter, which gave no options schema). They are notes, not errors; [Check its options](#check-its-options) silences them.

A theme with a kind the adapter does not list, such as a shadow, fails that instance and writes nothing of it, with the fix in the message: `effects.shadow.card is a shadow token, and the adapter prints color, length, number, string (the instance plain); list shadow in the instance's skip to leave these tokens out, or use an adapter that prints shadow`. `{ use: "./adapters/plain.ts", name: "plain", skip: ["shadow"] }` leaves them out and the build says so in a note; the other instances still print either way.

<a id="rule-contract-shared-output"></a>
The first instance of every adapter writes at that same top, so two different adapters can meet there. Give your files names no other adapter uses, or move the instance into a folder of its own with `out` (`{ use: "./adapters/plain.ts", name: "plain", out: "plain" }`). Two instances that write one file fail the later one with `config.shared-output`.

## Print a token that changes in a mode

`surface` has a dark value, and the file above shows only its light one. The other combinations are in `t.modes`; print them after the token's own line:

```diff
-    const lines = core.values(model).map((t) => `${t.path} = ${text(t.value)}`);
+    const combo = (c: object) => Object.entries(c).map(([k, x]) => `${k}=${x}`).join(",");
+    const lines = core.values(model).flatMap((t) => [
+      `${t.path} = ${text(t.value)}`,
+      ...t.modes.map((m) => `${t.path} [${combo(m.combo)}] = ${text(m.value)}`),
+    ]);
```

<a id="rule-contract-values"></a>
A value is an `EntryValue`. A colour is its numbers, which `core.spell(value, "hex" | "rgb" | "oklch")` writes as text. A
length is `{ kind: "length", value, unit }`, a number `{ kind: "number", value }`, a string `{ kind: "string", value }`, a time
`{ kind: "time", value, unit: "ms" }`, an easing `{ kind: "easing", value }` and a shadow `{ kind: "shadow", value: layers }`,
each layer holding its fields as values. The guards `isColor`, `isLength`, `isNumber` and `isString` narrow a value to the
first four; [the others need a cast](#print-times-shadows-and-easings). A token that depends on a mode has one more entry per combination in `t.modes` (`{ combo, value }`, `combo`
naming only the modes it depends on); `core.valueAt(model, path, { theme: "dark" })` reads one token in any combination.

<a id="rule-contract-no-value"></a>
`t.value` is `undefined` when only the app knows the value: an `{ external }` token or a `{ var }`. Print the token's name all the same, with no value, as `text` above does. The conformance suite fails a token that is missing from your files.

The file now has the dark value too:

```txt
colors.brand = #3b5bdb
colors.surface = #ffffff
colors.surface [theme=light] = #ffffff
colors.surface [theme=dark] = #0e1117
layout.spacing.sm = 8px
layout.spacing.md = 16px
```

## Print a token that changes at a width

A token can also change at a breakpoint ([Change a token at a width](../../theme/breakpoints.md#change-a-token-at-a-width)): a `gap` of 16px that is 24px from `md` up. Each such change is an entry of `t.when`: `{ condition, combo?, value }`, where `condition` is `{ kind: "at", min?, max? }` (the bounds in px, `max` exclusive) and `combo` names the modes the entry needs, if any. The `value` is the token's at that width: a `{ ref }` to a token that changes too is read there. A token that reads a responsive token without an `at` of its own (`space: { ref: "layout.spacing.gap" }`) gets its entries too, each with `via` naming the token whose width it is. The entries are in a stated order: the `at` entries wide to narrow (the lower `min` first, then the higher `max`), the last one that holds wins, as in the sorted media blocks of CSS; a `via` entry is already clipped to where the token's own entries do not hold; and when more than one holds, the one whose `combo` names more modes wins (an entry without a `combo` loses to a mode value). An entry whose value depends on modes carries its full `combo`. Print them after the mode lines, with the bounds, so a reader of the file can tell which width a value is for:

```diff
       ...t.modes.map((m) => `${t.path} [${combo(m.combo)}] = ${text(m.value)}`),
+      ...t.when.map((w) => `${t.path} @${w.condition.min ?? ""}-${w.condition.max ?? ""}${w.combo ? ` [${combo(w.combo)}]` : ""} = ${text(w.value)}`),
```

A token `gap: { base: 16, at: { md: 24 } }` now prints both lines, the second for `md` (768px) and up, an open end:

```txt
layout.spacing.gap = 16px
layout.spacing.gap @768- = 24px
```

An adapter that leaves `t.when` out prints the base only; [Test it](test-it.md#run-the-token-form-on-your-adapter) fails it, naming the token and the width.

## Print times, shadows and easings

To print more kinds, list them in `kinds` and give each a `case`. This adapter is `plain` with three more:

```ts
import { defineAdapter, isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import type { Core, EasingValue, EntryValue, ShadowValue, TimeValue } from "@refractkit/core/adapter";

const text = (core: Core, v: EntryValue): string => {
  if (typeof v !== "object") return String(v); // a bare flag
  if (isColor(v)) return core.spell(v, "hex");
  if (isLength(v)) return `${v.value}${v.unit}`;
  if (isNumber(v) || isString(v)) return String(v.value);
  switch (v.kind) {
    case "time": return `${(v as TimeValue).value}ms`;
    case "easing": return (v as EasingValue).value;
    case "boolean": return String(v.value); // a shadow layer's `inset`
    case "css": return (v as { kind: "css"; text: string }).text; // never with cascade "tokens"
    case "shadow": return (v as ShadowValue).value
      .map((layer) => Object.entries(layer).map(([field, x]) => `${field}:${text(core, x)}`).join(" "))
      .join(", ");
    default: return core.unknown(v);
  }
};

export default defineAdapter({
  name: "kinds",
  capabilities: { kinds: ["color", "length", "number", "string", "time", "easing", "shadow"], cascade: "tokens" },
  print(model, core) {
    const lines = core.values(model).map((t) => `${t.path} = ${t.value === undefined ? "" : text(core, t.value)}`);
    return [{ path: "kinds.txt", contents: `${lines.join("\n")}\n` }];
  },
});
```

<a id="rule-contract-kinds"></a>
The casts are needed because a value's `kind` is an open list: a later kind, or one with no type of its own (`transition`, `gradient`), is `{ kind: string, value: unknown }`. So `v.kind === "time"` alone does not tell TypeScript that `v.value` is a number. CSS text (`{ kind: "css", text }`) reaches only an adapter whose `cascade` is not `"tokens"`; a token adapter gets no value for it. End the `switch` with `core.unknown(v)`: it throws, naming what you did not handle ([open unions](contract.md#rule-model-unknown)). So give every kind in `kinds` a `case` first.

### Gradients, transitions, animations and keyframes

<a id="rule-contract-composite"></a>
These four are lists too. Each layer is an object of fields, and each field a typed value. `"none"` in place of the list means none.

| `kind` | A layer holds | In CSS |
| --- | --- | --- |
| `gradient` | `type`, `angle` (degrees), `shape`, `position`, `stops` (a list of `color` and `position`, 0 to 1) | `linear-gradient(135deg, #3b5bdb 0%, #ffffff 100%)` |
| `transition` | `property` (a name or a list of names), `duration` and `delay` (plain numbers, in ms), `timingFunction` | `opacity 200ms ease-out 50ms` |
| `animation` | `keyframes`, `duration`, `delay`, `timingFunction`, `iterationCount`, `direction`, `fillMode`, `playState` | `200ms ease-out acme-fade-in infinite` |
| `keyframes` | `selector` (`from`, `50%`) and `declarations` (a list with one object of property and value) | `@keyframes acme-fade-in { … }` |

`stops` and `declarations` are lists inside a value: read their `.value`. An animation's `keyframes` value holds the frames, not their name. Take the name from the reference in `t.derivation`, and let `core.keyframesName` spell it:

```ts
import type { Core, ValueEntry } from "@refractkit/core/adapter";

export const animationName = (core: Core, t: ValueEntry, prefix: string): string | undefined => {
  const field = t.derivation?.kind === "struct" ? t.derivation.layers[0]?.["keyframes"] : undefined;
  return field?.kind === "ref" ? core.keyframesName(field.path.split(".").slice(2).join("-"), { prefix }) : undefined;
};
```

## Say what is wrong

An adapter reports through `ctx`, the third argument of `print`. A theme with no tokens prints an empty file, which is probably a mistake, so the adapter says so:

```diff
-  print(model, core) {
+  print(model, core, ctx) {
```

```diff
+    if (lines.length === 0) ctx.report({ code: "plain.empty", path: "colors", level: "note", problem: "the theme has no tokens", fix: "add a token" });
```

<a id="rule-contract-report"></a>
`ctx.report` adds a message at a source path, as `plain.empty` does for a theme with no tokens. A third-party adapter's
codes are `<adapter name>.<code>`, so `plain.empty`; a code outside that namespace fails the instance. The build prints it like any other message, and an error fails the instance:

```txt
theme.ts: note[plain.empty] colors: the theme has no tokens; add a token
```

### Declare your message codes

<a id="rule-contract-codes"></a>
List the codes the adapter reports in `codes`, each with its level. A declared code is one your users can set in the config's `messages`, as they set core's:

```diff
 export const plain = defineAdapter({
   name: "plain",
+  codes: { "plain.empty": { level: "note" } },
```

The level is written once: `ctx.report` takes it from the declaration, so the report drops its own:

```diff
-    if (lines.length === 0) ctx.report({ code: "plain.empty", path: "colors", level: "note", problem: "the theme has no tokens", fix: "add a token" });
+    if (lines.length === 0) ctx.report({ code: "plain.empty", path: "colors", problem: "the theme has no tokens", fix: "add a token" });
```

In the walkthrough's config, a line turns the note off:

```diff
 export default {
   adapters: ["css", { use: "./adapters/plain.ts", name: "plain" }],
+  messages: { "plain.empty": "off" },
 } satisfies RefractConfig;
```

The rules, checked once by `defineAdapter`, which throws on a code that breaks one:

- **The area is the adapter's `name`**: `plain.<code>`. Both parts are lowercase letters, digits and hyphens and start with a letter (`acme-plain.empty` is one). A core area (`shape`, `build`, `adapter`, … [the areas](../../reference/messages.md#the-areas)) is never an adapter's, even under that name.
- **`level`** is `"note"`, `"warning"` or `"error"`: the level `ctx.report` and the config's check use. A code declared `"error"` can't be lowered in `messages`, and a misspelled code gets the nearest declared one (`did you mean "plain.empty"?`).
- **`doc`** is optional: the address of the page that explains the code, such as your README's anchor.

The config's `messages` map is checked after the adapters load, so a declared code is valid only while the adapter is installed and in `adapters`; without it, `plain.empty` is `config.message-code`. A build never fails for a missing declaration: it prints the message at the level you gave (with no level there is none to take, and the instance fails). The [conformance suite](test-it.md#get-the-conformance-suite) is what finds one: it fails an adapter that reports a code it does not declare, or a declared code with another level. A message you report as an error is never lowered or switched off, whatever its declaration says.

## Check its options

An option of the instance (`{ use: "./adapters/plain.ts", name: "plain", header: "tokens" }`) is read from `ctx.options`. Give the adapter an `options` schema, built with `@refractkit/core/options`, and the build checks it as it checks a built-in's:

```diff
+import { obj, oneOf, opt, str } from "@refractkit/core/options";
+
+const options = obj({ header: opt(str()), names: opt(oneOf(["path", "identifier"])) });
+
 export const plain = defineAdapter({
   name: "plain",
+  options,
+  defaults: { names: "path" },
```

`defineAdapter` reads the schema's type, so in `print` (and in `exports` and `markup`) `ctx.options` is typed `{ header?: string; names?: "path" | "identifier" }` with no cast, and `ctx.options.nope` is a type error. A bare node in `obj` (`header: str()`) is a required key; `opt(…)` makes it optional. `defaults` has the same type and is what the manifest lists; it does not fill `ctx.options`, so write `ctx.options.names ?? "path"` in `print`.

A wrong value (`names: "both"`) gets the shape messages, and a key the schema does not have is `config.adapter-option` with the nearest option named, so `{ use: "./adapters/plain.ts", name: "plain", hedaer: "tokens" }` prints:

```txt
refract.config.json:1:62: error[config.adapter-option] adapters[1].hedaer: plain takes no option "hedaer"; did you mean "header"? its options are header, names
```

The instance writes nothing, and the other instances still print. `config.adapter-unchecked` is gone. Leave the keys core owns (`use`, `name`, `theme`, `out`, `skip`, `minify`, `banner`, `tokens`) out of the schema; every other key is yours, whatever a built-in calls it ([the spec](contract.md#rule-spec-options-core-keys)).

## Print brands

A theme with [brands](../../theme/brands.md) reaches the adapter in one of two ways. By default a brand is a mode: its values are entries in `t.modes`, and [Print a token that changes in a mode](#print-a-token-that-changes-in-a-mode) already prints them (`colors.brand [brand=ocean] = #0369a1`), in the one file. With `brands: "island"` in the config ([values](../../reference/values.md#values-brands); [Build config](../../theme/build-config.md#brands-and-scoped-themes)) each brand is a call of `print` of its own, before the theme's, and `ctx.brand` holds its name; an adapter names its files from it, or the brands would overwrite one another. Here is the whole file, with that path:

```ts
import { defineAdapter, isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import type { EntryValue, File } from "@refractkit/core/adapter";

export const plain = defineAdapter({
  name: "plain",
  codes: { "plain.empty": { level: "note" } },
  capabilities: { kinds: ["color", "length", "number", "string"], cascade: "tokens" },
  print(model, core, ctx) {
    const text = (v: EntryValue | undefined): string => {
      if (v === undefined) return "";
      if (isColor(v)) return core.spell(v, "hex");
      if (isLength(v)) return `${v.value}${v.unit}`;
      if (isNumber(v) || isString(v)) return String(v.value);
      return JSON.stringify(v);
    };
    const combo = (c: object) => Object.entries(c).map(([k, x]) => `${k}=${x}`).join(",");
    const lines = core.values(model).flatMap((t) => [
      `${t.path} = ${text(t.value)}`,
      ...t.modes.map((m) => `${t.path} [${combo(m.combo)}] = ${text(m.value)}`),
      ...t.when.map((w) => `${t.path} @${w.condition.min ?? ""}-${w.condition.max ?? ""}${w.combo ? ` [${combo(w.combo)}]` : ""} = ${text(w.value)}`),
    ]);
    if (lines.length === 0) ctx.report({ code: "plain.empty", path: "colors", problem: "the theme has no tokens", fix: "add a token" });
    const path = ctx.brand === undefined ? "tokens.txt" : `brands/${ctx.brand}/tokens.txt`;
    const files: File[] = [{ path, contents: `${lines.join("\n")}\n` }];
    return files;
  },
});

export default plain;
```

## Go beyond tokens

<a id="rule-contract-tiers"></a>
This page built a token adapter, `cascade: "tokens"`. A target that takes rules too says `"layers"` (it has the CSS cascade and layers) or `"resolve"` (no cascade: the adapter prints each part's styles), and [reads the rules](contract.md#reading-the-model). The [conformance suite](test-it.md#get-the-conformance-suite) has a form for each of the three.

[Print a component's rules](print-rules.md) takes the next step for a target that reads CSS.

Start with the tokens. A `"layers"` or `"resolve"` adapter that prints only tokens already passes the token form, which makes a good first milestone. It says nothing about your rules until you run their form.

## Publish it

<a id="rule-install-package"></a>
A published adapter is an ordinary package whose default export is the value `defineAdapter` returned. Give it
`@refractkit/core` as a peer dependency with the range it was written against, and name it so people find it. Its users name the package in `use` ([Configure adapters](../configure-adapters.md#rule-install-use)). A small one looks like this:

```txt
acme-plain/
  package.json
  tsconfig.json          type-checks src/ and test/
  tsconfig.build.json    compiles src/ to dist/
  src/index.ts           export default defineAdapter({ … })
  test/tokens.test.ts    the conformance test
```

`package.json`:

```json
{
  "name": "acme-plain",
  "version": "0.1.0",
  "type": "module",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" },
    "./package.json": "./package.json"
  },
  "files": ["dist"],
  "keywords": ["refract-adapter"],
  "engines": { "node": ">=22.18" },
  "scripts": {
    "typecheck": "tsc -p tsconfig.json",
    "build": "tsc -p tsconfig.build.json",
    "test": "vitest run",
    "prepublishOnly": "npm run build"
  },
  "peerDependencies": { "@refractkit/core": "^0.2.4" },
  "devDependencies": {
    "@refractkit/conformance": "^0.2.1",
    "@refractkit/core": "^0.2.4",
    "typescript": "^5.4.2",
    "vitest": "^4.1.10"
  }
}
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "noEmit": true,
    "allowImportingTsExtensions": true,
    "skipLibCheck": true
  },
  "include": ["src", "test"]
}
```

`tsconfig.build.json`:

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "noEmit": false,
    "allowImportingTsExtensions": false,
    "declaration": true,
    "rootDir": "src",
    "outDir": "dist"
  },
  "include": ["src"]
}
```

- **The name** is `@scope/name` or an unscoped name with a dash (`acme-plain`): a bare `plain` is read as a built-in name and refused. The first-party packages carry the keyword `refract-adapter`; use it, so a search for adapters finds yours.
- **The export** is the default. A named export is read only when it is the package's name in camel case (`acmePlain`), so export the adapter as the default (`export default plain;`, as the walkthrough does).
- **The options**: give the adapter an `options` schema ([the spec](contract.md#rule-spec-options)) so the build checks them; without one your users see `config.adapter-unchecked` twice per build, and your README is the only check.
- **`peers` is not `peerDependencies`.** If the files you print import a package, name it in the adapter's [`peers`](contract.md#rule-spec-peers). `@refractkit/core` goes in `peerDependencies` only.
- **The files** have names of their own ([why](#rule-contract-shared-output)).

## Common mistakes

### A kind the adapter does not list

```txt
error[adapter.capability] effects.shadow.card: effects.shadow.card is a shadow token, and the adapter prints color, length, number, string (the instance plain); list shadow in the instance's skip to leave these tokens out, or use an adapter that prints shadow
```

### A message code outside the adapter's namespace

The config is the walkthrough's, `adapters: ["css", { use: "./adapters/plain.ts", name: "plain" }]`, and the adapter reports `ctx.report({ code: "other.thing", … })`. `ctx.report` takes `plain.<name>` for an adapter named `plain`; another code fails the instance.

```txt
error[adapter.failed] adapters[1]: the instance plain failed: ctx.report was given the code "other.thing": use a registered code or one in the adapter's namespace (plain.<name>); check the instance's options, or report it to the adapter's author
```

### A code the adapter does not declare

The adapter reports `ctx.report({ code: "plain.other", … })` and `codes` has no `plain.other`. Your users' builds print the message, and can't set it in `messages`; the [conformance suite](test-it.md#get-the-conformance-suite) fails in your tests. Declare the code:

```txt
[codes] - (adapter): plain reports the code plain.other, which it does not declare: add it to the codes of its defineAdapter ({ "plain.other": { level: "note" } })
```

With no `level` in the report either, there is none to print it at, and the instance fails:

```txt
error[adapter.failed] adapters[1]: the instance plain failed: ctx.report was given no level for plain.other, which plain does not declare: add it to the adapter's codes, or give a level; check the instance's options, or report it to the adapter's author
```

## Next steps

- [Print a component's rules](print-rules.md): Classes, states, modes and widths for a target that reads CSS.
- [The contract](contract.md): Every key of the spec, the call and the model.
- [Test it](test-it.md): Check that the adapter prints what the model holds.
- [Configure adapters](../configure-adapters.md): Several instances, `theme` and `out`.
