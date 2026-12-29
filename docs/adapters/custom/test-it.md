# Test it
<!-- template: guide -->

Two ways to check an adapter: a quick build of a theme in a script, and the conformance suite, which compares everything your adapter prints with what the model holds.

Use them once an adapter prints something you do not want to check by eye: a wrong value in one mode, or a token that goes missing, shows up as a failing line. The conformance suite is the package `@refractkit/conformance`: install it next to your adapter and run it with your test runner.

## Quick start

A quick check with `build()`:

<a id="rule-contract-test"></a>
Test an adapter without installing it: the programmatic `build()` takes a third argument, `{ adapters }`, that maps the names in the config to adapter objects (a name needs a hyphen, as a package name has), and returns each instance's files as text in `outputs`. This script builds a two-colour theme with a tiny adapter of its own and prints the file:

```ts
import { defineAdapter, isColor } from "@refractkit/core/adapter";
import { build } from "@refractkit/core/build";

const plain = defineAdapter({
  name: "plain",
  capabilities: { kinds: ["color"], cascade: "tokens" },
  print(model, core) {
    const lines = core.values(model).flatMap((t) => (t.value !== undefined && isColor(t.value) ? [`${t.path} = ${core.spell(t.value, "hex")}`] : []));
    return [{ path: "tokens.txt", contents: `${lines.join("\n")}\n` }];
  },
});

const result = await build(
  { format: 2, colors: { brand: "#3b5bdb", surface: ["#ffffff", "#0e1117"] } },
  { prefix: "acme", adapters: ["refract-plain"] },
  { adapters: { "refract-plain": plain } },
);
console.log(result.outputs["refract-plain"]?.["tokens.txt"]);
console.log(result.messages.map((m) => m.code));

const empty = await build({ format: 2 }, { prefix: "acme", adapters: ["refract-plain"] }, { adapters: { "refract-plain": plain } });
console.log(empty.messages.map((m) => m.code));
```

```txt
colors.brand = #3b5bdb
colors.surface = #ffffff

[ 'build.implied' ]
[]
```

The second run is a theme with no tokens: it builds with no message, so an adapter that has something to say about an empty theme (as `plain.empty` does in [Write an adapter](write-an-adapter.md)) would show its code there.

<a id="rule-install-object"></a>
The programmatic `build()` of `@refractkit/core/build` takes `{ adapters: { name: adapterObject } }` as its third argument, so a test or a tool runs an adapter without installing it. `result.messages` holds the build's messages, so a test can assert that the adapter's own message (`plain.empty` in [Write an adapter](write-an-adapter.md)) is there, or that no error is.

This shows that an adapter prints and what it prints. It does not show that the values are right in every mode, which is what the suite is for.

## Compare the adapter with the model

### Get the conformance suite

<a id="rule-conformance-install"></a>
The suite is the package `@refractkit/conformance` (Node 22.18 or later). Install it as a dev dependency, with `vitest` for the token form; `@refractkit/core` is its peer, the one your adapter is written against:

```sh
pnpm add -D @refractkit/conformance vitest
```

`playwright-core` and the browsers are only for the layers form (see [Check an adapter that prints CSS](#check-an-adapter-that-prints-css)).

<a id="rule-conformance-suite"></a>
What it checks: the suite says what "the same theme in every format" means for a third-party adapter. It has one form for
each value of `cascade`, all on the same fixtures: `"tokens"` compares every printed token value, per mode combination,
with the model's; `"layers"` renders the output in a browser and compares computed styles with the fixtures' expected
winners; `"resolve"` compares the adapter's printed styles per context.

<a id="rule-conformance-status"></a>
The `"tokens"` and `"layers"` forms are built. The `"resolve"` form is not built yet.

### Run the token form on your adapter

The token form builds its fixtures with your adapter, beside a probe that reads the model. The fixtures are the worked example, a two-mode theme, a theme with every kind of value, a theme with values only the app knows (an external value) and a theme with a name clash. You write one function, `read`, that turns your files back into values. Put a test file next to your adapter; for the `plain` adapter of [Write an adapter](write-an-adapter.md), whose file has a line `<path> = <value>` and `<path> [<mode>=<value>] = <value>` for a value that changes in a mode:

<!-- docs-check: skip imports the published suite and the adapter file of the page, which the docs check does not install -->
```ts
// test/plain.test.ts
import { describeConformance } from "@refractkit/conformance/vitest";
import type { Read } from "@refractkit/conformance/vitest";
import { scalar } from "@refractkit/conformance/readers";
import { plain } from "../src/plain.ts";

const read: Read = (files, env) => {
  const tokens = new Map<string, { value: string; modes: { combo: Record<string, string>; value: string }[] }>();
  for (const line of String(files["tokens.txt"] ?? "").split("\n")) {
    const m = line.match(/^(\S+)(?: \[(.*?)\])? = (.*)$/);
    if (!m) continue;
    const [, path, combo, value] = m as unknown as [string, string, string | undefined, string];
    const t = tokens.get(path) ?? { value: "", modes: [] };
    if (combo === undefined) t.value = value;
    else t.modes.push({ combo: Object.fromEntries(combo.split(",").map((p) => p.split("="))) as Record<string, string>, value });
    tokens.set(path, t);
  }
  return {
    names: () => tokens.keys(),                  // the token paths your files hold
    name: (p) => (tokens.has(p) ? p : undefined), // the name as you print it
    value(p, combo) {                            // combo names only some modes; the others are at their defaults
      const t = tokens.get(p);
      if (!t) return undefined;
      const hit = t.modes.find((m) => Object.entries(m.combo).every(([k, v]) => String(combo[k] ?? env.modes[k]?.default) === v));
      const text = hit ? hit.value : t.value;
      return text === "" ? undefined : scalar(env.kinds[p]!, text);   // nothing printed: undefined, not a throw
    },
  };
};

describeConformance(plain, read);
```

```sh
pnpm exec vitest run test/plain.test.ts
```

A passing run reports the test as passed. A wrong adapter fails with one line for each difference, naming the fixture, the token and who is at fault (the adapter, or core); [Common mistakes](#common-mistakes) shows two.

### See what it checks

- Every token the model holds is in your files, with the right value at the defaults and in every combination of modes, and no file holds a token the model does not have (a ghost).
- Printed names are unique, and two builds print equal bytes.
- An adapter that lists only some `kinds` passes: core refuses the tokens outside them, and the suite builds with `skip` set to those kinds and lists each as skipped. The adapter above lists four, so the shadows, times and easings are skipped, not failed.
- A value the model cannot know (one that reads `{ external }`, or a variable) is listed in your files but holds no value: `read` returns `undefined` for it. A value printed there is a failure.
- A stub adapter that fails, or that is not built yet, beside yours does not stop it from printing the same files.
- Colours compare within one 8-bit channel when your text is hex, and within 0.05 dE in any other form; numbers compare to 1e-4 after the unit; a length is read in the unit core holds, so `rem` stays `rem`.

<a id="rule-conformance-token"></a>
The suite's README lists every rule, the value shapes `read` may return (`color`, `length`, `time`, `number`, `text`, `easing`, `fontFamily`, `shadow`, and `opaque` for a value you can print but not read back), and the readers it ships for the JSON and the CSS adapters.

This form does not read a token value that changes at a breakpoint (`at`, `when` on a token): it compares what the files hold per mode. The layers form below reads the rules of parts at breakpoints, containers, `has` and forced colors; a part value that reads such a token is a known gap there. Each form's report says what it skipped and why.

### Check an adapter that prints CSS

An adapter with `cascade: "layers"` has a second form, `layersConformance`, which asks a browser. It builds each fixture with your adapter, makes pages from the manifest's class and attribute names, and compares the computed style of every part, in every state, mode and scope, with what the model says should win. It also checks four condition kinds: breakpoints (a viewport width below and at each edge of an `at` rule), containers (an inline size below and at each edge of a container rule), `has` (a descendant that carries what the rule names, and one that does not) and forced colors (Chromium, Firefox and WebKit emulate `forced-colors: active`; a runner whose engine cannot says so in the report instead of passing). Pages render at 1280 px wide unless a probe sets `viewportWidth` (`DEFAULT_WIDTH`, exported): a runner of your own must do the same, and set `viewportWidth`, `forcedColors` and the size of each `sized` element (`contentWidthInPage`) when a probe asks. An edge is read where the rest of its rule holds (its mode, state, axis and env), so a wrong edge fails. `dir` and the other `env` names are not driven, and the report lists them. Its runner drives Chromium, Firefox and WebKit through `playwright-core`, which is an optional peer; install `playwright-core` and the browsers once (`pnpm add -D playwright-core`, then `pnpm exec playwright-core install chromium firefox webkit`), import `layersRunner` from `@refractkit/conformance/playwright` and pass `run: layersRunner("chromium")`. The suite's README has a full test. Use it when your adapter prints rules; a token adapter does not need it.

## Common mistakes

### An adapter name with no hyphen

The `adapters` list takes names a package could have, so a bare `plain` is read as a built-in adapter. The same check runs on a config file and on the `adapters` a script passes to `build`:

```ts config fails shape.pattern
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: ["plain"],
} satisfies RefractConfig;
```

```txt
error[shape.pattern] adapters[0]: "plain" is not an adapter; the built-in adapters are css, scss, styled-components, json, dtcg, react-native, swift, kotlin; a package is written @scope/name, or a name with a dash
```

### A value that differs from the model

The conformance suite names the fixture, the token and who is at fault. With the length in `plain` printed one too large:

```txt
[default] worked-example typography.fontSize (adapter): at the defaults: 1rem vs 2rem
[default] worked-example typography.fontSize.xs (adapter): at the defaults: 0.625rem vs 1.625rem
```

## Next steps

- [Write an adapter](write-an-adapter.md): The adapter used on this page.
- [The contract](contract.md): What an adapter is checked against.
- [Configure adapters](../configure-adapters.md): The adapter in a project's config.
