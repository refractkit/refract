// M1.T5.S13 (step 155): responsive axes (ADR 0004 decision 1 "Responsive axis"; Q399, Q426, Q530–Q540). Each breakpoint attribute is a generated
/* eslint-disable @typescript-eslint/no-explicit-any */
// axis `<axis>-<bp>` with no default; its rules are entries conditioned on it and `at: { min: <bp> }`, after the plain-attribute rules.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import { contexts, resolve } from "../src/core/query/resolve";
import { checks } from "../src/core/query/checks";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>;
const NONE = { adapters: [] } as unknown as RefractConfig;
const BPS = { md: "768px", lg: "1024px" };
const run = async (btn: R, extra: R = {}) => build({ format: 2, breakpoints: BPS, components: { btn, ...extra } } as never, NONE);
const ok = async (btn: R) => {
  const r = await run(btn);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.model!;
};
const px = (v: any): string | undefined => (v?.kind === "length" ? `${v.value}${v.unit}` : v?.kind === "css" ? v.text : v === undefined ? undefined : JSON.stringify(v));
const look = (m: any, part: string, width: number, axes: R, states: string[] = []) =>
  Object.fromEntries(resolve(m, part, { width, axes, states } as never).map((d: any) => [d.property, px(d.value)]));
const rulesOf = (m: any, part = "root") => m.rules.filter((r: any) => r.owner.kind === "part" && (r.part ?? "root") === part);
const text = (d: any) => (d.value?.kind === "literal" ? px(d.value.value) : JSON.stringify(d.value));

const BTN = {
  css: { padding: "4px", color: "red" },
  at: { lg: { css: { padding: "6px" } } },
  axes: { size: { $responsive: true, sm: { css: { paddingInline: "2px" } }, md: { css: { fontSize: "20px" } } } },
};

describe("responsive axes (S13)", () => {
  it("generates one axis per breakpoint, with the axis's values and no default", async () => {
    const m = await ok(BTN);
    expect(m.context.axes["components.btn"]["size-md"]).toMatchObject({ values: ["sm", "md"] });
    expect(m.context.axes["components.btn"]["size-md"].default).toBeUndefined();
    expect(Object.keys(m.context.axes["components.btn"])).toEqual(["size", "size-md", "size-lg"]);
  });
  it("the golden-edits shape: size=sm with size-md=md looks md from md up, sm below", async () => {
    const m = await ok(BTN);
    const at = (w: number) => look(m, "btn.root", w, { size: "sm", "size-md": "md" });
    expect(at(500)).toMatchObject({ paddingTop: "4px", paddingInlineStart: "2px" });
    expect(at(500).fontSize).toBeUndefined();
    expect(at(800)).toMatchObject({ paddingTop: "4px", paddingLeft: "4px", fontSize: "20px" });
    expect(at(800).paddingInlineStart).toBeUndefined();
    expect(at(1100)).toMatchObject({ paddingTop: "6px", paddingLeft: "6px", fontSize: "20px" });
  });
  it("Q539/Q540: the base's whole entry set is restated under the breakpoint, its shorthand covering the value's longhand", async () => {
    const m = await ok(BTN);
    const rule = (cond: R) => rulesOf(m).find((r: any) => JSON.stringify(r.condition) === JSON.stringify(cond));
    expect(rule({ axis: { "size-md": "md" }, at: { min: "md" } }).declarations.map((d: any) => [d.property, text(d)])).toEqual([["padding", "4px"], ["fontSize", "20px"]]);
    expect(rule({ axis: { "size-md": "md" }, at: { min: "lg" } }).declarations.map((d: any) => [d.property, text(d)])).toEqual([["padding", "6px"]]);
  });
  // the value's own longhand under a base shorthand that covers it: the shorthand is restated first (Q540; step 161 open 2, the extras golden's `.ex-tag`)
  it("Q530: a property no base declaration covers is revert-layer, and resolve rolls it back", async () => {
    const m = await ok(BTN);
    const r = rulesOf(m).find((x: any) => x.condition.axis?.["size-md"] === "sm");
    expect(r.declarations.map((d: any) => [d.property, text(d)])).toEqual([["padding", "4px"], ["paddingInline", "2px"], ["fontSize", "revert-layer"]]);
    expect(look(m, "btn.root", 1100, { size: "md", "size-md": "sm" })).toMatchObject({ paddingTop: "6px", paddingInlineStart: "2px" });
    expect(look(m, "btn.root", 1100, { size: "md", "size-md": "sm" }).fontSize).toBeUndefined();
  });
  it("a larger breakpoint's attribute wins over a smaller one's; every breakpoint rule sorts after the plain-attribute rules", async () => {
    const m = await ok(BTN);
    expect(look(m, "btn.root", 1100, { size: "sm", "size-md": "sm", "size-lg": "md" })).toMatchObject({ fontSize: "20px", paddingLeft: "6px" });
    expect(look(m, "btn.root", 800, { size: "sm", "size-md": "sm", "size-lg": "md" })).toMatchObject({ paddingInlineStart: "2px" });
    const plain = rulesOf(m).filter((r: any) => r.condition.axis?.size !== undefined).map((r: any) => r.order);
    const bp = rulesOf(m).filter((r: any) => Object.keys(r.condition.axis ?? {}).some((k) => k.includes("-"))).map((r: any) => r.order);
    expect(Math.min(...bp)).toBeGreaterThan(Math.max(...plain));
  });
  it("Q426: a breakpoint list limits the attributes; an unknown breakpoint names it", async () => {
    const m = await ok({ axes: { size: { $responsive: ["lg"], sm: { css: { gap: "1px" } }, md: {} } } });
    expect(Object.keys(m.context.axes["components.btn"])).toEqual(["size", "size-lg"]);
    const bad = await run({ axes: { size: { $responsive: ["xl"], sm: {}, md: {} } } });
    expect(bad.messages.filter((x) => x.level === "error").map((x) => [x.code, x.path])).toEqual([["build.breakpoint-unknown", "components.btn.axes.size.$responsive[0]"]]);
  });
  it("the long form responsive: true works the same", async () => {
    const m = await ok({ axes: { size: { values: ["sm", "md"], responsive: true } }, css: { gap: "1px" } });
    expect(Object.keys(m.context.axes["components.btn"])).toEqual(["size", "size-md", "size-lg"]);
  });
  it("an axis named like a breakpoint attribute beside a responsive axis is a build error naming both", async () => {
    const r = await run({ axes: { size: { $responsive: true, sm: {}, md: {} }, "size-md": ["a", "b"] } });
    const e = r.messages.filter((x) => x.code === "name.clash");
    expect(e.map((x) => x.path)).toEqual(['components.btn.axes.size-md']);
    expect(e[0]!.problem).toContain('"size-md"');
    expect(e[0]!.problem).toContain('"size"');
  });
  it("states: each state's set is filled from that state's base", async () => {
    const m = await ok({
      css: { color: "black" }, states: { hover: { css: { color: "blue" } } },
      axes: { tone: { $responsive: ["md"], loud: { states: { hover: { css: { color: "red" } } } }, calm: {} } },
    });
    expect(look(m, "btn.root", 800, { tone: "loud", "tone-md": "calm" }, ["hover"]).color).toBe(JSON.stringify({ kind: "string", value: "blue" }));
    expect(look(m, "btn.root", 500, { tone: "loud", "tone-md": "calm" }, ["hover"]).color).toBe(JSON.stringify({ kind: "string", value: "red" }));
  });
  it("per-part content: another part reads the root's breakpoint attribute through within", async () => {
    const m = await ok({
      parts: { root: {}, label: { css: { fontWeight: "400" } } },
      axes: { size: { $responsive: ["md"], sm: { parts: { label: { css: { fontWeight: "700" } } } }, md: {} } },
    });
    const r = rulesOf(m, "label").find((x: any) => x.condition.within?.axis?.["size-md"] === "sm");
    expect(r.condition).toMatchObject({ within: { part: "btn.root", axis: { "size-md": "sm" } }, at: { min: "md" } });
    expect(look(m, "btn.label", 800, {}, []).fontWeight).toBeDefined();
  });

  it("Q918: a generated axis is marked with its axis and breakpoint", async () => {
    const m = await ok(BTN);
    expect(m.context.axes["components.btn"]["size-lg"].responsive).toEqual({ axis: "size", breakpoint: "lg" });
    expect(m.context.axes["components.btn"]["size"].responsive).toBeUndefined();
  });
  it("Q919: an on/off axis's breakpoint attribute is \"true\" or \"false\"; false restates the base", async () => {
    const m = await ok({ css: { boxShadow: "none" }, axes: { elevated: { $responsive: ["md"], true: { css: { boxShadow: "0 1px 2px black" } } } } });
    expect(m.context.axes["components.btn"]["elevated-md"].values).toEqual(["true", "false"]);
    const on = rulesOf(m).find((r: any) => r.condition.axis?.["elevated-md"] === "true");
    const off = rulesOf(m).find((r: any) => r.condition.axis?.["elevated-md"] === "false");
    const base = rulesOf(m).find((r: any) => Object.keys(r.condition).length === 0).declarations[0].value;
    const plainOn = rulesOf(m).find((r: any) => r.condition.axis?.elevated !== undefined).declarations[0].value;
    expect(on.declarations.map((d: any) => d.value)).toEqual([plainOn]);
    expect(off.declarations.map((d: any) => d.value)).toEqual([base]);
  });
  it("Q540 both ways: a value shorthand over base longhands restates the longhands, reverting only what none covers", async () => {
    const m = await ok({ css: { paddingInline: "1px", paddingBlock: "2px" }, axes: { size: { $responsive: ["md"], a: { css: { padding: "8px" } }, c: {} } } });
    const c = rulesOf(m).find((r: any) => r.condition.axis?.["size-md"] === "c");
    expect(c.declarations.map((d: any) => [d.property, text(d)])).toEqual([["paddingInline", "1px"], ["paddingBlock", "2px"]]);
    expect(look(m, "btn.root", 800, { size: "a", "size-md": "c" })).toMatchObject({ paddingInlineStart: "1px", paddingBlockStart: "2px" });
  });
  it("partial cover: revert-layer first, then the base declarations that cover part of it", async () => {
    const m = await ok({ css: { paddingInline: "1px" }, axes: { size: { $responsive: ["md"], a: { css: { padding: "8px" } }, c: {} } } });
    const c = rulesOf(m).find((r: any) => r.condition.axis?.["size-md"] === "c");
    expect(c.declarations.map((d: any) => [d.property, text(d)])).toEqual([["padding", "revert-layer"], ["paddingInline", "1px"]]);
  });
  it("unrelated properties sharing a name prefix are not covered (border / borderRadius)", async () => {
    const m = await ok({ css: { border: "1px solid red" }, axes: { size: { $responsive: ["md"], sm: { css: { borderRadius: "4px" } }, md: {} } } });
    const md = rulesOf(m).find((r: any) => r.condition.axis?.["size-md"] === "md");
    expect(md.declarations.map((d: any) => [d.property, text(d)])).toEqual([["borderRadius", "revert-layer"]]);
  });
  it("mixins count: a value's mixin and a base mixin", async () => {
    const r = await build({ format: 2, breakpoints: BPS, components: {
      mixins: { big: { css: { padding: "9px" } }, pad: { css: { padding: "4px" } } },
      btn: { use: ["components.mixins.pad"], axes: { size: { $responsive: ["md"], sm: { use: ["components.mixins.big"] }, xs: {} } } },
    } } as never, NONE);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const m = r.model!;
    expect(look(m, "btn.root", 800, { size: "sm", "size-md": "xs" })).toMatchObject({ paddingTop: "4px" });
    expect(look(m, "btn.root", 800, { size: "xs", "size-md": "sm" })).toMatchObject({ paddingTop: "9px" });
  });
  it("Q920: contexts() takes no breakpoint attribute or one per responsive axis, so two axes over five breakpoints stay small", async () => {
    const five = { sm: "640px", md: "768px", lg: "1024px", xl: "1280px", xxl: "1536px" };
    const r = await build({ format: 2, breakpoints: five, components: { btn: { axes: {
      a: { $responsive: true, v0: { css: { color: "red" } }, v1: { css: { gap: "1px" } }, v2: {} },
      b: { $responsive: true, w0: { css: { color: "blue" } }, w1: { css: { margin: "1px" } }, w2: {} },
    } } } } as never, NONE);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    const t0 = Date.now();
    const n = contexts(r.model!, "btn.root").length;
    expect(n).toBeLessThan(5000);
    checks(r.model!);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
  it("a written axis whose name ends in a breakpoint is ordered as any axis (the marker, not the name)", async () => {
    const r = await build({ format: 2, breakpoints: BPS, components: { btn: { axes: { "foo-md": { a: { css: { color: "red" } }, z: {} }, foo: { b: { css: { color: "blue" } }, y: {} } } } } } as never, NONE);
    expect(r.messages.filter((x) => x.level === "error")).toEqual([]);
    expect(r.messages.some((x) => x.code === "cascade.axis-tie")).toBe(true);
  });
  it("a value with container content, and two responsive axes under a state, build without overlap errors", async () => {
    const one = await build({ format: 2, breakpoints: BPS, containers: { box: { sizes: { sm: 320 } } }, components: { btn: { css: { gap: "0px" },
      axes: { size: { $responsive: ["md"], sm: { css: { gap: "1px" } }, md: { at: { "@box/sm": { css: { gap: "7px" } } } } } } } } } as never, NONE);
    expect(one.messages.filter((x) => x.level === "error")).toEqual([]);
    const two = await build({ format: 2, breakpoints: BPS, components: { btn: { axes: {
      a: { $responsive: true, v0: {}, v1: { states: { hover: { css: { color: "red" } } } } },
      b: { $responsive: true, w0: { states: { hover: { css: { color: "blue" } } } }, w1: {} },
    } } } } as never, NONE);
    expect(two.messages.filter((x) => x.level === "error")).toEqual([]);
  });
  it("resolve rolls back a stroke shorthand's longhands on revert-layer", async () => {
    const m = await ok({ axes: { size: { $responsive: ["md"], a: { css: { border: "1px solid red" } }, c: {} } } });
    const got = look(m, "btn.root", 800, { size: "a", "size-md": "c" });
    expect(Object.keys(got).filter((k) => k.startsWith("border"))).toEqual([]);
  });
  it("base at entries written out of width order: the narrower one wins where two collapse", async () => {
    const m = await ok({ css: { gap: "1px" }, at: { lg: { css: { gap: "5px" } }, md: { css: { gap: "3px" } } }, axes: { size: { $responsive: ["lg"], sm: { css: { gap: "9px" } }, md: {} } } });
    expect(look(m, "btn.root", 1100, { size: "sm", "size-lg": "md" }).gap ?? look(m, "btn.root", 1100, { size: "sm", "size-lg": "md" }).rowGap).toBe("5px");
  });
});
