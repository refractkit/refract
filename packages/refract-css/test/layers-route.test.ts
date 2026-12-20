// M1.T6.S3 (step 162): every rule kind routed to one leaf layer (ADR 0007 decision 6, A0004.7), the leaf check, refract-css's `selector(rule)`, and tie order by identity.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, Rule, ThemeModel } from "@theme-registry/refract/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { selector } from "../src/selectors.ts";
import { checkLayers, layerOf, printOrder, strategyResult } from "../src/strategy.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ws = (s: string): string => s.replace(/\s+/g, " ").trim();
async function run(theme: R, config: R): Promise<{ model: ThemeModel; core: Core }> {
  let model: ThemeModel | undefined;
  let core: Core | undefined;
  const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
  const r = await build(theme as never, { adapters: ["css"], ...config } as never, { adapters: { css: spy } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return { model: model!, core: core! };
}
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
/** `layer|at-rules|selector` of every rule of a stylesheet in the given layers. */
function goldenKeys(text: string, layers: readonly string[]): string[] {
  const out: string[] = [];
  postcss.parse(text).walkRules((rule) => {
    const wrappers: string[] = [];
    let layer = "";
    for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
      const a = at as postcss.AtRule;
      if (a.name === "layer") layer = a.params;
      else wrappers.unshift(`@${a.name} ${a.params}`);
    }
    if (layers.includes(layer)) out.push(`${layer}|${wrappers.join(" > ")}|${ws(rule.selector)}`);
  });
  return out;
}

describe("item 1: one routing function, every rule kind to one leaf layer", () => {
  const theme = {
    format: 2,
    breakpoints: { md: 768 },
    layout: { columns: { size: 2 } },
    globals: {
      reset: "normalize",
      themeSurface: { color: "black", background: "white" },
      reducedMotion: true,
      elements: { a: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } }, when: [{ if: { env: "forced-colors" }, css: { color: "LinkText" } }, { if: { env: "print" }, css: { color: "black" } }] } },
    },
    components: {
      mixins: { ring: { css: { outlineWidth: "2px" } } },
      b: { parts: { root: { use: ["components.mixins.ring"], css: { color: "red" }, states: { hover: { css: { color: "blue" } }, pressed: { css: { color: "navy" } }, disabled: { css: { opacity: 0.5 } } }, when: [{ if: { env: "reduced-motion" }, css: { transition: "none" } }, { if: { env: "print" }, css: { color: "black" } }] } } },
    },
  };
  it("parts by band (print in its band, an accessibility env in refract.env.parts), structures in base.parts, globals in reset / globals.rules / env.globals / env.floor; a mixin has none", async () => {
    const { model } = await run(theme, { prefix: "df" });
    const got = new Set<string>();
    for (const r of model.rules) {
      if (r.owner.kind === "mixin") {
        expect(() => layerOf(r, model)).toThrow(/mixin's: it prints folded into the parts that use it/);
        continue;
      }
      const env = (r.condition.env ?? []).filter((e) => typeof e === "string").join(",");
      got.add(`${r.owner.kind === "global" ? r.owner.path.split(".").slice(0, 2).join(".") : r.owner.kind}|${r.band}|${env}|${layerOf(r, model)}`);
    }
    expect([...got].sort()).toEqual(
      [
        "global|base||refract.globals.rules",
        "global|base|print|refract.globals.rules",
        "global|interactive||refract.globals.rules",
        "global|base|forced-colors|refract.env.globals",
        "globals.reset|base||refract.reset",
        "globals.themeSurface|base||refract.globals.rules",
        "globals.reducedMotion|base|reduced-motion|refract.env.floor",
        "part|base||refract.base.parts",
        "part|base|print|refract.base.parts",
        "part|base|reduced-motion|refract.env.parts",
        "part|interactive||refract.interactive.parts",
        "part|selected||refract.selected.parts",
        "part|invalid-disabled||refract.invalid-disabled.parts",
        "structural|base||refract.base.parts",
      ]
        .map((k) => (k.startsWith("global|") ? k.replace("global|", "globals.elements|") : k))
        .sort(),
    );
  });
  it("an instance part goes to its band's instances (the extras rail item)", async () => {
    const { model } = await run(await load("extras", "theme", "extras.ts"), { prefix: "ex", adapters: [{ use: "css", skip: ["keyframes", "animation", "transition"] }] });
    const inst = model.rules.filter((r) => r.owner.kind === "part" && model.context.instances?.[`${r.owner.path.slice("components.".length)}.${r.part ?? "root"}`] !== undefined);
    expect(inst.length).toBeGreaterThan(0);
    for (const r of inst) expect(layerOf(r, model)).toBe(`refract.${r.band}.instances`);
  });
});

describe("item 1 (L2): an instance part's states and environments", () => {
  it("hover, pressed and disabled go to their bands' instances, print stays in its band's instances, reduced-motion goes to refract.env.parts", async () => {
    const theme = {
      format: 2,
      components: {
        button: { element: "button", css: { color: "red" }, states: { hover: { css: { color: "blue" } }, disabled: { css: { opacity: 0.5 } } } },
        rail: { parts: { root: { css: { display: "flex" } }, item: { instance: "button", css: { marginBlockStart: "auto" }, states: { hover: { css: { margin: 1 } }, pressed: { css: { margin: 2 } }, disabled: { css: { margin: 3 } } }, when: [{ if: { env: "reduced-motion" }, css: { transition: "none" } }, { if: { env: "print" }, css: { display: "none" } }] } } },
      },
    };
    const { model, core } = await run(theme, { prefix: "df" });
    const item = model.rules.filter((r) => r.owner.path === "components.rail" && r.part === "item");
    const got = item.map((r) => `${r.condition.state?.all?.join() ?? (r.condition.env ?? []).join() ?? ""}|${layerOf(r, model)}`).sort();
    expect(got).toEqual(["disabled|refract.invalid-disabled.instances", "hover|refract.interactive.instances", "pressed|refract.selected.instances", "print|refract.base.instances", "reduced-motion|refract.env.parts", "|refract.base.instances"].sort());
    expect(strategyResult(model, core, { prefix: "df" }).rules.filter((r) => r.part === "rail.item").every((r) => /instances$|^refract\.env\.parts$/.test(r.layer))).toBe(true);
  });
});

describe("item 1/3: global rules through layerOf + selector equal the goldens (layer, at-rules, selector, order)", () => {
  const cases: [string, string[], R, string[]][] = [
    ["full", ["theme", "theme.ts"], { prefix: "df" }, ["expected", "full", "theme.css"]],
    ["extras", ["extras", "theme", "extras.ts"], { prefix: "ex", adapters: [{ use: "css", skip: ["keyframes", "animation", "transition"] }] }, ["extras", "expected", "theme.css"]],
  ];
  it.each(cases)("%s", async (_n, themePath, config, expected) => {
    const { model, core } = await run(await load(...themePath), config);
    const layers = ["refract.reset", "refract.globals.rules", "refract.env.floor", "refract.env.globals"];
    const want = goldenKeys(readFileSync(golden(...expected), "utf8"), layers);
    const rows = model.rules.filter((r) => r.owner.kind === "global").map((r) => ({ layer: layerOf(r, model), rule: r }));
    checkLayers(rows);
    const got = layers.flatMap((l) => rows.filter((x) => x.layer === l).flatMap(({ layer, rule }) => (selector(rule, model, core, { prefix: config["prefix"] }) ?? []).map((s) => `${layer}|${s.wrappers.join(" > ")}|${ws(s.selector)}`)));
    expect(want.length).toBeGreaterThan(0);
    expect(got).toEqual(want);
  });
});

describe("item 2: no rule in a layer with sub-layers", () => {
  const rule = { source: "components.b.css.color" };
  it.each(["refract.base.scopes", "refract.globals.scopes", "refract.scopes", "refract.globals", "refract.base", "refract.env", "refract"])("fires on a hand-made rule in %s, with its message", (layer) => {
    expect(() => checkLayers([{ layer, rule }])).toThrow(`the rule components.b.css.color would print in ${layer}, a layer with sub-layers: its own rules would beat every sub-layer whatever the order statement says (ADR 0007 decision 6)`);
  });
  it("fires on a name the statement lacks; a depth layer past the theme's depth is one", () => {
    expect(() => checkLayers([{ layer: "refract.base.part", rule }])).toThrow(/a layer the order statement does not name/);
    expect(() => checkLayers([{ layer: "refract.base.scopes.d2", rule }])).toThrow(/does not name/);
    expect(() => checkLayers([{ layer: "refract.base.scopes.d2", rule }], 2)).not.toThrow();
    expect(() => checkLayers([{ layer: "refract.base.scopes.d1", rule }])).not.toThrow();
  });

  // every golden and every example: each printable rule's layer is a leaf; strategyResult (which runs the check) does not throw
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const examples = dir ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => readdirSync(join(dir, d.name)).filter((f) => /^\d\d.*\.ts$/.test(f)).map((f) => join(dir, d.name, f))) : [];
  const goldens = [golden("theme", "theme.ts"), golden("extras", "theme", "extras.ts"), golden("structures", "theme", "structures.ts")];
  const counts = { files: 0, rules: 0, layers: new Set<string>(), vocabulary: [] as string[], skipped: [] as string[] };
  const short = (file: string): string => file.replace(/^.*(subsystem-examples|golden)\//, "");
  it.each([...goldens, ...examples])("%s", async (file) => {
    const t = ((await import(/* @vite-ignore */ pathToFileURL(file).href)) as R)["default"];
    if (t === undefined || typeof t !== "object") return void counts.skipped.push(`${short(file)}: no theme object`);
    let model: ThemeModel | undefined;
    let core: Core | undefined;
    const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
    const r = await build(structuredClone(t), { prefix: "df", adapters: [{ use: "css", skip: ["keyframes", "animation", "transition", "gradient"] }] } as never, { adapters: { css: spy } } as never);
    const m = model ?? r.model;
    if (m === undefined) return void counts.skipped.push(`${short(file)}: no model (${r.messages.filter((x) => x.level === "error").map((x) => x.code).join(", ")})`);
    if (core === undefined) counts.skipped.push(`${short(file)}: the adapter did not run (${r.messages.filter((x) => x.level === "error").map((x) => x.code).join(", ")})`);
    counts.files++;
    const depth = (m.scopes ?? []).reduce((d, x) => Math.max(d, x.deepest), 1);
    const rows = m.rules.filter((x) => x.owner.kind !== "mixin").map((x) => ({ layer: layerOf(x, m), rule: x }));
    expect(() => checkLayers(rows, depth)).not.toThrow();
    counts.rules += rows.length;
    for (const x of rows) counts.layers.add(x.layer);
    // strategyResult runs the check on what it prints; a preset's own state (`closed`) is not in the context's vocabulary yet, so selector() throws there: that gap is not the layers'
    if (core !== undefined)
      try {
        strategyResult(m, core, { prefix: "df" });
      } catch (e) {
        expect(String(e)).toMatch(/is not in the context's vocabulary/);
        counts.vocabulary.push(short(file));
      }
  });
  it("the corpus reached every kind of leaf", () => {
    if (dir === undefined) return;
    // by name: the files with no model (their own build errors: the layer check cannot reach them), the files whose integer or textTransform tokens the css adapter does not print yet (the layer
    // check ran on their model, strategyResult did not), and the preset examples whose states selector() cannot print yet (follow-up)
    expect(counts.skipped).toEqual([
      "effects/01-plain-values.ts: the adapter did not run (adapter.capability, adapter.capability)",
      "effects/05-roles.ts: the adapter did not run (adapter.capability, adapter.capability, adapter.capability, adapter.capability, adapter.capability)",
      "effects/10-scales.ts: the adapter did not run (adapter.capability, adapter.capability, adapter.capability, adapter.capability, adapter.capability)",
      "effects/12-effects-mixins.ts: the adapter did not run (adapter.capability, adapter.capability)",
      "effects/15-beast-mode.ts: the adapter did not run (adapter.capability, adapter.capability, adapter.capability, adapter.capability, adapter.capability, adapter.capability, adapter.capability)",
      "layout/14-beast-mode.ts: no model (build.generator-invalid, build.token-mode-adds)",
      "typography/02-type-tokens.ts: the adapter did not run (adapter.capability)",
      "typography/11-mixins.ts: the adapter did not run (adapter.capability)",
      "typography/13-beast-mode.ts: no model (build.generator-invalid, build.token-mode-adds)",
      "utilities/03-sizing-and-layout.ts: the adapter did not run (adapter.capability, adapter.capability)",
      "utilities/15-beast-mode.ts: the adapter did not run (adapter.capability, adapter.capability)",
    ]);
    expect(counts.vocabulary).toEqual(["presets/01-one-preset.ts", "presets/02-the-conventions-preset.ts", "presets/07-a-part-names-its-library-component.ts", "presets/08-overlays-and-the-portal-host.ts", "presets/09-child-themes-and-brands.ts", "presets/10-beast-mode.ts"]);
    expect(counts.files).toBeGreaterThan(100);
    for (const l of ["refract.reset", "refract.globals.rules", "refract.env.floor", "refract.env.globals", "refract.base.parts", "refract.base.instances", "refract.interactive.parts", "refract.selected.parts", "refract.invalid-disabled.parts", "refract.env.parts"]) expect([...counts.layers]).toContain(l);
  });
});

describe("item 3: selector(rule)", () => {
  it("a part rule: the part class with its condition in :where(), the hover half first; a mode rule prints none; a mixin, a structure and atomic throw", async () => {
    const theme = { format: 2, modes: { theme: ["light", "dark"] }, layout: { columns: { size: 2 } }, components: { mixins: { m: { css: { color: "red" } } }, b: { css: { color: "red" }, states: { disabled: { css: { opacity: 0.5 } } }, when: [{ if: { state: { any: ["hover", "pressed"] } }, css: { color: "blue" } }, { if: { mode: { theme: "dark" } }, css: { color: "white" } }] } } };
    const { model, core } = await run(theme, { prefix: "df" });
    const ctx = { prefix: "df" };
    const b = model.rules.filter((r) => r.owner.path === "components.b");
    const any = b.find((r) => r.condition.state?.any !== undefined)!;
    expect(selector(any, model, core, ctx)!.map((s) => [...s.wrappers, s.selector].join(" > "))).toEqual(['@media (hover: hover) > .df-b:where(:hover:not(:disabled, [disabled], [aria-disabled="true"]))', '.df-b:where([aria-pressed="true"])']);
    expect(selector(b.find((r) => Object.keys(r.condition).length === 0)!, model, core, ctx)).toEqual([{ selector: ".df-b", wrappers: [] }]);
    const moded = model.rules.find((r) => r.condition.mode !== undefined);
    if (moded !== undefined) expect(selector(moded, model, core, ctx)).toBeUndefined();
    const mixin = model.rules.find((r) => r.owner.kind === "mixin");
    if (mixin !== undefined) expect(() => selector(mixin, model, core, ctx)).toThrow(/mixin.*compose/);
    expect(() => selector(model.rules.find((r) => r.owner.kind === "structural")!, model, core, ctx)).toThrow(/structural rule/);
    expect(() => selector(b[0]!, model, core, { ...ctx, strategy: "atomic" })).toThrow(/atomic/);
  });
});

describe("item 4: tie order by identity (A0004.7)", () => {
  // a seeded shuffle: the order compose hands the rules over in never reaches the bytes
  const shuffle = <T>(list: readonly T[], seed: number): T[] => {
    const a = [...list];
    let s = seed;
    for (let i = a.length - 1; i > 0; i--) {
      s = (s * 1103515245 + 12345) % 2147483648;
      const j = s % (i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  };
  const key = (r: { layer: string; part: string; rule: Rule; selectors: readonly { selector: string; wrappers: readonly string[] }[] }): string => `${r.layer}|${r.part}|${r.rule.source}|${r.selectors.map((s) => [...s.wrappers, s.selector].join(">")).join(";")}`;
  it.each([
    ["button", ["theme", "theme.ts"], { prefix: "df" }],
    ["extras", ["extras", "theme", "extras.ts"], { prefix: "ex", adapters: [{ use: "css", skip: ["keyframes", "animation", "transition"] }] }],
  ] as [string, string[], R][])("%s: shuffled compose output prints the same rules in the same order", async (_n, p, config) => {
    const { model, core } = await run(await load(...p), config);
    const want = strategyResult(model, core, { prefix: config["prefix"] }).rules.map(key);
    const composed = core.compose(model);
    for (const seed of [1, 7, 42, 1234, 99991]) expect(printOrder(model, core, shuffle(composed, seed), config["prefix"]).map(key)).toEqual(want);
    expect(printOrder(model, core, [...composed].reverse(), config["prefix"]).map(key)).toEqual(want);
  });
  it("two parts' rules the keys leave tied print by the parts' identity (core.parts order), whatever the input order", async () => {
    const theme = { format: 2, components: { a: { css: { color: "red" }, states: { hover: { css: { color: "blue" } } } }, b: { css: { margin: 0 }, states: { hover: { css: { margin: 1 } } } } } };
    const { model, core } = await run(theme, { prefix: "df" });
    const composed = core.compose(model);
    const order = (list: readonly Rule[]): string[] => printOrder(model, core, list, "df").map((r) => `${r.layer}|${r.part}`);
    const want = ["refract.base.parts|a.root", "refract.base.parts|b.root", "refract.interactive.parts|a.root", "refract.interactive.parts|b.root"];
    expect(order(composed)).toEqual(want);
    expect(order([...composed].reverse())).toEqual(want);
  });
});

describe("Q944: a global element's has without a part reads any descendant", () => {
  it("builds with no error and prints a :has() of any descendant on the element", async () => {
    const { model, core } = await run({ format: 2, globals: { elements: { label: { css: { color: "red" }, when: [{ if: { has: { state: "checked" } }, css: { color: "blue" } }] } } } }, {});
    const rule = model.rules.find((r) => r.owner.kind === "global" && r.condition.has !== undefined)!;
    expect(rule).toBeDefined();
    const printed = selector(rule, model, core, { prefix: "df" })!.map((p) => p.selector).join(", ");
    expect(printed).toBe('label:where(:has(:is(:checked, [aria-checked="true"])))');
  });
});
