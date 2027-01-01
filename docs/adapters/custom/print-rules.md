# Print a component's rules
<!-- template: guide -->

A token adapter prints values. This page takes it one step further, to the classes of a component, for a target that reads CSS: a preprocessor's source file, or CSS of your own shape.

The theme holds no selectors. It holds rules: which part, under which condition, sets which property. Your adapter turns each condition into a selector or an at-rule, and `core` helps you name things the way Refract's CSS does. Read [Write an adapter](write-an-adapter.md) first.

## Quick start

One button is enough to meet the common shapes: a hover and a disabled state, a `size` choice, a change in dark mode, a width, a container, and a choice that turns its own subtree dark.

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", "brand-dark": "#2f44ad", surface: ["#ffffff", "#0e1117"], ink: ["#0e1117", "#f4f4f5"] },
  layout: { spacing: { sm: 8, md: 16 } },
  breakpoints: { md: 768 },
  containers: { $sizes: { md: 440 }, panel: {} },
  components: {
    button: {
      css: { background: ref("colors.surface"), color: ref("colors.ink"), borderStyle: "solid", borderWidth: 1, borderColor: ref("colors.brand"), paddingInline: ref("layout.spacing.sm") },
      states: { hover: { css: { borderColor: ref("colors.brand-dark") } }, disabled: { css: { opacity: 0.5 } } },
      axes: {
        size: {
          small: { css: { paddingBlock: ref("layout.spacing.sm") } },
          large: { css: { paddingBlock: ref("layout.spacing.md") } },
          night: { sets: { theme: "dark" } },
        },
      },
      when: [{ if: { mode: { theme: "dark" } }, css: { borderWidth: 2 } }],
      at: { md: { css: { paddingInline: ref("layout.spacing.md") } }, "@panel/md": { css: { width: "100%" } } },
    },
  },
} satisfies RawThemeInput;
```

The adapter is one file, `adapters/classes.ts`. Each section below adds a few functions to it, and [Put it together](#put-it-together) calls them. It starts with everything it takes from core, and what every function needs:

```ts
import { CORE_STATE_MEMBERS, defineAdapter, isColor, isLength, isNumber, isString, layerNames, rangePx } from "@refractkit/core/adapter";
import type { Condition, Core, EntryValue, Expr, ModeInfo, Range, Rule, ThemeModel, TypedValue, Varying } from "@refractkit/core/adapter";

type Env = { model: ThemeModel; core: Core; prefix: string };
```

## Turn rules into CSS

### Get the rules in print order

`core.compose(model)` gives every rule with its mixins (`use`) already folded in. Its list is **not** in print order. Sort by `core.cascadeKey`, which ranks conditions, and then by `rule.order`, which ranks the rules of one part:

```ts continues
const partRules = ({ model, core }: Env): Rule[] =>
  core.compose(model)
    .filter((rule) => rule.owner.kind === "part" || (rule.owner.kind !== "mixin" && core.unknown(rule.owner)))
    .sort((a, b) => {
      const x = core.cascadeKey(model, a);
      const y = core.cascadeKey(model, b);
      const i = x.findIndex((n, j) => n !== y[j]);
      return i < 0 ? a.order - b.order : x[i]! - y[i]!;
    });
```

This adapter prints the rules of components' parts. A mixin's rules are already inside them. Global elements, structures and utility classes are rules too, with another `owner.kind` ([the model](contract.md#rule-model-rules)): `core.unknown` stops the build for them, so nothing is left out in silence.

### Declare the layers

Refract's rules win by cascade layer, not by the specificity of their selectors. `layerNames` gives the statement that fixes the order of the layers. Which layer a rule goes in is yours to work out. For the rules this adapter takes, it is the rule's `band`: base, interactive, selected or invalid-disabled. Accessibility settings (`env`) and parts that style another component (`instance:`) have layers of their own, and so have layout structures, `refract.base.parts.structures`, which sits under the parts. This adapter's `capabilities` [turn down `env` and `instance`](#put-it-together).

```ts continues
const layerStatement = (depth: number): string => `@layer ${layerNames(depth).join(", ")};`;
const layerOf = (rule: Rule): string => `refract.${rule.band}.parts`;

const block = (head: string, lines: readonly string[]): string =>
  `${head} {\n${lines.map((line) => `  ${line.replaceAll("\n", "\n  ")}`).join("\n")}\n}`;
```

### Name a class

`core.className` spells a part's class, and `core.variableName` a token's variable, with the theme's namespaces (`colors.brand` is `--acme-color-brand`). A declaration's value is an expression: here a `ref` to a token, or a `literal`.

```ts continues
const componentOf = (rule: Rule): string => rule.owner.path.slice("components.".length);
const classOf = ({ core, prefix }: Env, component: string, part = "root"): string => core.className(component, { prefix, part });

const text = (core: Core, v: EntryValue | TypedValue): string => {
  if (isColor(v)) return typeof v.value === "string" ? v.value : core.spell(v, "oklch");
  if (isLength(v)) return `${v.value}${v.unit}`;
  if (isNumber(v) || isString(v)) return String(v.value);
  return core.unknown(v);
};

const value = ({ core, prefix }: Env, e: Expr): string => {
  if (e.kind === "ref") return `var(${core.variableName(e.path, { prefix })})`;
  if (e.kind === "literal") return text(core, e.value);
  return core.unknown(e);
};

const declarations = (env: Env, rule: Rule): string[] =>
  rule.declarations.map((d) => `${env.core.kebab(d.property)}: ${value(env, d.value)};`);
```

A `value` of another kind (`var`, `external`, `local`, `derive`, `struct`) stops the build with its name. Add a branch for each one your themes use ([the shapes](contract.md#rule-model-shapes)).

## Turn conditions into selectors and at-rules

### Match a state

`CORE_STATE_MEMBERS` says what each state Refract knows matches: `disabled` is `:disabled`, `[disabled]` or `[aria-disabled="true"]`. The hover rule also says `not: ["disabled"]`, so a disabled button does not light up.

```ts continues
const members = ({ model }: Env, state: string): string => {
  const added = model.context.vocabulary.states.find((s) => s.name === state)?.members;
  const list = CORE_STATE_MEMBERS[state];
  if (list === undefined || added !== undefined) throw new Error(`the theme gives the state ${state} members of its own, and this adapter prints only CORE_STATE_MEMBERS`);
  return list.length === 1 ? list[0]! : `:is(${list.join(", ")})`;
};

const states = (env: Env, c: Condition): string[] => {
  if (c.state?.any) throw new Error("this adapter prints no rule for any of several states");
  return [...(c.state?.all ?? []).map((s) => members(env, s)), ...(c.state?.not ?? []).map((s) => `:not(${members(env, s)})`)];
};
```

A theme can give a state more to match, a class or an attribute, or make a state of its own: `context.vocabulary.states` lists them in `members` ([the shapes](contract.md#rule-model-shapes)). This adapter stops at one. When `rule.negatesDisabled` is set, add the `:not(…)` of `disabled` to the `hover` and `active` choices of an `any`.

### Match an axis value

The markup sets an axis with an attribute, which `core.attributeName` spells. The axis's default value also matches an element with no attribute:

```ts continues
const axes = ({ model, core, prefix }: Env, rule: Rule): string[] =>
  Object.entries(rule.condition.axis ?? {}).map(([axis, chosen]) => {
    const name = core.attributeName(componentOf(rule), axis, { prefix });
    const set = `[${name}="${chosen}"]`;
    const info = model.context.axes[rule.owner.path]?.[axis];
    if (info?.values.includes(true)) return `[${name}]:not([${name}="false"])`; // an on/off axis
    return String(info?.default) === chosen ? `:is(:not([${name}]), ${set})` : set;
  });

const selectorOf = (env: Env, rule: Rule): string =>
  `.${classOf(env, componentOf(rule), rule.part)}${[...states(env, rule.condition), ...axes(env, rule)].map((s) => `:where(${s})`).join("")}`;
```

An axis value that styles a part other than the root arrives as a `within` condition, which this adapter does not print.

Each condition goes in a `:where()`, so every rule weighs one class and the layers and the order decide. The selectors of the `large` and the hover rules come out as:

```txt
.acme-button:where([data-acme-button-size="large"])
.acme-button:where(:hover):where(:not(:is(:disabled, [disabled], [aria-disabled="true"])))
```

### Match a width and a container

`rangePx` turns a range of breakpoint names into pixels, `rem` ones included. A container has sizes of its own: hand it those, in `px`, in place of the breakpoints.

```ts continues
const query = (range: Range, breakpoints: ThemeModel["context"]["breakpoints"], feature: string): string => {
  const [from, to] = rangePx(range, { breakpoints })!;
  return [from > 0 ? `(${feature} >= ${from}px)` : "", to < Infinity ? `(${feature} < ${to}px)` : ""].filter(Boolean).join(" and ");
};

const containerName = ({ core, prefix }: Env, name: string): string => `${prefix}-${core.kebab(name)}`;

const atRules = (env: Env, c: Condition): string[] => {
  const { breakpoints, containers } = env.model.context;
  const own = Object.entries(c.container ?? {}).map(([name, range]) => {
    const sizes = Object.entries(containers.find((x) => x.name === name)!.sizes).map(([size, min]) => {
      if (min.unit !== "px") throw new Error(`the container ${name} has a size in ${min.unit}, and this adapter reads px`);
      return { name: size, min, px: min.value };
    });
    return `@container ${containerName(env, name)} ${query(range, sizes.sort((a, b) => a.px - b.px), "inline-size")}`;
  });
  return [...(c.state?.all?.includes("hover") ? ["@media (hover: hover)"] : []), ...(c.at ? [`@media ${query(c.at, breakpoints, "width")}`] : []), ...own];
};

// the class that makes any element a container
const containerBlocks = (env: Env): string[] =>
  env.model.context.containers.map((c) => {
    if (c.establishedBy) throw new Error(`a part is the container ${c.name}, and this adapter only prints the container's class`);
    return block(`.${env.core.containerAnchorName(c.name, { prefix: env.prefix })}`, [`container: ${containerName(env, c.name)} / ${c.type};`]);
  });
```

## Print modes

### Follow a mode

A mode is an attribute on any element (`data-acme-theme="dark"`). Each of its values has a toggle variable, and the value with a `scheme` sets `color-scheme`:

```ts continues
const modeOf = ({ model }: Env, mode: string): Extract<ModeInfo, { kind: "values" }> => {
  const info = model.context.modes[mode]!;
  if (info.kind === "onOff" || info.selectors) throw new Error(`this adapter prints no on/off mode and no extra selectors (the mode ${mode})`);
  return info;
};

// a toggle is `initial` while its value is in force, and empty otherwise
const switches = (env: Env, mode: string, current: string): string[] => {
  const { values, scheme } = modeOf(env, mode);
  const toggles = values.map((v) => `${env.core.toggleName(mode, v, { prefix: env.prefix })}: ${v === current ? "initial" : "var(--_,)"};`);
  return scheme?.[current] ? [...toggles, `color-scheme: ${scheme[current]};`] : toggles;
};
```

`var(--_,)` reads a variable that does not exist and falls back to nothing. Keep the comma: without it the toggle is broken. An on/off mode (`dense: [true]`) is on under `[data-acme-dense]:not(:where([data-acme-dense="false"]))`; this adapter stops at one.

Under a mode's attribute, declare again every token that changes with it; `token.vary` names the modes of each. `core.entryAt` keeps a reference as a reference:

```ts continues
const tokenLine = ({ model, core, prefix }: Env, path: string, modes: Record<string, string> = {}): string[] => {
  const t = core.entryAt(model, path, modes)!;
  const written = t.alias !== undefined ? `var(${core.variableName(t.alias, { prefix })})` : t.value === undefined ? undefined : text(core, t.value);
  return written === undefined ? [] : [`${core.variableName(path, { prefix })}: ${written};`];
};

const modeLines = (env: Env, mode: string, chosen: string): string[] => {
  const lines = env.model.tokens.flatMap((t) => {
    if (!t.vary?.includes(mode)) return [];
    if (t.vary.length > 1) throw new Error(`${t.path} changes with ${t.vary.join(" and ")}, and this adapter prints tokens that change with one mode`);
    return tokenLine(env, t.path, { [mode]: chosen });
  });
  return [...lines, ...switches(env, mode, chosen)];
};
```

A token that changes with two modes (`theme` and `brand`, say) needs the [nested `var()` form](#print-a-part-that-changes-in-a-mode); this adapter stops at one. The root then holds every token at the defaults, and each mode value gets a block, also under the operating system's setting it follows (`bind`):

```ts continues
const tokenBlocks = (env: Env, root: string): string[] => {
  const { model, core, prefix } = env;
  const modes = Object.keys(model.context.modes);
  const base = [...model.tokens.flatMap((t) => tokenLine(env, t.path)), ...modes.flatMap((mode) => switches(env, mode, modeOf(env, mode).default))];
  const perValue = modes.flatMap((mode) => {
    const attribute = core.modeAttributeName(mode, { prefix });
    const { values, bind } = modeOf(env, mode);
    return values.flatMap((v) => {
      const lines = modeLines(env, mode, v);
      const system = bind?.[v];
      const whileUnset = system ? [block(`@media (${system.feature}: ${system.value})`, [block(`${root}:not(:where([${attribute}]))`, lines)])] : [];
      return [...whileUnset, block(`[${attribute}="${v}"]`, lines)];
    });
  });
  return [block(root, base), ...perValue];
};
```

### Print a part that changes in a mode

The button's dark border is not a rule of its own. The base rule carries it in `varying`: the property, the modes it reads and a value for each combination. CSS has no `if`, so print a variable of one `var()` per value, read through the toggles above, and let the property read the variable.

```ts continues
const varyingLines = (env: Env, rule: Rule, v: Varying): string[] => {
  const { core, prefix } = env;
  const nameAt = (condition: string) =>
    core.partVarName(componentOf(rule), rule.part ?? "root", v.property, { prefix, ...(condition && { condition }) });
  const term = (combo: Record<string, string | true>, i: number): string => {
    const mode = v.modes[i];
    if (mode === undefined) {
      const leaf = core.varyingAt(v, combo);
      if (leaf.kind === "value") return value(env, leaf.value);
      return leaf.kind === "fallback" ? `var(${nameAt(leaf.suffix)})` : "initial";
    }
    return modeOf(env, mode).values.map((x) => `var(${core.toggleName(mode, x, { prefix })}, ${term({ ...combo, [mode]: x }, i + 1)})`).join(" ");
  };
  const name = nameAt(v.suffix);
  return [`${name}: ${term({}, 0)};`, `${core.kebab(v.property)}: var(${name}${v.unlisted ? ", revert-layer" : ""});`];
};
```

It prints, in the button's base rule:

```txt
--_acme-button-root-border-width: var(--acme-theme-light, 1px) var(--acme-theme-dark, 2px);
border-width: var(--_acme-button-root-border-width);
```

`v.at` is the place among the rule's declarations where the two lines go, so that a shorthand stays before its longhand. `suffix`, `at`, `unlisted` and the `fallback` leaf are [experimental](contract.md#rule-contract-experimental): a `0.2.x` patch may change them.

### Let a part fix a mode

`size=night` has `sets`: inside it the theme is dark. Declare what the dark block declares, on the part. Wrap the selector in `:where()`, so an attribute on the same element still wins.

```ts continues
const setsBlocks = (env: Env, rules: readonly Rule[]): string[] =>
  rules.flatMap((rule) => {
    if (rule.sets === undefined) return [];
    const lines = Object.entries(rule.sets).flatMap(([mode, chosen]) => modeLines(env, mode, String(chosen)));
    const target = `:where(${selectorOf(env, rule)})`;
    return [atRules(env, rule.condition).reduceRight((inner, head) => block(head, [inner]), block(target, lines))];
  });
```

These go in `refract.tokens`, after the mode blocks.

## Put it together

`capabilities` says what the adapter does not do, so core stops a theme that needs more, before `print` runs. First the rules, each in its layer:

```ts continues
const styleBlocks = (env: Env, rules: readonly Rule[]): string[] =>
  rules.flatMap((rule) => {
    const lines = declarations(env, rule);
    for (const v of [...(rule.varying ?? [])].sort((a, b) => b.at - a.at)) lines.splice(v.at, 0, ...varyingLines(env, rule, v));
    if (lines.length === 0) return [];
    const inner = atRules(env, rule.condition).reduceRight((body, head) => block(head, [body]), block(selectorOf(env, rule), lines));
    return [block(`@layer ${layerOf(rule)}`, [inner])];
  });
```

Then the adapter. `markup` tells core the class of each part, for the manifest and the class helpers:

```ts continues
export default defineAdapter({
  name: "classes",
  capabilities: {
    kinds: ["color", "length", "number", "string"],
    cascade: "layers",
    family: "css",
    conditions: ["state", "axis", "at", "container", "mode"],
    pseudoElements: false,
    utilities: false,
    instanceParts: false,
  },
  exports: () => ({ "./theme.css": "theme.css" }),
  markup(model, core, ctx) {
    const env = { model, core, prefix: ctx.prefix };
    return { classes: Object.fromEntries(core.parts(model).map((p) => [p, classOf(env, p.split(".")[0]!, p.split(".")[1])])) };
  },
  print(model, core, ctx) {
    if (ctx.brand !== undefined) throw new Error(`this adapter prints no file of its own for the brand ${ctx.brand}`);
    const env = { model, core, prefix: ctx.prefix };
    const rules = partRules(env);
    const tokens = block("@layer refract.tokens", [...tokenBlocks(env, ctx.root ?? ":root"), ...setsBlocks(env, rules)]);
    const containers = containerBlocks(env);
    const sheet = [layerStatement(1), tokens, ...(containers.length > 0 ? [block("@layer refract.base.parts", containers)] : []), ...styleBlocks(env, rules)];
    return [{ path: "theme.css", contents: `${sheet.join("\n\n")}\n` }];
  },
});
```

[Name it in the config](write-an-adapter.md#2-name-it-in-the-config-and-build) (`use: "./adapters/classes.ts"`) and `npx refract build` writes `refract/theme.css`.

For a preprocessor, write its syntax where this page writes CSS, and [compile before you test](test-it.md#rule-conformance-compile). Then run the [browser form of the suite](test-it.md#check-an-adapter-that-prints-css): it shows what your selectors get wrong. A [brand in a file of its own](contract.md#rule-call-islands) is one more call of `print`.

## What you write yourself

`core` names things and ranks them. It does not spell CSS. Beyond what this page shows, these are yours too:

| You write | From |
| --- | --- |
| the layer of a rule, and the at-rules of `env` (`reduced-motion`, `print`, `dir`) | `rule.band`, `rule.condition.env`, `isA11yEnv` |
| `aria`, `data`, `has`, `within` and pseudo-element selectors | [the shapes](contract.md#rule-model-shapes); `rule.read` says how to reach a `within` |
| states of the theme's own, and several states at once (`any`) | `model.context.vocabulary.states` |
| gradients, transitions, animations, keyframes and shadows as text | [the value shapes](write-an-adapter.md#rule-contract-composite) |
| derivations (`calc`, colour functions), a component's own variables, `var` and `external` | the expression |
| vendor prefixes (`WebkitLineClamp` is `-webkit-line-clamp`) | the property |
| global elements, the page surface, utility classes, padding between modes, a brand's own file | `rule.owner.kind`, `model.context.modes` |

## Common mistakes

### A condition the adapter does not list

A rule under `has`, `aria` or another condition that `capabilities.conditions` leaves out fails the instance before `print` runs. Print it and add it to the list, or skip it in the instance:

```txt
error[adapter.capability] components.button.when[1]: components.button.when[1] uses a has condition, which the adapter does not print (it prints state, axis, at, container, mode) (the instance classes); list has in the instance's skip to leave these rules out, or use an adapter that prints has
```

### A value the adapter does not handle

`borderColor: { var: "--line" }` in the button's `css` reaches `core.unknown`, which names the kind. Add the branch to `value`:

```txt
error[adapter.failed] adapters[0]: the instance classes failed: the adapter does not know the model member "var"; update the adapter
```

## Next steps

- [The contract](contract.md): The shapes of conditions, states and `Varying`, and every helper.
- [Test it](test-it.md): Check the printed values and, in a browser, the printed rules.
- [Write an adapter](write-an-adapter.md): Messages, options and publishing.
