// M1.T5.S3 part 1 (step 142a): the comparator, tiers and the in-tier refinements (S0 §4.2, Q865, Q288, Q433, Q871), and the part and
// mixin `Rule`s in `model.rules` (S0 §2, P6). Every winner line of S0 §4.4, through a real build.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { conditionKey, parseIf } from "../src/core/model/condition";
import type { Rule } from "../src/core/model/types";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const BASE: R = {
  format: 2,
  breakpoints: { sm: 640, md: 768, lg: 1024, xl: 1280 },
  // declared out of alphabetical order, so the identity fallback can't pass for container order
  containers: { side: { sizes: { sm: 200, md: 400 } }, card: { sizes: { sm: 320, md: 480 } } },
};
const rulesOf = async (component: R, extra: R = {}) => {
  const r = await build({ ...BASE, ...extra, components: { b: component } } as never, NONE);
  const errors = r.messages.filter((m) => m.level === "error");
  return { rules: (r.model?.rules ?? []).filter((x: Rule) => x.owner.path === "components.b"), messages: r.messages, errors };
};
const PARTS = { root: {}, label: {} };
// out of alphabetical order (tone, kind, size): the later axis is size, then kind; identity order would say the opposite
const AXES = { tone: ["calm", "loud"], kind: ["solid", "soft"], size: ["sm", "md"] };
/** `a` sorts before `b` on part `part`: both written as `when` entries, `b` first, so written order can't decide. */
const before = async (a: R, b: R, part = "root") => {
  const when = [{ if: b, css: { color: "blue" } }, { if: a, css: { color: "red" } }];
  const { rules, errors } = await rulesOf({ axes: AXES, parts: { ...PARTS, [part]: { when } } });
  expect(errors).toEqual([]);
  const at = (c: R) => rules.find((x) => x.part === part && conditionKey({ ...x.condition, state: x.condition.state && { ...x.condition.state, not: undefined } } as never) === conditionKey(parseIf(c as never, { component: "b" })))!;
  return at(a).order < at(b).order;
};

describe("S0 §4.4: ADR 0004 d7's winners (the second sorts later)", () => {
  it.each([
    ["hover < active", { state: "hover" }, { state: "active" }],
    ["hover < focusVisible", { state: "hover" }, { state: "focusVisible" }],
    ["hover < disabled", { state: "hover" }, { state: "disabled" }],
    ["{ hover, at md } < disabled", { state: "hover", at: "md" }, { state: "disabled" }],
    ["{ hover, kind=solid } < disabled", { state: "hover", axis: { kind: "solid" } }, { state: "disabled" }],
    ["own hover < has(disabled)", { state: "hover" }, { has: { part: "label", state: "disabled" } }],
    ["hover < pressed", { state: "hover" }, { state: "pressed" }],
    ["checked < pressed", { state: "checked" }, { state: "pressed" }],
    ["at md < kind=solid", { at: "md" }, { axis: { kind: "solid" } }],
    ["at md < { at md, kind=solid }", { at: "md" }, { at: "md", axis: { kind: "solid" } }],
    ["kind=solid < { at md, kind=solid }", { axis: { kind: "solid" } }, { at: "md", axis: { kind: "solid" } }],
    ["at md < at lg", { at: "md" }, { at: "lg" }],
    ["max lg < max sm", { at: { max: "lg" } }, { at: { max: "sm" } }],
    ["at md < container card sm", { at: "md" }, { container: { card: "sm" } }],
    ["{ kind, tone } < { size, tone } (the later axis)", { axis: { kind: "solid", tone: "calm" } }, { axis: { size: "sm", tone: "calm" } }],
    ["tone < kind (the later axis; identity order is the reverse)", { axis: { tone: "calm" } }, { axis: { kind: "solid" } }],
    ["{ kind=solid, at md } < { kind=solid, at lg } (narrower last)", { axis: { kind: "solid" }, at: "md" }, { axis: { kind: "solid" }, at: "lg" }],
    ["at lg < { at md, print } (count)", { at: "lg" }, { at: "md", env: "print" }],
    ["invalid < { invalid, userInvalid } (count)", { state: "invalid" }, { state: ["invalid", "userInvalid"] }],
    ["userInvalid < { invalid, userInvalid } (count)", { state: "userInvalid" }, { state: ["invalid", "userInvalid"] }],
    ["{ reduced-motion, hover } < { reduced-motion, pressed } (Q869)", { env: "reduced-motion", state: "hover" }, { env: "reduced-motion", state: "pressed" }],
    ["pressed < { reduced-motion, hover } (the env layer)", { state: "pressed" }, { env: "reduced-motion", state: "hover" }],
  ])("%s", async (_t, a, b) => expect(await before(a, b)).toBe(true));
  it("the helper can fail: reversed pairs are false (written order never decides)", async () => {
    expect(await before({ state: "active" }, { state: "hover" })).toBe(false);
    expect(await before({ at: "lg" }, { at: "md" })).toBe(false);
    expect(await before({ axis: { size: "sm", tone: "calm" } }, { axis: { kind: "solid", tone: "calm" } })).toBe(false);
  });
  it("within(root/hover) < within(root/has(hover)) on a part inside", async () => {
    expect(await before({ within: { part: "root", state: "hover" } }, { within: { part: "root", has: { part: "label", state: "hover" } } }, "label")).toBe(true);
  });
  it("the later axis through within: within(root/kind=solid) < within(root/size=sm)", async () => {
    expect(await before({ within: { part: "root", axis: { kind: "solid" } } }, { within: { part: "root", axis: { size: "sm" } } }, "label")).toBe(true);
  });
  it("two containers: the later in containers wins (side is declared first, card later)", async () => {
    expect(await before({ container: { side: "sm" } }, { container: { card: "sm" } })).toBe(true);
  });
});

describe("tiers and notes", () => {
  it("equal tuples share a tier; narrower last orders md before lg inside it", async () => {
    const { rules } = await rulesOf({ when: [{ if: { at: "lg" }, css: { color: "a" } }, { if: { at: "md" }, css: { color: "b" } }, { if: { at: { max: "sm" } }, css: { color: "c" } }] });
    const byAt = Object.fromEntries(rules.map((r) => [JSON.stringify(r.condition.at), r]));
    const md = byAt['{"min":"md"}']!;
    const lg = byAt['{"min":"lg"}']!;
    expect([md.tier === lg.tier, md.order < lg.order]).toEqual([true, true]);
  });
  const axisNote = async (when: R[]) => (await rulesOf({ axes: AXES, parts: { root: { when } } })).messages.filter((m) => m.code === "cascade.axis-tie");
  it("the later axis decides with a note naming the winner, whichever is written first (Q871)", async () => {
    const tone = { if: { axis: { tone: "calm" } }, css: { color: "blue" } };
    const kind = { if: { axis: { kind: "solid" } }, css: { color: "red" } };
    for (const when of [[tone, kind], [kind, tone]]) {
      const n = await axisNote(when);
      expect(n.map((m) => [m.level, m.problem.startsWith("kind=solid and tone=calm"), m.problem.includes("the axis kind is later in axes than tone, so kind=solid wins")])).toEqual([["note", true, true]]);
    }
  });
  it("no note when the values agree, when the pair can never both match, or when the combined entry sets the property", async () => {
    expect(await axisNote([{ if: { axis: { tone: "calm" } }, css: { color: "red" } }, { if: { axis: { kind: "solid" } }, css: { color: "red" } }])).toEqual([]);
    expect(await axisNote([{ if: { axis: { kind: "solid", tone: "calm" } }, css: { color: "red" } }, { if: { axis: { size: "sm", tone: "loud" } }, css: { color: "blue" } }])).toEqual([]);
    expect(await axisNote([{ if: { axis: { tone: "calm" } }, css: { color: "blue" } }, { if: { axis: { kind: "solid" } }, css: { color: "red" } }, { if: { axis: { tone: "calm", kind: "solid" } }, css: { color: "green" } }])).toEqual([]);
  });
  it("the within form of the later axis notes too", async () => {
    const r = await rulesOf({ axes: AXES, parts: { root: {}, label: { when: [{ if: { within: { part: "root", axis: { kind: "solid" } } }, css: { color: "red" } }, { if: { within: { part: "root", axis: { tone: "calm" } } }, css: { color: "blue" } }] } } });
    expect(r.messages.filter((m) => m.code === "cascade.axis-tie").map((m) => m.path)).toEqual(["components.b.parts.label.when[0]"]);
  });
  it("container order notes once per (container pair, property)", async () => {
    const r = await rulesOf({ when: [{ if: { container: { card: "sm" } }, css: { color: "blue", width: 1 } }, { if: { container: { side: "sm" } }, css: { color: "red", width: 2 } }] });
    const n = r.messages.filter((m) => m.code === "cascade.container-order");
    expect(n.map((m) => [m.path, m.problem.includes("the container card is later in containers than side")])).toEqual([["components.b.when[0]", true], ["components.b.when[0]", true]]);
  });
  it("pseudo-elements sort after the part's box, each its own list", async () => {
    const { rules } = await rulesOf({ css: { color: "a" }, states: { disabled: { css: { color: "b" } } }, pseudo: { before: { css: { content: '""' } } } });
    expect(rules.map((r) => [r.condition.pseudo ?? "", r.order])).toEqual([["", 0], ["", 1], ["before", 2]]);
  });
});

describe("the Rules (S0 §2, P6)", () => {
  it("a use-only own entry nothing landed on keeps its rule, so use stays as data", async () => {
    const r = await build({ ...BASE, colors: { mixins: { a: { states: { hover: { css: { color: "red" } } } } } }, components: { b: { use: ["colors.mixins.a"] } } } as never, NONE);
    const part = r.model!.rules.filter((x: Rule) => x.owner.kind === "part");
    expect(part.map((x) => [x.source, x.use, x.declarations.length])).toEqual([["components.b", ["colors.mixins.a"], 0]]);
  });
  it("own entries keep use as data and their own declarations; mixin entries are mixin rules ordered among themselves; not is on the rule", async () => {
    const r = await build({ ...BASE, colors: { mixins: { a: { states: { hover: { css: { color: "red" } } }, css: { color: "blue" } } } }, components: { b: { use: ["colors.mixins.a"], css: { padding: 4 }, states: { disabled: { css: { opacity: 0.5 } } } } } } as never, NONE);
    const part = r.model!.rules.filter((x: Rule) => x.owner.kind === "part");
    expect(part.map((x) => [x.source, x.use, x.declarations.map((d) => d.property), x.band])).toEqual([
      ["components.b", ["colors.mixins.a"], ["padding"], "base"],
      ["components.b.states.disabled", undefined, ["opacity"], "invalid-disabled"],
    ]);
    const mixin = r.model!.rules.filter((x: Rule) => x.owner.kind === "mixin");
    expect(mixin.map((x) => [x.source, x.order, x.band])).toEqual([["colors.mixins.a", 0, "base"], ["colors.mixins.a.states.hover", 1, "interactive"]]);
    // the part's base entry orders before disabled; the contributed hover sits between them in the composed list (order 1)
    expect(part.map((x) => x.order)).toEqual([0, 2]);
  });
});

// ---- the reference examples: no new error; rule counts in the progress file
describe("142a: the examples order with no error", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "components")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const files = dir ? ["components", "states"].flatMap((d) => readdirSync(join(dir, d)).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `${d}/${f}`)) : [];
  suite("built for real", () => {
    it.each(files)("%s", async (rel) => {
      const theme = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
      const r = await build(structuredClone(theme), NONE);
      expect(r.messages.filter((m) => m.level === "error" && /^(cascade|condition|build)\./.test(m.code) && !["build.not-yet"].includes(m.code))).toEqual([]);
    });
  });
});

describe("a JSON alias inside join (step 142a)", () => {
  it("reads as the same ref as ref() in a component's css and in a token", async () => {
    const { cssExpr } = await import("../src/core/model/tokens");
    expect(cssExpr({ join: ["calc(-1 * ", "{borders.width.thin}", ")"] })).toEqual(cssExpr({ join: ["calc(-1 * ", { ref: "borders.width.thin" }, ")"] }));
  });
});
