// M1.T6.S2 (step 161): the one shorthand/longhand table (spec 159 §3, D10–D12, D20, P8, F2, F3) and core's `compose` (A0007.5, D2, D11, Q898).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { compose } from "../src/core/model/compose";
import { isLeaf, longhandsOf, overlaps, SHORTHANDS, twinsOf } from "../src/core/model/longhands";
import type { ShorthandRow } from "../src/core/model/longhands";
import { resolve, rulesOf } from "../src/core/query/resolve";
import type { Resolved } from "../src/core/query/resolve";
import type { Rule, ThemeModel } from "../src/core/model/types";
import { createCore } from "../src/core/build/adapter-core";
import { checkConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const model = async (theme: R): Promise<ThemeModel> => {
  const r = await build(theme as never, NONE);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return r.model!;
};
const get = (rs: Resolved[], p: string) => rs.find((x) => x.property === p);

// spec 159 §3.3, written out row by row
const w = (s: string) => s.split(" ");
const x = (p: string, s: string) => w(s).map((t) => p + t);
const R4 = "Top Right Bottom Left";
const EXPECTED: Record<string, ShorthandRow> = {
  ...Object.fromEntries(["padding", "margin", "scrollMargin", "scrollPadding"].map((p) => [p, { longhands: x(p, R4), split: "box" }])),
  inset: { longhands: w("top right bottom left"), split: "box" },
  ...Object.fromEntries(["Width", "Style", "Color"].map((s) => [`border${s}`, { longhands: w(R4).map((d) => `border${d}${s}`), split: "box" }])),
  borderRadius: { longhands: x("border", "TopLeftRadius TopRightRadius BottomRightRadius BottomLeftRadius"), split: "box" },
  ...Object.fromEntries(["padding", "margin", "inset", "scrollPadding", "scrollMargin"].flatMap((p) => ["Inline", "Block"].map((d) => [p + d, { longhands: [`${p}${d}Start`, `${p}${d}End`], split: "pair" }]))),
  ...Object.fromEntries(["Inline", "Block"].flatMap((d) => ["Width", "Style", "Color"].map((s) => [`border${d}${s}`, { longhands: [`border${d}Start${s}`, `border${d}End${s}`], split: "pair" }]))),
  gap: { longhands: ["rowGap", "columnGap"], split: "pair" },
  overflow: { longhands: ["overflowX", "overflowY"], split: "pair" },
  placeItems: { longhands: ["alignItems", "justifyItems"], split: "pair" },
  placeContent: { longhands: ["alignContent", "justifyContent"], split: "pair" },
  placeSelf: { longhands: ["alignSelf", "justifySelf"], split: "pair" },
  border: { longhands: x("border", "Width Style Color"), split: "stroke", resets: ["borderImage"] },
  borderImage: { longhands: x("borderImage", "Source Slice Width Outset Repeat"), split: "whole" },
  ...Object.fromEntries(x("border", "Top Right Bottom Left InlineStart InlineEnd BlockStart BlockEnd Inline Block").concat("outline", "columnRule").map((p) => [p, { longhands: x(p, "Width Style Color"), split: "stroke" }])),
  background: { longhands: x("background", "Color Image Position Size Repeat Attachment Origin Clip"), split: "whole" },
  backgroundPosition: { longhands: x("backgroundPosition", "X Y"), split: "whole" },
  font: { longhands: [...x("font", "Style Variant Weight Stretch Size"), "lineHeight", "fontFamily"], split: "whole", resets: x("font", "SizeAdjust Kerning OpticalSizing VariationSettings FeatureSettings LanguageOverride") },
  fontVariant: { longhands: x("fontVariant", "Caps Numeric Ligatures EastAsian Alternates Position Emoji"), split: "whole" },
  flex: { longhands: x("flex", "Grow Shrink Basis"), split: "whole" },
  flexFlow: { longhands: x("flex", "Direction Wrap"), split: "whole" },
  textDecoration: { longhands: x("textDecoration", "Line Style Color Thickness"), split: "whole" },
  transition: { longhands: x("transition", "Property Duration TimingFunction Delay Behavior"), split: "whole" },
  animation: { longhands: x("animation", "Name Duration TimingFunction Delay IterationCount Direction FillMode PlayState"), split: "whole", resets: x("animation", "Timeline RangeStart RangeEnd") },
  // decision 161-1: whole, not pair (`entry 10%`, `auto 100px` are one value each)
  animationRange: { longhands: x("animationRange", "Start End"), split: "whole" },
  listStyle: { longhands: x("listStyle", "Type Position Image"), split: "whole" },
  gridArea: { longhands: x("grid", "RowStart ColumnStart RowEnd ColumnEnd"), split: "whole" },
  gridRow: { longhands: x("gridRow", "Start End"), split: "whole" },
  gridColumn: { longhands: x("gridColumn", "Start End"), split: "whole" },
  gridTemplate: { longhands: x("gridTemplate", "Rows Columns Areas"), split: "whole" },
  grid: { longhands: x("grid", "TemplateRows TemplateColumns TemplateAreas AutoRows AutoColumns AutoFlow"), split: "whole" },
  whiteSpace: { longhands: ["whiteSpaceCollapse", "textWrapMode"], split: "whole" },
  textWrap: { longhands: x("textWrap", "Mode Style"), split: "whole" },
  overscrollBehavior: { longhands: x("overscrollBehavior", "X Y"), split: "pair" },
  containIntrinsicSize: { longhands: x("containIntrinsic", "Width Height"), split: "whole" },
  mask: { longhands: x("mask", "Image Mode Repeat Position Clip Origin Size Composite"), split: "whole", resets: ["maskBorder"] },
  textEmphasis: { longhands: x("textEmphasis", "Style Color"), split: "whole" },
  maskBorder: { longhands: x("maskBorder", "Source Slice Width Outset Repeat Mode"), split: "whole" },
  fontSynthesis: { longhands: x("fontSynthesis", "Weight Style SmallCaps Position"), split: "whole" },
  offset: { longhands: x("offset", "Position Path Distance Rotate Anchor"), split: "whole" },
  scrollTimeline: { longhands: x("scrollTimeline", "Name Axis"), split: "whole" },
  viewTimeline: { longhands: x("viewTimeline", "Name Axis Inset"), split: "whole" },
  positionTry: { longhands: x("positionTry", "Order Fallbacks"), split: "whole" },
  textBox: { longhands: x("textBox", "Trim Edge"), split: "whole" },
  gridGap: { longhands: ["rowGap", "columnGap"], split: "pair" },
  gridRowGap: { longhands: ["rowGap"], split: "whole" },
  gridColumnGap: { longhands: ["columnGap"], split: "whole" },
  all: { longhands: [], split: "whole" },
  columns: { longhands: ["columnWidth", "columnCount"], split: "whole" },
  container: { longhands: ["containerName", "containerType"], split: "whole" },
};

describe("the table (159 §3.3)", () => {
  it("holds exactly the spec's rows", () => expect(Object.keys(SHORTHANDS).sort()).toEqual(Object.keys(EXPECTED).sort()));
  it.each(Object.keys(EXPECTED))("%s: its row, and longhandsOf holds it, its longhands and resets", (s) => {
    expect(SHORTHANDS[s]).toEqual(EXPECTED[s]);
    for (const l of [s, ...EXPECTED[s]!.longhands, ...(EXPECTED[s]!.resets ?? [])]) expect(longhandsOf(s).has(l), l).toBe(true);
  });
  it("overlaps: shorthand and longhand, logical and physical, outline not outlineOffset", () => {
    expect(overlaps("outline", "outlineOffset")).toBe(false);
    for (const [a, b] of [["marginInlineStart", "marginLeft"], ["borderColor", "borderTopColor"], ["border", "borderInlineStartWidth"], ["borderRadius", "borderStartEndRadius"], ["padding", "paddingInline"], ["gap", "rowGap"], ["transition", "transitionDuration"], ["animation", "animationName"], ["left", "insetInlineStart"]])
      expect(overlaps(a!, b!), `${a} ${b}`).toBe(true);
    expect(overlaps("paddingInline", "paddingBlock")).toBe(false);
    expect(overlaps("paddingInlineStart", "paddingBlockStart")).toBe(false);
  });
  it("size twins and D20: conservative overlaps, horizontal-tb twinsOf", () => {
    for (const [a, b] of [["inlineSize", "width"], ["maxBlockSize", "maxHeight"], ["overflowInline", "overflowX"], ["inlineSize", "height"]]) expect(overlaps(a!, b!), `${a} ${b}`).toBe(true);
    expect(overlaps("paddingInlineStart", "paddingTop")).toBe(true);
    expect(twinsOf("paddingInlineStart", "ltr")).toEqual(["paddingLeft"]);
    expect(twinsOf("paddingInlineStart", "rtl")).toEqual(["paddingRight"]);
    expect(twinsOf("left", "ltr")).toEqual(["insetInlineStart"]);
    expect(twinsOf("borderStartStartRadius", "rtl")).toEqual(["borderTopRightRadius"]);
    expect(twinsOf("borderTopLeftRadius", "ltr")).toEqual(["borderStartStartRadius"]);
    expect(twinsOf("blockSize", "rtl")).toEqual(["height"]);
    expect(twinsOf("color", "ltr")).toEqual([]);
  });
  it("resets: font, border, animation; all meets every property but direction, unicodeBidi and custom properties", () => {
    expect(overlaps("font", "fontFeatureSettings")).toBe(true);
    expect(overlaps("border", "borderImageSlice")).toBe(true);
    expect(overlaps("animation", "animationTimeline")).toBe(true);
    expect(overlaps("all", "color")).toBe(true);
    expect(overlaps("padding", "all")).toBe(true);
    expect(overlaps("all", "direction")).toBe(false);
    expect(overlaps("all", "--x")).toBe(false);
  });
  it("isLeaf; public beside compose on the adapter's core (D10, decision 161-2)", () => {
    expect(isLeaf("paddingTop")).toBe(true);
    expect(isLeaf("paddingInline")).toBe(false);
    const core = createCore();
    expect([core.longhandsOf, core.overlaps, core.twinsOf]).toEqual([longhandsOf, overlaps, twinsOf]);
  });
  it("no second table remains in core or the adapters", () => {
    const roots = [join(__dirname, "../src/core"), ...readdirSync(join(__dirname, "../..")).filter((p) => p !== "refract").map((p) => join(__dirname, "../..", p, "src"))].filter((d) => existsSync(d));
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : /\.ts$/.test(f) ? [join(d, f)] : []));
    const hits = roots.flatMap(walk).filter((f) => !f.endsWith("longhands.ts")).filter((f) => /const BOX\b|\bCOVERS\b|[^.\w]twins\(/.test(readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });
});

const one = async (root: R, extra: R = {}) => model({ format: 2, ...extra, components: { ...extra["components"], b: { parts: { root } } } });
describe("resolve() over the table (F2, F3, resets, P8)", () => {
  it("F2: border-radius is physical: 4px 0 0 0 is the top-left corner in rtl", async () => {
    const m = await one({ css: { borderRadius: "4px 0 0 0" } });
    const r = resolve(m, "b.root", { dir: "rtl" });
    expect(get(r, "borderTopLeftRadius")?.value).toMatchObject({ value: 4 });
    expect(get(r, "borderTopRightRadius")?.value).toMatchObject({ value: 0 });
  });
  it("F3: left then insetInlineStart leaves one winner", async () => {
    const m = await one({ css: { left: "1px", insetInlineStart: "2px" } });
    const r = resolve(m, "b.root");
    expect(get(r, "left")).toBeUndefined();
    expect(get(r, "insetInlineStart")?.value).toMatchObject({ value: 2 });
  });
  it("resets: fontFeatureSettings then font leaves no fontFeatureSettings winner", async () => {
    const m = await one({ css: { fontFeatureSettings: '"tnum"', font: "16px serif" } });
    expect(get(resolve(m, "b.root"), "fontFeatureSettings")).toBeUndefined();
    expect(get(resolve(m, "b.root"), "font")).toBeDefined();
  });
  it("P8: the slash form of border-radius stays unsplit: each corner unresolved with the whole value", async () => {
    const m = await one({ css: { borderRadius: "4px / 8px" } });
    const r = resolve(m, "b.root");
    for (const c of ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"]) expect(get(r, c)?.value.kind, c).toBe("unresolved");
  });
  it("a new pair row splits (overflow, place-items)", async () => {
    const m = await one({ css: { overflow: "hidden auto", placeItems: "center" } });
    const r = resolve(m, "b.root");
    expect(get(r, "overflowX")?.value).toMatchObject({ value: "hidden" });
    expect(get(r, "overflowY")?.value).toMatchObject({ value: "auto" });
    expect(get(r, "justifyItems")?.value).toMatchObject({ value: "center" });
  });
});

const props = (r: Rule) => r.declarations.map((d) => d.property);
const partRules = (m: ThemeModel, path = "components.b", part = "root") => compose(m).filter((r) => r.owner.kind === "part" && r.owner.path === path && (r.part ?? "root") === part);
const base = (rs: readonly Rule[]) => rs.find((r) => Object.keys(r.condition).length === 0)!;
const withMixin = (mixin: R, root: R, extra: R = {}) => one(root, { ...extra, components: { mixins: { m: mixin } } });
describe("compose (A0007.5, D2, D11, Q898)", () => {
  it("mixin padding, paddingInline + own padding → [paddingInline, padding] (the later writer takes the later place)", async () => {
    const m = await withMixin({ css: { padding: "1px", paddingInline: "2px" } }, { use: ["components.mixins.m"], css: { padding: "3px" } });
    const b = base(partRules(m));
    expect(props(b)).toEqual(["paddingInline", "padding"]);
    expect(b.declarations.map((d) => d.source)).toEqual(["components.mixins.m.css.paddingInline", "components.b.parts.root.css.padding"]);
    expect(b.use).toEqual(["components.mixins.m"]);
  });
  it("mixin padding + own paddingInline → both, in that order; a later shorthand keeps the earlier longhand (D11)", async () => {
    expect(props(base(partRules(await withMixin({ css: { padding: "1px" } }, { use: ["components.mixins.m"], css: { paddingInline: "2px" } }))))).toEqual(["padding", "paddingInline"]);
    expect(props(base(partRules(await withMixin({ css: { paddingInline: "1px" } }, { use: ["components.mixins.m"], css: { padding: "2px" } }))))).toEqual(["paddingInline", "padding"]);
  });
  it("use order, then own: a later mixin wins over an earlier one, the part over both", async () => {
    const m = await model({ format: 2, components: { mixins: { a: { css: { color: "red", margin: "1px" } }, c: { css: { color: "blue" } } }, b: { parts: { root: { use: ["components.mixins.a", "components.mixins.c"], css: { padding: "1px", margin: "2px" } } } } } });
    const b = base(partRules(m));
    expect(b.declarations.map((d) => `${d.property} ${d.source}`)).toEqual(["color components.mixins.c.css.color", "padding components.b.parts.root.css.padding", "margin components.b.parts.root.css.margin"]);
  });
  it("per-condition merge: a mixin's hover and the part's hover are one rule", async () => {
    const m = await withMixin({ states: { hover: { css: { color: "red" } } } }, { use: ["components.mixins.m"], css: { display: "block" }, states: { hover: { css: { background: "#000000" } } } });
    const hover = partRules(m).filter((r) => r.condition.state?.all?.includes("hover"));
    expect(hover).toHaveLength(1);
    expect(props(hover[0]!)).toEqual(["color", "background"]);
  });
  it("a used mixin's conditioned entry (no part rule in the model, Q898) is a rule of the part, sorted in", async () => {
    const m = await withMixin({ css: { outlineWidth: "2px" }, states: { focusVisible: { css: { opacity: 0.5 } } } }, { use: ["components.mixins.m"], css: { color: "red" }, states: { disabled: { css: { opacity: 0.4 } } } });
    expect(rulesOf(m, "b.root").some((r) => r.condition.state?.all?.includes("focusVisible"))).toBe(false);
    const rs = partRules(m);
    const fv = rs.find((r) => r.condition.state?.all?.includes("focusVisible"))!;
    expect(fv.declarations).toEqual([expect.objectContaining({ property: "opacity", source: "components.mixins.m.states.focusVisible.css.opacity" })]);
    expect(fv.use).toEqual(["components.mixins.m"]);
    expect(fv.band).toBe("interactive");
    expect(rs.map((r) => r.order)).toEqual(rs.map((_, i) => i));
    // the order pass's: base, the interactive focus ring, then disabled
    expect(rs.map((r) => Object.keys(r.condition).length === 0 ? "base" : r.condition.state!.all![0])).toEqual(["base", "focusVisible", "disabled"]);
    expect(props(base(rs))).toEqual(["outlineWidth", "color"]);
    // the model's own rules hold the places the build gave them, the gap included
    expect(rulesOf(m, "b.root").map((r) => r.order)).toEqual([0, 2]);
  });
  it("a use under a state: the mixin's declarations take its condition; owners and other rules are the model's", async () => {
    const m = await withMixin({ css: { outlineWidth: "2px" } }, { css: { color: "red" }, states: { focusVisible: { use: ["components.mixins.m"] } } });
    const fv = partRules(m).find((r) => r.condition.state?.all?.includes("focusVisible"))!;
    expect(props(fv)).toEqual(["outlineWidth"]);
    expect(compose(m).filter((r) => r.owner.kind === "mixin")).toEqual(m.rules.filter((r) => r.owner.kind === "mixin"));
    expect(compose(m)).toBe(compose(m));
    expect(Object.isFrozen(compose(m))).toBe(true);
  });
  it("a varying keeps its place after the folded declarations", async () => {
    const m = await withMixin({ css: { margin: "1px" } }, { use: ["components.mixins.m"], css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] }, { modes: { density: ["comfortable", "compact"] } });
    const b = base(partRules(m));
    expect(props(b)).toEqual(["margin"]);
    expect(b.varying?.[0]).toMatchObject({ property: "padding", at: 1 });
  });
});

describe("the examples compose (159 §6)", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], join(__dirname, "../../../../../notes/scratch/subsystem-examples")].find((c) => c !== undefined && existsSync(join(c, "components")));
  const suite = dir ? describe : describe.skip;
  const listed = ["borders/10-border-mixins.ts", "borders/16-beast-mode.ts", "borders/12-outlines-and-focus.ts", "globals/11-env.ts", "animation/11-beast-mode.ts", "breakpoints/14-beast-mode.ts", "globals/06-elements-use-mixins.ts"];
  const files = dir ? [...readdirSync(join(dir, "components")).filter((f) => /^\d\d-.*\.ts$/.test(f)).map((f) => `components/${f}`), ...listed.filter((f) => existsSync(join(dir, f)))] : [];
  suite("compose runs on each, keeps every part rule and folds each use", () => {
    it.each(files)("%s", async (f) => {
      const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, f)).href)) as R)["default"];
      const r = await build(structuredClone(t), NONE);
      expect(r.model, `${f}: ${r.messages.filter((m) => m.level === "error").map((m) => m.code).join()}`).toBeDefined();
      const c = compose(r.model!);
      // every model rule (by source and owner) is in the composed list; mixin declarations carry the mixin's raw path
      for (const rule of r.model!.rules) expect(c.some((x) => x.source === rule.source && x.owner.path === rule.owner.path && x.part === rule.part), `${f}: ${rule.source}`).toBe(true);
      for (const x of c) if (x.owner.kind === "part") for (const d of x.declarations) expect(d.source.startsWith(x.owner.path) || /\.mixins\./.test(d.source), `${f}: ${d.source}`).toBe(true);
      // a part's own rules keep the model's order and tier when a used mixin's conditioned entries are sorted in (the build's order pass, reproduced)
      for (const rule of r.model!.rules.filter((y) => y.owner.kind === "part")) {
        const at = c.find((y) => y.condition === rule.condition && y.owner.path === rule.owner.path && y.part === rule.part)!;
        expect([at.order, at.tier], `${f}: ${rule.source}`).toEqual([rule.order, rule.tier]);
      }
      // each owner's list is in order, no two at one place
      const by = new Map<string, number[]>();
      for (const x of c) by.set(`${x.owner.path}|${x.part}`, [...(by.get(`${x.owner.path}|${x.part}`) ?? []), x.order]);
      for (const [k, os] of by) expect([...os].sort((a, b) => a - b), k).toEqual(os);
    });
  });
});

describe("the strategy setting (A0007.1)", () => {
  it("strategy written as an adapter option is a config error naming where it goes", () => {
    const m = checkConfig({ adapters: [{ use: "css", strategy: "composed" }] } as never);
    expect(m).toMatchObject([{ code: "config.adapter-option", level: "error", path: "adapters[0].strategy" }]);
    expect(m[0]!.fix).toContain("top level of the config");
  });
});

// The step 161 review's fix round (H1, M1–M5, M8, the low items).
const dirOf = (rs: readonly Rule[], value: string) => rs.find((r) => r.condition.axis?.["dir-md"] === value)!;
const RESP = (base: R, row: R) => ({ format: 2, breakpoints: { md: "768px" }, components: { b: { axes: { dir: { $responsive: true, col: { css: { display: "block" } }, row: { css: row } } }, css: base } } });
const respRules = async (base: R, row: R) => (await model(RESP(base, row))).rules.filter((r) => r.owner.kind === "part");
const decl = (r: Rule) => r.declarations.map((d) => `${d.property}:${d.value.kind === "literal" ? (d.value.value as { text?: string; value?: unknown }).text ?? JSON.stringify((d.value.value as { value?: unknown }).value ?? d.value.value) : d.value.kind}`);
describe("fix round: a mixin's value is a varying's base (H1)", () => {
  it("a density mode on padding with a mixin padding: the mixin's value is the base; no unlisted, no plain duplicate", async () => {
    const r = await build({ format: 2, modes: { density: ["comfortable", "compact"] }, components: { mixins: { m: { css: { padding: "1px" } } }, b: { parts: { root: { use: ["components.mixins.m"], css: { color: "red" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } } } } } as never, NONE);
    expect(r.messages.filter((m) => m.code === "cascade.mode-unlisted")).toEqual([]);
    const own = r.model!.rules.find((x) => x.owner.kind === "part" && x.varying !== undefined)!;
    expect(own.varying![0]).toMatchObject({ property: "padding" });
    expect(own.varying![0]!.base).toBeDefined();
    expect(own.varying![0]!.unlisted).toBeUndefined();
    expect(props(base(partRules(r.model!)))).toEqual(["color"]);
  });
});
describe("fix round: compose orders by the build's facts (M1/M2, Q939)", () => {
  const sameOrder = (a: ThemeModel, b: ThemeModel, part = "root") =>
    expect(partRules(a, "components.b", part).map((r) => [JSON.stringify(r.condition), r.read])).toEqual(partRules(b, "components.b", part).map((r) => [JSON.stringify(r.condition), r.read]));
  it("containers in declared order (page before card), not by name: a mixin's container entries sort as written by hand", async () => {
    const two = { containers: { $sizes: { sm: 280, md: 440 }, page: {}, card: {} }, components: { shell: { container: "page", css: { display: "block" } }, card: { container: true, css: { display: "block" } } } };
    const when = [{ if: { container: { card: "md" } }, css: { color: "#111111" } }, { if: { container: { page: "md" } }, css: { color: "#222222" } }];
    const a = await model({ format: 2, ...two, components: { ...two.components, mixins: { m: { when } }, b: { parts: { root: { use: ["components.mixins.m"], css: { color: "#000000" } } } } } });
    const b = await model({ format: 2, ...two, components: { ...two.components, b: { parts: { root: { css: { color: "#000000" }, when } } } } });
    expect(a.context.containerOrder).toEqual(["page", "card"]);
    sameOrder(a, b);
    expect(Object.keys(partRules(a).slice(-1)[0]!.condition.container!)).toEqual(["card"]);
  });
  it("a nests: true mixin within gives the chain form, as written by hand", async () => {
    const when = [{ if: { within: { part: "root", state: "hover" } }, css: { color: "#111111" } }];
    const a = await model({ format: 2, components: { mixins: { m: { when } }, b: { nests: true, parts: { root: { css: { display: "block" } }, label: { use: ["components.mixins.m"], css: { color: "#000000" } } } } } });
    const b = await model({ format: 2, components: { b: { nests: true, parts: { root: { css: { display: "block" } }, label: { css: { color: "#000000" }, when } } } } });
    expect(a.context.nests).toEqual(["b"]);
    sameOrder(a, b, "label");
    expect(partRules(a, "components.b", "label").find((r) => r.condition.within)!.read).toMatchObject({ form: "chain" });
  });
  it("frozen deeply (Q765): a contributed rule, its declarations, condition and use", async () => {
    const m = await withMixin({ states: { focusVisible: { css: { opacity: 0.5 } } } }, { use: ["components.mixins.m"], css: { color: "red" } });
    const fv = partRules(m).find((r) => r.condition.state?.all?.includes("focusVisible"))!;
    for (const x of [fv, fv.declarations, fv.declarations[0], fv.condition, fv.condition.state, fv.use]) expect(Object.isFrozen(x)).toBe(true);
  });
});
describe("fix round: the responsive pass (M3, M8, Q540)", () => {
  it("M8: horizontal twins only: a paddingTop base is not restated under a paddingInline value", async () => {
    expect(decl(dirOf(await respRules({ paddingTop: "1px" }, { paddingInline: "2px" }), "col"))).toEqual(["display:\"block\"", "paddingInline:revert-layer"]);
  });
  it("M3: an uncovered all is revert-layer and sorts first; a base all is restated first; a value's all is not undone by a base longhand", async () => {
    const col = dirOf(await respRules({ color: "red" }, { all: "unset" }), "col");
    expect(col.declarations.map((d) => d.property)).toEqual(["all", "color", "display"]);
    expect(decl(col)[0]).toBe("all:revert-layer");
    const row = dirOf(await respRules({ color: "red" }, { all: "unset" }), "row");
    expect(row.declarations.map((d) => d.property)).toEqual(["all", "display"]);
    const base = dirOf(await respRules({ all: "unset" }, { color: "red" }), "row");
    expect(base.declarations.map((d) => d.property)).toEqual(["all", "color"]);
  });
  it("Q540: the value's longhand under a covering base shorthand restates the shorthand first", async () => {
    const row = dirOf(await respRules({ padding: "1px" }, { paddingInline: "2px" }), "row");
    expect(row.declarations.map((d) => d.property)).toEqual(["display", "padding", "paddingInline"]);
  });
});
describe("fix round: the paint checks read horizontal twins (M4, M8)", () => {
  const dp = async (sel: R, dis: R) => (await build({ format: 2, components: { b: { parts: { root: { css: { color: "#111111" }, states: { selected: { css: sel }, disabled: { css: dis } } } } } } } as never, NONE)).messages.filter((m) => m.code === "cascade.disabled-paint");
  it("disabled borderLeftColor covers selected borderInlineStartColor; borderTopColor and borderBlockStartColor do not", async () => {
    expect(await dp({ borderInlineStartColor: "#ff0000" }, { borderLeftColor: "#888888" })).toEqual([]);
    expect(await dp({ borderInlineStartColor: "#ff0000" }, { borderTopColor: "#888888" })).toHaveLength(1);
    expect(await dp({ borderLeftColor: "#ff0000" }, { borderBlockStartColor: "#888888" })).toHaveLength(1);
  });
});
describe("fix round: the table (M5, low items)", () => {
  it("M5: a qualified place-* stays whole", async () => {
    const r = resolve(await one({ css: { placeItems: "last baseline", placeSelf: "safe center", placeContent: "first baseline space-between" } }), "b.root");
    for (const p of ["placeItems", "placeSelf", "placeContent"]) expect(get(r, p), p).toBeDefined();
    for (const p of ["alignItems", "justifyItems", "alignSelf", "justifySelf"]) expect(get(r, p), p).toBeUndefined();
  });
  it("border-radius 4px/8px (no spaces) is unsplit and unresolved", async () => {
    const r = resolve(await one({ css: { borderRadius: "4px/8px" } }), "b.root");
    for (const c of ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"]) expect(get(r, c)?.value.kind, c).toBe("unresolved");
  });
  it("the new rows and the grid-gap aliases overlap their longhands", () => {
    expect(overlaps("gridGap", "rowGap")).toBe(true);
    expect(overlaps("gridRowGap", "gap")).toBe(true);
    expect(overlaps("gridRowGap", "columnGap")).toBe(false);
    expect(overlaps("offset", "offsetPath")).toBe(true);
    expect(overlaps("mask", "maskBorderSlice")).toBe(true);
    expect(overlaps("textBox", "textBoxTrim")).toBe(true);
  });
});
