import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { arr, checkShape, choice, def, emitJsonSchema, lit, num, obj, opt, SchemaEmitError, str } from "../src/core/schema/index";
import type { DefNode } from "../src/core/schema/index";
import { baseTheme, keyLeaves, leaves, positions, setAt } from "./schema/agreement";
import { RawTheme, RawThemePartial, validTheme } from "./schema/p7-grammar";

// strict on Ajv's defaults otherwise (no union `type` arrays in the emitted schema)
const ajv = () => new Ajv2020({ strict: true, allErrors: true });
const defs = (s: ReturnType<typeof emitJsonSchema>) => s["$defs"] as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const hasKey = (o: unknown, k: string): boolean => JSON.stringify(o).includes(`"${k}"`);

describe("1. shape of the document", () => {
  const full = emitJsonSchema(RawTheme);
  const part = emitJsonSchema(RawThemePartial);
  it("has the named definitions once", () => {
    expect(Object.keys(defs(full))).toEqual(expect.arrayContaining(["TokenColour", "Colour", "RawTheme"]));
    expect(Object.keys(defs(part))).toEqual(expect.arrayContaining(["TokenColourPartial", "Colour", "RawThemePartial"]));
    expect(full["$ref"]).toBe("#/$defs/RawTheme");
    expect(full["$schema"]).toBe("https://json-schema.org/draft/2020-12/schema");
  });
  it("a union is an if/then/else chain", () => {
    const t = defs(full)["TokenColour"];
    expect(t.if).toBeDefined();
    expect(t.then).toBeDefined();
    expect(t.else).toBeDefined();
    expect(JSON.stringify(t)).not.toMatch(/"oneOf"/);
  });
  it("required: format", () => {
    expect(defs(full)["RawTheme"].required).toContain("format");
    expect(defs(part)["RawThemePartial"].required).toEqual(["format"]);
  });
  it("atomic defs have no partial", () => {
    const keys = Object.keys(defs(part));
    expect(keys).not.toContain("RefPartial");
    expect(keys).not.toContain("ColourPartial");
  });
  it("partialProps and near show", () => {
    const G = def("G", () => obj({ ladder: opt(str()) }, { partialProps: { $replace: opt(lit(true)) }, rest: { key: str(), value: str(), near: ["ladder"] } }));
    const a = emitJsonSchema(G);
    const b = emitJsonSchema(G.partial());
    expect(hasKey(defs(a)["G"], "$replace")).toBe(false);
    expect(hasKey(defs(b)["GPartial"], "$replace")).toBe(true);
    expect(defs(a)["G"].description).toBe("A child named one or two edits from a grammar key warns: ladder.");
    expect(defs(b)["GPartial"].description).toBe(defs(a)["G"].description);
  });
  it("is deterministic; clashes and flags throw", () => {
    expect(JSON.stringify(emitJsonSchema(RawTheme))).toBe(JSON.stringify(full));
    const R = def("R", () => obj({ p: def("Y", () => str()), q: def("Y", () => num()) }));
    expect(() => emitJsonSchema(R)).toThrow('"Y"');
    const inner = def("W", () => obj({ a: num() }));
    const W = def("W", () => obj({ w: opt(str()), x: opt(inner) }));
    expect(() => emitJsonSchema(W)).toThrow(SchemaEmitError);
    const Z = def("Z", () => arr(str({ pattern: /a/i })));
    expect(() => emitJsonSchema(Z)).toThrow(SchemaEmitError);
  });
});

describe("2. Ajv compiles and agrees on the samples", () => {
  const full = ajv().compile(emitJsonSchema(RawTheme));
  const part = ajv().compile(emitJsonSchema(RawThemePartial));
  it("samples", () => {
    expect(full(validTheme())).toBe(true);
    expect(part(validTheme())).toBe(true);
    const t = { format: 2, colors: { red: null } };
    expect(part(t)).toBe(true);
    expect(full(t)).toBe(false);
    const { format: _f, ...noFormat } = validTheme();
    expect(full(noFormat)).toBe(false);
    expect(part(noFormat)).toBe(false);
  });
});

const strip = (v: unknown, kw: string): unknown =>
  Array.isArray(v) ? v.map((x) => strip(x, kw)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== kw).map(([k, x]) => [k, strip(x, kw)])) : v;

const ok = (root: DefNode, data: unknown) => checkShape(root, data).every((m) => m.level !== "error");
type Input = { where: string; leaf: string; data: Record<string, unknown> };
/** Run inputs through checkShape and a compiled schema; the disagreements as text. */
const disagreements = (root: DefNode, schema: object, inputs: Input[]): string[] => {
  const validate = ajv().compile(schema);
  const bad: string[] = [];
  for (const i of inputs) {
    const msgs = checkShape(root, i.data);
    if (validate(i.data) !== msgs.every((m) => m.level !== "error"))
      bad.push(`${i.where} <- ${i.leaf}: ajv ${JSON.stringify(validate.errors?.slice(0, 3))} vs ${JSON.stringify(msgs.map((m) => `${m.level} ${m.path}: ${m.problem}`))}`);
  }
  return bad;
};

describe("3. agreement matrix", () => {
  const { values, objects } = positions(baseTheme());
  const inputs: Input[] = [];
  for (const p of values) for (const [name, leaf] of leaves) inputs.push({ where: p.join("."), leaf: name, data: setAt(baseTheme(), p, leaf) });
  for (const p of objects) for (const k of keyLeaves) inputs.push({ where: [...p, k].join("."), leaf: `key ${k}`, data: setAt(baseTheme(), [...p, k], "x") });
  const SIZE = 60 * 21 + 31 * 12;

  it("matrix size", () => {
    expect(values.length).toBe(60);
    expect(objects.length).toBe(31);
    expect(inputs.length).toBe(SIZE);
    console.log(`matrix: ${values.length} positions x ${leaves.length} leaves + ${objects.length} objects x ${keyLeaves.length} keys = ${inputs.length} per P7 schema`);
  });
  it("full: Ajv and checkShape agree", () => expect(disagreements(RawTheme, emitJsonSchema(RawTheme), inputs)).toEqual([]));
  it("partial: Ajv and checkShape agree", () => expect(disagreements(RawThemePartial, emitJsonSchema(RawThemePartial), inputs)).toEqual([]));

  it("the matrix bites: stripping pattern, minimum or propertyNames gives a disagreement", () => {
    for (const kw of ["pattern", "minimum", "propertyNames"]) {
      const bad = disagreements(RawTheme, strip(emitJsonSchema(RawTheme), kw) as object, inputs);
      expect(bad.length, kw).toBeGreaterThan(0);
    }
  });
});

// A grammar with props + rest + near, and a pattern on the rest key: the propertyNames anyOf branch and a warning.
const G = def("G", () =>
  obj(
    { ladder: opt(str()), $meta: opt(str()), n: opt(num({ min: 0, max: 10 })) },
    { partialProps: { $replace: opt(lit(true)) }, rest: { key: str({ pattern: /^[a-z]+$/ }), value: str(), near: true } },
  ),
);

describe("3b. a grammar with props, rest and near", () => {
  const base = { ladder: "x", $meta: "m", child: "y" };
  const inputs: Input[] = [
    ...["ladr", "ladders", "Child", "a.b", "min-height", "$meta", "$replace", "n", "ladder", "zz"].flatMap((k) => [
      { where: k, leaf: "string", data: { ...base, [k]: "x" } },
      { where: k, leaf: "number", data: { ...base, [k]: 5 } },
      { where: k, leaf: "true", data: { ...base, [k]: true } },
    ]),
    { where: "n", leaf: "-1", data: { ...base, n: -1 } },
    { where: "n", leaf: "11", data: { ...base, n: 11 } },
    { where: "root", leaf: "valid", data: base },
  ];
  it("agrees for the full form and the partial form", () => {
    expect(disagreements(G, emitJsonSchema(G), inputs)).toEqual([]);
    const P = G.partial();
    expect(disagreements(P, emitJsonSchema(P), inputs)).toEqual([]);
  });
  it("a near-key child is a warning: checkShape has one and Ajv accepts", () => {
    const data = { ...base, ladr: "x" };
    const msgs = checkShape(G, data);
    expect(msgs.some((m) => m.level === "warning")).toBe(true);
    expect(ok(G, data)).toBe(true);
    expect(ajv().compile(emitJsonSchema(G))(data)).toBe(true);
  });
  it("without propertyNames the bad keys pass (the branch is compiled and bites)", () => {
    expect(disagreements(G, strip(emitJsonSchema(G), "propertyNames") as object, inputs).length).toBeGreaterThan(0);
  });
});

describe("3c. one regex dialect", () => {
  it("/^.$/ accepts one emoji in the check and in Ajv", () => {
    const S = def("S", () => str({ pattern: /^.$/ }));
    expect(ok(S, "😀")).toBe(true);
    expect(ajv().compile(emitJsonSchema(S))("😀")).toBe(true);
  });
  it("a source invalid under u throws at str()", () => {
    // eslint-disable-next-line no-useless-escape -- the escape is the point: valid without "u", invalid with it
    expect(() => str({ pattern: /^\d+\%$/ })).toThrow();
  });
  it("the emitter refuses flags", () => {
    expect(() => emitJsonSchema(def("Z", () => str({ pattern: /a/i })))).toThrow(SchemaEmitError);
  });
});

describe("3d. prose, names, no-branch", () => {
  const full = emitJsonSchema(RawTheme);
  it("the token chain and the format key carry the builder's prose", () => {
    expect(defs(full)["TokenColour"].description).toContain("a token object");
    expect(defs(full)["Colour"].description).toBe("a colour string, { ref } or { external }");
    expect(defs(full)["RawTheme"].properties.format.description).toContain("add format: 2");
    expect(defs(full)["Ref"].description).toBe("a reference");
  });
  it("a def name that is not a type name throws", () => {
    for (const n of ["A/B", "string", "Bad-Name"]) expect(() => emitJsonSchema(def(n, () => str()))).toThrow(SchemaEmitError);
  });
  it("the chain's end names the expected types", () => {
    expect(JSON.stringify(defs(full)["Colour"])).toContain('"anyOf":[{"type":"string"},{"type":"object"}],"not":{}');
    const v = ajv().compile(full);
    expect(v({ format: 2, colors: { red: { base: 5 } } })).toBe(false);
    console.log(`Ajv errors for base: 5: ${v.errors!.length}`, v.errors!.map((e) => `${e.instancePath} ${e.keyword}`));
    expect(v.errors!.some((e) => e.keyword === "type" && e.instancePath === "/colors/red/base")).toBe(true);
  });
  it("a chain of type tests only ends with the union of its types", () => {
    const U = def("U", () => choice([[{ type: "string" }, str()], [{ type: "number" }, num()]]));
    expect(defs(emitJsonSchema(U))["U"].else.else).toEqual({ anyOf: [{ type: "string" }, { type: "number" }] });
    const v = ajv().compile(emitJsonSchema(U));
    expect(v(true)).toBe(false);
    console.log(`Ajv errors for true on string|number: ${v.errors!.length}`);
    expect(v.errors!.length).toBeLessThanOrEqual(5);
    expect(v.errors!.filter((e) => e.keyword === "type").map((e) => e.params["type"])).toEqual(["string", "number"]);
  });
});

describe("4. the branch the data names", () => {
  it("{ ref: 5 } at a token position", () => {
    const validate = ajv().compile(emitJsonSchema(RawTheme));
    expect(validate({ format: 2, colors: { red: { ref: 5 } } })).toBe(false);
    const errs = validate.errors ?? [];
    console.log(`Ajv errors for { ref: 5 }: ${errs.length}`, errs.map((e) => `${e.instancePath} ${e.keyword}`));
    for (const e of errs) {
      expect(e.instancePath === "/colors/red/ref" || e.instancePath.startsWith("/colors/red/ref/") || e.keyword === "if").toBe(true);
      expect(e.params).not.toHaveProperty("missingProperty", "base");
    }
  });
});
