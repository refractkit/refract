// Step 167 (M1.T6.S7): `core.conditionOf` gives a rule's C13 key, its bare condition and the one `negatesDisabled` flag (Q957).
import { describe, expect, it } from "vitest";
import { build } from "../src/build.ts";
import { defineAdapter, FIRST_PARTY_KINDS } from "../src/adapter.ts";
import type { Core, Rule, ThemeModel } from "../src/adapter.ts";

const modelOf = async (theme: object): Promise<{ model: ThemeModel; core: Core }> => {
  let got: { model: ThemeModel; core: Core } | undefined;
  const probe = defineAdapter({ name: "json", capabilities: { kinds: FIRST_PARTY_KINDS, cascade: "tokens" }, print: (model, core) => ((got = { model, core }), []) });
  const r = await build(theme as never, { prefix: "df", adapters: ["json"] } as never, { adapters: { json: probe } } as never);
  if (got === undefined) throw new Error(JSON.stringify(r.messages.slice(0, 3)));
  return got!;
};
const theme = {
  format: 2,
  colors: { a: "#111111" },
  components: {
    chip: {
      element: "button",
      css: { color: "#111111" },
      states: { hover: { css: { color: "#222222" } }, disabled: { css: { opacity: 0.5 } }, checked: { css: { color: "#333333" } } },
      axes: { size: { sm: {}, lg: {} } },
    },
  },
};

describe("core.conditionOf", () => {
  it("the key is the C13 string, the condition has no disabled negation, an own hover on a part with disabled negates", async () => {
    const { model, core } = await modelOf(theme);
    const rules = core.compose(model).filter((r) => r.owner.path === "components.chip");
    const hover = rules.find((r) => r.condition.state?.all?.includes("hover"))!;
    expect(hover.condition.state?.not).toBeDefined(); // the build put the negation on the model's condition
    expect(core.conditionOf(model, hover)).toEqual({ key: "hover", condition: { state: { all: ["hover"] } }, negatesDisabled: true });
    const base = rules.find((r) => Object.keys(r.condition).length === 0)!;
    expect(core.conditionOf(model, base)).toEqual({ key: "base", condition: {}, negatesDisabled: false });
    const checked = rules.find((r) => r.condition.state?.all?.includes("checked"))!;
    expect(core.conditionOf(model, checked).negatesDisabled).toBe(false);
  });

  it("the rule's own flag counts when the condition holds no negation (the model-flag branch)", async () => {
    const { model, core } = await modelOf(theme);
    const checked = core.compose(model).find((r) => r.owner.path === "components.chip" && r.condition.state?.all?.includes("checked"))!;
    const flagged: Rule = { ...checked, negatesDisabled: true };
    expect(core.conditionOf(model, flagged)).toEqual({ key: "checked", condition: { state: { all: ["checked"] } }, negatesDisabled: true });
  });
});
