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
