# CSS: Helpers and switching themes
<!-- template: guide -->

The CSS adapter writes small typed modules beside the stylesheet: helpers that return a part's class and attributes, and `scope()` to set a mode or a brand on any element.

They check the names for you (a wrong value is a type error) and switch a mode, a brand or a seed after the build, with no CSS to write. They come with the CSS adapter, because they belong to a class-based output; the JSON and DTCG adapters write none. Plain HTML needs no helper ([Start](start.md#quick-start) writes the class by hand); the markup they read is the contract in [the manifest](../every-build.md#the-manifest).

## Quick start

The examples are for an app named `acme-web` (prefix `acme`) with this theme:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: { ladder: "#3b5bdb" }, text: "#1f2937", surface: ["#ffffff", "#0e1117"] },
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

Import the component's module and spread the helper onto the element:

```tsx
import button from "@refract-theme/components/button";

export const Save = () => <button {...button({ kind: "soft" })}>Save</button>;
```

```txt
{"className":"acme-button","data-acme-button-kind":"soft"}
```

<a id="rule-helper-default-axis"></a>
An axis at its default value, or a missing prop, writes no attribute: `button()` is `{ className: "acme-button" }`.

> **Good to know:** `@refract-theme` is an alias `refract init` adds in Next.js and Vite apps; elsewhere import `./refract/theme.css` by its relative path (helper imports too). [Your framework](../../start/your-framework.md) has each framework's line.

## Choose a helper

| Where the markup is written | Call | Section |
| --- | --- | --- |
| JSX (React, Preact) | the component helper, spread: `{...button({ kind: "soft" })}` | [spread a helper](#write-a-parts-class-and-attributes) |
| Vue, Svelte, Lit, Angular | `toAttrs(button({ … }))` for `class` and attributes | [outside JSX](#write-markup-outside-jsx) |
| A server template or an HTML string | `toHtml(button({ … }))` | [outside JSX](#write-markup-outside-jsx) |
| The DOM, from a script | `apply(element, button({ … }))` | [outside JSX](#write-markup-outside-jsx) |
| A script tag, with no bundler | `createHelpers(manifest)` | [`createHelpers`](#use-the-helpers-in-a-script-tag) |
| A mode or a brand on any element | `scope({ … })` | [`scope()`](#set-a-mode-or-a-brand) |
| Plain HTML | no helper: write the class and attributes | [the manifest](../every-build.md#rule-manifest-hand-written) |

## Write a part's class and attributes

<a id="rule-helper-part"></a>
A component's module has a callable default export. `button({ kind: "soft" })` is `button.root({ kind: "soft" })`; the
other parts of a component are on it by name. A helper takes the component's axes as flat props, an optional second
argument of [overrides](#rule-helper-overrides), and returns `{ className, …attributes }` to spread onto the element. A wrong value is a type
error.

<a id="rule-helper-overrides"></a>
The overrides are `instance`, which places a parent's instance part on this component's root
(`button.root({ kind: "solid" }, { instance: rail.itemFilled() })`), and, when the theme lists `utilities`, a CSS property for each class they
print: `button({ kind: "soft" }, { padding: "lg", color: { base: "ink", hover: "brand-600" } })` adds `acme-p-lg`,
`acme-text-ink` and `acme-hover:text-brand-600` after the part's class. The values and conditions are on
[Utility classes](../../theme/utility-classes.md#override-one-part-from-markup).

<a id="rule-helper-classname"></a>
A `className` prop is appended after the part's own classes and never replaces them:
`button({ kind: "solid", className: "wide" })` gives `className: "acme-button wide"`.

<a id="rule-helper-boolean"></a>
An on/off component axis (`axes: { elevated: [true] }`) takes a boolean: `true` writes the attribute with an empty value,
and `false` or a missing prop writes none.

<a id="rule-helper-responsive"></a>
A responsive axis takes a value or a breakpoint map, `size: "sm" | { base?: "sm", md?: "md" }`. `base` writes the plain
attribute and a breakpoint writes its own `-<bp>` attribute.

### Read a part's names and select it

<a id="rule-helper-data"></a>
Data on the helper: `button.root.anchor`, `button.root.className` and `button.root.attributes` (every attribute the part
can carry). A module's own data sits under `$` keys: `button.$axes`, `button.$modes` and `button.$part("root")`. `$part(name)` returns a part's helper by the theme's own name
(`$part("header-cell")`) and warns in development on an unknown name; `lookup(map, name)`, returned by `createHelpers`,
is the same lookup over any map and returns `undefined` for an unknown name.

```tsx
import button from "@refract-theme/components/button";

export const names = [button.root.anchor, button.root.attributes, button.$axes.kind.values];
```

```txt
acme-button ["data-acme-button-kind","data-acme-theme"] ["solid","soft"]
```

<a id="rule-helper-selector"></a>
`selector(part, props?)` returns a CSS selector for a part, for scripts. A default value also matches the missing
attribute. A component counts as its root part.

```ts
import button from "@refract-theme/components/button";
import { selector } from "@refract-theme";

export const soft = selector(button.root, { kind: "soft" });
export const solid = selector(button, { kind: "solid" });
```

```txt
.acme-button[data-acme-button-kind="soft"]
.acme-button:not([data-acme-button-kind]), .acme-button[data-acme-button-kind="solid"]
```

<a id="rule-helper-structure"></a>
A theme with layout columns also has a structure module. `layout.columns.col({ span: { base: 6, md: 4 }, offset: { md: 2 } })`
returns the `acme-col` class with `data-acme-col-span-md="4"` and `data-acme-col-offset-md="2"` (and `base` writes
`data-acme-col-span`), and `layout.container()` returns the container class. A structure's values are attributes, so its
`className` is fixed.

<a id="rule-helper-dev-warnings"></a>
In development an unknown part or value warns and in production it is ignored. Each warning sits behind its own
`process.env.NODE_ENV !== "production"` check, so a bundler's define drops it.

## Write markup outside JSX

### Use `toAttrs`, `toHtml` and `apply`

<a id="rule-to-attrs"></a>
`toAttrs(result)` returns `{ class, …attributes }` for Vue, Svelte, Lit, Angular and attribute builders. It takes a part,
`scope()` or `elements.<name>()` result.

<a id="rule-to-html"></a>
`toHtml(result)` prints an escaped attribute string for templates and server rendering.

<a id="rule-apply"></a>
`apply(element, result)` adds the classes and sets or removes the listed attributes on an element, leaving its other
classes alone. A second call of the same part with other overrides also removes the override classes that its call before added, so `{ padding: "lg" }` then
`{ padding: "sm" }` leaves one of them. The overrides of another part on that element stay, and so does a class the element had before `apply` (from server markup, say).
Pass the helper's result itself: a copy (`{ ...result }`) no longer says which of its classes are overrides, so none is removed.

```ts
import button from "@refract-theme/components/button";
import { apply, toAttrs, toHtml } from "@refract-theme";

const result = button({ kind: "soft" });

export const attrs = toAttrs(result);
export const html = toHtml(result);
export const stop = () => apply(document.querySelectorAll("button")[0]!, result);
```

```txt
{"class":"acme-button","data-acme-button-kind":"soft"}
class="acme-button" data-acme-button-kind="soft"
```

### Use the helpers in a script tag

<a id="rule-create-helpers"></a>
`createHelpers(manifest)` builds the same helpers from the data of `manifest.json`, for script tags, several themes in one
bundle and micro-frontends. It returns `{ components, scope, portalHost, portalProps, lookup, selector, toAttrs, toHtml,
apply }`; each component is callable as its root and carries its parts and the `$` data. The parts and props are not
typed, because the data is read at run time. Overrides work as in the modules when the theme that `createHelpers` is imported from lists
`utilities` too; without them its runtime has no code for them, and it warns in development when the manifest lists some.

```ts
import { createHelpers } from "@refract-theme";

export async function loadHelpers() {
  const manifest: object = await (await fetch("/refract/manifest.json")).json();
  const { components, scope } = createHelpers(manifest);
  return { soft: components["button"]!({ kind: "soft" }), dark: scope({ theme: "dark" }) };
}
```

<a id="rule-create-helpers-no-global"></a>
There is no global `init()` and no provider.

## Set a mode or a brand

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
`elements.<name>(…)` writes the attributes of a global element that has some of its own (`elements` is `{}` when the theme has none), and `portalHost({ scope?, modes? })`
and `portalProps(trigger)` give portalled content the scope and modes of its trigger.

### Keep a mode in a portal

<a id="rule-helper-portal"></a>
A dialog, menu or tooltip that a library renders into `document.body` sits outside the element that set the mode or brand, so it would show the page's default colours. `portalProps(trigger)` reads the nearest scope and mode attributes above the element that opened it and returns them; spread them on the portalled root:

```tsx
import { portalProps } from "@refract-theme";

export const Menu = ({ trigger }: { trigger: HTMLElement | null }) => (
  <div role="menu" {...portalProps(trigger)}>
    …
  </div>
);
```

For a trigger inside `<main data-acme-theme="dark">` it returns the one attribute, and for a trigger with no scope above it, or `null`, an empty object:

```txt
{"data-acme-theme":"dark"}
{}
```

`portalHost({ scope, modes })` writes the same attributes from values instead of from a trigger, for a portal root you create yourself: `portalHost({ modes: { theme: "dark" } })` is `{"data-acme-theme":"dark"}`. `theme`, the other export of `index.js`, is the data the build knew: `name`, `prefix`, `strategy`, `root` and the `layers` in order, for a script that must name a layer or build a selector.

### Set the mode before the first paint

<a id="rule-switch-first-paint"></a>
A saved choice has to be on the element before the page paints, or the page flashes the other colours. With no attribute the sheet already follows the OS, so a script or a server is only for a visitor's own choice. `firstPaint` from `@refractkit/css/first-paint` writes both forms for your theme, so you copy no script by hand. It is a plain function: it prints nothing into `theme.css`.

<!-- docs-check: skip the docs check resolves no @refractkit/css subpath import -->
```ts
import { firstPaint } from "@refractkit/css/first-paint";

const paint = firstPaint({ prefix: "acme", values: ["light", "dark"], nonce: "abc123" });

export const head = paint.scriptTag;
export const html = paint.serverAttribute("dark");
```

`head` is the tag for the `<head>`, before the stylesheet, and `html` the attribute for the root element when the server knows the choice (a cookie):

```txt
<script nonce="abc123">(function(){try{var v=localStorage.getItem("acme-theme");if(["light","dark"].indexOf(v)>-1)document.documentElement.setAttribute("data-acme-theme",v)}catch(e){}})()</script>
data-acme-theme="dark"
```

In React and Next.js a string cannot go into `<head>`, so use the parts: `script` (the source with no tags) and `attribute` (the name). In the root layout, a server component, with the choice read from a cookie:

<!-- docs-check: skip a Next.js root layout; the docs check does not resolve next or the @refractkit/css subpath -->
```tsx
import { cookies, headers } from "next/headers";
import { firstPaint } from "@refractkit/css/first-paint";

const paint = firstPaint({ prefix: "acme", values: ["light", "dark"] });

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const choice = (await cookies()).get("acme-theme")?.value;
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="en" {...(choice === "light" || choice === "dark" ? { [paint.attribute]: choice } : {})}>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: paint.script }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

The script writes `data-acme-theme` from `localStorage` before the first paint; the attribute on `<html>` is the server's answer when a cookie knows the choice. A page with no server uses the script alone.

| `firstPaint` takes | |
| --- | --- |
| `values` | the values the mode has, as the manifest lists them; a stored value outside the list is ignored, and `serverAttribute` throws on one |
| `prefix` | the theme's prefix; `""` writes `data-theme` |
| `mode` | the mode the visitor chooses, `theme` by default |
| `storageKey` | the `localStorage` key, `<prefix>-<mode>` by default (`acme-theme`; `refract-<mode>` with an empty prefix) |
| `nonce` | a CSP nonce, written into `scriptTag`; leave it out without a CSP |

It returns `attribute`, `script` (the source with no tags, for a file or a hash-based CSP), `scriptTag` and `serverAttribute(value)`, which gives an empty string for `undefined` (the system choice). Your switch must write the same storage key; the three-way switch (light, dark, system) is in [Modes: a switch in your app](../../theme/modes.md#a-switch-in-your-app). A brand set at build time, with no script, is in [Brands](../../theme/brands.md#set-a-brand-from-your-app). What the attribute does in the CSS is in [the mode switches](your-css.md#the-mode-switches).

## Change a seed at run time: `retheme`

<a id="rule-retheme"></a>
`retheme(seeds, { selector?, brand? })`, from `@refract-theme/derivations`, re-declares seeds at runtime with no compiler. `seeds`
is a partial raw theme nested as a child theme writes it, and a path that is not a seed is an error that names `extends`
as the fix. It returns `{ css, vars }`: `css` is an `@layer refract.scopes.runtime` rule for the selector (the theme root
by default), which must load after `theme.css`, and `vars` holds the seeds marked `live: true`, for an inline `style`.
In a theme with brands, the seeds are the theme's: every brand reads what a build gives with the new seeds in the theme,
except a brand with its own file.
A seed the brand writes itself keeps the brand's value, also when the brand is on `<html>`; the others move. Of a seed with a
value for each mode, that is each mode value the brand writes: a dark value it leaves to the theme moves with the theme's. To move a
brand's own seed, name the brand in [`brand`](#rule-retheme-brand). The result grows with the brands: each one that reads
other values adds about 0.6 kB of CSS for a ladder of ten steps (under 0.1 kB compressed), and about 0.1 ms.
"What a build gives" is what a child theme or a brand with these seeds gives: a [ladder](../../theme/colors.md) keeps its colour on the
step the theme put it on, so `brand-700` stays the brand colour if it was. The same colour written in the theme itself may take
another step, and the shades around it differ. A ladder over another colour (`base: ref("colors.seed")`) has no colour of its own to
keep: when that colour moves, the step nearest its lightness takes it, as in a child theme. An `anchor` the theme writes stays, and the
shades around it are those of a grey when the new colour is one. A part that fixes a mode ([`sets`](../../theme/modes.md#parts-in-a-mode))
shows the new values of that mode, unless the same element has the mode's attribute, which wins.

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
A [pair](../../start/glossary.md#rule-glossary-pair) is written as in the raw theme, `[default, other]`: the first value
belongs to the mode's default value, the second to its other value (`[light, dark]` for `theme`). One value replaces
both sides. The second also counts where the theme writes no value for the other mode; a value for a breakpoint that holds there
stays as built. Inside a brand that writes the token itself, the brand's value holds in that mode instead. A number the build refuses for a token (an opacity of 3, a duration below 0) is an error here too.

<a id="rule-retheme-widths"></a>
A value the theme writes for a [breakpoint](../../theme/breakpoints.md) (`at`, `when`) stays as built, as in a child theme that
writes only the base value: with `fontSize: { base: 16, at: { md: 18 } }`, `retheme({ typography: { fontSize: { base: 20 } } })`
gives 20 below `md` and 18 from `md` up, and each step of the scale follows the value that holds at that width. The `css` then has
an `@media` block per breakpoint. To move the value of a breakpoint too, use a child theme (`extends`): `at` in the seeds is an
error.

<a id="rule-retheme-brand"></a>
`brand` moves the seeds of one brand of the theme: on an element with the brand's attribute, and below it, each token
reads what a build gives with the same seeds written in that brand. A seed you leave out keeps the brand's value. With a
`selector` too, the rule holds only on and inside the elements it matches. With a `selector` and no `brand`, an element it matches
inside a brand takes the new seed over the brand's own. A brand with its own file (an island) and a
name the theme does not have are errors; for the default brand, leave `brand` out. [An example with its output](../../theme/brands.md#change-a-seed-inside-one-brand)
is on the Brands page. Brands nested in one another are followed for two turns (`ocean` in `forest` in `ocean`), not deeper.

<a id="rule-retheme-order"></a>
In a theme with brands you can add the results in any order, as sheets or as strings in the page head: a brand's result
wins over the page's inside that brand, and one with a `selector` wins over one without. A call does not know the others:
each result is worked out from the built theme. So when the page has a call of its own, repeat its seeds in the call for a
brand or a `selector`, with the new ones over them. Without the repeat, a colour that follows from both (a text colour picked
over a background) is worked out from the theme's old value. A seed in the call replaces the brand's own value, so leave out
of the repeat a seed the brand writes itself. When the page's seeds change, make the other results again.

```ts
import { retheme } from "@refract-theme/derivations";

const page = { colors: { text: "#111827" } };
export const pageCss = retheme(page).css;
// the seeds are nested: merge each group, not the outer objects
export const tenantCss = retheme({ colors: { ...page.colors, brand: "#e8590c" } }, { selector: ".tenant" }).css;
```

<a id="rule-retheme-nested"></a>
Two results with a `selector` have the same weight, and one with a `selector` and a `brand` wins over both. When an element
of one is inside an element of the other, give the result of the inner one last:

```ts
import { retheme } from "@refract-theme/derivations";

const outer = retheme({ colors: { brand: "#e8590c" } }, { selector: ".tenant" });
const inner = retheme({ colors: { brand: "#0369a1" } }, { selector: ".preview" });
export const css = outer.css + inner.css; // .preview is inside .tenant
```

`retheme.apply` does this for you: the inner element wins, whichever call comes last. After you move a re-themed element to
another place in the page, call `apply` again.

<a id="rule-retheme-apply"></a>
`retheme.apply(target, seeds, { brand? })` writes the rule into a stylesheet the page adopts: the selector is `:root` when the target
is `document`, or the target element. It returns a function that removes the sheet. A second `apply` on one target
replaces the first, and it throws without a document. A sheet for a brand and one without stand side by side on one
target: each call replaces only the sheet of the same `brand`.

```ts
import { retheme } from "@refract-theme/derivations";

const remove = retheme.apply(document, { colors: { surface: ["#fffaf0", "#1a1208"] } });
remove();
```

<a id="rule-retheme-server"></a>
For server rendering, print `retheme(seeds).css` in the page head, after `theme.css`. If you store the string, make it again
after an upgrade, after a change of the theme, and when the theme gets its first brand: it fits only the build it came from.

<a id="rule-retheme-vars"></a>
`vars` holds a seed marked `live: true`: its value as a variable you can set inline, with no stylesheet. For a theme whose `colors.brand` ladder is live, `retheme({ colors: { brand: "#e8590c" } }).vars` is:

```txt
{ "--acme-color-brand": "oklch(0.6442 0.1916 41.6866)" }
```

Spread it into an element's `style` and its subtree takes the colour, the shades following in hue and chroma; their lightness, which the build works out from the seed, moves with `css` only. A live seed with a value per breakpoint is not in `vars`, because an inline value would hold at every width: use `css` for it. A theme with no live seed has `vars: {}`.

<a id="rule-derivations-exports"></a>
`derivations.js` also exports `data` and `normalize(colour, seed?)`. `data` is a plain object with what `retheme` works from: the seeds it accepts (`seeds`), each token's variable and its text in each mode (`tokens`), and `prefix`, `names`, `layer`, `rootSize`, `modes`, `scopes`, `resolved`, `ladders` and `scales`. A theme with brands adds `brand` and `brands` (what each brand changes), and one with values per breakpoint adds `widths` (what is another value from each breakpoint on). A token's `text` is one string when every mode has the same, or has a level for each mode in its `dep`, in that order: `{ "": "var(--df-color-red-100)", dark: "var(--df-color-red-700)" }`, where `""` is the text of the mode's default value and of every value not named. `variable` is there once the module has loaded, which fills it in from `names`. `resolved` says how a colour made from another is made, in cells by mode: a cell's colour is its `value`, else the token's text at the cell's modes. In a brand, a cell without a `value` follows from the brand's seeds. `normalize` maps an `{ l, c, h, alpha }` colour into sRGB the way the build does. Both are for a tool or a colour picker that must agree with the build, and are typed in `derivations.d.ts`.

<a id="rule-derivations-read"></a>
To read a text in some modes, the token of a variable, or the declaration the sheet prints in a mode's block:

```ts
import { data } from "@refract-theme/derivations";
import type { Text } from "@refract-theme/derivations";

type Modes = Record<string, string | boolean>;
export const pathOf = new Map(Object.entries(data.tokens).map(([path, token]) => [token.variable, path]));

export function textAt(path: string, at: Modes = {}): string {
  const { dep, text } = data.tokens[path]!;
  return dep.reduce<Text>((t, m) => (typeof t === "string" ? t : (t[String(at[m] ?? data.modes[m]!.default)] ?? t[""]!)), text) as string;
}

export function declaredAt(path: string, at: Modes): string {
  const mode = data.tokens[path]!.dep.find((m) => !(m in at));
  if (mode === undefined) return textAt(path, at);
  const legs = data.modes[mode]!.toggles.map(([value, name]) => [name, declaredAt(path, { ...at, [mode]: value })] as const);
  if (legs.every(([, text]) => text === legs[0]![1])) return legs[0]![1];
  return legs.map(([name, text]) => `var(${name}, ${text})`).join(" ");
}
```

`textAt(path)` is what `:root` declares; `declaredAt(path, { theme: "dark" })` is what the dark block does, with a toggle variable (`--acme-density-compact`) for each value of the other modes the token depends on.

## Override a part's properties

The second argument of a helper takes [utility classes](../../theme/utility-classes.md#override-one-part-from-markup), written as CSS properties, also under a condition (the `states` of a family take a [state](../../reference/values.md#values-states-as)). The two sections below use this theme:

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
| under `hover`, `active`, `pressed`, `disabled` and the other later [states](../../theme/states.md) | keeps it, with no message |
| under a `data-` or `aria-` attribute, or a state such as `first` or `required` | replaces it |
| from a breakpoint or a container size, in a mode, in print or one direction | replaces it |
| by an axis | replaces it for every value of the axis |
| from a variable (`vars`) that any state, width or axis sets, `hover` included | replaces it: the variable is no longer read |

An override under a condition replaces the part's values while its condition holds, and logs nothing. A part that has one value for the property loses nothing, so padding, size, radius and type are quiet in most parts. The message is about the part you call: for an [instance part](../../theme/components.md#make-a-part-out-of-another-component) it does not look at the component that the part sits on. Helpers from `createHelpers` do not give it, since the manifest does not hold what a part loses.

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

## Find the files

<a id="rule-file-index"></a>
`index.js` and `index.d.ts`: `scope`, `elements`, `portalHost`, `portalProps` and the theme data (`theme`), with
`createHelpers`, `toAttrs`, `toHtml`, `apply` and `selector` re-exported.

<a id="rule-file-components"></a>
`components/<name>.js` and `.d.ts`: one module per component, its name in kebab case (`components/icon-button`), so a
bundle ships only the components it imports. `structures/<domain>.js` and `.d.ts` is the same for a domain's generated
owners (`structures/layout`: columns, stacks, grids and the container).

<a id="rule-file-runtime"></a>
`_runtime.js` and `_runtime.d.ts`: the small runtime the modules share (the part helper, `scope`, `selector`, `toAttrs`,
`toHtml`, `apply`, the development warnings) and the types they share. The modules import no other package, so the folder
works from any link or layout. It computes no style.

<a id="rule-file-derivations"></a>
`derivations.js` and `derivations.d.ts`: `retheme` with the data and the colour functions it runs. The build writes them
when the theme derives something (a ladder, a scale, a role, a token another token reads), so a values-only theme has
none. `derivations: false` on the CSS instance turns them off.

## Common mistakes

### A value the axis does not have

The type checker refuses it in your editor; in development the helper also warns and ignores the value, and in production it is ignored.

```txt
Type '"bold"' is not assignable to type 'ButtonKind | undefined'.
[refract] button.root: "bold" is not a value of axis "kind" (solid, soft)
```

### A seed the theme does not have

<a id="rule-retheme-seed-error"></a>
A path that is not a seed throws, naming the path and `extends`:

```txt
retheme: "layout.nope" is not a seed of this theme: only a literal token or a scale's base or ratio moves at runtime: use a child theme (extends)
```

## Next steps

- [Modes](../../theme/modes.md): Declaring a mode, and a switch for it in your app.
- [Brands](../../theme/brands.md): Declaring a brand and setting it.
- [What every build writes](../every-build.md#the-manifest): The manifest the helpers read.
- [Start](start.md): The stylesheet, without a helper.
