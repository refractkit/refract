// M1.T1.S7 (part 1): components, parts, axes, mixins (A0004.1–A0004.4).
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const comp = (c: object) => theme({ components: { card: c } });
const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const at = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.code} ${m.path}`);
const ref = (p: string) => ({ ref: p });

const JSON_GOLDENS = ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"];
const TS_GOLDENS = ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"];
const readJson = (f: string): unknown => JSON.parse(readFileSync(golden(...f.split("/")), "utf8"));

const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
/** The runtime check and Ajv over the emitted schema agree on a theme (the check is the authority for what the schema cannot say). */
const agree = (d: unknown, source: "ts" | "json" = "ts") => {
  const run = source === "ts" ? ts : json;
  const validate = source === "ts" ? validateTs : validateJson;
  expect({ d, ajv: validate(d) }).toEqual({ d, ajv: !run(d).some((m) => m.level === "error") });
};

describe("1. goldens", () => {
  it("every JSON golden passes the JSON grammar and every TS golden the TS grammar", async () => {
    for (const f of JSON_GOLDENS) expect({ f, m: json(readJson(f)) }).toEqual({ f, m: [] });
    for (const f of TS_GOLDENS) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect({ f, m: ts(mod.default) }).toEqual({ f, m: [] });
    }
  });
  it("the emitted JSON Schema accepts the goldens it should", async () => {
    for (const f of JSON_GOLDENS) expect({ f, ok: validateJson(readJson(f)) }).toEqual({ f, ok: true });
    for (const f of TS_GOLDENS) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect({ f, ok: validateTs(mod.default) }).toEqual({ f, ok: true });
    }
  });
  it("the TS grammar emits types that name the shared forms once", () => {
    const d = emitTs([RawTheme, RawTheme.partial()]);
    for (const n of ["Component", "Part", "Axis", "FoundationMixin", "ComponentMixin", "Declarations", "WhenEntryPart"]) expect(d).toMatch(new RegExp(`export type ${n} = `));
  });
});

describe("2. shapes", () => {
  it("the one-part shorthand and the full form read the same root", () => {
    const body = { css: { color: ref("colors.brand") }, when: [{ if: { axis: { kind: "solid" } }, css: { color: "red" } }] };
    expect(ts(comp({ axes: { kind: ["solid", "soft"] }, ...body }))).toEqual([]);
    expect(ts(comp({ axes: { kind: ["solid", "soft"] }, parts: { root: body } }))).toEqual([]);
    // the same root part is wrong the same way in both
    const bad = { css: { "background-color": "red" } };
    expect(at(ts(comp(bad)))).toEqual(["name.kebab-property components.card.css.background-color"]);
    expect(at(ts(comp({ parts: { root: bad } })))).toEqual(["name.kebab-property components.card.parts.root.css.background-color"]);
  });
  it("a part key beside parts is the shorthand-with-parts error", () => {
    const ms = ts(comp({ parts: { root: { css: {} } }, css: { color: "red" } }));
    expect(ms).toHaveLength(1);
    expect(ms[0]).toMatchObject({ path: "components.card.css", problem: "the one-part shorthand may not also have parts" });
    expect(ms[0]!.fix).toBe("move it under parts.root, or drop parts");
    for (const k of ["use", "when", "vars", "sets", "element", "pseudo", "states", "at", "container"]) expect(ts(comp({ parts: { root: {} }, [k]: {} })).map((m) => m.problem)).toContain("the one-part shorthand may not also have parts");
  });
  it("parts without root are valid without axes (Q450, step 75b); with an axis and no carrier they name $part", () => {
    expect(ts(comp({ parts: { label: { css: {} } } }))).toEqual([]);
    const ms = ts(comp({ parts: { label: { css: {} } }, axes: { size: ["sm", "md"] } }));
    expect(at(ms)).toEqual(["shape.wrong-form components.card.axes.size"]);
    expect(ms[0]!.fix).toContain("part:");
    expect(ts(comp({ parts: { root: {}, label: {}, "icon-end": {} } }))).toEqual([]);
    expect(at(ts(comp({ parts: { root: {}, iconEnd: {}, "icon-end": {} } })))).toEqual(["name.clash components.card.parts.icon-end"]);
  });
  it("axes: a list, [true], and the long form", () => {
    expect(
      ts(
        comp({
          axes: {
            kind: ["solid", "soft"],
            elevated: [true],
            cols: [3, 2, 1],
            size: { values: ["sm", "md"], default: "md", part: "root" },
            wide: { values: [true], part: ["header-cell", "cell"], responsive: true },
            tone: { solid: {}, soft: { css: { color: "red" } }, $default: "soft" },
          },
          nests: true,
          css: {},
        }),
      ),
    ).toEqual([]);
  });
  it("axes: reserved names, empty lists, the long form's own errors", () => {
    expect(at(ts(comp({ axes: { as: ["a"] } })))).toEqual(["name.reserved components.card.axes.as"]);
    for (const n of ["className", "style", "children", "ref", "key", "theme", "overrides", "instance", "unlayered"]) expect(at(ts(comp({ axes: { [n]: ["a"] } })))).toEqual([`name.reserved components.card.axes.${n}`]);
    expect(at(ts(comp({ axes: { kind: [] } })))).toEqual(["shape.empty components.card.axes.kind"]);
    expect(at(ts(comp({ axes: { kind: { values: [] } } })))).toEqual(["shape.empty components.card.axes.kind.values"]);
    expect(at(ts(comp({ axes: { kind: { values: ["a"], part: [] } } })))).toEqual(["shape.empty components.card.axes.kind.part"]);
    expect(at(ts(comp({ axes: { kind: { values: ["a"], defualt: "a" } } })))).toEqual(["shape.unknown-key components.card.axes.kind.defualt"]);
    expect(at(ts(comp({ axes: { kind: "solid" } })))).toEqual(["shape.no-branch components.card.axes.kind"]);
    expect(at(ts(comp({ axes: { kind: [false] } })))).toHaveLength(1);
  });
  it("a component keeps the variants retirement and the closed key set; mixins is not a component", () => {
    expect(at(ts(comp({ variants: {} })))).toEqual(["shape.old-spelling components.card.variants"]);
    expect(at(ts(comp({ parts: { root: {} }, variants: {} })))).toEqual(["shape.old-spelling components.card.variants"]);
    expect(at(ts(comp({ cass: {} })))).toEqual(["shape.unknown-key components.card.cass"]);
    expect(ts(comp({ parts: { root: { $description: "x", $extensions: { "com.x": 1 }, instance: "button", element: { import: "a", export: "B" }, pseudo: { before: { css: { content: '""' } } } } } }))).toEqual([]);
  });
});

describe("3. places", () => {
  const entry = (e: object) => ts(comp({ css: {}, when: [e] }));
  it("axis in a part's when passes, a pseudo block's when too", () => {
    expect(entry({ if: { axis: { kind: "solid" } }, css: { color: "red" } })).toEqual([]);
    expect(ts(comp({ pseudo: { before: { css: {}, when: [{ if: { axis: { kind: "solid" } }, css: { color: "red" } }] } } }))).toEqual([]);
  });
  it("axis in a foundation mixin's when is condition.place; in a component mixin's it passes", () => {
    const when = [{ if: { axis: { kind: "solid" } }, css: { color: "red" } }];
    expect(at(ts(theme({ colors: { mixins: { control: { css: {}, when } } } })))).toEqual(["condition.place colors.mixins.control.when[0].if.axis"]);
    expect(ts(theme({ components: { mixins: { box: { css: {}, when } } } }))).toEqual([]);
  });
  it("a pseudo block takes its owner's place: no axis in a foundation mixin's, axis in a component mixin's", () => {
    const pseudo = { before: { css: { content: '""' }, when: [{ if: { axis: { kind: "solid" } }, css: { color: "red" } }] } };
    expect(at(ts(theme({ colors: { mixins: { control: { pseudo } } } })))).toEqual(["condition.place colors.mixins.control.pseudo.before.when[0].if.axis"]);
    expect(ts(theme({ components: { mixins: { box: { pseudo } } } }))).toEqual([]);
  });
  it("a mixin entry's content is its owner's: no sets in a mixin entry, sets in a part's", () => {
    // a condition that reads within (never a state, Q587a) may carry a sets
    expect(ts(comp({ when: [{ if: { within: { part: "root", aria: "busy" } }, sets: { theme: "dark" } }] }))).toEqual([]);
    expect(at(ts(theme({ colors: { mixins: { m: { css: {}, when: [{ if: { within: { part: "root", aria: "busy" } }, sets: { theme: "dark" } }] } } } })))).toEqual(["shape.unknown-key colors.mixins.m.when[0].sets"]);
  });
});

describe("4. values and content", () => {
  it("an alias string is an error naming ref() in TS and a reference in JSON", () => {
    const t = comp({ css: { color: "{colors.brand}" } });
    const ms = ts(t);
    expect(at(ms)).toEqual(["ref.alias-in-ts components.card.css.color"]);
    expect(ms[0]!.fix).toBe('write ref("colors.brand")');
    expect(json(t)).toEqual([]);
    agree(t, "ts");
    agree(t, "json");
  });
  it("css keys are camelCase; local reads and joins are values, a derivation is not", () => {
    expect(at(ts(comp({ css: { "background-color": "red" } })))).toEqual(["name.kebab-property components.card.css.background-color"]);
    expect(at(ts(comp({ css: { "--gap": "1px" } })))).toEqual(["name.custom-property components.card.css.--gap"]);
    expect(ts(comp({ vars: { gap: "8px" }, css: { gap: { local: "gap" }, margin: { join: ["calc(-1 * ", ref("borders.width.thin"), ")"] }, zIndex: 1 } }))).toEqual([]);
    expect(at(ts(comp({ css: { color: { ref: "colors.a", modifiers: [{ alpha: 0.5 }] } } })))).toEqual(["value.derivation-place components.card.css.color.modifiers"]);
  });
  it("use needs the mixins segment, and says where it goes", () => {
    const ms = ts(comp({ use: ["typography.control"], css: {} }));
    expect(at(ms)).toEqual(["shape.pattern components.card.use[0]"]);
    expect(ms[0]!.fix).toBe('write "typography.mixins.control"');
    expect(ts(comp({ use: ["typography.mixins.control", "colors.mixins.control.primary", "components.mixins.box"] }))).toEqual([]);
    expect(at(ts(comp({ use: [] })))).toEqual(["shape.empty components.card.use"]);
    expect(at(ts(comp({ use: ["control"] })))).toEqual(["shape.pattern components.card.use[0]"]);
  });
  it("sets: mode → value or true; empty is shape.empty", () => {
    expect(ts(comp({ sets: { theme: "dark", dense: true } }))).toEqual([]);
    expect(at(ts(comp({ sets: {} })))).toEqual(["shape.empty components.card.sets"]);
    expect(at(ts(comp({ sets: { dense: false } })))).toHaveLength(1);
  });
  it("vars: a local name, or a used component mixin's full path", () => {
    expect(ts(comp({ vars: { gap: "1px", "components.mixins.control-box.line": ref("colors.line") }, css: {} }))).toEqual([]);
    expect(at(ts(comp({ vars: { "--gap": "1px" } })))).toEqual(["shape.pattern components.card.vars.--gap"]);
    expect(at(ts(comp({ vars: { "components.mixins.box": "1px" } })))).toEqual(["shape.pattern components.card.vars[\"components.mixins.box\"]"]);
    expect(at(ts(comp({ vars: { "a.b": "1px" } })))).toEqual(["shape.pattern components.card.vars[\"a.b\"]"]);
  });
  it("mixins: groups to any depth; a foundation mixin has no vars; a component mixin has vars", () => {
    const control = { css: { color: ref("colors.primary") }, use: ["typography.mixins.control"], when: [{ if: { state: "hover" }, css: { color: "red" } }] };
    expect(ts(theme({ colors: { mixins: { control: { primary: control, secondary: control }, flat: control } }, typography: { mixins: { control: { css: { fontWeight: 500 } } } } }))).toEqual([]);
    expect(at(ts(theme({ colors: { mixins: { m: { css: {}, vars: { a: 1 } } } } })))).toEqual(["shape.unknown-key colors.mixins.m.vars"]);
    expect(ts(theme({ components: { mixins: { "control-box": { vars: { line: ref("colors.line") }, css: { borderColor: { local: "line" } } }, group: { box: { css: {} } } }, card: { css: {} } } }))).toEqual([]);
    expect(at(ts(theme({ colors: { mixins: { m: { css: { "a-b": 1 } } } } })))).toEqual(["name.kebab-property colors.mixins.m.css.a-b"]);
    expect(at(ts(theme({ colors: { mixins: { m: { css: {}, sets: { a: "b" } } } } })))).toEqual(["shape.unknown-key colors.mixins.m.sets"]);
    expect(at(ts(theme({ components: { mixins: { m: { css: {}, element: "div" } } } })))).toEqual(["shape.unknown-key components.mixins.m.element"]);
  });
  it("Ajv over the emitted schema agrees with the check on every case", () => {
    const inputs: unknown[] = [
      comp({ css: { color: "{colors.brand}" } }),
      comp({ css: { "background-color": "red" } }),
      comp({ use: ["typography.control"] }),
      comp({ use: ["typography.mixins.control"] }),
      comp({ sets: { theme: "dark" } }),
      comp({ sets: {} }),
      comp({ vars: { "components.mixins.control-box.line": ref("colors.line") } }),
      comp({ parts: { root: { css: {} } }, css: {} }),
      comp({ parts: { label: {} } }),
      comp({ axes: { as: ["a"] } }),
      comp({ axes: { kind: [] } }),
      comp({ axes: { kind: ["a"], elevated: [true], size: { values: ["a"], default: "a", part: ["x"] }, v: { a: {}, $default: "a" } } }),
      comp({ axes: { kind: { values: [] } } }),
      comp({ nests: true, axes: {}, css: {} }),
      comp({ variants: {} }),
      comp({ element: "Button" }),
      comp({ element: { import: "a", export: "b" } }),
      comp({ pseudo: { before: { css: { content: '""' }, when: [{ if: { axis: { a: "b" } }, css: {} }] } } }),
      theme({ components: { mixins: { m: { vars: { a: 1 }, css: {}, when: [{ if: { axis: { k: "v" } }, css: {} }] } } } }),
      theme({ colors: { mixins: { m: { vars: { a: 1 } } } } }),
      theme({ colors: { mixins: { m: { css: {}, when: [{ if: { axis: { k: "v" } } }] } } } }),
      theme({ colors: { mixins: { g: { m: { css: {} } } } } }),
    ];
    for (const d of inputs) {
      agree(d, "ts");
      agree(d, "json");
    }
  });
});
