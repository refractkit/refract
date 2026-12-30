# Print a component's rules
<!-- template: guide -->

A token adapter prints values. This page takes it one step further, to the classes of a component, for a target that reads CSS: a preprocessor's source file, or CSS of your own shape.

The theme holds no selectors. It holds rules: which part, under which condition, sets which property. Your adapter turns each condition into a selector or an at-rule, and `core` helps you name things the way Refract's CSS does. Read [Write an adapter](write-an-adapter.md) first.

## Quick start

One button is enough to meet every shape. It has a hover and a disabled state, a `size` choice, a change in dark mode, a width, a container, a choice that turns its own subtree dark, and a brand in a file of its own:

```ts theme
import { ref } from "@refractkit/core";
import type { RawThemeInput } from "@refractkit/core";

export default {
  colors: { brand: "#3b5bdb", "brand-dark": "#2f44ad", surface: ["#ffffff", "#0e1117"], ink: ["#0e1117", "#f4f4f5"] },
  layout: { spacing: { sm: 8, md: 16 } },
  breakpoints: { md: 768 },
  containers: { $sizes: { md: 440 }, panel: {} },
  brands: { lake: { route: "island", colors: { brand: "#115e59" } } },
  components: {
    button: {
      css: {
        background: ref("colors.surface"), color: ref("colors.ink"),
        borderStyle: "solid", borderWidth: 1, borderColor: ref("colors.brand"),
        paddingInline: ref("layout.spacing.sm"),
      },
      states: {
        hover: { css: { borderColor: ref("colors.brand-dark") } },
        disabled: { css: { opacity: 0.5 } },
      },
      axes: {
        size: {
          small: { css: { paddingBlock: ref("layout.spacing.sm") } },
          large: { css: { paddingBlock: ref("layout.spacing.md") } },
          night: { sets: { theme: "dark" } },
        },
      },
      when: [{ if: { mode: { theme: "dark" } }, css: { borderWidth: 2 } }],
      at: {
        md: { css: { paddingInline: ref("layout.spacing.md") } },
        "@panel/md": { css: { width: "100%" } },
      },
    },
  },
} satisfies RawThemeInput;
```

The adapter is one file, `adapters/classes.ts`. Each section below adds a few functions to it, and [Put it together](#put-it-together) calls them. It starts with what every function needs:

```ts
import type { Core, ThemeModel } from "@refractkit/core/adapter";

type Env = { model: ThemeModel; core: Core; prefix: string };
```

## Turn rules into CSS

### Get the rules in print order

<a id="rule-rules-compose"></a>
`core.compose(model)` gives every rule with its mixins (`use`) already folded in. Its list is **not** in print order. Sort by `core.cascadeKey`, which ranks conditions, and then by `rule.order`, which ranks the rules of one part:

```ts continues
import type { Rule } from "@refractkit/core/adapter";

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

<a id="rule-rules-layers"></a>
Refract's rules win by cascade layer, not by the specificity of their selectors. `layerNames` gives the statement that fixes the order of the layers. Which layer a rule goes in is yours to work out, from its `band` (base, interactive, selected, invalid-disabled). Two cases differ: an accessibility setting goes in the environment layer, and a part that styles another component (`instance:`) goes in `instances`.

```ts continues
import { isA11yEnv, layerNames } from "@refractkit/core/adapter";

const layerStatement = (depth: number): string => `@layer ${layerNames(depth).join(", ")};`;
const layerOf = ({ model }: Env, rule: Rule): string => {
  if (isA11yEnv(rule.condition)) return "refract.env.parts";
  const part = `${rule.owner.path.slice("components.".length)}.${rule.part ?? "root"}`;
  return `refract.${rule.band}.${model.context.instances?.[part] ? "instances" : "parts"}`;
};

const block = (head: string, lines: readonly string[]): string =>
  `${head} {\n${lines.map((line) => `  ${line.replaceAll("\n", "\n  ")}`).join("\n")}\n}`;
```

### Name a class

<a id="rule-rules-class"></a>
`core.className` spells a part's class, and `core.variableName` a token's variable, with the theme's namespaces (`colors.brand` is `--acme-color-brand`). A declaration's value is an expression: here a `ref` to a token, or a `literal`.

```ts continues
import { isColor, isLength, isNumber, isString } from "@refractkit/core/adapter";
import type { EntryValue, Expr, TypedValue } from "@refractkit/core/adapter";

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

<a id="rule-rules-states"></a>
`CORE_STATE_MEMBERS` says what each state Refract knows matches: `disabled` is `:disabled`, `[disabled]` or `[aria-disabled="true"]`. The hover rule also says `not: ["disabled"]`, so a disabled button does not light up.

```ts continues
import { CORE_STATE_MEMBERS } from "@refractkit/core/adapter";
import type { Condition } from "@refractkit/core/adapter";

const members = (state: string): string => {
  const list = CORE_STATE_MEMBERS[state];
  if (list === undefined) throw new Error(`no selector for the state ${state}`);
  return list.length === 1 ? list[0]! : `:is(${list.join(", ")})`;
};

const states = (c: Condition): string[] => {
  if (c.state?.any) throw new Error("this adapter prints no rule for any of several states");
  return [...(c.state?.all ?? []).map(members), ...(c.state?.not ?? []).map((name) => `:not(${members(name)})`)];
};
```

A state the theme defines itself is in `model.context.vocabulary.states`, with its attributes and classes in `members`. When `rule.negatesDisabled` is set, add the `:not(…)` of `disabled` to the `hover` and `active` choices of an `any`.

### Match an axis value

<a id="rule-rules-axes"></a>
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
  `.${classOf(env, componentOf(rule), rule.part)}${[...states(rule.condition), ...axes(env, rule)].map((s) => `:where(${s})`).join("")}`;
```

Each condition goes in a `:where()`, so every rule weighs one class and the layers and the order decide. The `large` rule's selector comes out as:

```txt
.acme-button:where([data-acme-button-size="large"])
```

### Match a width and a container

<a id="rule-rules-widths"></a>
`rangePx` turns a range of breakpoint names into pixels. A container has sizes of its own, so hand it those in place of the breakpoints. `rem` sizes are yours to convert.

```ts continues
import { rangePx } from "@refractkit/core/adapter";
import type { Range } from "@refractkit/core/adapter";

const query = (range: Range, breakpoints: ThemeModel["context"]["breakpoints"], feature: string): string => {
  const [from, to] = rangePx(range, { breakpoints })!;
  return [from > 0 ? `(${feature} >= ${from}px)` : "", to < Infinity ? `(${feature} < ${to}px)` : ""].filter(Boolean).join(" and ");
};

const containerName = ({ core, prefix }: Env, name: string): string => `${prefix}-${core.kebab(name)}`;

const atRules = (env: Env, c: Condition): string[] => {
  const { breakpoints, containers, rootSize } = env.model.context;
  const own = Object.entries(c.container ?? {}).map(([name, range]) => {
    const sizes = Object.entries(containers.find((x) => x.name === name)!.sizes)
      .map(([size, min]) => ({ name: size, min, px: min.unit === "rem" ? min.value * rootSize : min.value }))
      .sort((a, b) => a.px - b.px);
    return `@container ${containerName(env, name)} ${query(range, sizes, "inline-size")}`;
  });
  return [
    ...(c.state?.all?.includes("hover") ? ["@media (hover: hover)"] : []),
    ...(c.at ? [`@media ${query(c.at, breakpoints, "width")}`] : []),
    ...own,
  ];
};

// the elements that are containers: the parts the theme names, and the class any element can take
const containerBlocks = (env: Env): string[] =>
  env.model.context.containers.map((c) => {
    const owners = (c.establishedBy ?? []).map((e) => `.${classOf(env, e.component, e.part)}`);
    const selector = [`.${env.core.containerAnchorName(c.name, { prefix: env.prefix })}`, ...owners].join(", ");
    return block(selector, [`container: ${containerName(env, c.name)} / ${c.type};`]);
  });
```

## Print modes

### Follow a mode

<a id="rule-rules-modes"></a>
A mode is an attribute on any element (`data-acme-theme="dark"`), and may also follow the operating system (`bind`). Under it, declare again every token whose value the mode changes. Ask `core.valueAt` for each value of the mode, and `core.entryAt` for what to write: it keeps a reference as a reference.

```ts continues
type Modes = Record<string, string | boolean>;

const valuesOf = ({ model }: Env, mode: string): (string | boolean)[] => {
  const info = model.context.modes[mode]!;
  return info.kind === "onOff" ? [false, true] : [...info.values];
};

const tokenLine = ({ model, core, prefix }: Env, path: string, modes: Modes = {}): string[] => {
  const t = core.entryAt(model, path, modes)!;
  const written = t.alias !== undefined ? `var(${core.variableName(t.alias, { prefix })})` : t.value === undefined ? undefined : text(core, t.value);
  return written === undefined ? [] : [`${core.variableName(path, { prefix })}: ${written};`];
};

const word = (v: string | boolean): string => (v === true ? "on" : v === false ? "off" : v);

// a toggle is `initial` while its value is in force, and empty otherwise
const toggles = (env: Env, mode: string, current: string | boolean): string[] =>
  valuesOf(env, mode).map((v) => `${env.core.toggleName(mode, word(v), { prefix: env.prefix })}: ${v === current ? "initial" : "var(--_,)"};`);

const modeLines = (env: Env, mode: string, chosen: string | boolean): string[] => {
  const { model, core } = env;
  const changes = (path: string) =>
    valuesOf(env, mode).some((v) => JSON.stringify(core.valueAt(model, path, { [mode]: v })) !== JSON.stringify(core.valueAt(model, path)));
  const info = model.context.modes[mode]!;
  const scheme = info.kind === "values" ? info.scheme?.[String(chosen)] : undefined;
  return [
    ...core.values(model).filter((t) => changes(t.path)).flatMap((t) => tokenLine(env, t.path, { [mode]: chosen })),
    ...toggles(env, mode, chosen),
    ...(scheme ? [`color-scheme: ${scheme};`] : []),
  ];
};

const tokenBlocks = (env: Env, root: string): string[] => {
  const { model, core, prefix } = env;
  const out = [root, ...Object.entries(model.context.modes).flatMap(([mode, info]) => {
    const attribute = core.modeAttributeName(mode, { prefix });
    return valuesOf(env, mode).flatMap((v) => {
      const own = v === true ? `[${attribute}]:not([${attribute}="false"])` : `[${attribute}="${v}"]`;
      const bind = info.kind === "onOff" ? (v === true ? info.bind : undefined) : info.bind?.[String(v)];
      const lines = modeLines(env, mode, v);
      return [
        ...(bind ? [block(`@media (${bind.feature}: ${bind.value})`, [block(`${root}:not(:where([${attribute}]))`, lines)])] : []),
        block(own, lines),
      ];
    });
  })];
  const defaults = Object.entries(model.context.modes).flatMap(([mode, info]) => toggles(env, mode, info.kind === "onOff" ? false : info.default));
  out[0] = block(root, [...core.values(model).flatMap((t) => tokenLine(env, t.path)), ...defaults]);
  return out;
};
```

`var(--_,)` reads a variable that does not exist and falls back to nothing. Keep the comma: without it the toggle is broken.

This handles a token that depends on one mode. One that depends on two needs the [nested `var()` form](#print-a-part-that-changes-in-a-mode).

### Print a part that changes in a mode

<a id="rule-rules-varying"></a>
The button's dark border is not a rule of its own. The base rule carries it in `varying`: the property, the modes it reads and a value for each combination. CSS has no `if`, so print a variable of one `var()` per value, read through the toggles above, and let the property read the variable.

```ts continues
import type { Varying } from "@refractkit/core/adapter";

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
    return valuesOf(env, mode)
      .map((x) => {
        const next = x === false ? combo : { ...combo, [mode]: x };
        return `var(${core.toggleName(mode, word(x), { prefix })}, ${term(next, i + 1)})`;
      })
      .join(" ");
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

<a id="rule-rules-sets"></a>
`size=night` has `sets`: inside it the theme is dark. Declare what the dark block declares, on the part. Wrap the selector in `:where()`, so an attribute on the same element still wins.

```ts continues
const setsBlocks = (env: Env, rules: readonly Rule[]): string[] =>
  rules.flatMap((rule) => {
    if (rule.sets === undefined) return [];
    const lines = Object.entries(rule.sets).flatMap(([mode, chosen]) => modeLines(env, mode, chosen));
    const target = `:where(${selectorOf(env, rule)})`;
    return [atRules(env, rule.condition).reduceRight((inner, head) => block(head, [inner]), block(target, lines))];
  });
```

These go in `refract.tokens`, after the mode blocks.

## Print a brand's own file

<a id="rule-rules-islands"></a>
A brand with [`route: "island"`](../../reference/values.md#values-brands-route) gets a call of `print` of its own, with its name in `ctx.brand`. Its file declares the tokens it changes, under the brand's attribute:

```ts continues
const island = (env: Env, brand: string): string => {
  const attribute = env.core.modeAttributeName("brand", { prefix: env.prefix });
  const lines = (env.model.scope?.changed ?? []).flatMap((path) => tokenLine(env, path));
  const layer = `refract.scopes.d${env.model.scope?.depth ?? 1}`;
  return `${block(`@layer ${layer}`, [block(`[${attribute}="${brand}"]`, lines)])}\n`;
};
```

`changed` lists the tokens the brand changes and the tokens that read them. `model.scope` is [experimental](contract.md#rule-contract-experimental). A changed token that also has a dark value needs mode blocks under the brand's attribute; this button has none.

## Put it together

`capabilities` says what the adapter does not do, so core stops a theme that needs more, before `print` runs. `markup` tells core the class of each part, for the manifest and the class helpers.

```ts continues
import { defineAdapter } from "@refractkit/core/adapter";

export default defineAdapter({
  name: "classes",
  capabilities: {
    kinds: ["color", "length", "number", "string"],
    cascade: "layers",
    family: "css",
    conditions: ["state", "axis", "at", "container", "mode"],
    pseudoElements: false,
    utilities: false,
  },
  exports: () => ({ "./theme.css": "theme.css", "./scopes/*.css": "scopes/*.css" }),
  markup(model, core, ctx) {
    const env = { model, core, prefix: ctx.prefix };
    const classes = core.parts(model).map((qualified) => {
      const [component, part] = qualified.split(".") as [string, string];
      return [qualified, classOf(env, component, part)] as const;
    });
    const scopes = (model.scopes ?? []).map((s) => [s.name, `./scopes/${s.name}.css`] as const);
    return { classes: Object.fromEntries(classes), scopes: Object.fromEntries(scopes) };
  },
  print(model, core, ctx) {
    const env = { model, core, prefix: ctx.prefix };
    if (ctx.brand !== undefined) return [{ path: `scopes/${ctx.brand}.css`, contents: island(env, ctx.brand) }];
    const rules = partRules(env);
    const styles = rules.flatMap((rule) => {
      const lines = declarations(env, rule);
      for (const v of [...(rule.varying ?? [])].sort((a, b) => b.at - a.at)) lines.splice(v.at, 0, ...varyingLines(env, rule, v));
      if (lines.length === 0) return [];
      const inner = atRules(env, rule.condition).reduceRight((body, head) => block(head, [body]), block(selectorOf(env, rule), lines));
      return [block(`@layer ${layerOf(env, rule)}`, [inner])];
    });
    const depth = Math.max(1, ...(model.scopes ?? []).map((s) => s.depth));
    const sheet = [
      layerStatement(depth),
      block("@layer refract.tokens", [...tokenBlocks(env, ctx.root ?? ":root"), ...setsBlocks(env, rules)]),
      block("@layer refract.base.parts", containerBlocks(env)),
      ...styles,
    ];
    return [{ path: "theme.css", contents: `${sheet.join("\n\n")}\n` }];
  },
});
```

Name it in the config and run `npx refract build`:

```ts config
import type { RefractConfig } from "@refractkit/core/config";

export default {
  adapters: [{ use: "./adapters/classes.ts", name: "classes" }],
} satisfies RefractConfig;
```

`refract/theme.css` then holds, among its blocks:

```txt
@layer refract.interactive.parts {
  @media (hover: hover) {
    .acme-button:where(:hover):where(:not(:is(:disabled, [disabled], [aria-disabled="true"]))) {
      border-color: var(--acme-color-brand-dark);
    }
  }
}
```

and `refract/scopes/lake.css`:

```txt
@layer refract.scopes.d1 {
  [data-acme-brand="lake"] {
    --acme-color-brand: oklch(0.437 0.0705 188.2164);
  }
}
```

For a preprocessor, write its syntax where this page writes CSS, and [compile before you test](test-it.md#rule-conformance-compile). Then run the [browser form of the suite](test-it.md#check-an-adapter-that-prints-css): it shows what your selectors get wrong.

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
| global elements, the page surface, utility classes, padding between modes | `rule.owner.kind`, `model.context.modes` |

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
