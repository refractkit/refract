// Step 242 (M2.9, the second review's fixes): tokens under a token, a slot's own token, `$ref` over `$ref`, and what a foreign file may hold that stopped
// the import or was said wrongly.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "@refractkit/dtcg";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE = "com.refractkit.profile";
const px = (value: number): R => ({ value, unit: "px" });
const dim = (value: number): R => ({ $type: "dimension", $value: px(value) });
const colour = (r: number): R => ({ $type: "color", $value: { colorSpace: "srgb", components: [r, 0, 0] } });

/** Imports a token file (or the files by name) and builds the result: no error either way. */
const imp = async (doc: R | string, files?: R) => {
  const r = await fromDTCG({ files: files ?? { "tokens.json": doc } });
  const raw = r.raw as R;
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const built = await build(raw as never, { prefix: "df", adapters: [] } as never);
  expect(built.messages.filter((m) => m.level === "error")).toEqual([]);
  const of = (code: string): string => r.messages.filter((m) => m.code === code).map((m) => m.problem).join("\n");
  const unplaced = (raw.$extensions?.[PROFILE]?.unplaced ?? {}) as R;
  return { raw, of, unplaced, messages: r.messages, paths: (built.model as R).tokens.map((t: R) => t.path) as string[] };
};
const base = (e: unknown): unknown => (typeof e === "object" && e !== null ? (e as R)["base"] : e);

describe("tokens under a token", () => {
  const doc = { color: { $type: "color", both: { ...colour(0.1), child: colour(0.2), deep: { x: colour(0.3) } } } };
  it("are read beside it, the parent as its group's own value, with one note", async () => {
    const { raw, of, messages } = await imp(doc);
    expect(base(raw.colors.both)).toBe("#1a0000");
    expect(base(raw.colors.both.child)).toBe("#330000");
    expect(base(raw.colors["both-deep"].x)).toBe("#4d0000");
    expect(of("import.summary")).toContain("placed 3, unplaced 0");
    expect(messages.filter((m) => m.code === "import.token-children")).toHaveLength(1);
    expect(of("import.token-children")).toContain("color.both");
  });
  it("are read when the file also has a `$ref`, and when a token there is a `$ref`", async () => {
    const { raw, of } = await imp({ color: { $type: "color", a: colour(0.1), both: { ...colour(0.2), child: { $ref: "#/color/a/$value" } }, by: { $ref: "#/color/a/$value", under: colour(0.3) } } });
    expect(of("import.summary")).toContain("placed 5, unplaced 0");
    expect(raw.colors.both.child).toBeDefined();
    expect(base(raw.colors.by.under)).toBe("#4d0000");
  });
  it("stay in a group whose `$ref` names nothing, which is said", async () => {
    const { of } = await imp({ color: { $type: "color", a: { $ref: "#/color/nowhere", x: colour(0.1) } } });
    expect(of("import.summary")).toContain("placed 1, unplaced 0");
    expect(of("import.group-unplaced")).toContain("no such group");
    expect(of("import.token-children")).toBe("");
  });
  it("keep their own entry in `unplaced`, without the children", async () => {
    const { unplaced } = await imp({ misc: { other: { ...dim(1), child: dim(2) } } });
    expect(Object.keys(unplaced).sort()).toEqual(["misc.other", "misc.other.child"]);
    expect(unplaced["misc.other"].token.child).toBeUndefined();
  });
});

const SLOTS: [string, R][] = [
  ["typography.fontFamily", { $type: "fontFamily", $value: ["Inter"] }],
  ["typography.fontSize", dim(16)],
  ["typography.fontWeight", { $type: "fontWeight", $value: 500 }],
  ["typography.lineHeight", { $type: "number", $value: 1.5 }],
  ["layout.spacing", dim(16)],
  ["layout.gutters", dim(16)],
  ["layout.sizes", dim(16)],
  ["borders.width", dim(2)],
  ["borders.radius", dim(4)],
  ["borders.offset", dim(2)],
  ["borders.style", { $type: "strokeStyle", $value: "dashed" }],
  ["effects.shadow", { $type: "shadow", $value: { color: "#000000", offsetX: px(0), offsetY: px(1), blur: px(2), spread: px(0) } }],
  ["effects.blur", dim(4)],
  ["effects.opacity", { $type: "number", $value: 0.5 }],
  ["animation.duration", { $type: "duration", $value: { value: 200, unit: "ms" } }],
  ["animation.delay", { $type: "duration", $value: { value: 200, unit: "ms" } }],
  ["animation.easing", { $type: "cubicBezier", $value: [0.25, 0.1, 0.25, 1] }],
];
const at = (path: string, node: R): R => path.split(".").reduceRight<R>((v, k) => ({ [k]: v }), node);

describe("a token whose path is a slot is the slot's own token", () => {
  for (const [slot, token] of SLOTS)
    for (const children of [false, true])
      it(`${slot}, ${children ? "with" : "without"} tokens beside it`, async () => {
        const { raw, paths, of } = await imp(at(slot, children ? { $root: token, sm: token } : token));
        const own = paths.filter((p) => !p.startsWith("colors.")).sort();
        expect(own).toEqual(children ? [slot, `${slot}.sm`] : [slot]);
        expect(of("import.renamed")).toBe("");
        const [d, s] = slot.split(".") as [string, string];
        expect(base(raw[d][s])).toBeDefined();
      });

  it("round-trips a plain export with the same token paths, and so the same variables", async () => {
    const theme = { format: 2, layout: { gutters: { base: 16, modes: { density: { compact: 8 } } }, spacing: 4 }, borders: { width: { base: 1, sm: 2 } }, modes: { density: ["normal", "compact"] } };
    const out = await build(theme as never, { prefix: "df", adapters: [{ use: "dtcg" }] } as never, { adapters: { dtcg } } as never);
    const files = Object.fromEntries(Object.entries(out.outputs["dtcg"] as R).map(([k, v]) => [k.replace(/^dtcg\//, ""), v]));
    const { paths, of } = await imp("", files);
    expect([...paths].sort()).toEqual((out.model as R).tokens.map((t: R) => t.path).sort());
    expect(of("import.renamed")).toBe("");
  });

  it("says a name that had to be changed in `import.renamed`: a second group that wants the slot's own value", async () => {
    const two = await imp({ layout: { spacing: dim(4) }, beta: { spacing: { $root: dim(8) } } });
    expect(two.of("import.renamed")).toContain("beta.spacing → layout.spacing.beta-spacing");
    const other = await imp({ layout: { spacing: dim(4) }, spacing: { $root: dim(8) } });
    expect(other.of("import.renamed")).toContain("spacing → layout.spacing.");
  });
});

describe("a `$ref` to a token that is a `$ref`", () => {
  const blue = colour(0.5);
  it("is followed over any number of hops, and so is an alias to it", async () => {
    const color = { $type: "color", blue, a: { $ref: "#/color/blue/$value" }, b: { $ref: "#/color/a/$value" }, c: "", d: { $ref: "#/color/b" } } as R;
    color.c = { $value: "{color.b}" };
    const { raw, unplaced } = await imp({ color, size: { $type: "dimension", s: dim(1), t: { $ref: "#/size/s/$value" }, u: { $ref: "#/size/t/$value" }, v: { $value: { value: { $ref: "#/size/u/$value/value" }, unit: "px" } } } });
    expect(Object.keys(unplaced).filter((k) => k.startsWith("color."))).toEqual([]);
    for (const k of ["a", "b", "c", "d"]) expect(base(raw.colors[k]), k).toEqual({ ref: expect.stringMatching(/^colors\./) });
    expect(JSON.stringify(unplaced)).not.toContain("points at nothing");
    expect(unplaced["size.v"]?.why ?? "").not.toContain("$ref");
  });
  it("in a circle is named as one", async () => {
    const { unplaced } = await imp({ color: { $type: "color", blue, a: { $ref: "#/color/b/$value" }, b: { $ref: "#/color/a/$value" } } });
    expect(unplaced["color.a"].why).toContain("is circular");
    expect(unplaced["color.b"].why).toContain("is circular");
  });
});

describe("what stopped the import or was said wrongly", () => {
  it("`1e400` is unplaced with its reason, also inside an unplaced token", async () => {
    const text = '{"size":{"$type":"dimension","big":{"$value":{"value":1e400,"unit":"px"}},"ok":{"$value":{"value":1,"unit":"px"}}},"misc":{"thing":{"$type":"foo","$value":-1e400,"$extensions":{"x.y":{"n":1e400}}}},"color":{"$type":"color","c":{"$value":{"colorSpace":"srgb","components":[0,0,0]},"$extensions":{"x.y":{"n":1e400}}}}}';
    const { unplaced, of } = await imp(text);
    expect(unplaced["size.big"].why).toContain("no JSON number");
    expect(unplaced["misc.thing"].why).toBeDefined();
    expect(of("import.summary")).toContain("placed 2, unplaced 2");
  });

  it("a token that is two types in two files says so", async () => {
    const resolver = { sets: { base: { sources: [{ $ref: "a.tokens.json" }, { $ref: "b.tokens.json" }] } } };
    const files = { "theme.resolver.json": resolver, "a.tokens.json": { color: { x: colour(0.1) } }, "b.tokens.json": { color: { x: dim(1) } } };
    const r = await imp("", files);
    expect(r.unplaced["color.x"].why).toContain("`color` in one file and `dimension` in another");
    expect(r.of("import.type-conflict")).toContain("color.x");
  });

  it("and in a mode's file: the cell of the other type is left out, with why", async () => {
    const resolver = { sets: { base: { sources: [{ $ref: "a.tokens.json" }] } }, modifiers: { theme: { default: "light", contexts: { light: [], dark: [{ $ref: "dark.tokens.json" }] } } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }] };
    const files = { "theme.resolver.json": resolver, "a.tokens.json": { color: { x: colour(0.1) } }, "dark.tokens.json": { color: { x: dim(1) } } };
    const r = await imp("", files);
    expect(base(r.raw.colors.x)).toBe("#1a0000");
    expect(r.unplaced["color.x"].why).toContain("`color` in one file and `dimension` in another");
    expect(r.of("import.type-conflict")).toContain("color.x");
  });

  it("a number and a dimension of one line height are no conflict", async () => {
    const resolver = { sets: { base: { sources: [{ $ref: "a.tokens.json" }] } }, modifiers: { density: { default: "a", contexts: { a: [], b: [{ $ref: "b.tokens.json" }] } } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/density" }] };
    const files = { "theme.resolver.json": resolver, "a.tokens.json": { typography: { lineHeight: { body: { $type: "number", $value: 1.5 } } } }, "b.tokens.json": { typography: { lineHeight: { body: dim(24) } } } };
    const r = await imp("", files);
    expect(r.of("import.type-conflict")).toBe("");
    expect(r.raw.typography.lineHeight.body.modes.density.b).toBeDefined();
  });

  it("`$extends` to a group inside itself is said as that", async () => {
    const r = await imp({ color: { $type: "color", a: { $extends: "{color.a.b}", x: colour(0.1), b: { y: colour(0.2) } } } });
    expect(r.of("import.group-unplaced")).toContain("inside it");
    expect(r.of("import.group-unplaced")).not.toContain("no such group");
  });
});
