# @theme-registry/adapter-conformance (private, M1.T4.S15; published with M2.1)

The token-tier conformance suite: one run checks that an output adapter prints what the model holds. It builds the fixtures (the worked example, a two-mode theme, an every-kind theme, an external-value theme, a name clash)
with your adapter beside a probe, and compares your files with `core.values()` and `core.entryAt()`. You write one function, `read`, that turns your files back into values.

```ts
import { describeConformance } from "@theme-registry/adapter-conformance/vitest";
import { myAdapter } from "../src/index.ts";

// a flat JSON file { "<path>": { value, modes: [{ combo, value }] } }: a complete reader
const read = (files, env) => {
  const doc = JSON.parse(String(files["tokens.json"]));
  return {
    names: () => Object.keys(doc),                       // the token paths your files hold
    name: (p) => (doc[p] ? p : undefined),               // the name as you print it
    value(p, combo) {                                    // combo: only the modes named; {} = defaults
      const t = doc[p];
      if (!t) return undefined;
      const hit = t.modes?.find((m) => Object.entries(m.combo).every(([k, v]) => (combo[k] ?? env.modes[k].default) === v));
      return { type: "text", text: String(hit ? hit.value : t.value) };   // see ReadValue
    },
  };
};
describeConformance(myAdapter, read);
```

`./readers` has two readers you can reuse: `readJson` (DTCG 2025.10 shapes, `theme.json`) and `readCssVariables` (custom properties with the cascade emulated; a stopgap until the check runs in a browser, ADR 0010 d10),
plus `scalar(kind, text)` for CSS-like text. `runTokenConformance(options)` returns `{ failures, counts, skipped }` for any test runner.

## Rules

- **Units.** A length is read in the unit core holds (`rem` stays `rem`, never converted); a time in ms; a shadow's fields in px. Zero may be a bare `0`. Numbers compare to 1e-4, absolute, after the unit.
- **Colours.** Hex output (6 or 8 digits): within 1 per 8-bit channel, alpha within 1/255. Any other form: within 0.05 dE (the colour module's OKLab, x100), alpha within 1e-4. A reader whose text is rounded (JSON's 4-decimal components) sets `lossy: true` and is compared like hex.
- **Defaults and `{}`.** `value(path, {})` is the token at the defaults of every mode. A combination names only some modes; the others are at their defaults (`env.modes`, or read from your own files).
- **Easing** is `{ type: "easing", bezier: [4 numbers] }` or text; keywords and `cubic-bezier(...)` compare as numbers. **Font family** is `{ type: "fontFamily", names }`: a list, quotes are spelling.
- **`opaque`** says a value is there and you can't read its shape: presence only, counted in `presenceOnly` (gradient, transition, animation, keyframes today).
- **`undefined`, not a throw.** `value` returns undefined when your files print no value (it is a failure for a known value, required for an unknowable one). `name` returns the name as printed; with `expectedName(path, core, env)` it must equal it (the CSS adapter passes `core.variableName`). Printed names must be unique.
- **`names()`** lists what your files hold; a path the model does not have is a ghost and fails. **`alias?(path)`** is checked against the model's alias when it returns one.
- **Kinds.** An out-of-kind token makes core refuse the instance (ADR 0010 d10), so the suite builds with `skip` set to every kind outside your `kinds` and lists each in `skipped`; a separate check pins core's refusal.
- **Unknowable** values (token adapters, `cascade: "tokens"`): core reports them (`adapter.unknowable`), your files hold no value. Under a combination, an unknowable value is listed in `skipped`.
- **Isolation, determinism, clash.** Stubs that stop "not built yet" or fail sit beside your instance and it prints the same files; two builds print equal bytes; two paths with one kebab form yield core's `name.clash`. A failure says whether your adapter or core is at fault.
- Not checked yet: responsive values (`when`), M1.T6.S7. `only: [...]` runs some checks.

## The layers form (M1.T6.S16)

For an adapter that prints CSS (`capabilities.cascade: "layers"`; any other value is an error). `layersConformance({ adapter, run, fixtures? })` builds each fixture with your adapter, makes pages from the manifest's class and attribute names and asks `run` for the computed style of every probe. The fixtures default to the suite's own (`layersFixtures()`: the golden with its island, a moded part rule, a conditioned `sets` part as a brand mode and as an island).

What is read: every part inside its root and `requires` ancestors, in its defaults, each axis value, each state, an axis with a state, two states (and a native `disabled`), each mode value alone, with an axis, a state or another mode (on one element, nested both ways, the nearest attribute winning), a mode on an island's own element, an OS-bound mode with no attribute and with one (emulated), reduced motion, each island scope read against the child as its own root, and the global elements. The oracle is the model's query (`resolve()` of `@theme-registry/refract/query`), never your adapter's print. A value is compared with what the same engine computes for the model's literal on a bare sibling (same parent, the probe's font size and colour), so units and spellings are not part of the comparison; colours are compared within the token form's tolerance (0.05 dE, alpha 1e-4). Inherited properties are compared too.

`run` is the browser half: it renders the page under `page.emulate`, reaches each probe's states (hover, a pressed mouse, focus) and evaluates `readProbeInPage` (exported; it holds what runs in the page), so it only drives a browser. `@theme-registry/adapter-conformance/playwright` exports `layersRunner(engine)` for Chromium, Firefox and WebKit; `playwright-core` is an optional peer, used only by that subpath, which stays private-surface until M2.1. A state a runner cannot reach fails the run.

A fixture is `{ name, theme, islands?, parts?, known? }`. `known` lists divergences your record states, each `{ scope?, part, context, property, got, why }` with the observed value pinned: a failure that equals one is reported in `report.known`; one that stops happening, or computes another value, fails. The report is `{ failures, known, counts, skipped }`; `skipped` says what was not compared and why: `has`, breakpoints and containers (not driven), a direction, forced colors (not emulated), properties the model does not set but the adapter prints (undeclared), values with no CSS spelling (named by property), inherited values are read.
