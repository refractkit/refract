/* eslint-disable @typescript-eslint/no-explicit-any -- cases mutate a plain theme object by path */
import { describe, expect, expectTypeOf, it } from "vitest";
import { emitJsonSchema, emitTs, INTERNAL_FIX } from "../src/core/schema/index";
import { checkSink } from "../src/core/schema/builder";
import { arr, atomic, bool, choice, def, formatPath, keysAt, lit, nearest, nil, num, obj, opt, rec, req, str, unknown } from "../src/core/schema/index";
import type { Infer, Issue, PathSegment, SchemaNode } from "../src/core/schema/index";
import { schema as coreSchema } from "../src/core/index";
import { Colors, RawTheme, RawThemePartial, validTheme } from "./schema/p7-grammar";

const run = (n: SchemaNode, v: unknown): Issue[] => {
  const issues: Issue[] = [];
  n.check(v, [], issues);
  return issues;
};
const text = (i: Issue) => (i.fix ? `${i.problem}; ${i.fix}` : i.problem);

describe("1. nodes (P7 behaviour)", () => {
  it("str", () => {
    expect(run(str(), "a")).toEqual([]);
    expect(run(str(), 3)).toEqual([{ path: [], kind: "type", problem: "expected a string, got 3", fix: "write a string" }]);
    expect(run(str({ notIn: ["x"] }), "x")).toEqual([{ path: [], kind: "reserved", problem: `"x" is reserved`, fix: "rename it" }]);
    const bad = run(str({ pattern: /^[a-z]+$/, patternMsg: (v) => ({ problem: `bad ${v}`, fix: "write fixed" }) }), "A");
    expect(bad).toEqual([{ path: [], kind: "pattern", problem: "bad A", fix: "write fixed" }]);
  });
  it("str: a value containing '; ' stays whole in problem (structured messages)", () => {
    const issues = run(str({ pattern: /^a$/ }), "x; y");
    expect(issues).toHaveLength(1);
    expect(issues[0]!.problem).toContain(`"x; y"`);
    expect(issues[0]!.kind).toBe("pattern");
  });
  it("num", () => {
    expect(run(num({ min: 0, max: 1 }), 0.5)).toEqual([]);
    expect(run(num({ min: 0, max: 1 }), 6)).toEqual([{ path: [], kind: "range", problem: "6 is outside 0–1", fix: "use a value from 0 to 1" }]);
    expect(run(num(), "x")[0]!.problem).toBe(`expected a number, got "x"`);
  });
  it("num rejects NaN and infinities, also under min/max", () => {
    for (const v of [NaN, Infinity, -Infinity]) {
      expect(run(num(), v)).toEqual([{ path: [], kind: "type", problem: `expected a finite number, got ${String(v)}`, fix: "write a number" }]);
      expect(run(num({ min: 0, max: 1 }), v)).toHaveLength(1);
    }
  });
  it("bool, lit, unknown, nil", () => {
    expect(run(bool(), true)).toEqual([]);
    expect(run(bool(), 1)[0]!.problem).toBe("expected true or false, got 1");
    expect(run(lit(2), 2)).toEqual([]);
    expect(run(lit(2), 3)[0]).toMatchObject({ kind: "literal", problem: "expected 2, got 3" });
    expect(run(unknown(), { a: 1 })).toEqual([]);
    expect(run(nil(), null)).toEqual([]);
    expect(run(nil(), 0)[0]!.problem).toBe("expected null, got 0");
  });
  it("arr reports list items by index", () => {
    expect(run(arr(num()), [1, 2])).toEqual([]);
    expect(run(arr(num()), [1, "x"])).toEqual([{ path: [1], kind: "type", problem: `expected a number, got "x"`, fix: "write a number" }]);
    expect(run(arr(num()), 1)[0]!.problem).toBe("expected a list, got 1");
  });
  it("arr: a hole is an issue at its index", () => {
    // eslint-disable-next-line no-sparse-arrays
    expect(run(arr(num()), [1, , 3])).toEqual([{ path: [1], kind: "type", problem: "expected a value, got nothing", fix: "write a value or remove it" }]);
  });
  it("obj: missing, unknown key with did-you-mean, allowed list", () => {
    const o = obj({ a: req(num(), "add a"), variants: opt(num()) }, { where: "a token" });
    expect(run(o, { a: 1 })).toEqual([]);
    expect(run(o, {})).toEqual([{ path: ["a"], kind: "missing", problem: "missing", fix: "add a" }]);
    expect(run(o, { a: 1, variant: 1 })).toEqual([{ path: ["variant"], kind: "unknown-key", problem: "unknown key in a token", fix: `did you mean "variants"?` }]);
    expect(run(o, { a: 1, zzzzzz: 1 })[0]!.fix).toBe("allowed: a, variants");
    expect(run(o, [])[0]!.problem).toBe("expected an object, got an array");
  });
  it("obj and rec accept plain objects only; a Date or class instance names its constructor", () => {
    class Foo {}
    expect(run(obj({}), new Date(0))).toEqual([{ path: [], kind: "type", problem: "expected an object, got a Date", fix: "write an object" }]);
    expect(run(rec(str(), num()), new Foo())[0]!.problem).toBe("expected an object, got a Foo");
    expect(run(obj({}), Object.create(null))).toEqual([]);
  });
  it("undefined is absent: skipped on an optional key, missing on a required one", () => {
    const o = obj({ a: opt(num()), b: req(num(), "add b") });
    expect(run(o, { a: undefined, b: 1 })).toEqual([]);
    expect(run(o, { b: undefined })).toEqual([{ path: ["b"], kind: "missing", problem: "missing", fix: "add b" }]);
  });
  it("own properties only: __proto__ and constructor keys are unknown keys, no crash", () => {
    const issues = run(obj({ a: opt(num()) }), JSON.parse('{"__proto__":1,"constructor":2}'));
    expect(issues.map((i) => [i.kind, i.path])).toEqual([["unknown-key", ["__proto__"]], ["unknown-key", ["constructor"]]]);
  });
  it("rest.near: a rest key near a grammar key gets a near-key issue, its value is still checked", () => {
    const token = obj({ base: opt(str()), ladder: opt(num()) }, { rest: { key: str(), value: str(), near: true } });
    expect(run(token, { ladr: "x", hover: "y" })).toEqual([{ path: ["ladr"], kind: "near-key", problem: "a child token named like a grammar key", fix: `did you mean "ladder"?` }]);
    expect(run(token, { ladr: 5 }).map((i) => i.kind)).toEqual(["near-key", "type"]);
    expect(nearest("ladr", ["base", "ladder"])).toBe("ladder");
    // Q535: only candidates of 5+ characters (updated from "when", which is 4)
    const list = obj({}, { rest: { key: str(), value: str(), near: ["scale", "when"] } });
    expect(run(list, { scal: "x" })[0]!.kind).toBe("near-key");
    expect(run(list, { wen: "x" })).toEqual([]);
  });
  it("opt keys may be absent, required keys may not", () => {
    expect(run(obj({ a: opt(num()) }), {})).toEqual([]);
    expect(run(obj({ a: num() }), {})[0]!.problem).toBe("missing");
  });
  it("choice: first test holds, else expect text", () => {
    const c = choice([[{ type: "string" }, str()], [{ has: ["ref"] }, obj({ ref: str() })]], { expect: "text or { ref }", typeHint: () => "hint" });
    expect(run(c, "a")).toEqual([]);
    expect(run(c, { ref: "x" })).toEqual([]);
    expect(run(c, { ref: 1 })[0]!.path).toEqual(["ref"]);
    expect(run(c, 5)).toEqual([{ path: [], kind: "no-branch", problem: "expected text or { ref }, got 5", fix: "hint" }]);
    expect(run(choice([[{ else: true }, num()]]), "x")[0]!.problem).toBe(`expected a number, got "x"`);
  });
  it("rec checks the key before the value and skips the value when the key fails", () => {
    const r = rec(str({ pattern: /^[a-z]+$/, patternMsg: () => ({ problem: "bad key", fix: "fix it" }) }), num());
    expect(run(r, { ab: 1 })).toEqual([]);
    expect(run(r, { A: "not a number" })).toEqual([{ path: ["A"], kind: "pattern", problem: "bad key", fix: "fix it" }]);
    expect(run(r, { ab: "x" })[0]!.problem).toBe(`expected a number, got "x"`);
  });
  it("collect-all: three independent faults, three issues", () => {
    const o = obj({ a: num(), b: str(), c: obj({ d: num() }) });
    expect(run(o, { a: "x", b: 1, c: { d: "y" } }).map((i) => i.path)).toEqual([["a"], ["b"], ["c", "d"]]);
  });
  it("def recursion: a 3-deep value, and 500 levels, without stack overflow", () => {
    const Tree: SchemaNode = def("Tree", () => obj({ n: num(), next: opt(Tree) }));
    expect(run(Tree, { n: 1, next: { n: 2, next: { n: 3 } } })).toEqual([]);
    expect(run(Tree, { n: 1, next: { n: 2, next: { n: "x" } } })[0]!.path).toEqual(["next", "next", "n"]);
    let v: Record<string, unknown> = { n: 0 };
    for (let i = 0; i < 500; i++) v = { n: i, next: v };
    expect(run(Tree, v)).toEqual([]);
  });
});

describe("2. partial() and atomic", () => {
  const o = obj({ a: req(num(), "add a"), b: num(), m: rec(str(), num()), k: num() }, { keep: ["k"] });
  const p = o.partial();
  it("makes every key optional except keep ones", () => {
    expect(run(p, { k: 1 })).toEqual([]);
    expect(run(p, {})).toEqual([{ path: ["k"], kind: "missing", problem: "missing", fix: 'add "k"' }]);
  });
  it("a map entry may be null; mapNull false refuses it", () => {
    expect(run(p, { k: 1, m: { x: null, y: 2 } })).toEqual([]);
    expect(run(p, { k: 1, m: { x: "s" } })).toHaveLength(1);
    const strict = obj({ m: rec(str(), num(), { mapNull: false }) }).partial();
    expect(run(strict, { m: { x: null } })).toHaveLength(1);
  });
  it("an atomic node's partial is itself, and still requires its keys", () => {
    const A = atomic(obj({ x: num() }));
    expect(A.partial()).toBe(A);
    const holder = obj({ v: A }).partial();
    expect(run(holder, { v: {} })).toEqual([{ path: ["v", "x"], kind: "missing", problem: "missing", fix: 'add "x"' }]);
    expect(run(holder, {})).toEqual([]);
  });
  it("tsOptional and missingHint are data on a req prop, kept through keep in partial()", () => {
    const o = obj({ format: req(lit(2), "add format", { tsOptional: true }), x: opt(num()) }, { keep: ["format"] });
    expect(o.props.format).toMatchObject({ optional: false, missingHint: "add format", tsOptional: true });
    expect(o.partial().props.format).toMatchObject({ optional: false, missingHint: "add format", tsOptional: true });
    expect(o.partial().props.x!.optional).toBe(true);
  });
  it("opt(atomic(def)) keeps the def atomic through partial(); no node is mutated", () => {
    const V = def("V", () => obj({ x: num() }));
    const AV = atomic(V);
    expect(V.atomic).toBeUndefined();
    expect(V.partial().name).toBe("VPartial");
    const holder = obj({ v: opt(AV) }).partial();
    expect(run(holder, { v: {} })).toEqual([{ path: ["v", "x"], kind: "missing", problem: "missing", fix: 'add "x"' }]);
    expect(holder.props.v!.node).toBe(AV);
  });
  it("req(opt(n)) is required; opt(req(n)) is optional (the outer wins)", () => {
    expect(req(opt(num())).optional).toBe(false);
    expect(opt(req(num(), "hint")).optional).toBe(true);
    expect(run(obj({ a: req(opt(num())) }), {})).toHaveLength(1);
    expect(run(obj({ a: opt(req(num())) }), {})).toEqual([]);
  });
  it("partialProps: child-only keys, refused in full and accepted in partial", () => {
    const o = obj({ a: opt(num()) }, { partialProps: { $new: opt(lit(true)) } });
    expect(run(o, { $new: true })[0]!.kind).toBe("unknown-key");
    expect(run(o.partial(), { $new: true })).toEqual([]);
  });
  it("arr partialItems maps the item to its partial; default keeps items full", () => {
    const item = obj({ css: rec(str(), num()) });
    expect(run(arr(item, { partialItems: true }).partial(), [{ css: { color: null } }])).toEqual([]);
    expect(run(arr(item).partial(), [{ css: { color: null } }])).toHaveLength(1);
  });
  it("a nested partial (obj in rec in obj) makes the inner keys optional and nullable", () => {
    const inner = obj({ a: num(), b: num() });
    const outer = obj({ m: rec(str(), inner) });
    const p = outer.partial();
    expect(run(p, { m: { x: { a: 1 }, y: null } })).toEqual([]);
    expect(run(p, { m: { x: { a: "s" } } }).map((i) => i.path)).toEqual([["m", "x", "a"]]);
    expect(run(outer, { m: { x: { a: 1 } } }).map((i) => i.path)).toEqual([["m", "x", "b"]]);
  });
  it("def over a leaf: its partial is itself (no duplicate XPartial)", () => {
    const L = def("L", () => num());
    expect(L.partial()).toBe(L);
  });
  it("def partial is a new def named <name>Partial, created once", () => {
    const D = def("Thing", () => obj({ x: num() }));
    const P = D.partial();
    expect(P).not.toBe(D);
    expect(P.name).toBe("ThingPartial");
    expect(D.partial()).toBe(P);
    expect(run(P, {})).toEqual([]);
    expect(run(D, {})).toHaveLength(1);
    const AD = atomic(def("At", () => obj({ x: num() })));
    expect(AD.partial()).toBe(AD);
  });
});

const CASES: { n: number; path: PathSegment[]; fix: RegExp[]; apply: (t: any) => void }[] = [
  { n: 1, path: ["components", "icon", "parts", "slot", "css", "min-height"], fix: [/minHeight/], apply: (t) => { t.components.icon.parts.slot.css["min-height"] = 0; } },
  { n: 2, path: ["colors", "neutral", "variant"], fix: [/"?variants"?/], apply: (t) => { t.colors.neutral.variant = { x: "#000" }; } },
  { n: 3, path: ["colors", "neutral", "variants", "base"], fix: [/rename|reserved|grammar key/i], apply: (t) => { t.colors.neutral.variants.base = "#111"; } },
  { n: 4, path: ["format"], fix: [/format: ?2|expected 2/], apply: (t) => { delete t.format; } },
  { n: 5, path: ["colors", "neutral", "base"], fix: [/colou?r string|rgb\(/i], apply: (t) => { t.colors.neutral.base = [255, 0, 0]; } },
  { n: 6, path: ["colours"], fix: [/"?colors"?/], apply: (t) => { t.colours = {}; } },
  { n: 7, path: ["colors", "neutral", "variants", "ink-10", "modifiers", 0, "alpha"], fix: [/0\.06|0\.1\b|0[–-]1|<= ?1/], apply: (t) => { t.colors.neutral.variants["ink-10"].modifiers[0].alpha = 6; } },
  { n: 8, path: ["colors", "neutral", "variants", "ink.6"], fix: [/ink-6/], apply: (t) => { const v = t.colors.neutral.variants; v["ink.6"] = v["ink-6"]; delete v["ink-6"]; } },
];
const find = (issues: Issue[], path: PathSegment[]) => issues.find((i) => formatPath(i.path) === formatPath(path));

describe("3. the P7 cases on a test grammar", () => {
  it("a valid base theme passes with zero issues", () => {
    expect(run(RawTheme, validTheme())).toEqual([]);
  });
  it.each(CASES)("case $n gives an issue at its path with the fix", (c) => {
    const t = validTheme();
    c.apply(t);
    const issues = run(RawTheme, t);
    const hit = find(issues, c.path);
    expect(hit, JSON.stringify(issues)).toBeDefined();
    for (const r of c.fix) expect(text(hit!)).toMatch(r);
  });
  it("case 7's path is spelled by C9", () => {
    expect(formatPath(CASES[6]!.path)).toBe("colors.neutral.variants.ink-10.modifiers[0].alpha");
  });
  it("all eight at once give all eight (collect-all)", () => {
    const t = validTheme();
    for (const c of CASES) c.apply(t);
    const issues = run(RawTheme, t);
    for (const c of CASES) {
      const hit = find(issues, c.path);
      expect(hit, `case ${c.n}`).toBeDefined();
      for (const r of c.fix) expect(text(hit!)).toMatch(r);
    }
  });

  const child = () => ({
    format: 2,
    colors: {
      neutral: "#445566",
      red: { variants: { "ink-x": null }, ladder: { at: { 50: null, 100: { l: 90 } } } },
      accent: null,
      surface: { modes: { theme: { dark: null } } },
    },
    components: { icon: { parts: { slot: { css: { color: null, padding: 4 } } } }, badge: null },
  });
  it("the child theme passes the partial schema", () => {
    expect(run(RawThemePartial, child())).toEqual([]);
  });
  it("P1 format missing is still required (keep)", () => {
    const t: any = child();
    delete t.format;
    expect(find(run(RawThemePartial, t), ["format"])?.fix).toMatch(/format: 2/);
  });
  it("P2 null at a value position gives an issue", () => {
    const t: any = child();
    t.colors.red.base = null;
    expect(find(run(RawThemePartial, t), ["colors", "red", "base"])?.problem).toMatch(/^expected a colour string/);
  });
  it("P3 typo in a partial token", () => {
    const t: any = child();
    t.colors.red.variant = { x: null };
    expect(find(run(RawThemePartial, t), ["colors", "red", "variant"])?.fix).toBe(`did you mean "variants"?`);
  });
  it("P4 kebab-case in a partial part", () => {
    const t: any = child();
    t.components.icon.parts.slot.css["min-height"] = null;
    expect(find(run(RawThemePartial, t), ["components", "icon", "parts", "slot", "css", "min-height"])?.fix).toBe(`write "minHeight"`);
  });
});

describe("4. key sets and formatPath", () => {
  it("keysAt on a token node returns its grammar keys", () => {
    const domain = Colors.get();
    if (domain.tag !== "obj") throw new Error("domain is an obj");
    const token = domain.opts.rest!.value;
    const keys = keysAt(token);
    for (const k of ["base", "variants", "modes", "ladder", "$description"]) expect(keys.has(k)).toBe(true);
    expect(keys.has("ref")).toBe(true); // union of the object branches: the reference form too
    expect(keys.has("nope")).toBe(false);
  });
  it("keysAt on a choice of a scalar and an object returns the object's keys; a def resolves; keysAt reads props keys", () => {
    const c = choice([[{ type: "string" }, str()], [{ type: "object" }, obj({ a: num(), b: num() })]]);
    expect([...keysAt(c)].sort()).toEqual(["a", "b"]);
    expect([...keysAt(def("D", () => c))].sort()).toEqual(["a", "b"]);
    expect([...keysAt(obj({ k: opt(c) }))]).toEqual(["k"]);
    expect(keysAt(str()).size).toBe(0);
  });
  it("keysAt on a rec is empty", () => {
    expect(keysAt(rec(str(), num())).size).toBe(0);
  });
  it("core's barrel exports the builder as the schema namespace only", () => {
    expect(typeof coreSchema.obj).toBe("function");
  });
  it("formatPath by C9", () => {
    expect(formatPath(["globals", "elements", "html, body", "css", "margin"])).toBe('globals.elements["html, body"].css.margin');
    expect(formatPath(["a", "when", 3])).toBe("a.when[3]");
    expect(formatPath([])).toBe("");
    expect(formatPath(["x.y", "z"])).toBe('["x.y"].z');
    expect(formatPath(["a", 0, 1])).toBe("a[0][1]");
  });
});

describe("5. typed builder (63c)", () => {
  it("leaves and containers carry their type (Infer)", () => {
    expectTypeOf<Infer<ReturnType<typeof str>>>().toEqualTypeOf<string>();
    expectTypeOf<Infer<ReturnType<typeof num>>>().toEqualTypeOf<number>();
    expectTypeOf<Infer<ReturnType<typeof bool>>>().toEqualTypeOf<boolean>();
    expectTypeOf<Infer<ReturnType<typeof unknown>>>().toEqualTypeOf<unknown>();
    expectTypeOf<Infer<ReturnType<typeof nil>>>().toEqualTypeOf<null>();
    const two = lit(2);
    expectTypeOf<Infer<typeof two>>().toEqualTypeOf<2>();
    const list = arr(num());
    expectTypeOf<Infer<typeof list>>().toEqualTypeOf<readonly number[]>();
    const o = obj({ a: num(), b: opt(str()) });
    expectTypeOf<Infer<typeof o>>().toEqualTypeOf<{ a: number; b?: string }>();
    const r = rec(str(), num());
    expectTypeOf<Infer<typeof r>>().toEqualTypeOf<Record<string, number>>();
    const c = choice([[{ type: "string" }, str()], [{ type: "object" }, obj({ x: num() })]]);
    expectTypeOf<Infer<typeof c>>().toEqualTypeOf<string | { x: number }>();
    const withRest = obj({ a: num() }, { rest: { key: str(), value: str() } });
    expectTypeOf<Infer<typeof withRest>>().toExtend<{ a: number }>();
    void [two, list, o, r, c, withRest]; // used as types above
    const okRest: Infer<typeof withRest> = { a: 1, other: "x" };
    expect(okRest.a).toBe(1);
  });

  it("req with tsOptional is an optional key in Infer, still required at runtime", () => {
    const o = obj({ format: req(lit(2), "add format", { tsOptional: true }), x: req(num()) });
    expectTypeOf<Infer<typeof o>>().toEqualTypeOf<{ x: number; format?: 2 }>();
    expect(run(o, { x: 1 })).toEqual([{ path: ["format"], kind: "missing", problem: "missing", fix: "add format" }]);
  });

  it("a recursive def<Tree> with a hand-written type compiles; a mismatched make is a type error", () => {
    interface Tree {
      n: number;
      next?: Tree;
    }
    const Tree: SchemaNode<Tree> = def<Tree>("Tree", () => obj({ n: num(), next: opt(Tree) }));
    expectTypeOf<Infer<typeof Tree>>().toEqualTypeOf<Tree>();
    expect(run(Tree, { n: 1, next: { n: 2 } })).toEqual([]);
    // @ts-expect-error the node accepts { n: string }, not Tree
    const bad = def<Tree>("Bad", () => obj({ n: str() }));
    expect(bad.name).toBe("Bad");
  });

  it("the test grammar's Infer type accepts validTheme() without casts", () => {
    const t: Infer<typeof RawTheme> = validTheme();
    expect(t.format).toBe(2);
    expectTypeOf<Infer<typeof RawTheme>>().toHaveProperty("format");
    // @ts-expect-error format is the literal 2
    const wrong: Infer<typeof RawTheme> = { format: 3 };
    expect(wrong).toBeDefined();
    const part: Infer<typeof RawThemePartial> = { format: 2, colors: { red: null } };
    expect(part.format).toBe(2);
  });
});

describe("internal keys (R63): written by a merge, refused in the author's file, left out of the schema and the types", () => {
  const settings = obj({ a: opt(str()), from: opt(str()) }, { what: "settings", where: "the settings (keys: a)", internal: ["from"] });
  const root = obj({ s: opt(settings) }, { what: "a theme" });
  const named = def("Toy", () => root);
  const authored = (v: unknown): Issue[] => {
    const issues = checkSink(undefined, true);
    root.check(v, [], issues);
    return [...issues];
  };
  it("check: read when not authored, unknown-key with the shared fix when authored (and the rest of the object still checks)", () => {
    expect(run(root, { s: { a: "x", from: "y" } })).toEqual([]);
    expect(authored({ s: { a: "x", from: "y" } })).toEqual([{ path: ["s", "from"], kind: "unknown-key", problem: "unknown key in the settings (keys: a)", fix: INTERNAL_FIX }]);
    expect(authored({ s: { a: 3, from: "y" } }).map((i) => i.path.join("."))).toEqual(["s.a", "s.from"]);
  });
  it("emitters leave the key out", () => {
    expect(JSON.stringify(emitJsonSchema(named))).not.toContain('"from"');
    expect(JSON.stringify(emitJsonSchema(named))).toContain('"a"');
    const dts = emitTs([named]);
    expect(dts).not.toMatch(/\bfrom\b/);
    expect(dts).toMatch(/\ba\?:/);
  });
});
