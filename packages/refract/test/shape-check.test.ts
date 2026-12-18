/* eslint-disable @typescript-eslint/no-explicit-any -- cases mutate a plain theme object by path */
import { describe, expect, it } from "vitest";
import { arr, bool, checkShape, choice, def, lit, nearest, nil, num, obj, opt, rec, req, str, unknown } from "../src/core/schema/index";
import type { AnyNode, Issue } from "../src/core/schema/index";
import { AREAS, CODES, formatMessage } from "../src/core/messages/index";
import type { Message } from "../src/core/messages/index";
import { messages } from "../src/core/index";
import { Colors, RawTheme, validTheme } from "./schema/p7-grammar";

const FN_FIX = "write a registered name with its parameters (a theme is plain data: JSON can hold it)";
const paths = (ms: Message[]) => ms.map((m) => m.path);

const faulty = () => {
  const t: any = validTheme();
  t.colours = {};
  t.colors.neutral.base = [255, 0, 0];
  const ink10 = t.colors.neutral.variants["ink-10"];
  ink10.modifiers[0].alpha = 6;
  t.colors.neutral.variants = { "ink.6": { ref: "colors.neutral.900" }, "ink-10": ink10 };
  t.components.icon.parts.slot.css["min-height"] = 0;
  delete t.format;
  return t;
};
const ORDER = ["format", "colours", "colors.neutral.base", 'colors.neutral.variants["ink.6"]', "colors.neutral.variants.ink-10.modifiers[0].alpha", "components.icon.parts.slot.css.min-height"];

describe("1. messages, order, registry", () => {
  it("six messages in document order with registered codes", () => {
    const t = faulty();
    const data = { colours: t.colours, ...t };
    const out = checkShape(RawTheme, data);
    expect(paths(out)).toEqual(ORDER);
    expect(out.map((m) => m.code)).toEqual(["shape.missing-key", "shape.unknown-key", "shape.no-branch", "shape.pattern", "shape.out-of-range", "shape.pattern"]);
    for (const m of out) expect(m.level).toBe(CODES[m.code as keyof typeof CODES].level);
  });
  it("order follows the data when keys are shuffled", () => {
    const t = faulty();
    const out = checkShape(RawTheme, { components: t.components, colors: t.colors, colours: t.colours });
    expect(paths(out)).toEqual(["format", ORDER[5], ORDER[2], ORDER[3], ORDER[4], "colours"]);
  });
  it("a nested missing key sorts after its parent, before the parent's children", () => {
    const s = obj({ a: obj({ need: str(), x: num() }), b: num() });
    expect(paths(checkShape(s, { a: { x: "no" }, b: "no" }))).toEqual(["a.need", "a.x", "b"]);
  });
  it("two missing keys in one object come in the schema's declaration order, before the children", () => {
    const s = obj({ z: str(), a: str(), kid: num() });
    expect(paths(checkShape(s, { kid: "x" }))).toEqual(["z", "a", "kid"]);
  });
  it("messages at one path are ordered by code, not by check order", () => {
    const two: AnyNode = {
      tag: "unknown",
      check(_v, p, e) {
        e.push({ path: [...p], kind: "range", problem: "r", fix: "f" }, { path: [...p], kind: "missing", problem: "m", fix: "f" });
      },
    };
    expect(checkShape(obj({ k: two }), { k: 1 }).map((m) => m.code)).toEqual(["shape.missing-key", "shape.out-of-range"]);
  });
  it("holes in a list are numbered, so [0] comes before [1]", () => {
    const bad: AnyNode = { tag: "unknown", check: (v, p, e) => void (v === 5 && e.push({ path: [...p], kind: "range", problem: "p", fix: "f" })) };
    const out = checkShape(arr(bad), [5, , 6]); // eslint-disable-line no-sparse-arrays
    expect(paths(out)).toEqual(["[0]", "[1]"]);
    expect(out.map((m) => m.code)).toEqual(["shape.out-of-range", "shape.wrong-form"]);
  });
  it("the registry is well formed and the namespace exports it", () => {
    for (const [code, info] of Object.entries(CODES)) {
      expect(AREAS).toContain(info.area);
      expect(code).toMatch(/^[a-z]+(-[a-z]+)*\.[a-z]+(-[a-z]+)*$/);
      expect(code.startsWith(`${info.area}.`)).toBe(true);
    }
    expect(messages.CODES).toBe(CODES);
  });
  it("a valid theme has no messages", () => expect(checkShape(RawTheme, validTheme())).toEqual([]));
});

describe("2. union branch", () => {
  it("names the branch the data picks", () => {
    const a = checkShape(Colors, { a: { ref: "colors.x", modifers: [] } });
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ code: "shape.unknown-key", path: "a.modifers", fix: 'did you mean "modifiers"?' });
    const b = checkShape(Colors, { a: { ref: 5 } });
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ code: "shape.wrong-form", path: "a.ref" });
    const c = checkShape(Colors, { a: true });
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ code: "shape.no-branch", path: "a" });
    expect(c[0]!.problem).toContain("a colour string, { ref } or { external }, or a token object");
  });
});

describe("3. function values and other non-JSON values", () => {
  const fn = () => 1;
  const cases: [string, AnyNode, unknown, string][] = [
    ["token value", Colors, { a: { base: fn } }, "a.base"],
    ["css value", RawTheme, { format: 2, components: { c: { parts: { p: { css: { color: fn } } } } } }, "components.c.parts.p.css.color"],
    ["list item", Colors, { a: { ref: "x", modifiers: [fn] } }, "a.modifiers[0]"],
    ["unknown()", obj({ x: unknown() }), { x: fn }, "x"],
    ["nested under unknown()", obj({ x: unknown() }), { x: { deep: [{ f: fn }] } }, "x.deep[0].f"],
    ["rec value", rec(str(), str()), { k: fn }, "k"],
    ["arr item", arr(str()), [fn], "[0]"],
    ["choice", choice([[{ type: "string" }, str()]]), fn, ""],
    ["str", obj({ x: str() }), { x: fn }, "x"],
  ];
  for (const [name, schema, data, path] of cases)
    it(`function: ${name}`, () => {
      const out = checkShape(schema, data);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ code: "shape.function-value", path, fix: FN_FIX, problem: "a function is not theme data" });
      expect(JSON.stringify(out)).not.toContain("=>");
    });

  class Foo {}
  const nonJson: [string, unknown, string][] = [
    ["NaN", NaN, "NaN is not JSON data"],
    ["Infinity", -Infinity, "-Infinity is not JSON data"],
    ["bigint", BigInt(5), "5n is not JSON data"],
    ["symbol", Symbol("s"), "Symbol(s) is not JSON data"],
    ["Date", new Date(0), "a Date is not JSON data"],
    ["class instance", new Foo(), "a Foo is not JSON data"],
    ["Map", new Map(), "a Map is not JSON data"],
  ];
  for (const [name, v, problem] of nonJson)
    it(`not-json under unknown(): ${name}`, () => {
      const out = checkShape(obj({ x: unknown() }), { x: { deep: v } });
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ code: "shape.not-json", path: "x.deep", problem });
      expect(out[0]!.fix).toMatch(/plain JSON data/);
    });
  it("not-json under unknown(): undefined inside a list (but not as an object value)", () => {
    const out = checkShape(obj({ x: unknown() }), { x: [1, undefined], y: undefined } as any);
    expect(out.map((m) => [m.code, m.path])).toEqual([["shape.not-json", "x[1]"]]);
  });
  it("a cycle under unknown() is one message and does not overflow", () => {
    const a: any = { n: 1 };
    a.self = a;
    const out = checkShape(obj({ x: unknown() }), { x: a });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ code: "shape.not-json", path: "x.self", problem: "this value contains itself" });
  });
  it("a cycle inside the schema'd part is one message and does not overflow", () => {
    const R: AnyNode = def("R", () => rec(str(), R));
    const a: any = {};
    a.k = { k2: a };
    const out = checkShape(R, a);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ code: "shape.not-json", path: "k.k2" });
  });
  it("a shared non-cyclic object referenced twice gives no message", () => {
    const shared = { n: 1 };
    expect(checkShape(obj({ a: unknown(), b: unknown() }), { a: shared, b: shared })).toEqual([]);
  });
  it("num() on NaN gives shape.not-json once", () => {
    const out = checkShape(obj({ n: num() }), { n: NaN });
    expect(out.map((m) => m.code)).toEqual(["shape.not-json"]);
  });
});

describe("4. text form and near-key", () => {
  it("formatMessage", () => {
    const m: Message = { code: "shape.pattern", level: "error", path: "components.card.parts.root.css.min-height", problem: "kebab-case property", fix: 'write "minHeight"' };
    const tail = 'components.card.parts.root.css.min-height: kebab-case property; write "minHeight"';
    const head = "error[shape.pattern] ";
    expect(formatMessage(m)).toBe(head + tail);
    expect(formatMessage({ ...m, theme: "diffract" })).toBe(head + tail.replace(": ", " in diffract: "));
    expect(formatMessage({ ...m, sources: [{ path: "a.b", theme: "t" }] })).toBe(`${head}${tail} (also: a.b in t)`);
    expect(formatMessage({ ...m, file: "x.json", line: 3, col: 5 })).toBe(`x.json:3:5: ${head}${tail}`);
    expect(formatMessage({ code: "shape.near-key", level: "note", path: "a", problem: "p" })).toBe("note[shape.near-key] a: p");
    expect(formatMessage({ ...m, path: "" })).toBe(`${head}(root): kebab-case property; write "minHeight"`);
    expect(formatMessage({ code: "shape.unknown-key", level: "error", path: "colors.neutral.variant", problem: "unknown key in a token", fix: 'did you mean "variants"?' })).toBe(
      'error[shape.unknown-key] colors.neutral.variant: unknown key in a token; did you mean "variants"?',
    );
  });
  it("near key is a warning (rest.near: true)", () => {
    const s = obj({ ladder: opt(num()) }, { rest: { key: str(), value: num(), near: true } });
    const out = checkShape(s, { ladr: 1 });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ code: "shape.near-key", level: "warning", path: "ladr", fix: 'did you mean "ladder"?' });
  });
});

describe("5. codes per message", () => {
  const node = str({
    pattern: /^[a-z]+$/,
    patternMsg: () => ({ problem: "not a name", fix: "rename", code: "name.invalid" }),
    notIn: ["px"],
  });
  it('"px" is name.reserved and "a.b" is name.invalid', () => {
    expect(checkShape(node, "px").map((m) => m.code)).toEqual(["name.reserved"]);
    expect(checkShape(node, "a.b").map((m) => m.code)).toEqual(["name.invalid"]);
  });
});

describe("6. near distance", () => {
  const keys = ["base", "at", "ladder", "modes"];
  it("matches distance 1, or 2 on keys of 6+ characters", () => {
    expect(nearest("ladr", keys)).toBe("ladder");
    expect(nearest("mode", keys)).toBe("modes");
    expect(nearest("variant", ["variants"])).toBe("variants");
  });
  it("does not match far or exact keys", () => {
    for (const k of ["blue", "sm", "node"]) expect(nearest(k, keys)).toBeUndefined();
    expect(nearest("ladder", keys)).toBeUndefined();
    const s = obj({}, { rest: { key: str(), value: num(), near: ["ladder"] } });
    expect(checkShape(s, { ladder: 1 })).toEqual([]);
  });
});

describe("7. a fix on every error and warning", () => {
  const bad: [AnyNode, unknown][] = [
    [str(), 1],
    [str({ pattern: /^a$/ }), "b"],
    [str({ notIn: ["x"] }), "x"],
    [num(), "x"],
    [num({ min: 0 }), -1],
    [num({ max: 1 }), 2],
    [num({ min: 0, max: 1 }), 2],
    [bool(), 1],
    [lit(2), 3],
    [nil(), 1],
    [arr(num()), 1],
    [arr(num()), [1, , 3]], // eslint-disable-line no-sparse-arrays
    [obj({ a: num() }), 1],
    [obj({ a: num() }), {}],
    [obj({ a: num() }), { a: 1, zz: 1 }],
    [obj({ ladder: num() }, { rest: { key: str(), value: num(), near: true } }), { ladr: 1 }],
    [choice([[{ type: "string" }, str()]], { expect: "text" }), 1],
    [obj({ x: unknown() }), { x: () => 1 }],
    [obj({ x: unknown() }), { x: NaN }],
  ];
  it("no message of level error or warning lacks a fix", () => {
    const kinds = new Set<string>();
    for (const [s, d] of bad) {
      const issues: Issue[] = [];
      s.check(d, [], issues);
      issues.forEach((i) => kinds.add(i.kind));
      const out = checkShape(s, d);
      expect(out.length).toBeGreaterThan(0);
      for (const m of out) if (m.level !== "note") expect(m.fix, `${m.code} ${m.problem}`).toBeTruthy();
    }
    for (const k of ["type", "literal", "range", "missing", "no-branch", "pattern", "reserved", "unknown-key", "near-key"]) expect(kinds.has(k), k).toBe(true);
  });
  it("defaults: wording", () => {
    expect(checkShape(lit(2), 3)[0]!.fix).toBe("write 2");
    expect(checkShape(num({ min: 0, max: 1 }), 2)[0]!.fix).toBe("use a value from 0 to 1");
    expect(checkShape(obj({ a: num() }), {})[0]!.fix).toBe('add "a"');
    expect(checkShape(str({ pattern: /^a+$/ }), "b")[0]).toMatchObject({ problem: '"b" is not in the allowed form', fix: "rename it to match the allowed form" });
    expect(checkShape(str({ notIn: ["x"] }), "x")[0]!.fix).toBe("rename it");
  });
});

describe("8. every emitted code is registered", () => {
  it("collects the codes of the suite's cases", () => {
    const emitted = new Set<string>();
    const t = faulty();
    const runs: [AnyNode, unknown][] = [
      [RawTheme, { colours: t.colours, ...t }],
      [Colors, { a: true }],
      [Colors, { a: { ref: 5, x: () => 1 } }],
      [obj({ ladder: opt(num()) }, { rest: { key: str(), value: num(), near: true } }), { ladr: 1 }],
      [obj({ x: unknown() }), { x: NaN }],
      [str({ pattern: /^a$/ }), "b"],
      [req(lit(1)).node, 2],
    ];
    for (const [s, d] of runs) for (const m of checkShape(s, d)) emitted.add(m.code);
    expect(emitted.size).toBeGreaterThanOrEqual(6);
    for (const c of emitted) expect(Object.keys(CODES)).toContain(c);
  });
});
