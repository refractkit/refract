// Step 237 (M2.9 review fixes, part 1): what DTCG 2025.10 allows in a file somebody else wrote: every colour space, `$ref` and `$extends`, names that end up alike
// or that the grammar cannot take, and the words of the messages.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { fromDTCG } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const PROFILE = "com.refractkit.profile";
const px = (value: number): R => ({ value, unit: "px" });
const dim = (value: number): R => ({ $type: "dimension", $value: px(value) });
const hex = (h: string): R => ({ colorSpace: "srgb", components: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255), alpha: 1, hex: h });
const colour = (h: string): R => ({ $type: "color", $value: hex(h) });
const space = (colorSpace: string, components: (number | string)[], alpha?: number): R => ({ $type: "color", $value: { colorSpace, components, ...(alpha !== undefined && { alpha }) } });

/** Imports a token file (or the files and resolver) and builds the result: no error either way. */
const imp = async (doc: R, files?: R) => {
  const r = await fromDTCG({ files: files ?? { "tokens.json": doc } });
  const raw = r.raw as R;
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const built = await build(raw as never, { prefix: "df", adapters: [] } as never);
  expect(built.messages.filter((m) => m.level === "error")).toEqual([]);
  const of = (code: string): string => r.messages.filter((m) => m.code === code).map((m) => `${m.problem} | ${m.fix}`).join("\n");
  const block = raw.$extensions?.[PROFILE] ?? {};
  return { raw, messages: r.messages, of, unplaced: (block.unplaced ?? {}) as R, groups: (block.groups ?? {}) as R };
};
const base = (e: unknown): unknown => (typeof e === "object" && e !== null ? (e as R)["base"] : e);

describe("every colour space of the colour module", () => {
  // the reference is Chromium's conversion: `oklch(from <the colour> l c h)`, computed
  const SPACES: [string, number[], number[]][] = [
    ["display-p3", [1, 0, 0], [0.648574, 0.299485, 28.9582]],
    ["srgb-linear", [0.5, 0.2, 0.1], [0.64333, 0.0936016, 48.8528]],
    ["a98-rgb", [0.2, 0.7, 0.4], [0.64659, 0.222955, 161.903]],
    ["prophoto-rgb", [0.6, 0.4, 0.2], [0.64005, 0.149456, 46.396]],
    // rec2020 from CSS Color 4's sample code (a 2.4 gamma), computed apart from this code; Chromium still uses the older piecewise curve
    ["rec2020", [0.3, 0.6, 0.9], [0.628411, 0.208849, 229.6914]],
    ["xyz-d65", [0.3, 0.4, 0.2], [0.727059, 0.112714, 132.911]],
    ["xyz-d50", [0.3, 0.4, 0.2], [0.725475, 0.104079, 146.132]],
    ["lab", [50, 40, 30], [0.579166, 0.132285, 31.5164]],
    ["lch", [60, 50, 120], [0.644041, 0.129687, 128.204]],
    ["oklab", [0.6, 0.1, -0.1], [0.6, 0.141421, 315]],
    ["hwb", [200, 20, 30], [0.594459, 0.102928, 234.242]],
  ];
  it.each(SPACES)("%s is converted to oklch(), with a note", async (name, components, [l, c, h]) => {
    const r = await imp({ color: { c: space(name, components) } });
    const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(base(r.raw.colors.c) as string)!;
    expect(Math.abs(Number(m[1]) - l!)).toBeLessThan(0.0005);
    expect(Math.abs(Number(m[2]) - c!)).toBeLessThan(0.0005);
    expect(Math.abs(Number(m[3]) - h!)).toBeLessThan(0.05);
    expect(r.of("import.colour-converted")).toContain(`color.c (${name})`);
  });
  it("one note lists the tokens and their spaces; alpha stays, `none` is 0, and what core takes is written as it is", async () => {
    const r = await imp({
      color: {
        p3: space("display-p3", [1, 0, 0], 0.5),
        gap: space("lab", [50, "none", "none"]),
        hsl: space("hsl", [200, 50, "none"]),
        ok: space("oklch", [0.5, "none", "none"]),
        s: space("srgb", [1, "none", 0]),
      },
      shadow: { sm: { $type: "shadow", $value: { offsetX: px(0), offsetY: px(1), blur: px(2), spread: px(0), color: { colorSpace: "display-p3", components: [0, 0, 0] } } } },
    });
    expect(base(r.raw.colors.p3)).toMatch(/^oklch\([\d. ]+ \/ 0\.5\)$/);
    expect(base(r.raw.colors.gap)).toMatch(/^oklch\([\d.]+ 0 0\)$/);
    expect(base(r.raw.colors.hsl)).toBe("hsl(200 50% none)");
    expect(base(r.raw.colors.ok)).toBe("oklch(0.5 none none)");
    expect(base(r.raw.colors.s)).toBe("#ff0000");
    expect(r.messages.filter((m) => m.code === "import.colour-converted")).toHaveLength(1);
    expect(r.of("import.colour-converted")).toContain("color.p3 (display-p3)");
    expect(r.of("import.colour-converted")).toContain("color.gap (lab)");
    expect(r.of("import.colour-converted")).toContain("shadow.sm (display-p3)");
  });
  it("a colour that cannot be read is kept with why, and the import goes on", async () => {
    const r = await imp({ color: { ok: colour("#111111"), klein: space("klein-blue", [1, 2, 3]), two: space("display-p3", [1, 0]), bright: space("oklch", [1.4, 0, 0]), far: space("xyz-d65", [9, 9, 9]), short: { $type: "color", $value: "#12" } } });
    expect(base(r.raw.colors.ok)).toBe("#111111");
    expect(Object.keys(r.unplaced)).toEqual(["color.klein", "color.two", "color.bright", "color.far", "color.short"]);
    expect(r.unplaced["color.klein"].why).toBe('color: "klein-blue" is no colour space of DTCG\'s colour module');
    expect(r.unplaced["color.two"].why).toContain('its components [1,0] are not three numbers or "none"');
    expect(r.unplaced["color.short"].why).toBe('color: "#12" is no colour');
  });
});

describe("references as the format module defines them", () => {
  const blue = { colorSpace: "srgb", components: [0, 0.4, 0.8], hex: "#0066cc" };
  it("a token that is `{ $ref: \"#/…/$value\" }` is an alias", async () => {
    const r = await imp({ color: { blue: { $type: "color", $value: blue }, primary: { $ref: "#/color/blue/$value", $type: "color" }, bare: { $ref: "#/color/blue" } } });
    expect(base(r.raw.colors.primary)).toEqual({ ref: "colors.blue" });
    expect(base(r.raw.colors.bare)).toEqual({ ref: "colors.blue" });
    expect(r.groups).toEqual({});
  });
  it("`$ref` inside a value reads the value it points at", async () => {
    const r = await imp({
      color: { blue: { $type: "color", $value: blue }, mix: { $type: "color", $value: { colorSpace: "srgb", components: [{ $ref: "#/color/blue/$value/components/2" }, 0, 0] } } },
      spacing: { a: dim(8), b: { $type: "dimension", $value: { value: { $ref: "#/spacing/a/$value/value" }, unit: "px" } }, c: { $ref: "#/spacing/b/$value/value", $type: "number" } },
    });
    expect(base(r.raw.colors.mix)).toBe("#cc0000");
    expect(base(r.raw.layout.spacing.b)).toBe(8);
    expect(r.unplaced["spacing.c"]).toBeUndefined();
  });
  it("a cycle or a missing target leaves the token unplaced, with why", async () => {
    const r = await imp({
      color: { $type: "color", ok: colour("#111111"), gone: { $ref: "#/color/nope/$value" }, out: { $ref: "other.json#/a" }, part: { $value: { colorSpace: "srgb", components: [{ $ref: "#/color/nope/$value/components/0" }, 0, 0] } } },
      spacing: { a: { $type: "number", $value: { $ref: "#/spacing/b/$value/x" } }, b: { $type: "number", $value: { x: { $ref: "#/spacing/a/$value" } } } },
    });
    expect(r.unplaced["color.gone"].why).toBe('`$ref` "#/color/nope/$value" points at nothing');
    expect(r.unplaced["color.gone"].token).toEqual({ $ref: "#/color/nope/$value", $type: "color" });
    expect(r.unplaced["color.out"].why).toContain("is no pointer into the file");
    expect(r.unplaced["color.part"].why).toContain("points at nothing");
    expect(r.unplaced["spacing.a"].why).toContain("is circular");
  });
  it("a group's `$extends` gives it the other's tokens, its own winning, nested groups merged", async () => {
    const r = await imp({
      color: {
        $type: "color",
        button: { background: colour("#111111"), text: colour("#222222"), hover: { background: colour("#333333"), text: colour("#444444") } },
        primary: { $extends: "{color.button}", background: colour("#555555"), hover: { text: colour("#666666") } },
        second: { $ref: "#/color/primary" },
      },
    });
    expect(base(r.raw.colors.primary.background)).toBe("#555555");
    expect(base(r.raw.colors.primary.text)).toBe("#222222");
    expect(base(r.raw.colors["primary-hover"].background)).toBe("#333333");
    expect(base(r.raw.colors["primary-hover"].text)).toBe("#666666");
    expect(base(r.raw.colors.second.background)).toBe("#555555");
    expect(r.of("import.group-unplaced")).toBe("");
  });
  it("is followed across the files of a set and in a mode", async () => {
    const files = {
      "theme.resolver.json": { version: "2025.10", sets: { base: { sources: [{ $ref: "a.json" }, { $ref: "b.json" }] } }, modifiers: { theme: { default: "light", contexts: { light: [], dark: [{ $ref: "d.json" }] } } }, resolutionOrder: [{ $ref: "#/sets/base" }, { $ref: "#/modifiers/theme" }] },
      "a.json": { spacing: { card: { pad: dim(4) } } },
      "b.json": { spacing: { panel: { $extends: "{spacing.card}" } } },
      "d.json": { spacing: { card: { pad: dim(6) } } },
    };
    const r = await imp({}, files);
    expect(r.raw.layout.spacing["panel-pad"]).toMatchObject({ base: 4, modes: { theme: { dark: 6 } } });
  });
  it("a circle, or a group that is not there, is said", async () => {
    const r = await imp({
      spacing: { a: { $extends: "{spacing.b}", x: dim(1) }, b: { $extends: "{spacing.a}", y: dim(2) }, c: { $extends: "{spacing.none}", z: dim(3) }, d: { e: { $extends: "{spacing.d}" }, w: dim(4) } },
    });
    const said = r.of("import.group-unplaced");
    expect(said).toContain("spacing.a ($extends: \"{spacing.b}\"");
    expect(said).toContain("it is circular");
    expect(said).toContain('spacing.c ($extends: "{spacing.none}", there is no such group)');
    expect(said).toContain('spacing.d.e ($extends: "{spacing.d}", it is circular)');
    expect(base(r.raw.layout.spacing["c-z"])).toBe(3);
  });
});

describe("names that end up alike", () => {
  it("are each placed, the later one with a trailing `_`", async () => {
    const r = await imp({ color: { "Text Color": colour("#111111"), "text-color": colour("#222222"), textColor: colour("#333333"), A: colour("#444444"), a: colour("#555555") } });
    expect(r.unplaced).toEqual({});
    expect(["text-color", "text-color_", "text-color__", "a", "a_"].map((k) => base(r.raw.colors[k]))).toEqual(["#111111", "#222222", "#333333", "#444444", "#555555"]);
  });
  it("two groups that come to one name (`color.blue` and `blue`) are each placed, and so are two mixins", async () => {
    const body = { $type: "typography", $value: { fontFamily: "Inter", fontSize: px(16) } };
    const r = await imp({ color: { blue: { "50": colour("#111111") } }, blue: { "50": colour("#222222") }, text: { body }, typography: { body } });
    expect(r.unplaced).toEqual({});
    expect(base(r.raw.colors.blue["50"])).toBe("#111111");
    expect(base(r.raw.colors.blue["50_"])).toBe("#222222");
    expect(Object.keys(r.raw.typography.mixins)).toEqual(["body", "body_"]);
  });
  it("`-1` is `neg-1`", async () => {
    const r = await imp({ spacing: { "1": dim(4), "-1": dim(-4) } });
    expect(base(r.raw.layout.spacing["1"])).toBe(4);
    expect(base(r.raw.layout.spacing["neg-1"])).toBe(-4);
    expect(r.of("import.renamed")).toContain("spacing.-1 → layout.spacing.neg-1");
  });
  it("letters outside ASCII and names with none are written by their code points, and the original is named", async () => {
    const r = await imp({ color: { "цвят": colour("#111111"), "!!!": colour("#222222"), "😀": colour("#333333"), x: colour("#444444"), "очень длинное имя цвета": colour("#555555"), "очень длинное имя света": colour("#666666") } });
    expect(r.unplaced).toEqual({});
    expect(base(r.raw.colors["x-446-432-44f-442"])).toBe("#111111");
    expect(base(r.raw.colors["x-21-21-21"])).toBe("#222222");
    expect(base(r.raw.colors["x-1f600"])).toBe("#333333");
    expect(base(r.raw.colors.x)).toBe("#444444");
    expect(Object.keys(r.raw.colors)).toHaveLength(6);
    expect(r.of("import.renamed")).toContain("color.цвят → colors.x-446-432-44f-442");
  });
});

describe("minors", () => {
  it("a token named as a prototype's key gets a `_` and does not stop the import", async () => {
    const doc = JSON.parse('{"spacing":{"constructor":{"$type":"dimension","$value":{"value":1,"unit":"px"}},"prototype":{"$type":"dimension","$value":{"value":2,"unit":"px"}},"__proto__":{"$type":"dimension","$value":{"value":3,"unit":"px"}}}}');
    const r = await imp(doc);
    expect(base(r.raw.layout.spacing["constructor_"])).toBe(1);
    expect(base(r.raw.layout.spacing["prototype_"])).toBe(2);
    expect(base(r.raw.layout.spacing["proto__"])).toBe(3);
    expect(({} as R)["$value"]).toBeUndefined();
  });
  it("a prototype's key anywhere but a name still stops it", async () => {
    const r = await fromDTCG({ files: { "tokens.json": '{"a":{"$type":"number","$value":1,"$extensions":{"x":{"__proto__":{"y":1}}}}}' } });
    expect(r.messages.map((m) => m.code)).toEqual(["import.bad-path"]);
  });
  it("Refract's own profile on a group of a file imported alone is not reported", async () => {
    const r = await imp({ spacing: { $extensions: { [PROFILE]: { raw: { base: 4 } } }, sm: dim(4) } });
    expect(r.of("import.group-unplaced")).toBe("");
  });
  it("a set applied through another set's `$ref` is not said to be skipped", async () => {
    const files = { "theme.resolver.json": { version: "2025.10", sets: { core: { sources: [{ $ref: "a.json" }] }, all: { sources: [{ $ref: "#/sets/core" }] } }, resolutionOrder: [{ $ref: "#/sets/all" }] }, "a.json": { spacing: { sm: dim(4) } } };
    const r = await imp({}, files);
    expect(r.of("import.resolver-skipped")).toBe("");
  });
  it("a root `$root` token is shown as `$root`", async () => {
    const r = await imp({ $root: { $type: "dimension", $value: px(1) }, spacing: { sm: dim(4) } });
    expect(Object.keys(r.unplaced)).toEqual(["$root"]);
    expect(r.of("import.unplaced")).toContain("$root (no hint matched");
  });
  it("a border's style object that becomes `dashed` is said", async () => {
    const r = await imp({ border: { cut: { $type: "border", $value: { color: hex("#000000"), width: px(1), style: { dashArray: [px(4)], lineCap: "round" } } } } });
    expect(r.of("import.stroke-dashed")).toContain("border.cut");
  });
  it("`*.tokens` is one of the importer's patterns", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as R;
    expect(pkg.refract.importers[0].patterns).toContain("*.tokens");
  });
});

describe("the words of the messages", () => {
  it("`why` says what is wrong with the value", async () => {
    const r = await imp({ spacing: { a: { $type: "dimension", $value: "50%" }, b: { $type: "dimension", $value: { value: 1, unit: "em" } } }, text: { t: { $type: "typography", $value: { fontFamily: "Inter", fontSize: { value: 1, unit: "em" } } } } });
    expect(r.unplaced["spacing.a"].why).toBe("dimension: 50% has no px or rem");
    expect(r.unplaced["spacing.b"].why).toBe("dimension: 1em has no px or rem");
    expect(r.unplaced["text.t"].why).toBe("typography: fontSize: 1em has no px or rem");
  });
  it("\"no hint matched\" lists the three nearest slots' hints", async () => {
    const r = await imp({ misc: { gutterz: dim(7) }, spacing: { sm: dim(4) } });
    const why = r.unplaced["misc.gutterz"].why as string;
    expect(why).toMatch(/^no hint matched \(nearest: `gutter` for layout\.gutters, `[^`]+` for [a-zA-Z.]+, `[^`]+` for [a-zA-Z.]+\)$/);
  });
  it("the first path is not printed twice", async () => {
    const r = await imp({ misc: { a: dim(1) }, spacing: { sm: dim(4) } });
    const m = r.messages.find((x) => x.code === "import.unplaced")!;
    expect(m.path).toBe("");
    expect(m.problem.split("misc.a (")).toHaveLength(2);
  });
  it("`import.summary` speaks of the profile only for a file Refract wrote", async () => {
    expect((await imp({ spacing: { sm: dim(4) } })).of("import.summary")).not.toContain("profile");
    expect((await imp({ spacing: { sm: { ...dim(4), $extensions: { [PROFILE]: { source: "layout.spacing.sm" } } } } })).of("import.summary")).toContain("`profile: true`");
  });
  it("\"add a `groupMapping` entry\" says where", async () => {
    const r = await imp({ misc: { a: dim(1) }, spacing: { sm: dim(4) }, size: { spacing: { lg: dim(9) } } });
    for (const code of ["import.unplaced", "import.prefix-dropped"]) expect(r.of(code)).toContain("docs/adapters/dtcg/import.md#place-a-group-by-hand");
  });
});
