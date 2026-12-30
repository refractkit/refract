# Test it
<!-- template: guide -->

Two ways to check an adapter: a quick build of a theme in a script, and the conformance suite, which compares everything your adapter prints with what the model holds.

Use them once an adapter prints something you do not want to check by eye: a wrong value in one mode, or a token that goes missing, shows up as a failing line. The conformance suite is the package `@refractkit/conformance`: install it next to your adapter and run it with your test runner.

## Quick start

A quick check with `build()`:

<a id="rule-contract-test"></a>
Test an adapter without installing it: the programmatic `build()` takes a third argument, `{ adapters }`, that maps the names in the config to adapter objects (a name needs a hyphen, as a package name has), and returns each instance's files as text in `outputs` (core's own, such as `manifest.json`, are in `files`). This script builds a two-colour theme with a tiny adapter of its own and prints the file:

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
All three forms are built, and each fails an adapter whose `capabilities` has a key core does not know ([why](contract.md#rule-spec-unknown-capability)). The `"resolve"` form (`resolveConformance`) is experimental until the React Native adapter ships.

### Run the token form on your adapter

The token form builds its fixtures with your adapter, beside a probe that reads the model. The fixtures are the worked example, a two-mode theme, a theme with every kind of value, a theme with values only the app knows (an external value), a theme with brands, a theme with islands and a theme with values that change at a breakpoint; a theme with a name clash checks core's refusal. You write one function, `read`, that turns your files back into values. Put a test file next to your adapter. The `plain` adapter of [Write an adapter](write-an-adapter.md) is the one tested here. It prints a line `<path> = <value>`, `<path> [<mode>=<value>] = <value>` for a value that changes in a mode and `<path> @<min>-<max> [<mode>=<value>] = <value>` for a value that changes at a width (`t.when`: the bounds in px, `max` exclusive, and the modes the entry names), and this reader passes every default fixture with it.

Its reader:

<!-- docs-check: skip imports the published suite and the adapter file of the page, which the docs check does not install -->
```ts
// test/plain.test.ts
import { describeConformance } from "@refractkit/conformance/vitest";
import type { Read } from "@refractkit/conformance/vitest";
import { scalar } from "@refractkit/conformance/readers";
import { plain } from "../src/plain.ts";

type Entry = { combo: Record<string, string>; value: string; min?: number; max?: number };
const read: Read = (files, env) => {
  const tokens = new Map<string, { value: string; modes: Entry[]; when: Entry[] }>();
  for (const line of String(files["tokens.txt"] ?? "").split("\n")) {
    const m = line.match(/^(\S+)(?: @(\d*)-(\d*))?(?: \[(.*?)\])? = (.*)$/);
    if (!m) continue;
    const [, path, min, max, combo, value] = m as unknown as [string, string, string | undefined, string | undefined, string | undefined, string];
    const t = tokens.get(path) ?? { value: "", modes: [], when: [] };
    const e: Entry = { combo: Object.fromEntries((combo ?? "").split(",").filter(Boolean).map((p) => p.split("="))), value, ...(min && { min: Number(min) }), ...(max && { max: Number(max) }) };
    if (min !== undefined) t.when.push(e);
    else if (combo === undefined) t.value = value;
    else t.modes.push(e);
    tokens.set(path, t);
  }
  // combo names only some modes; the others are at their defaults
  const holds = (e: Entry, combo: Record<string, string | boolean>) => Object.entries(e.combo).every(([k, v]) => String(combo[k] ?? env.modes[k]?.default) === v);
  return {
    names: () => tokens.keys(),                  // the token paths your files hold
    name: (p) => (tokens.has(p) ? p : undefined), // the name as you print it
    value(p, combo) {
      const t = tokens.get(p);
      if (!t) return undefined;
      // env.when: the suite asks at a width; of the lines that hold there, the one naming the most modes wins, then the last
      const w = env.when?.min ?? 0;
      const atWidth = env.when && t.when.filter((e) => (e.min ?? 0) <= w && w < (e.max ?? Infinity) && holds(e, combo))
        .reduce<Entry | undefined>((a, b) => (a && Object.keys(a.combo).length > Object.keys(b.combo).length ? a : b), undefined);
      const hit = atWidth ?? t.modes.find((m) => holds(m, combo));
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

### Test an adapter that prints Less or Sass

<a id="rule-conformance-compile"></a>
The suite reads `.css` files only. Wrap your adapter in the test, compile what it prints, and give the suite the wrapper. This one is for Less (`pnpm add -D less`):

<!-- docs-check: skip imports the less package and the adapter's own file, which the docs check does not install -->
```ts
// test/compile.ts
import { defineAdapter } from "@refractkit/core/adapter";
import less from "less";
import adapter from "../src/index.ts";

export default defineAdapter({
  ...adapter,
  async print(model, core, ctx) {
    const files = await adapter.print(model, core, ctx);
    const sources = files.filter((f) => f.path.endsWith(".less"));
    return Promise.all(sources.map(async (f) => ({ path: f.path.replace(/\.less$/, ".css"), contents: (await less.render(String(f.contents))).css })));
  },
});
```

A file that `@import`s another needs both on disk before `less.render`. Sass works the same way, with `compileString` from `sass`.

> **Warning:** Less drops the comma of an empty fallback: `var(--_,)` comes out as `var(--_)`, and the mode switches stop working. Write it as a string, `@off: ~"var(--_,)";`. Check the compiled CSS, not only your source.

### Read back names that lose the path

<a id="rule-conformance-names"></a>
`names()` answers with token paths. If your format prints `colorsBrand` for `colors.brand`, you can't split the name back into a path. Go the other way: name every path the model holds, which is `Object.keys(env.kinds)`, with the function `print` uses, and look your printed names up:

```ts
const nameOf = (path: string): string => path.replace(/[.-](\w)/g, (_, c: string) => c.toUpperCase());

// `printed`: the names read from your files. `paths`: Object.keys(env.kinds)
export const names = (printed: ReadonlySet<string>, paths: readonly string[]) => {
  const pathOf = new Map(paths.map((p) => [nameOf(p), p]));
  return {
    names: () => [...printed].map((n) => pathOf.get(n) ?? n), // a name of no token stays, and fails as a ghost
    name: (p: string) => (printed.has(nameOf(p)) ? nameOf(p) : undefined),
  };
};
```

Put these two in the object `read` returns, beside `value`. Such names can also collide (`a.bC` and `a.b-c`): report that from the adapter.

### See what it checks

- Every token the model holds is in your files, with the right value at the defaults and in every combination of modes, and no file holds a token the model does not have (a ghost).
- Every value that changes at a breakpoint (`at`, `when` on a token) is asked once for each entry: the suite builds a reader with `env.when` set to exactly the condition `core.values()` gave you (`{ kind: "at", min?, max? }`, the bounds in px, `max` exclusive), under the modes the entry names and every other combination of the token's modes, and compares what it answers with the model. Answer with the value your files give at `min`, by [the rule for `modes` and `when`](contract.md#rule-model-values). A wrong value fails with the token, the range and the modes: `[when] responsive layout.spacing.gap (adapter): at width >= sm (640px) at the defaults: 20px vs 24px`. When the answer is the value with no width, the line ends `your files give the value with no width here: the adapter did not print this entry, or the reader does not read env.when`.
- Every token is also asked at the other ranges between the fixture's breakpoints, at the defaults, and the answer must be the base or the model's value at that width (`core.valueAt(model, path, {}, { width })`); a value that is neither, an override the model does not have, fails. A token that reads a responsive token has entries for its widths too (`via`): print them like its own.
- Printed names are unique, and two builds print equal bytes.
- An adapter that lists only some `kinds` passes: core refuses the tokens outside them, and the suite builds with `skip` set to those kinds and lists each as skipped. The adapter above lists four, so the shadows, times and easings are skipped, not failed.
- A value the model cannot know (one that reads `{ external }`, or a variable) is listed in your files but holds no value: `read` returns `undefined` for it. A value printed there is a failure.
- Every message code your adapter reports in its own area is declared in its `codes`, at the level it is reported with ([Declare your message codes](write-an-adapter.md#declare-your-message-codes)). A build only prints an undeclared code; this is where it fails (the layers form checks it too).
- A stub adapter that fails, or that is not built yet, beside yours does not stop it from printing the same files.
- Colours compare within one 8-bit channel when your text is hex, and within 0.05 dE in any other form; numbers compare to 1e-4 after the unit; a length is read in the unit core holds, so `rem` stays `rem`.

<a id="rule-conformance-token"></a>
The suite's README has [every shape `read` may return](https://github.com/refractkit/refract/blob/main/packages/conformance/README.md#what-read-returns), with how to read a shadow back, [every rule](https://github.com/refractkit/refract/blob/main/packages/conformance/README.md#rules) and the readers it ships for the JSON and the CSS adapters.

A token's values change at breakpoints only; a container query lives on a part ([Change a token at a width](../../theme/breakpoints.md#change-a-token-at-a-width)), so the token form asks no container width. The value of a token at a width under a mode its entries do not name (`ink` at `md` under `dark`) is not asked: core has no value for it yet. The layers form below reads the rules of parts at breakpoints, containers, `has` and forced colors; a part value that reads a token that changes at a breakpoint is a known gap there. Each form's report says what it skipped and why.

### See what a fixture asks

`fixtures()` gives the fixtures, and `expected(fixture)` the values each is checked against, from the model: every token at the defaults, per combination of modes and per width. Read it before you write `read`:

<!-- docs-check: skip imports the published suite, which the docs check does not install -->
```ts
import { expected, fixtures } from "@refractkit/conformance";

const responsive = (await fixtures()).find((f) => f.name === "responsive")!;
const gap = (await expected(responsive)).tokens.find((t) => t.path === "layout.spacing.gap");
// { path: "layout.spacing.gap", kind: "length", value: { kind: "length", value: 16, unit: "px" }, modes: [],
//   when: [{ condition: { kind: "at", min: 640, unit: "px" }, value: { kind: "length", value: 20, unit: "px" } },
//          { condition: { kind: "at", min: 768, unit: "px" }, value: { kind: "length", value: 24, unit: "px" } }] }
```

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
- [Print a component's rules](print-rules.md): What the browser form checks, built up for one button.
- [The contract](contract.md): What an adapter is checked against.
- [Configure adapters](../configure-adapters.md): The adapter in a project's config.
