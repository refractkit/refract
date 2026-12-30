# @refractkit/conformance

The conformance suite for Refract output adapters. It builds a set of themes with your adapter and checks that the files it prints say what the model holds.

- **Token form** (`runTokenConformance`, `describeConformance`): the files are read back (you write one `read` function) and compared with `core.values()` and `core.entryAt()`: every token, in every mode combination and at every breakpoint it changes at, with its name, unit and colour tolerance. No browser.
- **Layers form** (`layersConformance`): for an adapter that prints CSS. The files are loaded in a real browser and every part's computed style is compared with the model's `resolve()`. It needs `playwright-core` and installed browsers.
- **Resolve form**: coming with React Native.

## Install

Requires Node >= 22.18.

```sh
pnpm add -D @refractkit/conformance vitest
# the layers form only:
pnpm add -D playwright-core && npx playwright-core install chromium firefox webkit
```

`@refractkit/core` is a peer dependency (the one your adapter is written against). `vitest` and `playwright-core` are optional peers: install the one your form uses.

## A ten-line adapter test (token form, vitest)

```ts
// test/conformance.test.ts
import { describeConformance } from "@refractkit/conformance/vitest";
import { readJson } from "@refractkit/conformance/readers";
import { json } from "@refractkit/json";   // your adapter goes here

// readJson reads theme.json; `instance` is the adapter's config (options): the JSON adapter prints its modes with `modes: true`
describeConformance(json, readJson, { instance: { modes: true } });
```

With your own format, `read` turns your files back into values:

```ts
import { describeConformance } from "@refractkit/conformance/vitest";
import type { Read } from "@refractkit/conformance/vitest";
import { myAdapter } from "../src/index.ts";

// a flat JSON file { "<path>": { value, modes: [{ combo, value }], when: [{ condition, combo?, value }] } }: a complete reader
const read: Read = (files, env) => {
  const doc = JSON.parse(String(files["tokens.json"]));
  return {
    names: () => Object.keys(doc),                       // the token paths your files hold
    name: (p) => (doc[p] ? p : undefined),               // the name as you print it
    value(p, combo) {                                    // combo: only the modes named; {} = defaults
      const t = doc[p];
      if (!t) return undefined;
      const holds = (c = {}) => Object.entries(c).every(([k, v]) => (combo[k] ?? env.modes[k].default) === v);
      // env.when: asked at exactly a `when` entry you printed (min and max as core gave it); the entry for it whose modes hold, more modes first
      const at = env.when;
      const w = at && t.when?.filter((e) => e.condition.min === at.min && e.condition.max === at.max && holds(e.combo)).sort((a, b) => Object.keys(b.combo ?? {}).length - Object.keys(a.combo ?? {}).length)[0];
      const hit = w ?? t.modes?.find((m) => holds(m.combo));
      return { type: "text", text: String(hit ? hit.value : t.value) };   // see ReadValue
    },
  };
};
describeConformance(myAdapter, read);
```

`@refractkit/conformance/readers` has two readers you can reuse: `readJson` (DTCG 2025.10 shapes, `theme.json`) and `readCssVariables` (custom properties with the cascade emulated), plus `scalar(kind, text)` for CSS-like text.
`runTokenConformance(options)` returns `{ failures, counts, skipped }` for any test runner (`lines(report)` turns the failures into one line each). The fixtures (the worked example and six small themes: two modes, every kind, external values, brands, islands, responsive values) are bundled in the package.

## What a fixture asks

`fixtures()` returns the fixtures and `expected(fixture)` what each is checked against, from the model (`core.values()` and `core.entryAt()`), typed `Expected`: every token's `value` at the defaults, `modes` per combination, `when` per width.

```ts
import { expected, fixtures } from "@refractkit/conformance";

const responsive = (await fixtures()).find((f) => f.name === "responsive")!;
const dense = (await expected(responsive)).tokens.find((t) => t.path === "layout.spacing.dense");
// value: 16px; modes: [{ combo: { density: "cozy" }, value: 16px }, { combo: { density: "compact" }, value: 8px }]
// when:  [{ condition: { kind: "at", min: 768, unit: "px" }, value: 20px },
//         { condition: { kind: "at", min: 768, unit: "px" }, combo: { density: "compact" }, value: 10px },
//         { condition: { kind: "at", min: 1024, unit: "px" }, combo: { density: "compact" }, value: 12px }]
// (each value is core's typed value: { kind: "length", value: 16, unit: "px" })
```

A failing run names the fixture, the token and who is at fault (your adapter, or core):

```txt
[default] worked-example typography.fontSize (adapter): at the defaults: 1rem vs 2rem
```

## Rules

- **Units.** A length is read in the unit core holds (`rem` stays `rem`, never converted); a time in ms; a shadow's fields in px. Zero may be a bare `0`. Numbers compare to 1e-4, absolute, after the unit.
- **Colours.** Hex output (6 or 8 digits): within 1 per 8-bit channel, alpha within 1/255. Any other form: within 0.05 dE (the colour module's OKLab, x100), alpha within 1e-4. A reader whose text is rounded (JSON's 4-decimal components) sets `lossy: true` and is compared like hex.
- **Defaults and `{}`.** `value(path, {})` is the token at the defaults of every mode. A combination names only some modes; the others are at their defaults (`env.modes`, or read from your own files).
- **Easing** is `{ type: "easing", bezier: [4 numbers] }` or text; keywords and `cubic-bezier(...)` compare as numbers. **Font family** is `{ type: "fontFamily", names }`: a list, quotes are spelling.
- **`opaque`** says a value is there and you can't read its shape: presence only, counted in `presenceOnly` (gradient, transition, animation, keyframes today).
- **`undefined`, not a throw.** `value` returns undefined when your files print no value (it is a failure for a known value, required for an unknowable one). `name` returns the name as printed; with `expectedName(path, core, env)` it must equal it (the CSS adapter passes `core.variableName`). Printed names must be unique.
- **`names()`** lists what your files hold; a path the model does not have is a ghost and fails. **`alias?(path)`** is checked against the model's alias when it returns one.
- **Kinds.** An out-of-kind token makes core refuse the instance, so the suite builds with `skip` set to every kind outside your `kinds` and lists each in `skipped`; a separate check pins core's refusal.
- **Unknowable** values (token adapters, `cascade: "tokens"`): core reports them (`adapter.unknowable`), your files hold no value. Under a combination, an unknowable value is listed in `skipped`.
- **Isolation, determinism, clash.** Stubs that stop "not built yet" or fail sit beside your instance and it prints the same files; two builds print equal bytes; two paths with one kebab form yield core's `name.clash`. A failure says whether your adapter or core is at fault.
- **Responsive values** (`at`, `when` on a token; breakpoints only, a container query lives on a part). The suite asks exactly the conditions `core.values()` gave you: for each `when` entry it makes a reader with `env.when` set to the entry's `condition` (`{ kind: "at", min?, max?, unit: "px" }`, `max` exclusive) and asks the token under the modes the entry names (the others at their defaults). Answer with the entry of your files for this range; matching `min` and `max` exactly is enough. A wrong value fails `[when]` with the token, the range and the modes; when the answer is the value with no width the line adds that the adapter did not print the entry or the reader does not read `env.when`. Each token is also asked at the other ranges between the fixture's breakpoints, at the defaults, and the answer must be the base or the model's value at that width (`core.valueAt(model, path, {}, { width })`; an exact-match reader answers the base and passes); anything else is an override the model does not have. A reader that drops what it cannot read can list it in `TokenReader.problems()`; each is reported `query form not read: …`. The shipped readers read `@media` width queries (CSS; `min-width`, `max-width`, `<`, `<=`, `>=`, `>`, reversed and range forms, comma lists) and `responsive` entries (JSON).
- **Codes.** Every code your adapter reports through `ctx.report` in its own area is declared in its `codes`, and reported at the declared level (leave `level` out and it is). The check is `codes` in the token form, and one line per fault in the layers form; a build only prints an undeclared code.
- `only: [...]` runs some checks.

## The layers form

```ts
// test/layers.test.ts (install playwright-core and the browsers first)
import { expect, it } from "vitest";
import { layerLines, layersConformance } from "@refractkit/conformance";
import { layersRunner } from "@refractkit/conformance/playwright";
import { myCssAdapter } from "../src/index.ts";

it.each(["chromium", "firefox", "webkit"] as const)("computed styles match the model in %s", async (engine) => {
  const report = await layersConformance({ adapter: myCssAdapter, run: layersRunner(engine) });
  expect(layerLines(report)).toEqual([]);
}, 120_000);
```

For an adapter that prints CSS (`capabilities.cascade: "layers"`; any other value is an error). `layersConformance({ adapter, run, fixtures? })` builds each fixture with your adapter, makes pages from the manifest's class and attribute names and asks `run` for the computed style of every probe. The fixtures default to the suite's own (`layersFixtures()`: the golden with its island, a moded part rule, a conditioned `sets` part as a brand mode and as an island, one theme with breakpoints, containers, `has` and forced colors, and one with a utility class for every band). 

What is read, per kind. The oracle is the model's query (`resolve()` of `@refractkit/core/query`), never your adapter's print. Every part is read inside its root and `requires` ancestors, and each island scope against the child as its own root.

| Kind | What a probe is | Set through |
| --- | --- | --- |
| Defaults, axes, states | the defaults, each axis value, each state, an axis with a state, two states (and a native `disabled`) | the markup; hover, a pressed mouse and focus by the runner |
| Modes | each mode value alone, with an axis, a state or another mode (on one element, nested both ways, the nearest attribute winning), a mode on an island's own element | attributes |
| OS-bound modes, reduced motion | the OS value with no attribute and with one; `reduced-motion` | `page.emulate` |
| Breakpoints (`at`) | a viewport whole px below and at each edge of a range (a fractional edge takes `ceil`) | `page.emulate.viewportWidth` |
| Containers (`container`) | a content inline size below and at each edge, on the element that establishes the container or on its anchor class | `probe.sized`: the elements and the width the page must hold |
| `has` | a descendant that carries the rule's state, axis or aria (each member of a state `any`), and one that does not; a part whose rules all read a descendant (`requires.has`) always has one | the markup; a pointer state, or an axis the descendant does not carry, is a skip row |
| Forced colors | the `forced-colors` rule of a part, on its non-colour properties (the engine forces colours on both sides) | `page.emulate.forcedColors` |
| Global elements | the plain `globals` rules on a type selector | the markup |

An edge of `at`, `container` or `has` is read where the rest of its rule holds (its modes, states, axes and env); a rule that also reads aria, data, `within` or a pseudo-element gets a skip row naming it. A value is compared with what the same engine computes for the model's literal on a bare sibling (same parent, the probe's font size and colour), so units and spellings are not part of the comparison; colours are compared within the token form's tolerance (0.05 dE, alpha 1e-4). Inherited properties are compared too.

Pages render at 1280 px wide unless `viewportWidth` is set (`DEFAULT_WIDTH`, exported); the oracle reads every probe at that width, so a runner of your own must render at it. A runner also sets the viewport and the container sizes it is asked for and verifies them (`matchMedia`; `contentWidthInPage` for a `probe.sized` element): a size it cannot hold is reported `unreached` with the size it found, not read. An engine that cannot emulate forced colors returns readings with `skip` naming it.

`run` is the browser half: it renders the page under `page.emulate`, reaches each probe's states (hover, a pressed mouse, focus) and evaluates `readProbeInPage` (exported; it holds what runs in the page), so it only drives a browser. `@refractkit/conformance/playwright` exports `layersRunner(engine)` for Chromium, Firefox and WebKit; `playwright-core` is an optional peer, used only by that subpath. A state a runner cannot reach fails the run.

A fixture is `{ name, theme, islands?, parts?, known? }`. `known` lists divergences your record states, each `{ scope?, part, context, property, got, why }` with the observed value pinned: a failure that equals one is reported in `report.known`; one that stops happening, or computes another value, fails. The report is `{ failures, known, counts, skipped }`; `skipped` says what was not compared and why: a direction (`dir`) and the other `env` names (not emulated), a global element rule under a condition and a structural rule under `at` (only plain globals and parts are read), a `has` that a nested instance also matches, a `within` read with `has` (not modelled), properties the model does not set but the adapter prints (undeclared), values with no CSS spelling (named by property), inherited values are read.

### Utility classes

In a theme with `utilities` a part is also read with one utility class on it. A printer must put each class in its band's layer, `refract.<band>.utilities`, and a class under `reduced-motion:`, `forced-colors:` or `more-contrast:` in `refract.env.utilities`. So a class wins over the part's rules of its own band and lower, loses to the part's rules of a later band, and a setting's class wins over all of them. A failure names the class, its band and layer, and the rule of the part it must beat or lose to.

- One class is read per condition made of states or a visitor's setting; where the part has rules under a setting, a second one on a property none of them sets. A class under another condition (a width, a container, a mode, `data-`) is counted as skipped.
- A mixin's class (`utilities.mixins`) has several rules, one per condition. It is read whole, once for each of its conditions, and a later rule of the class wins over an earlier one. One with a condition the pages do not set up is counted as skipped.
- The class is one whose property the part sets, with a value the part does not spell for it, so a wrong layer shows. A part with no such class is counted as skipped.
- Inside an island the root's classes are read. A class only the island's theme has is not: an island's file prints no utility classes.
- An adapter with `capabilities.utilities: false`, or an instance that skips `utilities`, is not read with any, and the report says so.
- **The order among utility classes is not read.** Each probe has one class, so a printer that puts `lg:` before `md:`, or `px-` before `p-`, inside the right layer passes. To check it, print the classes in the order of the model's utility rules (`Rule.order` of the rules with `owner.kind: "utility"`, a later one wins), and compare the order of the classes in each of your layers with it.
