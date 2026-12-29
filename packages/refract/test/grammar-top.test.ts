import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { CODES } from "../src/core/messages/index";
import { cssProperty, RESERVED } from "../src/core/grammar/index";
import { RawTheme } from "../src/subsystems/index";
import { checkShape, emitJsonSchema, emitTs, num, oneOf, obj, opt, rec, unknown } from "../src/core/schema/index";
import { kebab } from "../src/core/names/index";

const check = (d: unknown) => checkShape(RawTheme, d);
const codes = (d: unknown) => check(d).map((m) => `${m.code} ${m.path}`);

const full = () => ({
  $schema: "https://example.com/schema.json",
  format: 2,
  extends: "@diffract/theme/raw",
  external: { prefix: "dt" },
  brands: { blue: { colors: { brand: "#2563eb" } } },
  modes: { tone: ["a", "b"] },
  states: { busy: [{ aria: "busy" }] },
  presets: { radix: { name: "radix", version: "1.0.0", library: { "@radix-ui/react-dialog": "^1.1.0" }, states: { open: [{ data: { state: "open" } }] } } },
  breakpoints: { md: 768 },
  containers: { card: {} },
  rootSize: 16,
  queryUnit: "rem",
  colors: {},
  typography: {},
  layout: {},
  borders: {},
  effects: {},
  animation: {},
  components: {},
  globals: {},
  utilities: { spacing: true },
  $description: "A theme",
  $extensions: { "com.example": {} },
});

describe("1. top level", () => {
  it("valid themes give nothing", () => {
    expect(check({ format: 2 })).toEqual([]);
    expect(check(full())).toEqual([]);
    expect(check({ format: 2, extends: { format: 2, colors: {} } })).toEqual([]);
  });
  it("format is required and exact", () => {
    const m = check({});
    expect(m.map((x) => [x.code, x.path])).toEqual([["shape.missing-key", "format"]]);
    expect(m[0]!.fix).toContain("refract check --fix");
    expect(m[0]!.fix).toContain("refract migrate");
    const one = check({ format: 1 });
    expect(one.map((x) => [x.code, x.path])).toEqual([["shape.wrong-form", "format"]]);
    expect(one[0]!.problem).toBe("format 1 is not this grammar");
    expect(one[0]!.fix).toContain("migrate");
    expect(codes({ format: "2" })).toEqual(["shape.wrong-form format"]);
  });
  it("closed top level", () => {
    const a = check({ format: 2, colours: {} });
    expect(a.map((x) => [x.code, x.path, x.fix])).toEqual([["shape.unknown-key", "colours", 'did you mean "colors"?']]);
    const b = check({ format: 2, tokens: {} });
    expect(b[0]!.code).toBe("shape.unknown-key");
    expect(b[0]!.fix).toMatch(/^allowed: .*format.*extends.*colors/);
    expect(check({ format: 2, extnds: "x" })[0]!.fix).toBe('did you mean "extends"?');
  });
  it("0.1's extends prefix is retired", () => {
    const m = check({ format: 2, extends: { prefix: "dt" } });
    expect(m).toHaveLength(1);
    expect(m[0]!.code).toBe("shape.old-spelling");
    expect(m[0]!.path).toBe("extends.prefix");
    expect(m[0]!.fix).toContain('external: { prefix: "dt" }');
    expect(check({ prefix: "dt" }).map((x) => x.code)).toEqual(["shape.missing-key", "shape.unknown-key"]);
  });
  it("6. the retired fix text: a non-string drops the example, $& is literal", () => {
    const five = check({ format: 2, extends: { prefix: 5 } });
    expect(five.map((x) => x.code)).toEqual(["shape.old-spelling"]);
    expect(five[0]!.fix).toContain("write external: { prefix }; extends names a parent theme");
    expect(five[0]!.fix).not.toContain("<v>");
    const amp = check({ format: 2, extends: { prefix: "$&x" } });
    expect(amp[0]!.fix).toContain('external: { prefix: "$&x" }');
  });
  it("7. extends: empty string, and an object that is not a raw theme", () => {
    const e = check({ format: 2, extends: "" });
    expect(e.map((x) => [x.code, x.path, x.problem])).toEqual([["shape.pattern", "extends", "extends is empty"]]);
    expect(e[0]!.fix).toContain("@scope/theme/raw");
    for (const x of [{}, { colors: {} }]) {
      const m = check({ format: 2, extends: x });
      expect(m.map((y) => [y.path, y.problem])).toEqual([["extends", "not a raw theme"]]);
      expect(m[0]!.fix).toContain("in TS import the parent theme");
    }
  });
  it("8. format above 2 says upgrade; other values keep the migrate fix", () => {
    expect(check({ format: 3 })[0]!.fix).toBe("this Refract reads format 2: upgrade Refract");
    expect(check({ format: 1 })[0]!.fix).toContain("migrate");
    expect(check({ format: "3" })[0]!.fix).toContain("migrate");
  });
  it("queryUnit and rootSize", () => {
    const q = check({ format: 2, queryUnit: "vw" });
    expect(q).toHaveLength(1);
    expect(q[0]!.path).toBe("queryUnit");
    for (const u of ["px", "em", "rem"]) expect(q[0]!.fix).toContain(u);
    for (const u of ["px", "em", "rem"]) expect(check({ format: 2, queryUnit: u })).toEqual([]);
    expect(codes({ format: 2, rootSize: 0 })).toEqual(["shape.out-of-range rootSize"]);
    expect(codes({ format: 2, rootSize: -4 })).toEqual(["shape.out-of-range rootSize"]);
    expect(check({ format: 2, rootSize: 10 })).toEqual([]);
  });
  it("emitters run; JSON Schema compiles strict and agrees with checkShape", () => {
    expect(() => emitTs([RawTheme])).not.toThrow();
    const schema = emitJsonSchema(RawTheme);
    const validate = new Ajv2020({ strict: true, allErrors: true }).compile(schema);
    const inputs: unknown[] = [
      { format: 2 },
      full(),
      {},
      { format: 1 },
      { format: "2" },
      { format: 2, colours: {} },
      { format: 2, tokens: {} },
      { format: 2, extends: { prefix: "dt" } },
      { format: 2, extends: { format: 2, colors: {} } },
      { format: 2, extends: { colors: {} } },
      { format: 2, queryUnit: "vw" },
      { format: 2, rootSize: 0 },
      { format: 2, colors: { "ink.6": 1 } },
      { format: 2, colors: { base: 1 } },
      { format: 2, colors: { $description: "x" } },
      { format: 2, layout: { palette: 1 } },
      { format: 2, components: { default: {} } },
      { format: 2, external: { prefix: "a.b" } },
      { format: 2, extends: "" },
      { format: 2, extends: {} },
      { format: 3 },
      { format: 2, rootSize: -1 },
      { format: 2, colors: { $description: "d", $extensions: { a: 1 } } },
    ];
    // The check is the authority (Q525): the schema cannot express a same-kebab clash, a reserved name or the retired-key rule.
    const clash = { format: 2, colors: { iconButton: "#111", "icon-button": "#222" } };
    expect(check(clash).map((m) => m.code)).toEqual(["name.clash"]);
    expect(validate(clash)).toBe(true);
    for (const d of inputs) expect({ d, ajv: validate(d) }).toEqual({ d, ajv: !check(d).some((m) => m.level === "error") });
  });
});

describe("2. names", () => {
  // `domain` may name a slot ("typography.fontSize"): a non-colour domain is closed to its slots (step 73a), so a name is tried under one.
  const under = (domain: string, key: string) => {
    const [d, slot] = domain.split(".") as [string, string?];
    return check({ format: 2, [d]: slot ? { [slot]: { [key]: 1 } } : { [key]: domain === "colors" ? "#111" : 1 } });
  };
  it("invalid names", () => {
    const dot = under("colors", "ink.6");
    expect(dot.map((m) => [m.code, m.path, m.fix])).toEqual([["name.invalid", 'colors["ink.6"]', 'write "ink-6"']]);
    for (const k of ["", "brand!", "$foo"]) {
      const m = under("colors", k);
      expect(m).toHaveLength(1);
      expect(m[0]!.code).toBe("name.invalid");
    }
    expect(under("colors", "$foo")[0]!.problem).toBe('"$foo" is not a metadata key');
    expect(under("colors", "$foo")[0]!.fix).toBe("metadata keys are $description and $extensions");
    expect(under("colors", "")[0]!.problem).toBe("a name is not empty");
    expect(check({ format: 2, colors: { $description: "d" } })).toEqual([]);
    expect(check({ format: 2, colors: { $description: "d", $extensions: { "com.x": {} } } })).toEqual([]);
    expect(check({ format: 2, colors: { $description: 5 } }).map((m) => m.path)).toEqual(['colors["$description"]']);
    for (const k of ["$type", "$value"]) {
      const m = under("colors", k);
      expect([m[0]!.code, m[0]!.problem]).toEqual(["name.invalid", `"${k}" is a DTCG key, not raw-theme grammar`]);
      expect(m[0]!.fix).toContain("refract import");
    }
    expect(check({ format: 2, components: { $x: 1 } })[0]!.problem).toBe('"$x" is not a metadata key');
    for (const k of ["-", "--", "_x", "-x"]) {
      const m = under("colors", k);
      expect([m[0]!.code, m[0]!.fix]).toEqual(["name.invalid", "a name starts with a letter or digit"]);
    }
    for (const k of ["a-", "a_", "1x", "icon-Button"]) expect(under("colors", k)).toEqual([]);
  });
  it("reserved names", () => {
    for (const k of ["base", "modes", "ref", "palette", "default", "when", "var", "local"]) {
      const m = under("colors", k);
      expect(m).toHaveLength(1);
      expect(m[0]!.code).toBe("name.reserved");
      expect(m[0]!.problem).toMatch(/^"[a-z]+"/);
      expect(m[0]!.fix).toMatch(/name the token|pick a name|rename/);
    }
    const base = under("colors", "base")[0]!;
    expect([base.problem, base.fix]).toEqual(["\"base\" is a token's value key", 'name the token and put base inside it (colors.brand: { base: "#0a5" })']);
    // a key the slot doesn't take names the slot and those that do (the composed slices say which)
    expect(under("typography.fontWeight", "scale")[0]).toMatchObject({ code: "name.reserved", problem: "fontWeight takes no scale" });
    expect(under("typography.fontWeight", "scale")[0]!.fix).toContain("fontSize, spacing");
    expect(under("borders.style", "unit")[0]).toMatchObject({ problem: "style takes no unit" });
    expect(under("borders.style", "unit")[0]!.fix).toContain("spacing");
    expect(under("colors", "ladder")[0]!.fix).toContain('colors.brand: { ladder: "#0a5" }');
    expect(under("colors", "modes")[0]!.fix).toContain('colors.surface: { modes: { theme: { dark: "#111" } } }');
    expect(under("colors", "at")[0]!.fix).toContain("layout.gutters: { at: { md: 24 } }");
    expect(under("colors", "when")[0]!.fix).toContain("layout.gutters: { at: { md: 24 } }");
    expect(under("colors", "live")[0]!.fix).toContain("live: true");
    expect(under("colors", "default")[0]!.problem).toBe('"default" is reserved inside a domain');
    expect(under("colors", "palette")[0]!.fix).toContain('colors.accent: { palette: "violet", base: 400 }');
    expect(under("colors", "ref")[0]!.problem).toBe('"ref" makes its parent a value');
    expect(under("colors", "ref")[0]!.fix).toContain("is a token named accent");
    // kebab forms compare; the message names the written key
    for (const k of ["Base", "Modes"]) {
      const m = under("colors", k);
      expect(m.map((x) => x.code)).toEqual(["name.reserved"]);
      expect(m[0]!.problem).toContain(`"${k}"`);
    }
    for (const dom of ["colors", "components"]) for (const k of ["constructor", "prototype", "__proto__"]) expect(under(dom, k).map((m) => m.code)).toEqual(["name.reserved"]);
    expect(under("layout.spacing", "palette")).toEqual([]);
    expect(under("layout.spacing", "default")[0]!.code).toBe("name.reserved");
    expect(under("colors", "on")).toEqual([]);
    expect(check({ format: 2, components: { default: {} } })).toEqual([]);
  });
  it("same-kebab clash", () => {
    const at = (d: unknown) => check({ format: 2, ...(d as object) }).map((m) => [m.code, m.path]);
    expect(at({ colors: { iconButton: "#111", "icon-button": "#222" } })).toEqual([["name.clash", "colors.icon-button"]]);
    expect(at({ colors: { Brand: "#111", brand: "#222" } })).toEqual([["name.clash", "colors.brand"]]);
    expect(at({ colors: { a_b: "#111", "a-b": "#222" } })).toEqual([]);
    expect(at({ components: { iconButton: {}, "icon-button": {} } })).toEqual([["name.clash", "components.icon-button"]]);
    expect(at({ components: { Brand: {}, brand: {} } })).toEqual([["name.clash", "components.brand"]]);
    expect(at({ components: { a_b: {}, "a-b": {} } })).toEqual([]);
    // a rest key whose kebab equals a prop key's clashes with that prop (mixins), written or not
    expect(at({ colors: { Mixins: "#111" } })).toEqual([["name.clash", "colors.Mixins"]]);
    expect(at({ colors: { mixins: { x: { css: {} } }, Mixins: "#111" } })).toEqual([["name.clash", "colors.Mixins"]]);
  });
  it("kebab()", () => {
    expect(kebab("iconButton")).toBe("icon-button");
    expect(kebab("Brand")).toBe("brand");
    expect(kebab("WebkitFontSmoothing")).toBe("webkit-font-smoothing");
    expect(kebab("a_b")).toBe("a_b");
    expect(kebab("h1")).toBe("h1");
  });
  it("RESERVED holds every row of the table, row by row", () => {
    const rows = (k: keyof typeof RESERVED) => [...RESERVED[k].names];
    expect(rows("domainToken")).toEqual(["base", "default", "modes", "when", "at", "ladder", "scale", "live", "unit"]);
    expect(rows("colorToken")).toEqual(["palette", "step", "harmony"]);
    expect(rows("valueForm")).toEqual(["ref", "modifiers", "join", "external", "var", "local", "literal"]);
    expect(rows("everyName")).toEqual(["__proto__", "constructor", "prototype"]);
    expect(rows("colorChild")).toEqual(["on"]);
    expect(rows("mixins")).toEqual(["mixins"]);
    expect(rows("scaleSeedChild")).toEqual(["ratio", "px"]);
    expect(rows("axis")).toEqual(["theme", "as", "className", "style", "children", "ref", "key", "overrides", "instance"]);
    expect(rows("axisOutput")).toEqual(["unlayered"]);
    expect(rows("breakpoint")).toEqual(["up", "down", "between", "only", "widths"]);
    expect(rows("mode")).toEqual(["brand", "theme"]);
    expect((RESERVED.mode as { conditional?: string }).conditional).toMatch(/theme/);
    expect(rows("axisValueKey")).toEqual(["$default", "$part", "$responsive"]);
    expect(rows("step")).toEqual(["curve", "ratio", "factors", "steps", "anchor", "precision"]);
    for (const r of Object.values(RESERVED)) expect(r.why).not.toBe("");
  });
  it("breakpoints named like a media helper of the SCSS or styled-components outputs are name.reserved, with the why (also in another case)", () => {
    for (const n of ["up", "down", "between", "only", "widths", "Up", "Widths"]) {
      const ms = check({ format: 2, breakpoints: { [n]: 600 } });
      expect(ms.map((m) => `${m.code} ${m.path}`)).toEqual([`name.reserved breakpoints.${n}`]);
      expect(ms[0]!.problem).toContain("the styled-components output writes each breakpoint as media.<name>");
      expect(ms[0]!.problem).not.toContain("SCSS");
      expect(ms[0]!.fix).toContain("this holds in every build");
    }
    expect(codes({ format: 2, breakpoints: { tablet: 600, upper: 900 } })).toEqual([]);
  });
  it("codes are registered", () => {
    for (const c of ["name.clash", "name.kebab-property", "name.css-case", "name.custom-property", "shape.old-spelling"]) expect(CODES).toHaveProperty(c);
  });
});

describe("3. css property keys", () => {
  const s = rec(cssProperty(), unknown());
  const at = (k: string) => checkShape(s, { [k]: 1 });
  it("camelCase passes", () => {
    for (const k of ["minHeight", "WebkitFontSmoothing", "msFlex", "color"]) expect(at(k)).toEqual([]);
  });
  it("kebab-case is an error with its camelCase fix", () => {
    const cases: [string, string][] = [["min-height", "minHeight"], ["-webkit-font-smoothing", "WebkitFontSmoothing"], ["-ms-flex", "msFlex"], ["-moz-appearance", "MozAppearance"]];
    for (const [k, fix] of cases) {
      const m = at(k);
      expect(m.map((x) => x.code)).toEqual(["name.kebab-property"]);
      expect(m[0]!.problem).toBe("CSS properties are camelCase");
      expect(m[0]!.fix).toBe(`write "${fix}"`);
    }
  });
  it("a custom property is not a css key", () => {
    const m = at("--gap");
    expect(m.map((x) => x.code)).toEqual(["name.custom-property"]);
    expect(m[0]!.problem).toBe("a custom property is not a css key");
    expect(m[0]!.fix).toBe('declare it under the part\'s vars (vars: { gap: "8px" }) and read it with local("gap")');
  });
  it("a leading capital only for Webkit, Moz, O", () => {
    for (const k of ["WebkitX", "MozX", "OTransition", "msFlex"]) expect(at(k)).toEqual([]);
    for (const [k, fix] of [["MinHeight", "minHeight"], ["Color", "color"], ["Order", "order"]] as const) {
      const m = at(k);
      expect([m[0]!.code, m[0]!.fix]).toEqual(["name.css-case", `write "${fix}"`]);
      expect(m[0]!.problem).toBe("CSS properties start lower-case (vendor prefixes Webkit, Moz, O, ms excepted)");
    }
  });
  it("an unknown vendor prefix", () => {
    const m = at("-khtml-foo");
    expect([m[0]!.code, m[0]!.fix]).toEqual(["name.kebab-property", "remove the vendor prefix or use a known one (Webkit, Moz, O, ms)"]);
  });
});

describe("9. oneOf and gt", () => {
  const S = obj({ u: opt(oneOf(["px", "em"])), n: opt(oneOf([1, 2])), g: opt(num({ gt: 0 })) });
  it("check, TS and JSON Schema", () => {
    expect(checkShape(S, { u: "px", n: 2, g: 0.1 })).toEqual([]);
    const u = checkShape(S, { u: "vw" });
    expect([u[0]!.code, u[0]!.fix]).toEqual(["shape.wrong-form", 'write "px" or "em"']);
    expect(checkShape(S, { u: 5 }).map((m) => m.code)).toEqual(["shape.wrong-form"]);
    expect(checkShape(S, { n: 3 })).toHaveLength(1);
    expect(checkShape(S, { g: 0 }).map((m) => m.code)).toEqual(["shape.out-of-range"]);
    expect(checkShape(S, { g: -1 })[0]!.fix).toBe("use a value above 0");
    const d = { tag: "def", name: "S", get: () => S, check: S.check } as never;
    expect(emitTs([d])).toContain('u?: "px" | "em"');
    expect(emitTs([d])).toContain("n?: 1 | 2");
    const schema = emitJsonSchema(d) as { $defs: { S: { properties: Record<string, unknown> } } };
    expect(schema.$defs.S.properties.u).toEqual({ enum: ["px", "em"] });
    expect(schema.$defs.S.properties.g).toEqual({ type: "number", exclusiveMinimum: 0 });
    const validate = new Ajv2020({ strict: true, allErrors: true }).compile(schema);
    for (const x of [{ u: "px" }, { u: "vw" }, { n: 1 }, { n: 3 }, { g: 0 }, { g: 1 }, { g: -2 }, {}]) expect(validate(x)).toBe(!checkShape(S, x).some((m) => m.level === "error"));
  });
});
