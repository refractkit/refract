// M1.T1.S5: the token form and the value forms (A0002.5–A0002.8, A0003.3, A0006.5, A0001.10, R-IN-5).
import { Ajv2020 } from "ajv/dist/2020.js";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { CODES } from "../src/core/messages/index";
import { parseAlias, tokenNodes, valueForms } from "../src/core/grammar/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";
import type { AnyNode } from "../src/core/schema/index";

const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const at = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.code} ${m.path}`);
const theme = (o: object) => ({ format: 2, ...o });
const colors = (c: object) => theme({ colors: c });

const JSON_GOLDENS = ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"];
const TS_GOLDENS = ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"];
const readJson = (f: string): unknown => JSON.parse(readFileSync(golden(...f.split("/")), "utf8"));

describe("goldens", () => {
  it("every golden JSON theme passes the JSON grammar", () => {
    for (const f of JSON_GOLDENS) expect({ f, m: json(readJson(f)) }).toEqual({ f, m: [] });
  });
  it("every golden TS theme passes the TS grammar", async () => {
    for (const f of TS_GOLDENS) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect({ f, m: ts(mod.default) }).toEqual({ f, m: [] });
    }
  });
  it("a JSON theme read as TS: each alias string is one error naming ref()", () => {
    const ms = ts(readJson("json/theme.json"));
    expect(ms.length).toBeGreaterThan(10);
    for (const m of ms) {
      expect(m.code).toBe("ref.alias-in-ts");
      expect(m.fix).toMatch(/^write ref\("[a-z]/);
    }
    expect(ms.find((m) => m.path === "colors.danger.base")?.fix).toBe('write ref("colors.red.400")');
  });
});

describe("1. the discriminator: a value or the token form", () => {
  it("a bare value is the shorthand for { base }", () => {
    expect(ts(colors({ a: "#fff", b: "#444", c: { ref: "colors.a" }, d: { base: "#000" } }))).toEqual([]);
  });
  it("an object with a value-form key is a value, so token-form keys beside it are unknown", () => {
    expect(at(ts(colors({ a: { ref: "colors.b", base: "#fff" } })))).toEqual(["shape.unknown-key colors.a.base"]);
    expect(at(ts(colors({ a: { join: ["1px solid ", { ref: "colors.b" }], hover: "#fff" } })))).toEqual(["shape.unknown-key colors.a.hover"]);
  });
  it("token form: base, modes, when, metadata, children", () => {
    const t = { base: "#fff", modes: { theme: { dark: "#000" } }, when: [{ if: { at: "md" }, value: "#eee" }], $description: "page", hover: "#f00", "subtle-hover": { ref: "colors.x" } };
    expect(ts(colors({ a: t }))).toEqual([]);
  });
  it("a token-form key spelled near a grammar key warns; short names never do", () => {
    expect(at(ts(colors({ a: { palette: "p", base: 1, mode: 2 } })))).toEqual(["shape.near-key colors.a.mode"]);
    expect(at(ts(colors({ a: { palette: "p", base: 1, bsae: 2 } })))).toEqual(["shape.near-key colors.a.bsae"]);
    // a slot key's look-alike warns when what it holds has the form that key takes (a ladder is a seed colour; a number is not one, so it is a token: step 96b, F7)
    expect(at(ts(colors({ a: { palette: "p", base: 1, laddr: "#112233" } })))).toEqual(["shape.near-key colors.a.laddr"]);
    expect(at(ts(colors({ a: { palette: "p", base: 1, laddr: 2 } })))).toEqual([]);
    // a warning does not switch the palette rule off (76b F1)
    expect(at(ts(colors({ a: { base: 1, mode: 2 } })))).toEqual(["shape.wrong-form colors.a.base", "shape.near-key colors.a.mode", "shape.wrong-form colors.a.mode"]);
    expect(ts(colors({ a: { palette: "p", base: 1, red: 2, bar: 3, bass: 4, line: 5 } }))).toEqual([]);
  });
  it("a token's children take the domain's name rules", () => {
    expect(at(ts(colors({ a: { base: 1, default: 2 } })))).toEqual(["name.reserved colors.a.default"]);
    expect(at(ts(colors({ a: { base: 1, "x.y": 2 } })))).toEqual(['name.invalid colors.a["x.y"]']);
    expect(at(ts(colors({ a: { base: 1, iconB: 2, "icon-b": 3 } })))).toEqual(["name.clash colors.a.icon-b"]);
  });
  it("literal is a value-form key: a token named literal is reserved", () => {
    const [m] = ts(colors({ literal: "#fff" }));
    expect(m).toMatchObject({ code: "name.reserved", path: "colors.literal", problem: '"literal" makes its parent a value' });
  });
});

describe("2. child tokens", () => {
  it("a child in token form: base, modes, when, metadata", () => {
    expect(ts(colors({ a: { palette: "p", base: 1, hover: { base: 2, modes: { theme: { dark: 3 } }, when: [{ if: { at: "md" }, value: 4 }], $description: "x" } } }))).toEqual([]);
  });
  it("a child has no children of its own, and token form needs its base", () => {
    const ms = ts(colors({ a: { base: 1, hover: { base: 2, soft: 3 } } }));
    expect(at(ms)).toEqual(["shape.unknown-key colors.a.hover.soft"]);
    expect(ms[0]!.problem).toContain("a child has no children of its own");
    expect(at(ts(colors({ a: { base: 1, hover: { modes: { theme: { dark: 3 } } } } })))).toEqual(["shape.missing-key colors.a.hover.base"]);
  });
});

describe("3. modes: recursive entries and mode-first tables (Q236)", () => {
  it("mode → value → entry, nested for combinations", () => {
    const fill = {
      base: { ref: "colors.accent" },
      modes: {
        tone: { danger: { ref: "colors.danger" } },
        theme: { dark: { base: { ref: "colors.accent.400" }, modes: { tone: { danger: { ref: "colors.danger.400" } } } } },
      },
    };
    expect(ts(colors({ fill }))).toEqual([]);
  });
  it("an entry may change generator data (a ladder pin in one cell)", () => {
    expect(ts(colors({ p: { base: "#a0f", ladder: true, modes: { palette: { pastel: { ladder: { at: { 200: "#e9c8d0" } } } } } } }))).toEqual([]);
  });
  it("a group's entry carries its children, as values or as child entries", () => {
    const accent = { palette: "violet", base: 400, hover: 300, subtle: 100, modes: { theme: { dark: { subtle: 700, hover: { base: 200, modes: { tone: { danger: 1 } } } } } } };
    expect(ts(colors({ accent }))).toEqual([]);
  });
  it("an entry's keys follow the child name rules and the near rule", () => {
    expect(at(ts(colors({ a: { palette: "p", base: 1, modes: { theme: { dark: { bsae: 2 } } } } })))).toEqual(["shape.near-key colors.a.modes.theme.dark.bsae"]);
    expect(at(ts(colors({ a: { base: 1, modes: { theme: { dark: { default: 2 } } } } })))).toEqual(["name.reserved colors.a.modes.theme.dark.default"]);
  });
  it("a child's entry has no children", () => {
    expect(at(ts(colors({ a: { base: 1, hover: 2, modes: { theme: { dark: { hover: { base: 3, soft: 4 } } } } } })))).toEqual([
      "shape.unknown-key colors.a.modes.theme.dark.hover.soft",
    ]);
  });
  it("mode and value names are names", () => {
    expect(at(ts(colors({ a: { base: 1, modes: { "the.me": { dark: 2 } } } })))).toEqual(['name.invalid colors.a.modes["the.me"]']);
    expect(at(ts(colors({ a: { base: 1, modes: { theme: { Dark: 2, dark: 3 } } } })))).toEqual(["name.clash colors.a.modes.theme.dark"]);
  });
});

describe("4. the reference rule (A0002.7, Q248)", () => {
  it("JSON reads the alias string; TS names ref()", () => {
    expect(json(colors({ a: "{colors.b.400}" }))).toEqual([]);
    const [m] = ts(colors({ a: "{colors.b.400}" }));
    expect(m).toMatchObject({ code: "ref.alias-in-ts", path: "colors.a", fix: 'write ref("colors.b.400")' });
    expect(parseAlias("{colors.b.400}")).toBe("colors.b.400");
    expect(parseAlias("x {colors.b}")).toBeUndefined();
  });
  it("only a whole string is an alias; text mixed with a token is a literal", () => {
    for (const check of [ts, json]) expect(check(colors({ a: "2px solid {colors.b}", b: "{", c: "{a}{b}" }))).toEqual([]);
  });
  it("a wholly braced string that is not a path is an error in both", () => {
    for (const check of [ts, json]) {
      const [m] = check(colors({ a: "{colors..b}" }));
      expect(m).toMatchObject({ code: "ref.alias-form", path: "colors.a" });
      expect(m!.fix).toContain('{ literal: "{colors..b}" }');
    }
    expect(at(json(colors({ a: "{ colors.b }" })))).toEqual(["ref.alias-form colors.a"]);
  });
  it("{ literal } holds text in braces", () => {
    for (const check of [ts, json]) expect(check(colors({ a: { literal: "{draft}" } }))).toEqual([]);
    expect(at(ts(colors({ a: { literal: 4 } })))).toEqual(["shape.wrong-form colors.a.literal"]);
  });
  it("alias strings anywhere a string literal goes: modes, join parts, modifier arguments", () => {
    const d = colors({ a: { base: "{colors.b}", modes: { theme: { dark: "{colors.c}" } } }, j: { join: ["1px solid ", "{colors.b}"] }, on: { ref: "colors.a", modifiers: [{ contrast: ["{colors.w}", "{colors.k}"] }] } });
    expect(json(d)).toEqual([]);
    expect(ts(d).map((m) => m.code)).toEqual(Array(5).fill("ref.alias-in-ts"));
  });
});

describe("5. the seven value forms by place (A0002.6)", () => {
  it("ref: a path, never braces", () => {
    expect(at(ts(colors({ a: { ref: "colors..b" } })))).toEqual(["shape.pattern colors.a.ref"]);
    expect(ts(colors({ a: { ref: "{colors.b}" } }))[0]!.fix).toBe('write "colors.b" (a path, no braces)');
  });
  it("derivation: a source and one registered function per modifier", () => {
    expect(ts(colors({ a: { ref: "colors.b", modifiers: [{ shift: -10 }, { alpha: 0.5 }, { alpha: 0.5 }] } }))).toEqual([]);
    const typo = ts(colors({ a: { ref: "colors.b", modifiers: [{ alhpa: 0.5 }] } }));
    expect(at(typo)).toEqual(["shape.no-branch colors.a.modifiers[0]"]);
    expect(typo[0]!.fix).toBe('did you mean "alpha"?');
    expect(at(ts(colors({ a: { ref: "colors.b", modifiers: [{ alpha: 0.5, shift: 2 }] } })))).toEqual(["shape.unknown-key colors.a.modifiers[0].shift"]);
    // arguments: numbers, refs, nested derivations, lists
    expect(ts(colors({ a: { ref: "colors.b", modifiers: [{ contrast: [{ ref: "colors.w" }, { ref: "colors.k" }] }, { adjust: { l: 5 } }] } }))).toEqual([]);
  });
  it("join: parts are literals, refs, externals, vars and nested joins; a derived part gets its own token", () => {
    const ok = { join: ["calc(-1 * ", { ref: "borders.width.thin" }, ")", 2, { external: "colors.x" }, { var: "--y" }, { join: ["a"] }, { literal: "{b}" }] };
    expect(ts(theme({ borders: { offset: ok } }))).toEqual([]);
    const [m] = ts(theme({ borders: { offset: { join: [{ ref: "colors.b", modifiers: [{ alpha: 0.5 }] }] } } }));
    expect(m).toMatchObject({ code: "value.derivation-place", path: "borders.offset.join[0].modifiers" });
    expect(at(ts(theme({ borders: { offset: { join: [true] } } })))).toEqual(["shape.no-branch borders.offset.join[0]"]);
  });
  it("external and var", () => {
    expect(ts(colors({ a: { external: "colors.brand" }, b: { var: "--mat-sys-bg", fallback: { ref: "colors.a" } }, c: { var: "--x", fallback: { var: "--y", fallback: "#fff" } } }))).toEqual([]);
    const [m] = ts(colors({ a: { var: "mat-bg" } }));
    expect(m).toMatchObject({ code: "shape.pattern", path: "colors.a.var", fix: 'write it with its dashes ("--mat-bg")' });
  });
  it("local is component-only: in a token, in a join part or a mode cell it is an error", () => {
    for (const d of [colors({ a: { local: "pad" } }), colors({ a: { join: [{ local: "pad" }] } }), colors({ a: { base: 1, modes: { m: { v: { local: "pad" } } } } })]) {
      const ms = ts(d);
      expect(ms.map((m) => m.code)).toEqual(["value.local-place"]);
    }
  });
  it("a declaration's value (css place): local yes, derivation no", () => {
    const css = valueForms("ts", "css").value;
    expect(checkShape(css, { local: "pad" })).toEqual([]);
    expect(checkShape(css, { join: ["calc(", { local: "pad" }, " * 2)"] })).toEqual([]);
    expect(checkShape(css, { ref: "colors.b", modifiers: [{ alpha: 0.5 }] }).map((m) => m.code)).toEqual(["value.derivation-place"]);
  });
  it("value objects are atomic: a child theme replaces them whole", () => {
    for (const [, n] of valueForms("ts", "token").cases) {
      const node = n as AnyNode;
      if (node.tag === "obj" || node.tag === "def") expect(node.partial?.()).toBe(node);
    }
  });
});

describe("6. ladder: true is the one spelling (A0006.5)", () => {
  it("true, a seed colour or a non-empty object", () => {
    expect(ts(colors({ a: { base: "#a0f", ladder: true }, b: { ladder: "#a0f" }, c: { base: "#a0f", ladder: { curve: "table" } } }))).toEqual([]);
  });
  it("ladder: {} is an error with true as its fix, in a token and in a mode entry", () => {
    const [m] = ts(colors({ a: { base: "#a0f", ladder: {} } }));
    expect(m).toMatchObject({ code: "shape.empty", path: "colors.a.ladder", fix: "write ladder: true for the default ladder (50–950)" });
    expect(at(ts(colors({ a: { base: "#a0f", ladder: true, modes: { p: { q: { ladder: {} } } } } })))).toEqual(["shape.empty colors.a.modes.p.q.ladder"]);
    expect(at(ts(colors({ a: { base: "#a0f", ladder: false } })))).toEqual(["shape.wrong-form colors.a.ladder"]);
  });
});

describe("7. components have no variants (A0001.10)", () => {
  it("variants points to axes", () => {
    const [m] = ts(theme({ components: { button: { variants: { solid: {} } } } }));
    expect(m).toMatchObject({ code: "shape.old-spelling", path: "components.button.variants" });
    expect(m!.fix).toContain("axes");
  });
});

describe("9. review fixes (69b: Q548–Q551, m1–m12)", () => {
  it("Q548: $extensions keys are vendor keys with a dot, typed apart in the .d.ts", () => {
    expect(ts(colors({ a: { palette: "p", base: 1, $extensions: { "com.figma": { id: "1" } } } }))).toEqual([]);
    const [m] = ts(colors({ a: { base: 1, $extensions: { figma: {} } } }));
    expect(m).toMatchObject({ code: "shape.pattern", path: 'colors.a["$extensions"].figma' });
    expect(emitTs([RawTheme])).toContain("[k: `${string}.${string}`]: unknown;");
  });
  it("Q549: a group one level too deep is one error naming the flattened names", () => {
    const ms = ts(colors({ action: { primary: { rest: 1, hover: 2 } } }));
    expect(at(ms)).toEqual(["shape.too-deep colors.action.primary"]);
    expect(ms[0]!.fix).toBe('write them on the token as "primary-rest", "primary-hover", or give "primary" a base');
    // a child with a grammar key keeps the per-key messages
    expect(at(ts(colors({ a: { base: 1, b: { base: 2, soft: 3 } } })))).toEqual(["shape.unknown-key colors.a.b.soft"]);
  });
  it("Q550: empty forms are errors in a theme, allowed in a child theme", () => {
    const d = colors({ a: {}, b: { base: 1, modes: {} }, c: { base: 1, modes: { theme: {} } }, e: { base: 1, modes: { theme: { dark: {} } } }, j: { join: [] } });
    expect(at(ts(d))).toEqual(["shape.empty colors.a", "shape.empty colors.b.modes", "shape.empty colors.c.modes.theme", "shape.empty colors.e.modes.theme.dark", "shape.empty colors.j.join"]);
    expect(at(checkShape(RawTheme.partial(), d))).toEqual(["shape.empty colors.j.join"]);
    expect(ts(colors({ a: { ref: "colors.b", modifiers: [] } }))).toEqual([]);
  });
  it("Q551: a token's at map is read loosely until M1.T1.S14", () => {
    expect(ts(theme({ layout: { gutters: { base: 16, at: { md: 24 } } } }))).toEqual([]);
  });
  it("m1: metadata in a mode entry names where it goes", () => {
    const [m] = ts(colors({ a: { base: 1, modes: { theme: { dark: { $description: "x" } } } } }));
    expect(m!.problem).toBe("$description is not allowed here");
    expect(m!.fix).toContain("a token or a child in token form");
  });
  it("m5: no local or list where it can't be", () => {
    // an argument takes no join or local (step 72 section 4): the error is the argument's, naming the token form
    expect(at(ts(colors({ a: { ref: "colors.b", modifiers: [{ alpha: { join: [{ local: "x" }] } }] } })))).toEqual(["shape.no-branch colors.a.modifiers[0].alpha"]);
    expect(at(ts(colors({ a: { ref: "colors.b", modifiers: [{ alpha: { local: "x" } }] } })))).toEqual(["shape.no-branch colors.a.modifiers[0].alpha"]);
    expect(checkShape(valueForms("ts", "css").value, ["a", "b"]).map((m) => m.code)).toEqual(["shape.no-branch"]);
  });
  it("m9: a derivation over an external or a var names the route", () => {
    for (const v of [{ external: "colors.b", modifiers: [] }, { var: "--x", modifiers: [] }]) {
      const [m] = ts(colors({ a: v }));
      expect(m).toMatchObject({ code: "value.derivation-place", path: "colors.a.modifiers" });
      expect(m!.fix).toContain("its own token");
    }
  });
  it("m8: nodes are memoised per slot object, not per slot name", () => {
    const slot = { name: "Length" };
    expect(tokenNodes({ ...slot }, "ts").token).not.toBe(tokenNodes(slot, "ts").token);
    expect(tokenNodes(slot, "ts").token).toBe(tokenNodes(slot, "ts").token);
  });
  it("m10: token types reference the one Value type", () => {
    const d = emitTs([RawTheme]);
    expect(d).toMatch(/export type ColorToken = string \| readonly \[ColorBarePairItem, ColorBarePairItem\] \| ColorBareValue \| \{/); // the colour kind has its own value type (a bare number is no colour)
    expect(d).toMatch(/export type LengthToken = LengthValue \| \{/); // the length kind has its own value type too (step 77: a length string is checked)
  });
});

describe("8. emitters and agreement", () => {
  const inputs: unknown[] = [
    colors({ a: "#fff", b: { palette: "p", base: 1, hover: 2, modes: { theme: { dark: { base: 3, hover: 4 } } } } }),
    colors({ a: "{colors.b}" }),
    colors({ a: "{colors..b}" }),
    colors({ a: { literal: "{x}" } }),
    colors({ a: { ref: "colors.b", modifiers: [{ alpha: 0.5 }] } }),
    colors({ a: { ref: "colors.b", modifiers: [{ alhpa: 0.5 }] } }),
    colors({ a: { ref: "colors.b", base: 1 } }),
    colors({ a: { local: "x" } }),
    colors({ a: { join: [{ ref: "colors.b", modifiers: [] }] } }),
    colors({ a: { var: "x" } }),
    colors({ a: { base: 1, ladder: {} } }),
    colors({ a: { base: 1, hover: { base: 2, soft: 3 } } }),
    colors({ a: { base: 1, hover: { modes: {} } } }),
    colors({ action: { primary: { rest: 1, hover: 2 } } }),
    colors({ a: {}, j: { join: [] } }),
    colors({ a: { base: 1, $extensions: { figma: {} } } }),
    theme({ layout: { gutters: { base: 16, at: { md: 24 } } } }),
    theme({ components: { b: { variants: {} } } }),
    ...JSON_GOLDENS.map(readJson),
  ];
  it("the TS grammar emits; the JSON grammar's schema compiles strict and agrees with checkShape", () => {
    expect(() => emitTs([RawTheme])).not.toThrow();
    const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
    for (const d of inputs) expect({ d, ajv: validate(d) }).toEqual({ d, ajv: !json(d).some((m) => m.level === "error") });
  });
  it("every code this step emits is registered", () => {
    for (const code of ["ref.alias-in-ts", "ref.alias-form", "value.derivation-place", "value.local-place", "shape.empty"]) expect(CODES).toHaveProperty([code]);
  });
});
