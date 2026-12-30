import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, expectTypeOf, it } from "vitest";
import { and, aria, at, axis, env, has, mode, state, within } from "../src/index";
import { CONDITION_KEYS, ENV } from "../src/core/grammar/conditions";
import { BANDS, canonicalize, ConditionError, conditionKey, isColor, isLength, isNumber, isString, parseIf } from "../src/core/output/index";
import { ENV_NAMES, MODEL_CONDITION_KEYS } from "../src/core/model/condition";
import type { Condition, Declaration, Expr, Rule, ThemeModel, Token, TypedValue } from "../src/core/output/index";

type Raw = Parameters<typeof parseIf>[0];
const key = (raw: Raw, o?: { component?: string }) => conditionKey(parseIf(raw, o));
const bad = (raw: unknown, re: RegExp) => expect(() => parseIf(raw as never)).toThrow(re);
const keysOf = (c: object) => Object.keys(c);

describe("the key lists agree with the grammar", () => {
  it("MODEL_CONDITION_KEYS is the grammar's order plus pseudo; ENV_NAMES is the grammar's list", () => {
    expect(MODEL_CONDITION_KEYS.filter((k) => k !== "pseudo")).toEqual([...CONDITION_KEYS]);
    expect([...ENV_NAMES]).toEqual([...ENV]);
  });
});

describe("conditionKey: equal conditions, one key", () => {
  it("ignores key order, list order and the way a condition was assembled", () => {
    expect(key({ state: "hover", axis: { kind: "soft" } })).toBe(key({ axis: { kind: "soft" }, state: "hover" }));
    expect(key({ state: ["hover", "focus"] })).toBe(key({ state: ["focus", "hover"] }));
    expect(key({ axis: { size: "sm", kind: "soft" } })).toBe(key({ axis: { kind: "soft", size: "sm" } }));
    expect(key(and(state("hover"), axis({ kind: "soft" })))).toBe(key({ state: "hover", axis: { kind: "soft" } }));
    expect(key(and(axis({ kind: "soft" }), state("hover")))).toBe(key({ state: "hover", axis: { kind: "soft" } }));
    expect(key(and(state("hover"), state("focus")))).toBe(key({ state: ["focus", "hover"] }));
    expect(key({ container: { b: "md", a: "lg" } })).toBe(key({ container: { a: "lg", b: "md" } }));
  });
  it("reads a shorthand and its expansion as one", () => {
    expect(key({ state: "hover" })).toBe(key({ state: ["hover"] }));
    expect(key({ state: { any: ["hover"] } })).toBe(key({ state: "hover" }));
    expect(key({ at: "md" })).not.toBe(key({ at: { max: "md" } }));
    expect(conditionKey({ at: { min: "md" } })).toBe(key({ at: "md" }));
    expect(key({ aria: "busy" })).toBe(key({ aria: ["busy"] }));
    expect(key({ aria: "busy" })).toBe(key({ aria: { busy: "true" } }));
    expect(key({ env: "print" })).toBe(key({ env: ["print"] }));
    expect(conditionKey({ container: { card: { min: "md" } } })).toBe(key({ container: { card: "md" } }));
  });
  it("folds scalars to strings", () => {
    expect(key({ axis: { n: 2 } })).toBe(key({ axis: { n: "2" } }));
    expect(key({ axis: { on: true } })).toBe(key({ axis: { on: "true" } }));
    expect(conditionKey({ aria: { x: true as never } })).toBe(conditionKey({ aria: { x: "true" } }));
  });
  it("is one form at every level: has, within, within.has", () => {
    expect(key({ within: { part: "root", state: { any: ["hover"] } } })).toBe(key({ within: { part: "root", state: "hover" } }));
    expect(key({ has: { state: { any: ["hover"] } } })).toBe(key({ has: { state: "hover" } }));
    expect(key({ within: { part: "root", has: { state: { any: ["a"] } } } })).toBe(key({ within: { part: "root", has: { state: "a" } } }));
    expect(key({ within: { part: "root", state: ["b", "a"] } })).toBe(key({ within: { part: "root", state: ["a", "b"] } }));
    expect(key({ has: { aria: ["b", "a"], axis: { y: 1, x: 2 } } })).toBe(key({ has: { axis: { x: "2", y: "1" }, aria: ["a", "b"] } }));
    expect(key({ within: { part: "root", axis: { size: "sm" } } })).not.toBe(key({ has: { part: "root", axis: { size: "sm" } } }));
  });
  it("qualifies a part with its component", () => {
    const o = { component: "button" };
    expect(key({ within: { part: "root", state: "hover" } }, o)).toBe(key({ within: { part: "button.root", state: "hover" } }, o));
    expect(key({ has: { part: "input" } }, o)).toBe(key({ has: { part: "button.input" } }, o));
    expect(key({ within: { part: "root" } })).not.toBe(key({ within: { part: "button.root" } }));
  });
  it("drops an any that an all member satisfies, and reads not as part of the identity", () => {
    expect(conditionKey({ state: { all: ["hover"], any: ["hover", "focus"] } })).toBe(conditionKey({ state: { all: ["hover"] } }));
    expect(conditionKey({ state: { all: ["hover"], not: ["disabled"] } })).not.toBe(conditionKey({ state: { all: ["hover"] } }));
    expect(conditionKey({ state: { all: ["hover"], not: ["disabled"] } })).not.toBe(conditionKey({ state: { all: ["hover", "disabled"] } }));
    expect(() => canonicalize({ state: { all: ["hover"], not: ["hover"] } })).toThrow(/never hold/);
  });
  it("leaves within.depth out of the identity but keeps it as data", () => {
    const a = { within: { part: "root", state: "hover" as const, depth: 2 } };
    const b = { within: { part: "root", state: "hover" as const } };
    expect(key(a)).toBe(key(b));
    expect(parseIf(a).within?.depth).toBe(2);
    expect(key({ within: { part: "root", state: "hover", disabled: true } })).not.toBe(key(b));
  });
  it("tells different conditions apart", () => {
    expect(key({ state: "hover" })).not.toBe(key({ state: "focus" }));
    expect(key({ state: ["hover", "focus"] })).not.toBe(key({ state: { any: ["hover", "focus"] } }));
    expect(key({ has: { state: "hover" } })).not.toBe(key({ within: { part: "root", state: "hover" } }));
    expect(key({ env: { dir: "rtl" } })).not.toBe(key({ env: { dir: "ltr" } }));
    expect(conditionKey({ state: { all: ["a"] }, pseudo: "before" })).not.toBe(conditionKey({ state: { all: ["a"] } }));
    expect(conditionKey({})).toBe("{}");
  });
});

describe("mode and axis never shadow each other; order is canonical", () => {
  it("mode: { size } differs from axis: { size }", () => {
    expect(key({ mode: { size: "sm" } })).not.toBe(key({ axis: { size: "sm" } }));
    expect(conditionKey({ mode: { size: "sm" } })).toBe('{"mode":{"size":"sm"}}');
    expect(conditionKey({ axis: { size: "sm" } })).toBe('{"axis":{"size":"sm"}}');
  });
  it("one key for mode values written in either order", () => {
    expect(key({ mode: { theme: "dark", tone: "danger" } })).toBe(key({ mode: { tone: "danger", theme: "dark" } }));
    expect(key(and(mode({ theme: "dark" }), mode({ tone: "danger" })))).toBe(key({ mode: { tone: "danger", theme: "dark" } }));
    expect(conditionKey({ mode: { tone: "danger", theme: "dark" } })).toBe('{"mode":{"theme":"dark","tone":"danger"}}');
  });
  it("sorts env and writes keys in the canonical order (asserted on the string)", () => {
    expect(key({ env: ["print", "reduced-motion"] })).toBe(key({ env: ["reduced-motion", "print"] }));
    expect(conditionKey({ env: ["reduced-motion", { dir: "rtl" }, "print"] })).toBe('{"env":[{"dir":"rtl"},"print","reduced-motion"]}');
    const k = key({ within: { part: "root", state: "hover" }, at: "md", mode: { theme: "dark" }, state: "busy" });
    expect(k).toBe('{"state":{"all":["busy"]},"mode":{"theme":"dark"},"at":{"min":"md"},"within":{"part":"root","state":{"all":["hover"]}}}');
    const w = key({ within: { part: "root", has: { aria: "x" }, axis: { s: "1" }, state: "a" } });
    expect(w).toBe('{"within":{"part":"root","state":{"all":["a"]},"axis":{"s":"1"},"has":{"aria":{"x":"true"}}}}');
    expect(key({ container: { z: "md", a: "sm" } })).toBe('{"container":{"a":{"min":"sm"},"z":{"min":"md"}}}');
    expect(conditionKey({ pseudo: "before", state: { all: ["a"] } })).toBe('{"state":{"all":["a"]},"pseudo":"before"}');
  });
  it("canonicalize drops undefined members and throws on an unknown key", () => {
    expect(conditionKey({ aria: { x: undefined as never } })).toBe("{}");
    expect(conditionKey({ state: {}, has: {}, axis: {} })).toBe("{}");
    expect(() => canonicalize({ stateAny: ["a"] } as never)).toThrow(/not a condition key/);
    expect(() => canonicalize({ has: { has: {} } } as never)).toThrow(/not a condition key/);
    expect(canonicalize(canonicalize({ state: { all: ["b", "a", "a"], not: ["z"] }, mode: { b: true, a: "x" } }))).toEqual(canonicalize({ state: { all: ["a", "b"], not: ["z"] }, mode: { a: "x", b: true } }));
  });
});

// Every `if` object in the reference examples, collected by walking scratch/subsystem-examples read-only, parsing each file with
// the TypeScript compiler and evaluating the `if` initialiser with the builders in scope. An initialiser that names a variable
// (a shorthand or an identifier) can't be evaluated alone and is counted as skipped.
const EXAMPLES = process.env["REFRACT_EXAMPLES_DIR"] ?? fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url));
const BUILDERS = { and, aria, at, axis, env, has, mode, state, within };
function collect(): { forms: { file: string; raw: Raw }[]; skipped: number } {
  const forms: { file: string; raw: Raw }[] = [];
  let skipped = 0;
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      if (f === "node_modules" || f === "check") continue;
      const p = path.join(dir, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".ts")) {
        const sf = ts.createSourceFile(p, readFileSync(p, "utf8"), ts.ScriptTarget.Latest, true);
        const visit = (n: ts.Node) => {
          if (ts.isPropertyAssignment(n) && n.name.getText(sf) === "if") {
            try {
              forms.push({ file: path.relative(EXAMPLES, p), raw: new Function(...Object.keys(BUILDERS), `return (${n.initializer.getText(sf)});`)(...Object.values(BUILDERS)) });
            } catch {
              skipped++;
            }
          } else if (ts.isShorthandPropertyAssignment(n) && n.name.text === "if") skipped++;
          ts.forEachChild(n, visit);
        };
        visit(sf);
      }
    }
  };
  walk(EXAMPLES);
  return { forms, skipped };
}
const examples = existsSync(EXAMPLES) ? collect() : { forms: [], skipped: 0 };

describe.skipIf(!existsSync(EXAMPLES))("parseIf over every `if` in the reference examples", () => {
  it("collects a real corpus", () => {
    expect(examples.forms.length).toBeGreaterThan(150);
    expect(examples.skipped).toBeLessThan(examples.forms.length / 5);
  });
  it("parses each one, canonically and with a stable key (or it is a deliberate typo example)", () => {
    const failures: string[] = [];
    for (const { file, raw } of examples.forms) {
      try {
        const c = parseIf(raw);
        expect(canonicalize(c)).toEqual(c);
        expect(conditionKey(c)).toBe(conditionKey(parseIf(structuredClone(raw))));
        expect(conditionKey(c)).toBe(conditionKey(canonicalize(JSON.parse(conditionKey(c)))));
      } catch (e) {
        if (!(e instanceof ConditionError)) throw e;
        failures.push(`${file}: ${e.message}`);
      }
    }
    // an example may show a rejected form on purpose (the typos files); everything else must parse
    expect(failures.filter((f) => !/typo|error|wrong|invalid|beast/i.test(f.split(":")[0]!)), failures.join("\n")).toEqual([]);
  });
  it("covers the forms it should", () => {
    const parsed = examples.forms.flatMap(({ raw }) => { try { return [parseIf(raw)]; } catch { return []; } });
    const seen = (f: (c: Condition) => unknown) => parsed.some((c) => f(c));
    expect(seen((c) => c.state?.any ?? c.within?.state?.any)).toBe(true);
    expect(seen((c) => c.within?.state)).toBe(true);
    expect(seen((c) => c.has)).toBe(true);
    expect(seen((c) => c.container)).toBe(true);
    expect(seen((c) => c.mode)).toBe(true);
    expect(seen((c) => c.aria)).toBe(true);
    expect(seen((c) => c.env)).toBe(true);
  });
});

describe("parseIf forms the examples may not reach", () => {
  it("keeps { any } as one-of, apart from all", () => {
    expect(conditionKey(parseIf({ state: { any: ["hover", "focusWithin"] } }))).toBe('{"state":{"any":["focusWithin","hover"]}}');
    expect(key({ state: { any: ["hover", "focusWithin"] } })).not.toBe(key({ state: ["hover", "focusWithin"] }));
    expect(parseIf({ within: { part: "root", state: { any: ["hover", "focusWithin"] } } }).within?.state).toEqual({ any: ["focusWithin", "hover"] });
  });
  it("reads within ... axis, has ... aria, a bare data name and a token's at", () => {
    expect(parseIf({ within: { part: "root", axis: { collapsed: true } } }).within?.axis).toEqual({ collapsed: "true" });
    expect(parseIf({ has: { part: "input", aria: { invalid: "true" } } }).has).toEqual({ part: "input", aria: { invalid: "true" } });
    expect(parseIf({ data: "pinned" }).data).toEqual({ pinned: "" });
    expect(parseIf({ at: "md" })).toEqual({ at: { min: "md" } });
    expect(parseIf({ at: { only: "sm" } })).toEqual({ at: { only: "sm" } });
  });
});

describe("parseIf fails loudly", () => {
  it("throws a ConditionError carrying a Message with the path", () => {
    try {
      parseIf({ within: { part: "root", depth: 0 } });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ConditionError);
      expect((e as ConditionError).info).toMatchObject({ level: "error", path: "if.within.depth", code: "shape.out-of-range" });
      expect((e as ConditionError).message).toMatch(/error\[shape.out-of-range\] if.within.depth/);
    }
  });
  it.each([
    ["null", null, /not a condition object/],
    ["an array", [], /not a condition object/],
    ["an unknown key", { nope: true }, /not a condition key/],
    ["a model-only key", { stateAny: ["a"] }, /not a condition key/],
    ["a model-only key in has", { has: { stateAny: ["a"] } }, /not a condition key/],
    ["not at the top", { not: "hover" }, /not a condition key/],
    ["has in has", { has: { has: { state: "a" } } }, /not a condition key/],
    ["has with depth", { has: { depth: 2 } }, /not a condition key/],
    ["an empty at", { at: {} }, /range forms/],
    ["a misspelt at key", { at: { mni: "md" } }, /not a condition key/],
    ["at only with min", { at: { only: "md", min: "sm" } }, /range forms/],
    ["a lone min", { at: { min: "md" } }, /range forms/],
    ["an empty at name", { at: "" }, /breakpoint range/],
    ["a numeric at", { at: 3 }, /breakpoint range/],
    ["an empty state list", { state: [] }, /empty/],
    ["an empty any", { state: { any: [] } }, /empty/],
    ["an extra key in any", { state: { any: ["a"], all: ["b"] } }, /not a condition key/],
    ["non-strings in state", { state: [1, null] }, /not a state name/],
    ["an empty state name", { state: "" }, /not a state name/],
    ["a numeric state", { state: 3 }, /not a state name/],
    ["depth not a number", { within: { part: "root", depth: "abc" } }, /integer/],
    ["a fractional depth", { within: { part: "root", depth: 1.5 } }, /integer/],
    ["a negative depth", { within: { part: "root", depth: -1 } }, /integer/],
    ["disabled not boolean", { within: { part: "root", disabled: "yes" } }, /true or false/],
    ["within without a part", { within: { state: "hover" } }, /does not name a part/],
    ["an empty within", { within: {} }, /empty/],
    ["an empty has", { has: {} }, /empty/],
    ["an unknown env", { env: "nonsense" }, /environment condition/],
    ["an empty env list", { env: [] }, /empty/],
    ["a bad dir", { env: { dir: "up" } }, /environment condition/],
    ["a container entry without a size", { container: { card: {} } }, /range forms/],
    ["an empty container", { container: {} }, /container name to size/],
    ["an empty aria", { aria: {} }, /attribute name/],
    ["an aria list with a number", { aria: ["a", 1] }, /attribute name/],
    ["an aria value that is a number", { aria: { a: 1 } }, /value/],
    ["an empty axis", { axis: {} }, /axis to value/],
    ["an axis value that is an object", { axis: { a: {} } }, /axis value|string, a number or true/],
    ["an empty mode", { mode: {} }, /mode to value/],
    ["a mode value that is a number", { mode: { a: 1 } }, /mode value/],
  ])("%s", (_n, raw, re) => bad(raw, re));
});

describe("types", () => {
  it("isLength, isColor, isNumber and isString narrow a TypedValue", () => {
    const v = { kind: "length", value: 4, unit: "px" } as TypedValue;
    expect(isLength(v)).toBe(true);
    if (isLength(v)) expectTypeOf(v.unit).not.toBeAny();
    expect([isColor(v), isNumber(v), isString(v)]).toEqual([false, false, false]);
    expect(isColor({ kind: "color", value: "#fff000" })).toBe(true);
    expect(isNumber({ kind: "number", value: 1 })).toBe(true);
    expect(isString({ kind: "string", value: "auto" })).toBe(true);
  });
  it("a Rule carries source, order, band and a declaration of each Expr kind", () => {
    const num = (value: number): TypedValue => ({ kind: "number", value });
    const exprs: Expr[] = [
      { kind: "literal", value: { kind: "length", value: 1, unit: "rem" } },
      { kind: "ref", path: "colors.brand" },
      { kind: "local", path: "components.button.pad" },
      { kind: "external", name: "--host-brand" },
      { kind: "var", name: "--x", fallback: { kind: "literal", value: num(0) } },
      { kind: "derive", fn: "multiply", args: [{ kind: "ref", path: "layout.space" }, { kind: "literal", value: num(-1) }] },
      { kind: "derive", fn: "alpha", args: [{ kind: "ref", path: "colors.brand" }], params: { amount: 0.5 } },
      { kind: "derive", fn: "subsystemFn", args: [] },
      { kind: "struct", valueKind: "shadow", layers: [{ x: { kind: "literal", value: num(0) }, color: { kind: "ref", path: "colors.shadow" } }] },
    ];
    const declarations: Declaration[] = exprs.map((value, i) => ({ property: `p${i}`, value, source: `components.button.parts.root.css.p${i}` }));
    const rule: Rule = {
      owner: { kind: "part", path: "components.button" },
      part: "root",
      use: ["components.mixins.box"],
      condition: parseIf({ state: "hover" }),
      band: "interactive",
      order: 3,
      tier: 2,
      declarations,
      sets: { tone: "neutral", dense: true },
      source: "components.button.parts.root.when[0]",
    };
    expect(rule.declarations.map((d) => d.value.kind)).toEqual(["literal", "ref", "local", "external", "var", "derive", "derive", "derive", "struct"]);
    expect(BANDS).toContain(rule.band);
    // @ts-expect-error a rule has an order
    const noOrder: Rule = { owner: rule.owner, condition: {}, band: "base", tier: 0, declarations: [], source: "x" };
    void noOrder;
  });
  it("a Condition holds a negated state; a Token and a ThemeModel have the ADR's shape (and no messages)", () => {
    const c: Condition = { state: { all: ["hover"], not: ["disabled"] } };
    const token: Token = {
      path: "colors.brand",
      rawPath: "colors.brand",
      kind: "color",
      value: { kind: "literal", value: { kind: "color", value: "#336699" } },
      computed: { kind: "color", value: "#336699" },
      overrides: [{ condition: { mode: { theme: "dark" } }, source: "colors.x.dark", value: { kind: "ref", path: "colors.other" }, computed: { kind: "color", value: "#003366" } }],
    };
    const model: ThemeModel = {
      version: "test",
      context: {
        breakpoints: [{ name: "md", min: { kind: "length", value: 768, unit: "px" }, px: 768 }],
        containers: [{ name: "card", type: "inline-size", sizes: { md: { kind: "length", value: 28, unit: "rem" } } }],
        modes: { theme: { kind: "values", values: ["light", "dark"], default: "light", order: 0 } },
        vocabulary: { states: [{ name: "hover", core: true, band: "interactive", position: 0 }, { name: "disabled", core: true, band: "invalid-disabled", position: 3 }], pseudoElements: ["before"] },
        kinds: ["color", "length", "number", "string"],
        axes: { "components.button": { kind: { values: ["solid", "soft"], default: "solid", order: 0 } } },
        fontFaces: [],
        rootSize: 16,
        queryUnit: "px",
      },
      tokens: [token],
      rules: [],
    };
    expect(keysOf(model)).toEqual(["version", "context", "tokens", "rules"]);
    expect(c.state?.not).toEqual(["disabled"]);
    // @ts-expect-error the build returns messages beside the model; the model has none
    const withMessages: ThemeModel = { ...model, messages: [] };
    void withMessages;
  });
});
