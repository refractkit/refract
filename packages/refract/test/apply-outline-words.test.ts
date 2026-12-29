// Step 253a (Q1378, Q1384, review fixes S1-S5): the outline words. `outline-solid|dashed|dotted|double|none` are style words; the outline width short and `outline-offset` take a bare number in px; any width word (bare number,
// bracket, width token) also sets `outline-style: solid` unless the same `apply` list under the same condition writes a style word or `css` sets one (explicit wins, any order).
import { describe, expect, it } from "vitest";
import { applyIndex, kindReads, parseApply } from "../src/core/apply";
import type { ApplyEnv } from "../src/core/apply";
import { catalogueOf } from "../src/core/index";
import { CORE_STATES } from "../src/core/grammar/conditions";
import { SUBSYSTEMS } from "../src/subsystems/index";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

const env: ApplyEnv = {
  catalogue: catalogueOf(SUBSYSTEMS),
  tokens: ["colors.brand.500", "borders.width.thick", "borders.width.2", "borders.offset.near"],
  breakpoints: ["sm", "md"],
  containers: {},
  modes: { theme: ["light", "dark"] },
  states: [...CORE_STATES],
  environments: ["reduced-motion", "print"],
  isKind: (kind, text) => kindReads(SUBSYSTEMS, kind, text),
};
const ix = applyIndex(env);
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const decls = (text: string) => {
  const r = parseApply(text, ix);
  expect(r.problems).toEqual([]);
  return r.utilities.map((u) => u.declarations);
};
describe("style words", () => {
  it("outline-solid, -dashed, -dotted, -double and -none set outline-style", () => {
    for (const w of ["solid", "dashed", "dotted", "double", "none"]) expect(decls(`outline-${w}`)).toEqual([[{ property: "outlineStyle", value: w }]]);
  });
  it("a word the style does not take is not one (outline-groove)", () => {
    expect(parseApply("outline-groove", ix).problems).toHaveLength(1);
  });
});

describe("a bare number is px on the outline width and the offset", () => {
  it("outline-2 is 2px, outline-offset-2 is 2px, a fraction and 0 read the same way", () => {
    expect(decls("outline-2")).toEqual([[{ property: "outlineWidth", value: { ref: "borders.width.2" } }]]); // a token of that name wins
    expect(decls("outline-4")).toEqual([[{ property: "outlineWidth", value: "4px" }]]);
    expect(decls("outline-0")).toEqual([[{ property: "outlineWidth", value: "0px" }]]);
    expect(decls("outline-1.5")).toEqual([[{ property: "outlineWidth", value: "1.5px" }]]);
    expect(decls("outline-offset-2")).toEqual([[{ property: "outlineOffset", value: "2px" }]]);
    expect(decls("-outline-offset-2")).toEqual([[{ property: "outlineOffset", value: "-2px" }]]);
  });
  it("a token of the domain still reads by name, and the bracket form is unchanged", () => {
    expect(decls("outline-thick")).toEqual([[{ property: "outlineWidth", value: { ref: "borders.width.thick" } }]]);
    expect(decls("outline-offset-near")).toEqual([[{ property: "outlineOffset", value: { ref: "borders.offset.near" } }]]);
    expect(decls("outline-[3px]")).toEqual([[{ property: "outlineWidth", value: "3px" }]]);
  });
  it("only the rows that say so: rounded-2 is not read as px", () => {
    expect(parseApply("rounded-2", ix).problems).toHaveLength(1);
  });
  it("a bare number on the colour is not a width: outline-brand-500 is the colour", () => {
    expect(decls("outline-brand-500")).toEqual([[{ property: "outlineColor", value: { ref: "colors.brand.500" } }]]);
  });
});

/** The outline declarations of a build, one entry per rule: its condition and `property: value` texts. */
const outline = async (theme: R, extra: R = {}) => {
  const r = await build({ format: 2, colors: { brand: { 500: "#3366ff" } }, ...theme, ...extra } as never, NONE);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const text = (e: any): string => (e.kind === "literal" ? (e.value.kind === "string" ? e.value.value : `${e.value.value}${e.value.unit ?? ""}`) : e.kind === "ref" ? e.path : JSON.stringify(e)); // eslint-disable-line @typescript-eslint/no-explicit-any
  return r.model!.rules
    .filter((x) => x.declarations.some((d) => /outline/i.test(d.property)))
    .map((x) => [JSON.stringify(x.condition), x.declarations.filter((d) => /outline/i.test(d.property)).map((d) => `${d.property}: ${text(d.value)}`)] as const);
};
const BASE = "{}";
const FOCUS = '{"state":{"all":["focusVisible"]}}';
const NONE = { adapters: [] } as unknown as RefractConfig;

describe("an outline width also sets outline-style: solid, once the layers are merged (Q1384)", () => {
  it("a bare number, a bracket and a width token each add it", async () => {
    expect(await outline({ components: { b: { apply: "outline-4" } } })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: solid"]]]);
    expect(await outline({ components: { b: { apply: "outline-[3px]" } } })).toEqual([[BASE, ["outlineWidth: 3px", "outlineStyle: solid"]]]);
    expect(await outline({ borders: { width: { thick: 3 } }, components: { b: { apply: "outline-thick" } } })).toEqual([[BASE, ["outlineWidth: borders.width.thick", "outlineStyle: solid"]]]);
  });
  it("a style word in the same list wins, in either order", async () => {
    expect(await outline({ components: { b: { apply: "outline-4 outline-dashed" } } })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: dashed"]]]);
    expect(await outline({ components: { b: { apply: "outline-dotted outline-4" } } })).toEqual([[BASE, ["outlineStyle: dotted", "outlineWidth: 4px"]]]);
    expect(await outline({ components: { b: { apply: "outline-4 outline-none" } } })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: none"]]]);
  });
  it("a style in css wins, and is not reported as a duplicate", async () => {
    expect(await outline({ components: { b: { apply: "outline-4", css: { outlineStyle: "dotted" } } } })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: dotted"]]]);
  });
  it("a style under any condition of the part is the part's: outline-dashed focus-visible:outline-4 stays dashed (S2)", async () => {
    expect(await outline({ components: { b: { apply: "outline-dashed focus-visible:outline-4" } } })).toEqual([[BASE, ["outlineStyle: dashed"]], [FOCUS, ["outlineWidth: 4px"]]]);
    expect(await outline({ components: { b: { apply: "focus-visible:outline-4 focus-visible:outline-double" } } })).toEqual([[FOCUS, ["outlineWidth: 4px", "outlineStyle: double"]]]);
  });
  it("a style in the part's css, a state's block, an axis value or a when entry is the part's too", async () => {
    const dashed = [BASE, ["outlineStyle: dashed"]] as const;
    expect(await outline({ components: { b: { css: { outlineStyle: "dashed" }, apply: "focus-visible:outline-4" } } })).toEqual([dashed, [FOCUS, ["outlineWidth: 4px"]]]);
    expect(await outline({ components: { b: { states: { hover: { css: { outlineStyle: "dashed" } } }, apply: "focus-visible:outline-4" } } })).toEqual([
      [JSON.stringify({ state: { all: ["hover"] } }), ["outlineStyle: dashed"]],
      [FOCUS, ["outlineWidth: 4px"]],
    ]);
    const axes = await outline({ components: { b: { axes: { size: { lg: { apply: "outline-4" }, sm: { css: { outlineStyle: "dotted" } } } } } } });
    expect(axes.flatMap(([, d]) => d).filter((d) => d.startsWith("outlineStyle: solid"))).toEqual([]);
    const when = await outline({ components: { b: { when: [{ if: { state: "hover" }, css: { outlineStyle: "double" } }], apply: "outline-4" } } });
    expect(when.flatMap(([, d]) => d)).not.toContain("outlineStyle: solid");
  });
  it("themes that use no new form print what next/0.2 printed: a dashed css style and a bracket ring", async () => {
    // next/0.2: [{}, outlineStyle only], [focus-visible, outlineWidth only]
    expect(await outline({ components: { b: { css: { outlineStyle: "dashed" }, apply: "focus-visible:outline-[3px]" } } })).toEqual([[BASE, ["outlineStyle: dashed"]], [FOCUS, ["outlineWidth: 3px"]]]);
  });
  it("a state's own apply and an outer style word are no false duplicate (S3), in both placings", async () => {
    const a = await outline({ components: { b: { apply: "focus-visible:outline-dotted", states: { focusVisible: { apply: "outline-2" } } } } });
    expect(a).toEqual([[FOCUS, ["outlineStyle: dotted", "outlineWidth: 2px"]]]);
    const b = await outline({ components: { b: { apply: "focus-visible:outline-2", states: { focusVisible: { apply: "outline-dotted" } } } } });
    expect(b.flatMap(([, d]) => d).sort()).toEqual(["outlineStyle: dotted", "outlineWidth: 2px"]);
  });
  it("a child theme that only thickens keeps the parent's style, in apply and in css (S1)", async () => {
    const parent = (comp: R) => ({ format: 2, colors: { brand: { 500: "#3366ff" } }, components: { b: comp } });
    expect(await outline({ extends: parent({ apply: "outline-2 outline-dashed" }), components: { b: { apply: "outline-4" } } }, { colors: undefined })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: dashed"]]]);
    expect(await outline({ extends: parent({ css: { outlineStyle: "dashed" } }), components: { b: { apply: "outline-4" } } }, { colors: undefined })).toEqual([[BASE, ["outlineStyle: dashed", "outlineWidth: 4px"]]]);
  });
  it("a child with no style anywhere gets the solid, and a parent's width gets it too", async () => {
    const parent = { format: 2, components: { b: { apply: "outline-2" } } };
    expect(await outline({ extends: parent, components: { b: { apply: "text-brand-500" } } }, { colors: { brand: { 500: "#3366ff" } } })).toEqual([[BASE, ["outlineWidth: 2px", "outlineStyle: solid"]]]);
  });
  it("two conditioned widths each get the solid: every addition is decided before any is written (B1)", async () => {
    const SOLID = (c: string, w: string): readonly [string, string[]] => [c, [`outlineWidth: ${w}`, "outlineStyle: solid"]];
    const HOVER = '{"state":{"all":["hover"]}}';
    expect(await outline({ components: { b: { apply: "hover:outline-2 focus-visible:outline-4" } } })).toEqual([SOLID(HOVER, "2px"), SOLID(FOCUS, "4px")]);
    expect(await outline({ components: { b: { states: { hover: { apply: "outline-2" }, focusVisible: { apply: "outline-4" } } } } })).toEqual([SOLID(HOVER, "2px"), SOLID(FOCUS, "4px")]);
    const axes = await outline({ components: { b: { axes: { size: { sm: { apply: "outline-2" }, lg: { apply: "outline-4" } } } } } });
    expect(axes.map(([, d]) => d)).toEqual([["outlineWidth: 2px", "outlineStyle: solid"], ["outlineWidth: 4px", "outlineStyle: solid"]]);
  });
  it("a component named like a holder key reads its own block, and a pseudo-element is its own box (S1)", async () => {
    const own = await outline({ components: { attachment: { apply: "outline-2" }, card: { css: { outlineStyle: "dashed" } } } });
    expect(own.find(([, d]) => d.includes("outlineWidth: 2px"))![1]).toEqual(["outlineWidth: 2px", "outlineStyle: solid"]);
    const whenever = await outline({ components: { whenever: { apply: "focus-visible:outline-2" }, zed: { css: { outlineStyle: "dotted" } } } });
    expect(whenever.find(([, d]) => d.includes("outlineWidth: 2px"))![1]).toEqual(["outlineWidth: 2px", "outlineStyle: solid"]);
    const pseudo = await outline({ components: { b: { css: { outlineStyle: "dashed" }, pseudo: { before: { css: { content: '""' }, apply: "outline-2" } } } } });
    expect(pseudo.flatMap(([, d]) => d)).toContain("outlineStyle: solid");
  });
  it("a later layer's css width over an earlier layer's width word keeps the solid; a null removal prints nothing (S2)", async () => {
    const parent = { format: 2, components: { b: { apply: "outline-2" } } };
    expect(await outline({ extends: parent, components: { b: { css: { outlineWidth: "4px" } } } })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: solid"]]]);
    expect(await outline({ extends: parent, components: { b: { css: { outlineWidth: "4px", outlineStyle: "dashed" } } } })).toEqual([[BASE, ["outlineWidth: 4px", "outlineStyle: dashed"]]]);
  });
  it("a mixin that sets the style counts as the part's: a mixin word or css style beside a state's width stays dashed (b)", async () => {
    const word = await outline({ layout: { mixins: { ring: { apply: "outline-dashed outline-brand-500" } } }, components: { b: { use: ["layout.mixins.ring"], apply: "focus-visible:outline-2" } } });
    expect(word.flatMap(([, d]) => d)).not.toContain("outlineStyle: solid");
    const css = await outline({ layout: { mixins: { ring: { css: { outlineStyle: "dashed" } } } }, components: { b: { use: ["layout.mixins.ring"], apply: "outline-2" } } });
    expect(css.flatMap(([, d]) => d)).not.toContain("outlineStyle: solid");
  });
  it("two widths are still the duplicate error", async () => {
    const r = await build({ format: 2, components: { b: { apply: "outline-4 outline-[3px]" } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error").map((m) => m.code)).toEqual(["condition.duplicate"]);
  });
  it("a colour or an offset alone adds no style", async () => {
    expect(await outline({ components: { b: { apply: "outline-brand-500 outline-offset-2" } } })).toEqual([[BASE, ["outlineColor: colors.brand.500", "outlineOffset: 2px"]]]);
  });
});

describe("the focus ring is three words (the state's block, built whole)", () => {
  it("focus-visible:outline-2 focus-visible:outline-brand-500 focus-visible:outline-offset-2", async () => {
    expect(await outline({ components: { button: { apply: "focus-visible:outline-2 focus-visible:outline-brand-500 focus-visible:outline-offset-2" } } })).toEqual([
      [FOCUS, ["outlineWidth: 2px", "outlineColor: colors.brand.500", "outlineOffset: 2px", "outlineStyle: solid"]],
    ]);
  });
});

describe("a bare number beside a token of that name (S4)", () => {
  it("a numeric colour makes outline-2 an error naming both; a token of the width domain still wins", () => {
    const num = applyIndex({ ...env, tokens: ["colors.1", "colors.2"] });
    expect(parseApply("outline-2", num).problems[0]!.problem).toBe('"outline-2" is both a number (outlineWidth: 2px) and the token colors.2 (outlineColor)');
    expect(parseApply("outline-4", num).utilities[0]!.declarations).toEqual([{ property: "outlineWidth", value: "4px" }]);
    const width = applyIndex({ ...env, tokens: ["borders.width.2"] });
    expect(parseApply("outline-2", width).utilities[0]!.declarations).toEqual([{ property: "outlineWidth", value: { ref: "borders.width.2" } }]);
  });
  it("a token named like a style keyword is the generic two-properties error, not a clash message (S5)", () => {
    const none = applyIndex({ ...env, tokens: ["borders.width.none", "borders.width.thin"] });
    const p = parseApply("outline-none", none).problems[0]!;
    expect(p.problem).toBe('"outline-none" reads more than one property: outlineStyle, outlineWidth');
    expect(p.fix).toBe("write it in css, which names the property");
  });
});

describe("an unknown outline word names the width and style words (Q1381, 7)", () => {
  it("outline-wide", () => {
    const p = parseApply("outline-wide", ix).problems[0]!;
    expect(p.problem).toBe('"outline-wide" is not a utility of this theme');
    expect(p.fix).toBe("outline reads a colour, a width (outline-2) or a style (-solid -dashed -dotted -double -none)");
  });
  it("a near name gets its guess first, then the words (S3)", () => {
    expect(parseApply("outline-thik", ix).problems[0]!.fix).toBe('did you mean "outline-thick"?');
  });
  it("the bare word outline gets the words too", () => {
    const bare = applyIndex({ ...env, tokens: [] });
    expect(parseApply("outline", bare).problems[0]!.fix).toContain("outline reads a colour, a width (outline-2)");
  });
  it("outline-offset keeps its own message and names the bare number (N10)", () => {
    const none = applyIndex({ ...env, tokens: ["colors.brand.500"] });
    expect(parseApply("outline-offset-big", none).problems[0]!.fix).toBe("outline-offset reads borders.offset, which has no tokens: add one, or write an arbitrary value (outline-offset-[…]), or a px number (outline-offset-2)");
  });
});
