// M1.T1.S7 (review fixes (71c).
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const ref = (p: string) => ({ ref: p });


const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
/** The runtime check and Ajv over the emitted schema agree on a theme (the check is the authority for what the schema cannot say). */
const agree = (d: unknown, source: "ts" | "json" = "ts") => {
  const run = source === "ts" ? ts : json;
  const validate = source === "ts" ? validateTs : validateJson;
  expect({ d, ajv: validate(d) }).toEqual({ d, ajv: !run(d).some((m) => m.level === "error") });
};


const msgs = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.code} | ${m.problem} | ${m.fix}`).join("\n");
const lay = (o: object) => theme({ layout: o });
const g = (o: object) => theme({ globals: o });
const mix = (m: object) => theme({ colors: { mixins: m } });
const bad = (d: unknown, re: RegExp, code?: string) => {
  const ms = ts(d);
  expect(ms.length).toBeGreaterThan(0);
  expect(msgs(ms)).toMatch(re);
  if (code) expect(ms.map((m) => m.code)).toContain(code);
  agree(d);
};
const good = (d: unknown, source: "ts" | "json" = "ts") => {
  expect((source === "ts" ? ts : json)(d)).toEqual([]);
  agree(d, source);
};

describe("F2 length settings", () => {
  it("lengths, functions, keywords and numbers pass", () => {
    for (const v of ["0", "1rem", "-4px", ".5em", "2.5vw", "calc(1rem + 2px)", "min(1rem, 2vw)", "clamp(1rem, 2vw, 3rem)", "var(--x)", "normal", 8, ref("layout.gutters.sm")]) good(lay({ stacks: { a: { gap: v } } }));
    good(lay({ container: { base: "fluid", inset: "auto" } }));
    good(lay({ columns: { size: 12, gap: { x: "1rem", y: ref("layout.gutters.sm") } } }));
  });
  it("a name is the bare-name error, a path names ref(path), junk is not a length", () => {
    for (const v of ["sm", "2xl", "4"]) bad(lay({ stacks: { a: { gap: v } } }), new RegExp(`bare name[\\s\\S]*ref\\("layout.gutters.${v}"\\)`));
    bad(lay({ stacks: { a: { gap: "1.5" } } }), /number written as a string[\s\S]*1\.5rem/);
    bad(lay({ container: { base: "fluid", inset: "md" } }), /ref\("layout.spacing.md"\)/);
    bad(lay({ stacks: { a: { gap: "layout.gutters.sm" } } }), /write ref\("layout.gutters.sm"\)/);
    bad(lay({ stacks: { a: { gap: "very wide" } } }), /not a length/);
    bad(lay({ container: { base: "fluid", inset: "normal" } }), /bare name/); // normal is gap's keyword, not inset's
    bad(lay({ stacks: { a: { gap: "auto" } } }), /bare name/);
  });
  it("the JSON alias stays a reference and the TS alias names ref()", () => {
    good(lay({ stacks: { a: { gap: "{layout.gutters.sm}" } } }), "json");
    bad(lay({ stacks: { a: { gap: "{layout.gutters.sm}" } } }), /ref\(/, "ref.alias-in-ts");
  });
});

describe("F3 text settings", () => {
  it("a braced string reads no token, in both sources", () => {
    for (const k of ["templateColumns", "templateRows", "autoRows", "autoColumns", "justifyItems", "alignItems", "justifyContent", "alignContent"]) {
      const d = lay({ grids: { a: { [k]: "{layout.cols}" } } });
      bad(d, /CSS string; it reads no token/);
      expect(json(d).length).toBeGreaterThan(0);
      agree(d, "json");
    }
    bad(lay({ stacks: { a: { wrap: "{x}", align: "{x}", justify: "{x}" } } }), /wrap is a CSS string/);
    bad(lay({ container: { base: "fluid", align: "{x}" } }), /align is a CSS string/);
    good(lay({ grids: { a: { templateColumns: "repeat(3, 1fr)" } } }));
  });
});

describe("F4 mixin or group", () => {
  it("metadata makes a mixin; an empty one is shape.empty; content keys are reserved names", () => {
    good(mix({ m: { $description: "x" } }));
    good(mix({ m: { $extensions: { "com.x": 1 } } }));
    bad(mix({ m: {} }), /empty mixin or group/, "shape.empty");
    bad(theme({ colors: { mixins: {} } }), /empty mixin or group/, "shape.empty");
    bad(mix({ css: { m: { css: {} } } }), /css is a mixin key, so it can't name a mixin or a group/);
    for (const k of ["css", "use", "when", "vars", "pseudo", "states", "at"]) bad(mix({ [k]: { m: { css: {} } } }), new RegExp(`${k} is a mixin key`), "name.reserved");
    good(mix({ g: { m: { css: {} }, n: { css: {} } } }));
  });
});

describe("F5 fix texts", () => {
  it("an element's axis without axes", () => {
    bad(g({ elements: { a: { when: [{ if: { axis: { kind: "x" } }, css: { color: "red" } }] } } }), /axis needs its name and axes[\s\S]*name: "link"/, "condition.place");
  });
  it("a structure's when names breakpoints only", () => {
    bad(lay({ stacks: { a: { when: [{ if: { mode: { theme: "dark" } }, direction: "row" }] } } }), /structure's when holds breakpoints only[\s\S]*per mode in a part's css/, "condition.place");
    const m = msgs(ts(lay({ grids: { a: { when: [{ if: { state: "hover" }, gap: 1 }] } } })));
    expect(m).toMatch(/structure's when holds breakpoints only/);
    expect(m).not.toMatch(/token/);
    good(lay({ stacks: { a: { when: [{ if: { at: "md" }, direction: "row" }] } } }));
  });
  it("a part beside the root part's keys names parts", () => {
    bad(theme({ components: { card: { root: { css: {} }, label: { css: {} } } } }), /label is not a key of a one-part component[\s\S]*parts: \{ root: \{…\}, label: \{…\} \}/, "shape.unknown-key");
    const ms = ts(theme({ components: { card: { color: "red" } } }));
    expect(ms.map((m) => m.problem)).toEqual(["unknown key in a component (keys: axes, nests, parts, use, css, apply, vars, sets, element, when, pseudo, instance, states, at, container)"]);
  });
});

describe("F6 use path", () => {
  it("one domain or components, mixins, then a name", () => {
    good(theme({ components: { card: { use: ["typography.mixins.control", "components.mixins.box.line"] } } }));
    bad(theme({ components: { card: { use: ["mixins.foo"] } } }), /no domain before mixins[\s\S]*typography\.mixins\.foo/);
    bad(theme({ components: { card: { use: ["a.b.c.mixins.x"] } } }), /segments before mixins[\s\S]*"a\.mixins\.x"/);
    bad(theme({ components: { card: { use: ["components.mixins"] } } }), /names no mixin/);
  });
  it("the TS type is the template literal", () => {
    expect(emitTs([RawTheme])).toContain("`${string}.mixins.${string}`");
  });
});

describe("F7 named fixes", () => {
  it("use, when, values, preset and variant slips", () => {
    bad(theme({ components: { card: { use: "x" } } }), /write use: \["x"\]/);
    bad(theme({ components: { card: { when: { if: { state: "hover" }, css: {} } } } }), /write when: \[\{ if, … \}\]/);
    bad(theme({ components: { card: { axes: { kind: { values: { a: {} } } } } } }), /values is a list[\s\S]*value map is written without values/);
    bad(theme({ presets: { radix: "@refractkit/preset-radix" } }), /import radix from "@refractkit\/preset-radix"[\s\S]*presets: \{ radix \}/);
    const v = ts(lay({ container: { base: "fluid", maxwidth: "40rem" } }));
    expect(msgs(v)).toMatch(/did you mean "maxWidth"/);
  });
});

describe("F9 breakpoints true, F10 empties", () => {
  it("breakpoints: true passes, false fails", () => {
    good(theme({ breakpoints: true }));
    bad(theme({ breakpoints: false }), /breakpoints: false/);
  });
  it("containers: {} is empty; a child's use: [] passes, a theme's fails", () => {
    bad(theme({ containers: {} }), /empty containers/, "shape.empty");
    bad(theme({ components: { card: { use: [] } } }), /empty use list/, "shape.empty");
    expect(checkShape(RawTheme.partial(), { format: 2, components: { card: { use: [] } } })).toEqual([]);
  });
});

describe("F14 element tags, ease, F12 when entry", () => {
  it("camelCase SVG tags pass", () => {
    for (const t of ["foreignObject", "clipPath", "button", "my-element"]) good(theme({ components: { card: { element: t } } }));
    bad(theme({ components: { card: { element: "Button" } } }), /not a tag name/);
  });
  // Q697 (step 110b): the container's `base` is required (A0002.13); a variant's and a child's are optional
  it("container.base is required", () => {
    good(lay({ container: { base: "fluid", maxWidth: "60rem" } }));
    bad(lay({ container: { maxWidth: "60rem" } }), /fixed.*fluid/s);
  });
  it("an entry with only if is shape.empty in every place; a child's partial and removal are fine", () => {
    const only = { if: { state: "hover" } };
    bad(theme({ components: { card: { when: [only] } } }), /condition and nothing under it/, "shape.empty");
    bad(theme({ components: { card: { pseudo: { before: { when: [only] } } } } }), /nothing under it/, "shape.empty");
    bad(theme({ colors: { mixins: { m: { css: {}, when: [only] } } } }), /nothing under it/, "shape.empty");
    bad(g({ elements: { a: { when: [only] } } }), /nothing under it/, "shape.empty");
    bad(lay({ stacks: { a: { when: [{ if: { at: "md" } }] } } }), /nothing under it/, "shape.empty");
    good(theme({ components: { card: { when: [{ ...only, when: [{ if: { state: "focus" }, css: {} }] }] } } }));
    expect(checkShape(RawTheme.partial(), { format: 2, components: { card: { when: [only, { if: { state: "focus" }, remove: true }] } } })).toEqual([]);
  });
});
