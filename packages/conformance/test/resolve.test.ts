// M2.1.T3.S4: the resolve form, run on a stub adapter that prints `core.entries()` as data and a reader that merges them itself (resolve-stub.ts).
import { beforeAll, describe, expect, it } from "vitest";
import { FIRST_PARTY_KINDS } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { nativeValue, resolveFixtures, resolveConformance, resolveLines } from "../src/index.ts";
import type { AdapterUnderTest, PartContext, ReadValue, ResolveFixture, ResolveOptions, ResolveReport } from "../src/index.ts";
import { modedPartsTheme } from "../src/layers-fixtures.ts";
import { readStub, stub } from "./resolve-stub.ts";

const run = (theme: Record<string, unknown>, o: Partial<ResolveOptions> = {}): Promise<ResolveReport> => resolveConformance({ adapter: stub(), read: readStub(), fixtures: [{ name: "t", theme }], ...o });
const root = (css_: Record<string, unknown>, more: Record<string, unknown> = {}): Record<string, unknown> => ({ format: 2, ...more, components: { b: { parts: { root: { css: css_ } } } } });

describe("a correct adapter passes", () => {
  let report: ResolveReport;
  let list: readonly ResolveFixture[];
  beforeAll(async () => {
    list = await resolveFixtures();
    report = await resolveConformance({ adapter: stub(), read: readStub() });
  });
  it("on every default fixture, each with contexts and properties compared", () => {
    expect(resolveLines(report)).toEqual([]);
    const seen = Object.fromEntries(list.map((f) => [f.name, [report.counts[`contexts:${f.name}`], report.counts[`checks:${f.name}`]]]));
    expect(seen).toEqual(SEEN);
    expect(report.counts["presenceOnly"]).toBe(0);
  });
  it("and says what it did not compare, with how many times", () => {
    expect(report.skipped).toEqual([
      "golden: the parts inside the island blue are not read",
      "sets-brand-island: the parts inside the island x are not read",
      "4320 x a value core cannot give (marginInlineStart: derive)",
    ]);
  });
});
/** Contexts and compared properties per fixture. button.root is 480 looks under 18 mode combinations; button.icon reads no mode, so its 4 looks are read at the defaults and under each of the 5 other mode values, then it is read under the 8 looks of the root that change what it inherits, 18 combinations each. */
const SEEN = { golden: [8808, 362652], "moded-parts": [32, 98], conditions: [38, 126], utilities: [12, 24], "fluid-parts": [2, 6], "sets-brand-mode": [20, 20], "sets-brand-island": [10, 10], facts: [336, 1768] };

describe("a seeded fault fails, naming the fixture, the part, the context and the property, with both values", () => {
  const moded = { fixtures: [{ name: "moded-parts", theme: modedPartsTheme }] };
  const all = async (o: Partial<ResolveOptions>): Promise<ResolveReport> => resolveConformance({ adapter: stub(), read: readStub(), ...o });

  it("a wrong winner: the entries in reversed order", async () => {
    const r = await all({ ...moded, adapter: stub((doc) => { for (const list of Object.values(doc.parts)) list.reverse(); }) });
    // under soft + lg + loud the size's entry is the later one (5px); reversed, the kind's wins
    const f = r.failures.find((x) => x.property === "paddingBottom" && x.context?.axes?.["kind"] === "soft" && x.context.axes["size"] === "lg" && x.context.modes?.["tone"] === "loud")!;
    expect(f).toMatchObject({ fixture: "moded-parts", part: "b.root", want: "5px", got: "7px" });
    expect(resolveLines({ ...r, failures: [f] })).toEqual(['moded-parts b.root {"axes":{"kind":"soft","size":"lg"},"modes":{"density":"comfortable","tone":"loud"}} paddingBottom: the files give 7px, the model says 5px (components.b.parts.root.when[4]): 5px vs 7px']);
  });
  it("a missing property", async () => {
    const r = await all({ ...moded, adapter: stub((doc) => { for (const e of doc.parts["b.root"]!) e.declarations = e.declarations.filter((d) => d.property !== "paddingTop"); }) });
    expect(new Set(r.failures.map((f) => f.property))).toEqual(new Set(["paddingTop"]));
    expect(r.failures[0]).toMatchObject({ fixture: "moded-parts", part: "b.root", context: { axes: { kind: "solid", size: "md" }, modes: { density: "comfortable", tone: "plain" } }, want: "1px" });
    expect(r.failures[0]!.got).toBeUndefined();
    // one line for the contexts with one message
    expect(resolveLines(r)[0]).toMatch(/^moded-parts b\.root \{.*\} paddingTop: the files give no value, the model says 1px \(components\.b\.parts\.root\) \(and in \d+ more contexts\)$/);
  });
  it("a wrong mode value: only the contexts under that mode fail", async () => {
    const theme = root({ color: { ref: "colors.ink" }, paddingTop: "1px" }, { modes: { theme: ["light", "dark"], density: ["cozy", "compact"] }, colors: { ink: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } } } });
    const r = await run(theme, { adapter: stub((doc) => { doc.tokens["colors.ink"]!.cells.find((c) => c.modes["theme"] === "dark")!.value = { type: "color", text: "#dddddd" }; }) });
    expect(r.failures.map((f) => [f.part, f.property, f.context?.modes, f.got])).toEqual([["b.root", "color", { theme: "dark" }, "#dddddd"], ["b.root", "color", { theme: "dark", density: "compact" }, "#dddddd"]]);
    expect(resolveLines(r)[0]).toMatch(/^t b\.root \{"modes":\{"theme":"dark"\}\} color: the files give #dddddd, the model says oklch\(.*\) \(components\.b\.parts\.root\): colour differs/);
  });
  it("a property the model does not set, under a mode the part does not read", async () => {
    const theme = root({ paddingTop: "1px" }, { modes: { theme: ["light", "dark"] } });
    const r = await run(theme, { read: readStub({ change: (style, _p, c) => { if (c.modes?.["theme"] === "dark") style["opacity"] = { type: "number", value: 0.5 }; } }) });
    expect(resolveLines(r)).toEqual(['t b.root {"modes":{"theme":"dark"}} opacity: the files give 0.5, the model sets nothing']);
  });
  it("an inherited value the reader leaves out", async () => {
    const theme = { format: 2, components: { b: { parts: { root: { css: { color: "#336699" } }, label: { css: { paddingTop: "1px" } } } } } };
    expect(resolveLines(await run(theme))).toEqual([]);
    const r = await run(theme, { read: readStub({ change: (style, part) => { if (part === "b.label") delete style["color"]; } }) });
    expect(resolveLines(r)).toEqual(['t b.label {"ancestors":[{"part":"b.root"}]} color: the files give no value, the model says #336699 (components.b.parts.root, inherited)']);
  });
});

describe("each kind of context catches a target that does not look at it", () => {
  type Doc = Parameters<NonNullable<Parameters<typeof stub>[0]>>[0];
  const entries = (doc: Doc) => Object.values(doc.parts).flat();
  const without = (test: (when: Record<string, unknown>) => boolean) => (doc: Doc): void => { for (const p of Object.keys(doc.parts)) doc.parts[p] = doc.parts[p]!.filter((e) => !test(e.when)); };
  const drop = (field: keyof PartContext) => (c: PartContext): PartContext => ({ ...c, [field]: undefined });
  const atRest = (c: PartContext): PartContext => ({ ...c, ancestors: (c.ancestors ?? []).map((a) => ({ part: a.part })) });
  const byName = async (name: string): Promise<ResolveFixture> => (await resolveFixtures()).find((f) => f.name === name)!;
  const cases: [string, string, { print?: (doc: Doc) => void; see?: (c: PartContext) => PartContext }, string, string, Partial<PartContext>][] = [
    ["a width rule", "conditions", { print: without((w) => w["at"] !== undefined) }, "bp.root", "paddingTop", { width: 768 }],
    ["a token's own width", "facts", { print: (doc) => { for (const t of Object.values(doc.tokens)) for (const c of t.cells) c.steps = []; } }, "row.root", "paddingTop", { width: 768 }],
    ["the width of a token it inherits", "facts", { print: (doc) => { for (const t of Object.values(doc.tokens)) for (const c of t.cells) c.steps = []; } }, "row.label", "fontSize", { width: 1024 }],
    ["a container", "conditions", { print: without((w) => w["container"] !== undefined) }, "tile.root", "paddingTop", { containers: { panel: 320 } }],
    ["has", "conditions", { print: without((w) => w["has"] !== undefined) }, "menu.item", "paddingTop", { has: [{ part: "menu.check", states: ["checked"] }] }],
    ["an env condition", "conditions", { print: without((w) => w["env"] !== undefined) }, "menu.check", "outlineWidth", { env: ["forced-colors"] }],
    ["a mode an ancestor sets", "facts", { print: (doc) => { for (const e of entries(doc)) delete e.sets; } }, "row.label", "paddingLeft", { ancestors: [{ part: "row.root", axes: { kind: "soft" } }] }],
    ["an ancestor's state, for a colour it inherits", "facts", { see: atRest }, "row.label", "color", { ancestors: [{ part: "row.root", states: ["hover"] }] }],
    ["an ancestor's aria, for a colour it inherits", "facts", { see: atRest }, "row.label", "color", { ancestors: [{ part: "row.root", aria: { sort: "ascending" } }] }],
    ["data", "facts", { see: drop("data") }, "row.root", "paddingBottom", { data: { open: "yes" } }],
    ["aria", "facts", { see: drop("aria") }, "row.root", "marginTop", { aria: { sort: "ascending" } }],
    ["dir", "facts", { see: drop("dir") }, "row.root", "marginBottom", { dir: "rtl" }],
    ["a pseudo-element", "facts", { see: drop("pseudo") }, "row.root", "content", { pseudo: "before" }],
  ];
  it.each(cases)("%s", async (_name, fixture, fault, part, property, context) => {
    const r = await resolveConformance({ adapter: stub(fault.print), read: readStub({ see: fault.see }), fixtures: [await byName(fixture)] });
    const f = r.failures.filter((x) => x.part === part && x.property === property);
    expect(f.length).toBeGreaterThan(0);
    expect(f.map((x) => x.context)).toContainEqual(expect.objectContaining(Object.fromEntries(Object.entries(context).map(([k, v]) => [k, k === "ancestors" || k === "has" ? [expect.objectContaining((v as object[])[0]!)] : v]))));
  });
  it("an ancestor's look that changes nothing the part inherits is not read again", async () => {
    const theme = { format: 2, components: { b: { parts: { root: { css: { color: "#111111" }, states: { hover: { css: { paddingTop: "1px" } }, pressed: { css: { color: "#222222" } } } }, label: { css: { paddingTop: "1px" } } } } } };
    const seen: PartContext[] = [];
    await run(theme, { read: readStub({ change: (_s, part, c) => { if (part === "b.label") seen.push(c); } }) });
    expect(seen.map((c) => c.ancestors?.[0]?.states)).toEqual([[], ["pressed"]]);
  });
});

describe("a run that proves nothing, or stops", () => {
  const theme = root({ cursor: "pointer", paddingTop: "1px" });
  const nothing = "t -: its parts were read and not one value was compared: the reader answers opaque, or lists in drops, everything the model gives a value (see skipped and counts.presenceOnly)";
  it("a fixture whose every value is opaque, or dropped, fails", async () => {
    expect(resolveLines(await run(theme, { read: readStub({ change: (style) => { for (const p of Object.keys(style)) style[p] = { type: "opaque" }; } }) }))).toEqual([nothing]);
    expect(resolveLines(await run(theme, { read: readStub({ drops: ["cursor", "paddingTop"], change: (style) => { for (const p of Object.keys(style)) delete style[p]; } }) }))).toEqual([nothing]);
  });
  it("a style() that throws is a failure with its part and context, and the run goes on", async () => {
    const moded = { ...theme, modes: { theme: ["light", "dark"] } };
    const r = await run(moded, { read: readStub({ change: (_s, _p, c) => { if (c.modes?.["theme"] === "dark") throw new Error("cannot read key\nat x"); } }) });
    expect(resolveLines(r)).toEqual(['t b.root {"modes":{"theme":"dark"}}: style() throws: cannot read key']);
    expect(r.counts["checks"]).toBe(2);
  });
  it("a parts() or a read that throws is a failure of its fixture, and the next one is read", async () => {
    const good = readStub();
    let n = 0;
    const fixtures = [{ name: "one", theme }, { name: "two", theme }, { name: "three", theme }];
    const r = await resolveConformance({ adapter: stub(), fixtures, read: (files, env) => { n++; if (n === 1) throw new Error("no file"); return n === 2 ? { ...good(files, env), parts: () => { throw new Error("no parts"); } } : good(files, env); } });
    expect(resolveLines(r)).toEqual(["one -: the reader (read or parts()) throws: no file", "two -: the reader (read or parts()) throws: no parts"]);
    expect(r.counts["checks:three"]).toBe(2);
  });
  it("a value of another type says so, where the two texts are the same", async () => {
    const r = await run(root({ width: "50%" }), { read: readStub({ change: (style) => { style["width"] = { type: "text", text: "50%" }; } }) });
    expect(resolveLines(r)).toEqual(["t b.root {} width: the files give 50%, the model says 50% (components.b.parts.root): wanted a length, the files hold text"]);
  });
});

describe("nativeValue", () => {
  it("reads a native number or string by its property", () => {
    expect([nativeValue("paddingTop", 4), nativeValue("opacity", 0.5), nativeValue("transitionDuration", 100), nativeValue("transitionDelay", "0.2s"), nativeValue("width", "50%"), nativeValue("height", "1em"), nativeValue("fontWeight", "700"), nativeValue("display", "flex"), nativeValue("color", "rgb(50, 117, 180)"), nativeValue("color", "#336699")]).toEqual([
      { type: "length", value: 4, unit: "px" }, { type: "number", value: 0.5 }, { type: "time", value: 100 }, { type: "time", value: 200 }, { type: "length", value: 50, unit: "%" }, { type: "length", value: 1, unit: "em" }, { type: "number", value: 700 }, { type: "text", text: "flex" },
      { type: "color", text: "rgb(50, 117, 180)", lossy: true }, { type: "color", text: "#336699" },
    ]);
    expect(nativeValue("boxShadow", [{ offsetX: 0, offsetY: 2, blurRadius: 4, color: "#111111" }])).toEqual({ type: "shadow", layers: [{ offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: "#111111", inset: false }] });
  });
});

describe("drops", () => {
  const theme = root({ cursor: "pointer", paddingTop: "1px" });
  it("a dropped property is skipped and counted", async () => {
    const r = await run(theme, { read: readStub({ drops: ["cursor"], change: (style) => { delete style["cursor"]; } }) });
    expect(r.failures).toEqual([]);
    expect(r.counts["checks"]).toBe(1);
    expect(r.skipped).toEqual(["1 x a property the reader says the target drops (cursor)"]);
  });
  it("printed anyway, it fails, whether the model sets it or not", async () => {
    const r = await run(theme, { read: readStub({ drops: ["cursor", "float"], change: (style) => { style["float"] = { type: "text", text: "left" }; } }) });
    expect(resolveLines(r)).toEqual([
      "t b.root {} cursor: the reader lists it in drops, and the files give pointer",
      "t b.root {} float: the files give left, and the reader lists it in drops",
    ]);
    expect(r.skipped).toEqual([]);
  });
});

describe("values a declaration spells another way", () => {
  const theme = root({ paddingTop: "1rem", paddingBottom: 0, color: "#336699", backgroundColor: "transparent", transitionDuration: "0.2s", transitionTimingFunction: "ease-in", fontFamily: "'Open Sans', serif" });
  const style = (over: Record<string, ReadValue> = {}): Record<string, ReadValue> => ({
    paddingTop: { type: "length", value: 16, unit: "px" }, paddingBottom: { type: "length", value: 0, unit: "px" }, color: { type: "color", text: "rgb(51 102 153)" }, backgroundColor: { type: "color", text: "#00000000" },
    transitionDuration: { type: "time", value: 200 }, transitionTimingFunction: { type: "easing", bezier: [0.42, 0, 1, 1] }, fontFamily: { type: "fontFamily", names: ["Open Sans", "serif"] }, ...over,
  });
  const reading = (s: Record<string, ReadValue>) => ({ read: () => ({ parts: () => ["b.root"], style: () => s }) });
  it("points for rem, a colour for its text, ms, an easing and a family list compare by what they mean", async () => {
    const r = await run(theme, reading(style()));
    expect(resolveLines(r)).toEqual([]);
    expect(r.counts["checks"]).toBe(7);
  });
  it("and each still fails when it is another value", async () => {
    const r = await run(theme, reading(style({ paddingTop: { type: "length", value: 15, unit: "px" }, paddingBottom: { type: "length", value: 1, unit: "px" }, color: { type: "color", text: "#336600" }, backgroundColor: { type: "color", text: "#000000" }, transitionDuration: { type: "time", value: 2 }, transitionTimingFunction: { type: "easing", bezier: [0, 0, 1, 1] }, fontFamily: { type: "fontFamily", names: ["serif"] } })));
    expect(r.failures.map((f) => f.property).sort()).toEqual(Object.keys(style()).sort());
  });
  it("an opaque value is counted as present, not compared", async () => {
    const r = await run(theme, reading(style({ color: { type: "opaque" } })));
    expect(r.failures).toEqual([]);
    expect([r.counts["checks"], r.counts["presenceOnly"]]).toEqual([6, 1]);
  });
});

describe("the run", () => {
  it("an adapter that does not state cascade: resolve is an error, not a note", async () => {
    const r = await resolveConformance({ adapter: css as unknown as AdapterUnderTest, read: readStub() });
    expect(resolveLines(r)).toEqual(['- -: adapter css states cascade "layers": this form compares the style per context of an adapter for a target with no cascade and needs "resolve"']);
  });
  it("reports a build that fails", async () => {
    expect(resolveLines(await run({ format: 2, colors: { a: { ref: "colors.nope" } } }))[0]).toMatch(/^t -: the build failed: /);
  });
  it("a part the files leave out, one with no style, and a style for a part with no rules", async () => {
    const theme = { format: 2, components: { b: { parts: { root: {}, one: { css: { paddingTop: "1px" } }, two: { css: { paddingTop: "1px" } } } } } };
    const r = await run(theme, { read: () => ({ parts: () => ["b.one", "b.root", "b.empty"], style: (p) => (p === "b.root" ? { paddingTop: { type: "number", value: 1 } } : p === "b.empty" ? {} : undefined) }) });
    expect(resolveLines(r)).toEqual([
      "t b.root {}: the files give a style to a part the model has no rules for",
      't b.one {"ancestors":[{"part":"b.root"}]}: the files list the part and give no style in this context',
      "t b.two: the part is not in the adapter's files",
    ]);
  });
  it("rules outside the capabilities are built with skip and not read, on both sides", async () => {
    const theme = { format: 2, components: { b: { parts: { root: { css: { paddingTop: "1px" }, when: [{ if: { data: { open: "yes" } }, css: { paddingTop: "2px" } }] } } } } };
    const r = await run(theme, { adapter: stub(undefined, { conditions: ["state", "axis", "mode"] }) });
    expect(resolveLines(r)).toEqual([]);
    expect(r.counts["contexts"]).toBe(1);
    expect(r.skipped).toContain("data: not in the adapter's capabilities, the rules that use it are built with skip and not read");
  });
  it("a value of a kind the adapter does not print is skipped, not missing", async () => {
    const theme = root({ boxShadow: { ref: "effects.shadow.card" }, paddingTop: "1px" }, { colors: { ink: "#111111" }, effects: { shadow: { card: { offsetX: 0, offsetY: 2, blur: 4, spread: 0, color: { ref: "colors.ink" } } } } });
    const kinds = FIRST_PARTY_KINDS.filter((k) => k !== "shadow");
    const r = await run(theme, { adapter: stub(undefined, { kinds }), read: readStub({ change: (style) => { delete style["boxShadow"]; } }) });
    expect(resolveLines(r)).toEqual([]);
    expect(r.skipped).toEqual(["1 x a value of the kind shadow, which the build leaves out (skip, or not in capabilities.kinds)"]);
  });
  it("a part core's queries do not fully model is skipped with its reason; a theme with no part says so", async () => {
    const theme = { format: 2, components: { w: { parts: { root: { css: { paddingLeft: "1px" } }, box: { css: { paddingLeft: "2px" }, when: [{ if: { within: { part: "root", has: { state: "checked" } } }, css: { paddingLeft: "3px" } }] } } } } };
    const r = await run(theme);
    expect(resolveLines(r)).toEqual([]);
    expect(r.skipped).toEqual(["1 x a part core's queries do not fully model, not read (a within read with has: the ancestor's descendants are not in the context)"]);
    expect((await run({ format: 2, colors: { a: "#336699" } })).skipped).toEqual(["t: a theme with no component part, nothing to read"]);
  });
  it("reports a code the adapter does not declare", async () => {
    const plain = stub();
    const adapter = { ...plain, print: (m, c, x) => { x.report({ code: "stub.odd", path: "a", level: "note", problem: "odd" }); return plain.print(m, c, x); } } as AdapterUnderTest;
    expect(resolveLines(await run(root({ paddingTop: "1px" }), { adapter }))).toEqual([expect.stringContaining("reports the code stub.odd, which it does not declare")]);
  });
});
