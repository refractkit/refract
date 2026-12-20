// M1.T6.S2 (step 161) run 2: the composed strategy result (ADR 0007 decision 1, Q257) from core's `compose`, against the golden component selectors.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { defineAdapter } from "@theme-registry/refract/adapter";
import type { Core, ThemeModel } from "@theme-registry/refract/adapter";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { strategyResult } from "../src/strategy.ts";
import type { StrategyResult } from "../src/strategy.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ws = (s: string): string => s.replace(/\s+/g, " ").trim();
async function run(theme: R, prefix: string, adapter: unknown = "css"): Promise<{ model: ThemeModel; core: Core; result: StrategyResult }> {
  let model: ThemeModel | undefined;
  let core: Core | undefined;
  const spy = defineAdapter({ ...css, print: (m, c, ctx) => ((model = m), (core = c), css.print(m, c, ctx)) });
  const r = await build(theme as never, { prefix, adapters: [adapter] } as never, { adapters: { css: spy } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return { model: model!, core: core!, result: strategyResult(model!, core!, { prefix }) };
}
/** `layer|at-rules|selector` of every rule of a stylesheet. */
function goldenKeys(text: string): string[] {
  const out: string[] = [];
  postcss.parse(text).walkRules((rule) => {
    const wrappers: string[] = [];
    let layer = "";
    for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
      const a = at as postcss.AtRule;
      if (a.name === "layer") layer = a.params;
      else wrappers.unshift(`@${a.name} ${a.params}`);
    }
    out.push(`${layer}|${wrappers.join(" > ")}|${ws(rule.selector)}`);
  });
  return out;
}
const keys = (res: StrategyResult, part?: (p: string) => boolean): string[] => res.rules.filter((r) => !part || part(r.part)).flatMap((r) => r.selectors.map((s) => `${r.layer}|${s.wrappers.join(" > ")}|${ws(s.selector)}`));

describe("the golden button through strategyResult", async () => {
  const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
  const { result } = await run(theme, "df");
  it("prints every part rule of button.css in its layer, with its at-rules and selector, in the golden's print order (Q940; the derived forced-colors fix is T6.S4's)", () => {
    const want = goldenKeys(readFileSync(golden("expected", "css-components", "components", "button.css"), "utf8")).filter((k) => !k.includes("@media (forced-colors: active)"));
    expect(keys(result, (p) => p.startsWith("button."))).toEqual(want);
  });
  it("one class per part (from core.parts); rules in layer order", () => {
    expect(result.classMap["button.root"]).toBe("df-button");
    expect(result.classMap["button.icon"]).toBe("df-button-icon");
    const layers = ["refract.base.parts", "refract.interactive.parts", "refract.selected.parts", "refract.invalid-disabled.parts", "refract.env.parts"];
    const idx = result.rules.map((r) => layers.indexOf(r.layer));
    expect(idx.every((x) => x >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    // axis values are attribute rules on the part's one class
    expect(keys(result).some((k) => k.includes('.df-button:where([data-df-button-kind="soft"]'))).toBe(true);
    // the folded mixin declarations come first, each with the mixin's raw path
    const base = result.rules.find((r) => r.part === "button.root" && Object.keys(r.rule.condition).length === 0)!;
    expect(base.rule.declarations[0]!.source).toMatch(/\.mixins\./);
  });
});

describe("the extras golden through strategyResult", () => {
  it("every component's part rules match expected/theme.css's part and instance layers, with the layer, in print order (M6, Q940)", async () => {
    const theme = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const { result } = await run(theme, "ex", { use: "css", skip: ["keyframes", "animation", "transition"] });
    const want = goldenKeys(readFileSync(golden("extras", "expected", "theme.css"), "utf8")).filter((k) => /^refract\.(base|interactive|selected|invalid-disabled|env)\.(parts|instances)\|/.test(k));
    const lines: string[] = [];
    for (const c of [...new Set(result.rules.map((r) => r.part.split(".")[0]!))]) {
      const mine = want.filter((k) => new RegExp(`\\|[^|]*(^|[( |])\\.ex-${c}([^\\w-]|$)`).test(k) || new RegExp(`\\|\\.ex-${c}-`).test(k));
      const got = keys(result, (p) => p.startsWith(`${c}.`));
      lines.push(`${c}: missing ${mine.filter((k) => !got.includes(k)).join(" ; ")}, extra ${got.filter((k) => !mine.includes(k)).join(" ; ")}`);
      // print order: the golden's, for the rules both hold
      expect(got.filter((k) => mine.includes(k)), c).toEqual(mine.filter((k) => got.includes(k)));
    }
    for (const l of lines) expect(l).toMatch(/missing , extra $/);
  });
});

describe("declarations in the extras golden's order (open 2 Q540, open 3)", () => {
  it("each rule's properties print as expected/theme.css prints them: component variables first, a base shorthand restated before the value's longhand", async () => {
    const theme = (await import(pathToFileURL(golden("extras", "theme", "extras.ts")).href)).default as R;
    const { result } = await run(theme, "ex", { use: "css", skip: ["keyframes", "animation", "transition"] });
    const want = new Map<string, string[]>();
    postcss.parse(readFileSync(golden("extras", "expected", "theme.css"), "utf8")).walkRules((rule) => {
      const wrappers: string[] = [];
      let layer = "";
      for (let at = rule.parent; at && at.type !== "root"; at = at.parent) {
        const a = at as postcss.AtRule;
        if (a.name === "layer") layer = a.params;
        else wrappers.unshift(`@${a.name} ${a.params}`);
      }
      const props: string[] = [];
      // the `container` line is the part's container (printed from the context, P2), not a declaration of the rule
      rule.walkDecls((d) => void (d.prop !== "container" && props.push(d.prop.startsWith("--") ? "--" : d.prop)));
      want.set(`${layer}|${wrappers.join(" > ")}|${ws(rule.selector)}`, props);
    });
    const kebab = (p: string): string => (p.startsWith("--") ? "--" : p.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`));
    const diffs: string[] = [];
    for (const r of result.rules)
      for (const s of r.selectors) {
        const k = `${r.layer}|${s.wrappers.join(" > ")}|${ws(s.selector)}`;
        const got = r.rule.declarations.map((d) => kebab(d.property));
        // a varying prints its variable and the property (partDeclarations), where it sits
        for (const v of [...(r.rule.varying ?? [])].reverse()) got.splice(v.at, 0, "--", kebab(v.property));
        const exp = want.get(k);
        if (exp !== undefined && exp.join(" ") !== got.join(" ")) diffs.push(`${k}: ${got.join(" ")} ≠ ${exp.join(" ")}`);
      }
    expect(diffs).toEqual([]);
    const tag = result.rules.find((r) => r.selectors.some((s) => s.selector.includes('data-ex-tag-fit-sm="airy"')))!;
    expect(tag.rule.declarations.map((d) => d.property)).toEqual(["padding", "paddingInline"]);
    const card = result.rules.find((r) => r.rule.declarations.some((d) => d.property.startsWith("--")))!;
    expect(card.rule.declarations[0]!.property).toMatch(/^--/);
  });
});

describe("composed: a used mixin's conditioned entry prints on the part (Q898)", () => {
  it("the mixin's focus entry is a rule of the part's class, in its band's layer", async () => {
    const theme = { format: 2, components: { mixins: { ring: { css: { outlineWidth: "2px" }, states: { focusVisible: { css: { opacity: 0.5 } } } } }, b: { parts: { root: { use: ["components.mixins.ring"], css: { color: "red" } } } } } };
    const { result } = await run(theme, "df");
    expect(keys(result)).toEqual(["refract.base.parts||.df-b", "refract.interactive.parts||.df-b:where(:focus-visible)"]);
    expect(result.rules[1]!.rule.declarations[0]!.source).toBe("components.mixins.ring.states.focusVisible.css.opacity");
  });
  it("atomic is not printed yet (strategy as an adapter option is the config check's: refract/test/longhands-compose.test.ts)", async () => {
    const theme = { format: 2, components: { b: { css: { color: "red" } } } };
    const { model, core } = await run(theme, "df");
    expect(() => strategyResult(model, core, { prefix: "df" }, "atomic")).toThrow(/atomic/);
  });
});
