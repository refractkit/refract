// Step 236c (M1.T7.S18c, Q1334): the changed-winner comparison loses its false positives. Each case is one rule written as a 0.1 plan (`WinnerPlan`: what `components` read) and the 0.2 theme core builds
// from it; none needs a port. Every "no item" case fails on the comparison before this step (the item it used to list is named in the case), and the last case is a real changed winner that stays listed.
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { compareWinners } from "../src/index.ts";
import type { PlanRule, WinnerPlan } from "../src/types.ts";

type Dict = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let idx = 0;
/** One 0.1 rule of a part (the order numbers are `core/states.ts`' sort keys: hover 40, invalid 160, disabled 250). */
const rule = (part: string, recipe: number, cond: Dict, css: Dict, order?: number): PlanRule => ({ part, recipe, cond, css, vars: {}, from: ["components", "recipes", "c", String(idx)], idx: idx++, ...(order !== undefined && { order }) });
const plan = (component: string, parts: string[], axes: WinnerPlan["axes"], rules: PlanRule[]): WinnerPlan => ({ component, parts, single: false, axes, variants: {}, rules });
async function changed(components: Dict, plans: WinnerPlan[]): Promise<ReturnType<typeof compareWinners>> {
  const raw = { format: 2, components };
  const b = await build(raw as never, { prefix: "t", adapters: [] } as never, { json: true, adapters: [] } as never);
  expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return compareWinners(plans, raw, b.model, new Set()).filter((i) => i.kind === "changed-winner");
}
async function everything(components: Dict, plans: WinnerPlan[]): Promise<ReturnType<typeof compareWinners>> {
  const raw = { format: 2, components };
  const b = await build(raw as never, { prefix: "t", adapters: [] } as never, { json: true, adapters: [] } as never);
  expect(b.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return compareWinners(plans, raw, b.model, new Set());
}
const text = (items: Awaited<ReturnType<typeof changed>>): string[] => items.map((i) => `${i.longhands?.join(",")} | ${i.sets?.join(" ; ")}`);

describe("236c P1: an ancestor's has is its own subject, held or not independently of the ancestor", () => {
  // 0.2 prints `within root, has disabled` as `:where(.field:has(:is(:disabled))) .label`: a descendant is disabled, not the root. Core's context lists no descendants and read the entry as always holding;
  // 0.1's `within root, has` rules were left out of the comparison. Both sides now hold `root has disabled` apart from `root: disabled`.
  const label = (when: Dict[]): Dict => ({ field: { parts: { root: { css: { display: "flex" } }, label: { css: { color: "#111111" }, when } } } });
  const twin = (color = "#999999"): Dict => ({ if: { within: { part: "root", has: { state: "disabled" } } }, css: { color } });
  const plain = (color = "#999999"): Dict => ({ if: { within: { part: "root", state: "disabled" } }, css: { color } });
  const rBase = (): PlanRule => rule("label", 0, {}, { color: "#111111" });
  const rPlain = (): PlanRule => rule("label", 0, { within: { part: "root", state: "disabled" } }, { color: "#999999" }, 250);
  const rTwin = (): PlanRule => rule("label", 0, { within: { part: "root", has: { state: "disabled" } } }, { color: "#999999" }, 250);
  const pl = (rules: PlanRule[]): WinnerPlan => plan("field", ["root", "label"], {}, rules);
  it("both reads in 0.1 and in 0.2: no item (before: 0.2 named the twin as the winner where nothing holds)", async () => {
    expect(text(await changed(label([twin(), plain()]), [pl([rBase(), rPlain(), rTwin()])]))).toEqual([]);
  });
  it("the has read alone in 0.2 against 0.1's plain read: listed at root disabled (A1; before: unlisted)", async () => {
    const items = await changed(label([twin()]), [pl([rBase(), rPlain()])]);
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1 showed #999999");
    expect(items[0]!.what).toContain("0.2 shows #111111");
    expect(items[0]!.sets).toEqual(["root: disabled"]);
  });
  it("a has read that 0.2 lost is listed, and the state is named 'root has disabled' (A3)", async () => {
    const items = await changed(label([plain()]), [pl([rBase(), rPlain(), rTwin()])]);
    expect(items).toHaveLength(1);
    expect(items[0]!.sets).toEqual(["root has disabled"]);
    expect(items[0]!.what).toContain("0.1 showed #999999");
    expect(items[0]!.what).toContain("within root: has disabled");
  });
  it("0.1's more specific read against the has twin in a later layer is listed (A2: hover + focusWithin; A4: focusWithin + checked)", async () => {
    const a2 = [{ if: { within: { part: "root", state: ["hover", "focusWithin"] } }, css: { color: "#333333" } }, plain(), twin()];
    const r2 = [rBase(), rule("label", 0, { within: { part: "root", state: ["hover", "focusWithin"] } }, { color: "#333333" }, 40), rPlain(), rTwin()];
    const i2 = await changed(label(a2), [pl(r2)]);
    expect(i2.length).toBeGreaterThan(0);
    expect(i2[0]!.what).toContain("0.1 showed #333333");
    expect(i2[0]!.what).toContain("0.2 shows #999999");
    const a4 = [{ if: { within: { part: "root", state: ["focusWithin", "checked"] } }, css: { color: "#333333" } }, twin()];
    const r4 = [rBase(), rule("label", 0, { within: { part: "root", state: ["focusWithin", "checked"] } }, { color: "#333333" }, 40), rTwin()];
    const i4 = await changed(label(a4), [pl(r4)]);
    expect(i4.length).toBeGreaterThan(0);
    expect(i4[0]!.what).toContain("0.2 shows #999999");
  });
  it("a combined read (the ancestor's state and its descendant's) holds only when both hold: equal sides give no item, a wrong value is listed", async () => {
    const both = (color: string): Dict => ({ if: { within: { part: "root", state: "hover", has: { state: "checked" } } }, css: { color } });
    const r = [rBase(), rule("label", 0, { within: { part: "root", state: "hover", has: { state: "checked" } } }, { color: "#555555" }, 40)];
    expect(text(await changed(label([both("#555555")]), [pl(r)]))).toEqual([]);
    const items = await changed(label([both("#565656")]), [pl(r)]);
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("when root: hover + root has checked");
    expect(items[0]!.what).toContain("0.1 showed #555555");
  });
  it("a has that reads a descendant part is not compared, and a check line per part counts it", async () => {
    const r = [rBase(), rule("label", 0, { within: { part: "root", has: { part: "input", state: "disabled" } } }, { color: "#999999" }, 250)];
    const c = label([{ if: { within: { part: "root", has: { part: "input", state: "disabled" } } }, css: { color: "#999999" } }]);
    (c["field"].parts as Dict)["input"] = { css: { display: "block" } };
    const items = await everything(c, [pl(r)]);
    expect(items.filter((i) => i.kind === "changed-winner")).toEqual([]);
    expect(items.some((i) => i.kind === "check" && i.what.includes("1 rule of 0.1 and 1 entry of 0.2 that read a descendant part or an axis of an ancestor"))).toBe(true);
  });
});

describe("236c P2: a read of the root at an axis' default value holds when the axis has none", () => {
  // 0.1 printed `.badge-solid .badge-dot` (the root's default class) over the dot's own `.badge-dot`; the model needed the atom `root: kind=solid` in the set and so let the base win by order
  const components = {
    badge: {
      axes: { kind: { $default: "solid", solid: { css: { color: "#ffffff" } }, soft: { css: { color: "#000000" } } } },
      parts: {
        root: { css: { display: "inline-flex" } },
        dot: { css: { background: "#111111" }, when: [{ if: { within: { part: "root", axis: { kind: "solid" } } }, css: { background: "#ffffff" } }] },
      },
    },
  };
  const p = plan("badge", ["root", "dot"], { kind: { values: ["solid", "soft"], default: "solid" } }, [rule("dot", 0, {}, { background: "#111111" }), rule("dot", 0, { within: { part: "root", axis: { kind: "solid" } } }, { background: "#ffffff" })]);
  it("the default value: no item (before: 0.1 showed the base, 0.2 the solid value, where nothing holds)", async () => {
    expect(text(await changed(components, [p]))).toEqual([]);
  });
  it("another value of the axis does not get the default's rule", async () => {
    const soft = JSON.parse(JSON.stringify(components));
    soft.badge.parts.dot.when[0].if.within.axis.kind = "soft";
    const q = plan("badge", ["root", "dot"], { kind: { values: ["solid", "soft"], default: "solid" } }, [rule("dot", 0, {}, { background: "#111111" }), rule("dot", 0, { within: { part: "root", axis: { kind: "soft" } } }, { background: "#ffffff" })]);
    expect(text(await changed(soft, [q]))).toEqual([]);
  });
});

describe("236c P3: a within read of another component's part needs that ancestor", () => {
  // a rule with no state of its own on the ancestor (`within table.row`) held in every set on 0.1's side, so 0.2's absent entry looked like a lost declaration
  const components = {
    table: { parts: { root: { css: { display: "block" } }, row: { css: { display: "flex" } } } },
    "skeleton-row": { parts: { root: { css: { display: "flex" }, when: [{ if: { within: { part: "table.row" } }, css: { flex: 1, minWidth: 0 } }] } } },
  };
  const p = plan("skeleton-row", ["root"], {}, [rule("root", 0, {}, { display: "flex" }), rule("root", 0, { within: { part: "table.row" } }, { flex: 1, minWidth: 0 })]);
  it("no ancestor: no item (before: 0.1 showed flex 1 where nothing holds, 0.2 nothing)", async () => {
    expect(text(await changed(components, [p]))).toEqual([]);
  });
});

describe("236c P6 (and the P3 of an instance part): an axis value on a part rides on the root's carrier", () => {
  // the grouped modifier `{ part, axis }` of 236a on an instance part: the part's own variant class in 0.1 is the root's carrier in 0.2, and the part's entry reads `within root, axis`; the axis is on the root, not in the part's context
  const axes = { "side-collapsed": { values: [true], part: "side" } };
  const components = (css: Dict): Dict => ({
    select: { parts: { root: { css: { display: "flex" } } } },
    rail: {
      axes,
      parts: {
        root: { css: { display: "flex" } },
        side: { instance: "select", css: css, when: [{ if: { axis: { "side-collapsed": true } }, css: { width: "43px", alignSelf: "unset" } }] },
      },
    },
  });
  const rules = (base: Dict): PlanRule[] => [rule("side", 0, {}, base), rule("side", 0, { axis: { "side-collapsed": true } }, { width: "43px", alignSelf: "unset" })];
  const ax = { "side-collapsed": { values: [true] as (string | true)[] } };
  it("the axis entry sets what the base sets: no item (before: 0.2 showed the base, as the entry did not hold)", async () => {
    expect(text(await changed(components({ width: "auto", alignSelf: "stretch" }), [plan("rail", ["root", "side"], ax, rules({ width: "auto", alignSelf: "stretch" }))]))).toEqual([]);
  });
  it("the axis entry sets what the base does not: no item (before: 0.2 showed nothing, 'a shorthand reset it')", async () => {
    expect(text(await changed(components({ display: "block" }), [plan("rail", ["root", "side"], ax, rules({ display: "block" }))]))).toEqual([]);
  });
  it("a different value on the entry is still listed", async () => {
    const c = components({ width: "auto", alignSelf: "stretch" });
    c["rail"].parts.side.when[0].css.width = "44px";
    const items = await changed(c, [plan("rail", ["root", "side"], ax, rules({ width: "auto", alignSelf: "stretch" }))]);
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1 showed 43px");
    expect(items[0]!.what).toContain("0.2 shows 44px");
  });
});

describe("236c P4: a state in a later layer than a variant, with the variant's sibling at its default", () => {
  // a drop zone: `layout` (default stacked) carries the invalid state; `dragging` is another recipe's class. 0.1: the invalid rule (class + state) beats the dragging rule (class). 0.2: invalid is in a later layer than the base.
  // The comparison left out every rule of an axis value that was the default, so only the dragging rule was left in 0.1's set and "won"
  const axes: WinnerPlan["axes"] = { layout: { values: ["stacked"], default: "stacked" }, dragging: { values: [true] } };
  const components = (invalid: string): Dict => ({
    zone: {
      axes: { layout: { $default: "stacked", stacked: {} }, dragging: [true] },
      parts: {
        root: {
          css: { borderColor: "#cccccc" },
          states: { hover: { css: { borderColor: "#bbbbbb" } } },
          when: [
            { if: { axis: { dragging: true } }, css: { borderColor: "#0000ff" } },
            { if: { state: "hover", axis: { dragging: true } }, css: { borderColor: "#0000ee" } },
            { if: { aria: "invalid" }, css: { borderColor: invalid } },
          ],
        },
      },
    },
  });
  const rules = (invalid: string): PlanRule[] => [
    rule("root", 0, { axis: { layout: "stacked" } }, { borderColor: "#cccccc" }),
    rule("root", 0, { state: "hover", axis: { layout: "stacked" } }, { borderColor: "#bbbbbb" }, 40),
    rule("root", 0, { aria: "invalid", axis: { layout: "stacked" } }, { borderColor: invalid }, 160),
    rule("root", 1, { axis: { dragging: true } }, { borderColor: "#0000ff" }),
    rule("root", 1, { state: "hover", axis: { dragging: true } }, { borderColor: "#0000ee" }, 40),
  ];
  it("dragging + invalid: no item (before: 0.1 showed the dragging colour, 0.2 the invalid one)", async () => {
    const items = await changed(components("#ff0000"), [plan("zone", ["root"], axes, rules("#ff0000"))]);
    expect(items.filter((i) => (i.sets ?? []).some((s) => !s.includes("hover")))).toEqual([]);
  });
  it("a real changed winner stays: dragging + hover + invalid, where 0.1 printed the hover rule after the invalid one at the same specificity and 0.2 puts invalid in a later layer", async () => {
    const items = await changed(components("#ff0000"), [plan("zone", ["root"], axes, rules("#ff0000"))]);
    expect(items).toHaveLength(1);
    expect(items[0]!.sets).toEqual(["dragging + hover + aria-invalid"]);
    expect(items[0]!.what).toContain("0.1 showed #0000ee");
    expect(items[0]!.what).toContain("0.2 shows #ff0000");
    expect(items[0]!.entries).toHaveLength(2);
  });
});

describe("236c review round 1: what each fix must still list", () => {
  // P2: the own root at an axis value is read from the configuration's axes on both sides
  const badge = (def: string, cond: Dict | undefined, v = "#ffffff"): Dict => ({
    badge: {
      axes: { kind: { $default: def, solid: { css: { color: "#ffffff" } }, soft: { css: { color: "#000000" } } } },
      parts: { root: { css: { display: "inline-flex" } }, dot: { css: { background: cond === undefined ? v : "#111111" }, ...(cond !== undefined && { when: [{ if: cond, css: { background: v } }] }) } },
    },
  });
  const solid = (): Dict => ({ within: { part: "root", axis: { kind: "solid" } } });
  const bp = (): WinnerPlan => plan("badge", ["root", "dot"], { kind: { values: ["solid", "soft"], default: "solid" } }, [rule("dot", 0, {}, { background: "#111111" }), rule("dot", 0, solid(), { background: "#ffffff" })]);
  it("P2: 0.2's default is another value than 0.1's: listed", async () => {
    const items = await changed(badge("soft", solid()), [bp()]);
    expect(items.length).toBeGreaterThan(0);
  });
  it("P2: a wrong value on the default read, and a read of another axis value, are listed", async () => {
    expect((await changed(badge("solid", solid(), "#eeeeee"), [bp()])).length).toBeGreaterThan(0);
    expect((await changed(badge("solid", { within: { part: "root", axis: { kind: "soft" } } }), [bp()])).length).toBeGreaterThan(0);
  });
  it("P2: 0.2 lost the condition (always the value): listed at the axis value 0.1's rule does not hold for, naming only what the configuration holds (D3)", async () => {
    const items = await changed(badge("solid", undefined), [bp()]);
    expect(items).toHaveLength(1);
    expect(items[0]!.sets).toEqual(["kind=soft"]);
    expect(items[0]!.what).toContain("0.1 showed #111111");
    expect(items[0]!.what).toContain("0.2 shows #ffffff");
  });

  it("P2 (round 2): a read of the own root at an axis the plan lacks, or at a value it does not list, is not dropped", async () => {
    const c = badge("solid", { within: { part: "root", axis: { kind: "soft" } } }, "#eeeeee");
    const r = [rule("dot", 0, {}, { background: "#111111" }), rule("dot", 0, { within: { part: "root", axis: { kind: "soft" } } }, { background: "#ffffff" })];
    expect((await changed(c, [plan("badge", ["root", "dot"], {}, r)])).length).toBeGreaterThan(0);
    expect((await changed(c, [plan("badge", ["root", "dot"], { kind: { values: ["solid"], default: "solid" } }, r)])).length).toBeGreaterThan(0);
  });

  // P3: a within of another part
  const sk = (when: Dict[], css: Dict = { display: "flex" }): Dict => ({ table: { parts: { root: { css: { display: "block" } }, row: { css: { display: "flex" } } } }, "skeleton-row": { parts: { root: { css, when } } } });
  const sp = (): WinnerPlan => plan("skeleton-row", ["root"], {}, [rule("root", 0, {}, { display: "flex" }), rule("root", 0, { within: { part: "table.row" } }, { flex: 1, minWidth: 0 })]);
  it("P3: 0.2 lost the within entry: listed with the value 0.1 showed, 'no entry sets it'", async () => {
    const items = await changed(sk([]), [sp()]);
    expect(items).toHaveLength(2);
    expect(items[0]!.what).toContain("when in row");
    expect(items[0]!.what).toContain("no entry sets it");
    expect(items.map((i) => i.longhands?.join())).toEqual(["flex", "minWidth"]);
  });
  it("P3: a wrong value on the within entry is listed", async () => {
    const items = await changed(sk([{ if: { within: { part: "table.row" } }, css: { flex: 2, minWidth: 0 } }]), [sp()]);
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1 showed 1");
    expect(items[0]!.what).toContain("0.2 shows 2");
  });
  it("P3: 0.2 made it unconditional: a check line carries the values, not only the names", async () => {
    const items = await everything(sk([], { display: "flex", flex: 1, minWidth: 0 }), [sp()]);
    const c = items.find((i) => i.kind === "check" && i.what.includes("left unset"));
    expect(c).toBeDefined();
    expect(c!.what).toContain("flex is 1 from components.skeleton-row.parts.root");
  });

  // P4: the base and the state at the default
  const zone = (inv: string, base = "#cccccc"): Dict => ({ zone: { axes: { layout: { $default: "stacked", stacked: {} }, dragging: [true] }, parts: { root: { css: { borderColor: base }, when: [{ if: { axis: { dragging: true } }, css: { borderColor: "#0000ff" } }, { if: { aria: "invalid" }, css: { borderColor: inv } }] } } } });
  const zp = (): WinnerPlan => plan("zone", ["root"], { layout: { values: ["stacked"], default: "stacked" }, dragging: { values: [true] } }, [rule("root", 0, { axis: { layout: "stacked" } }, { borderColor: "#cccccc" }), rule("root", 0, { aria: "invalid", axis: { layout: "stacked" } }, { borderColor: "#ff0000" }, 160), rule("root", 1, { axis: { dragging: true } }, { borderColor: "#0000ff" })]);
  it("P4: a wrong invalid value, and a wrong base value, at the default layout are listed", async () => {
    expect((await changed(zone("#ff0001"), [zp()])).length).toBeGreaterThan(0);
    expect((await changed(zone("#ff0000", "#cccccd"), [zp()])).length).toBeGreaterThan(0);
  });

  // P6: the axis entry on the root's carrier
  it("P6: 0.2 lost the axis entry: listed", async () => {
    const c: Dict = { select: { parts: { root: { css: { display: "flex" } } } }, rail: { axes: { "side-collapsed": { values: [true], part: "side" } }, parts: { root: { css: { display: "flex" } }, side: { instance: "select", css: { width: "auto" } } } } };
    const p = plan("rail", ["root", "side"], { "side-collapsed": { values: [true] } }, [rule("side", 0, {}, { width: "auto" }), rule("side", 0, { axis: { "side-collapsed": true } }, { width: "43px" })]);
    const items = await changed(c, [p]);
    expect(items).toHaveLength(1);
    expect(items[0]!.what).toContain("0.1 showed 43px");
    expect(items[0]!.what).toContain("0.2 shows auto");
  });
  it("the within's has is in the entry text of a combined read", async () => {
    const both: Dict = { if: { within: { part: "root", state: "hover", has: { state: "checked" } } }, css: { color: "#565656" } };
    const c = { field: { parts: { root: { css: { display: "flex" } }, label: { css: { color: "#111111" }, when: [both] } } } };
    const p = plan("field", ["root", "label"], {}, [rule("label", 0, {}, { color: "#111111" }), rule("label", 0, { within: { part: "root", state: "hover", has: { state: "checked" } } }, { color: "#555555" }, 40)]);
    const items = await changed(c, [p]);
    expect(items[0]!.entries[0]).toContain("within root: hover + has checked");
  });
});
