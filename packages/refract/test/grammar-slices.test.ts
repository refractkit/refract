// M1.T1.S8 (part 1): defineSubsystem, the six slices, composition (A0008.1-3, A0002.5).
import { Ajv2020 } from "ajv/dist/2020.js";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { defineSubsystem, grammar, keys, rawThemeOf, token } from "../src/core/index";
import { checkShape, emitJsonSchema, emitTs, obj, opt, str } from "../src/core/schema/index";
import { RawTheme, RawThemeJson, SUBSYSTEMS } from "../src/subsystems/index";

/** Source files the no-branch rule reads: `.ts` and `.tsx`, not declaration files. */
const SOURCE = /(?<!\.d)\.tsx?$/;
const DOMAINS = "colors|layout|typography|borders|effects|animation";
/** A line (code only: a `//` comment does not count) that compares against, switches on or indexes by a domain name, in any quoting. */
const domainBranch = (line: string): boolean => {
  const code = line.replace(/\/\/.*$/, "");
  return new RegExp(`(===|!==|case|\\[|\\bin\\b)\\s*["'\`](${DOMAINS})["'\`]`).test(code) || new RegExp(`["'\`](${DOMAINS})["'\`]\\s*(===|!==|\\]|:|\\bin\\b)`).test(code);
};
const theme = (o: object) => ({ format: 2, ...o });
const ts = (d: unknown) => checkShape(RawTheme, d);
const json = (d: unknown) => checkShape(RawThemeJson, d);
const at = (ms: ReturnType<typeof ts>) => ms.map((m) => `${m.code} ${m.path}`);
const readJson = (f: string): unknown => JSON.parse(readFileSync(golden(...f.split("/")), "utf8"));

const JSON_GOLDENS = ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"];
const TS_GOLDENS = ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"];

const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const validateJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
/** The runtime check and Ajv over the emitted schema agree on a theme (as to ok / not ok). */
const agree = (d: unknown, source: "ts" | "json" = "ts") => {
  const run = source === "ts" ? ts : json;
  const validate = source === "ts" ? validateTs : validateJson;
  expect({ d, ajv: validate(d) }).toEqual({ d, ajv: !run(d).some((m) => m.level === "error") });
};

describe("1. goldens", () => {
  it("every golden theme passes unchanged, through the runtime check and Ajv", async () => {
    for (const f of JSON_GOLDENS) {
      expect({ f, m: json(readJson(f)) }).toEqual({ f, m: [] });
      expect({ f, ok: validateJson(readJson(f)) }).toEqual({ f, ok: true });
    }
    for (const f of TS_GOLDENS) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect({ f, m: ts(mod.default) }).toEqual({ f, m: [] });
      expect({ f, ok: validateTs(mod.default) }).toEqual({ f, ok: true });
    }
  });
});

describe("2. closed domains", () => {
  it("an unknown key in a closed domain is an error with the near hint", () => {
    const d = theme({ typography: { fontsize: 16 } });
    const [m, ...rest] = ts(d);
    expect(rest).toEqual([]);
    expect(m).toMatchObject({ code: "shape.unknown-key", path: "typography.fontsize" });
    expect(m!.fix).toContain('"fontSize"');
    expect(m!.problem).toContain("typography (keys: mixins, fontFamily, fontSize");
    agree(d);
    agree(d, "json");
  });
  it("a slot of another domain is unknown", () => {
    const d = theme({ layout: { shadow: { sm: 1 } } });
    expect(at(ts(d))).toEqual(["shape.unknown-key layout.shadow"]);
    agree(d);
    agree(d, "json");
  });
  it("colors keeps any name", () => {
    const d = theme({ colors: { anything: "#000" } });
    expect(ts(d)).toEqual([]);
    agree(d);
    agree(d, "json");
  });
  it("mixins read as mixins in every domain", () => {
    for (const k of SUBSYSTEMS.map((s) => s.key)) {
      const d = theme({ [k]: { mixins: { control: { css: { color: "red" } } } } });
      expect({ k, m: ts(d) }).toEqual({ k, m: [] });
      agree(d);
      agree(d, "json");
    }
  });
});

describe("3. keys per slot", () => {
  const cases: [string, object, boolean][] = [
    ["fontWeight takes no scale", { typography: { fontWeight: { base: 400, scale: "major-third" } } }, false],
    ["fontSize takes scale", { typography: { fontSize: { base: 16, scale: "major-third" } } }, true],
    ["spacing takes no ladder", { layout: { spacing: { base: 4, ladder: true } } }, false],
    ["a colour takes a ladder", { colors: { brand: { base: "#0a5", ladder: true } } }, true],
    ["style takes no unit", { borders: { style: { base: "solid", unit: "px" } } }, false],
    ["opacity takes no unit", { effects: { opacity: { base: 1, unit: "px" } } }, false],
    ["opacity takes scale", { effects: { opacity: { base: 1, scale: { lo: 0.5 } } } }, true],
  ];
  it.each(cases)("%s", (_n, o, ok) => {
    const d = theme(o);
    const ms = ts(d);
    expect(ms.filter((m) => m.level === "error").length === 0).toBe(ok);
    agree(d);
    agree(d, "json");
  });
  it("the failing key is named, with the slot and the slots that take it", () => {
    const one = (o: object) => ts(theme(o)).map((m) => [m.code, m.path, m.problem, m.fix]);
    const [w] = one({ typography: { fontWeight: { base: 400, scale: "major-third" } } });
    expect(w).toEqual(["name.reserved", "typography.fontWeight.scale", "fontWeight takes no scale", expect.stringContaining("fontSize, spacing")]);
    const [l] = one({ layout: { spacing: { base: 4, ladder: true } } });
    expect(l).toEqual(["name.reserved", "layout.spacing.ladder", "spacing takes no ladder", expect.stringContaining("colors")]);
    const [u] = one({ borders: { style: { base: "solid", unit: "px" } } });
    expect(u).toEqual(["name.reserved", "borders.style.unit", "style takes no unit", expect.any(String)]);
    // `at` is core's since M1.T1.S14: every slot takes it, so no slot is denied it
    expect(one({ effects: { shadow: { base: "none", at: { md: "none" } } } })).toEqual([]);
    // a colour token names the domain
    expect(one({ colors: { brand: { base: "#0a5", scale: 2 } } })[0]).toEqual(["name.reserved", "colors.brand.scale", "colors tokens take no scale", expect.stringContaining("fontSize")]);
    // the slots come from the composed slices: a seventh subsystem's slot that takes `scale` joins the list
    const motion = defineSubsystem({ key: "motion", schema: { speed: token("number", { extras: keys({ scale: "other" }) }), still: token("number") } });
    const T = rawThemeOf("ts", [motion]);
    const [m] = checkShape(T, theme({ motion: { still: { base: 1, scale: 2 } } }));
    expect(m).toMatchObject({ problem: "still takes no scale" });
    expect(m!.fix).toContain("speed");
  });
});

describe("4. the hook", () => {
  it("defineSubsystem throws for mixins, a $-key and a bad name", () => {
    expect(() => defineSubsystem({ key: "x", schema: { mixins: token("length") } })).toThrow(/mixins/);
    expect(() => defineSubsystem({ key: "x", schema: { $description: token("length") } })).toThrow(/\$description/);
    expect(() => defineSubsystem({ key: "x", schema: { "a.b": token("length") } })).toThrow(/slot name/);
    expect(() => defineSubsystem({ key: "bad key", schema: {} })).toThrow();
  });
  it("two subsystems with one key throw in rawThemeOf; so does a core key", () => {
    const a = defineSubsystem({ key: "motion", schema: { speed: token("number") } });
    expect(() => rawThemeOf("ts", [a, a])).toThrow(/share the key "motion"/);
    expect(() => rawThemeOf("ts", [defineSubsystem({ key: "components", schema: {} })])).toThrow(/top-level key/);
  });
  it("two slots of one kind whose keys differ compose, each with its own type names", () => {
    const a = defineSubsystem({ key: "one", schema: { a: token("number"), b: token("number", { extras: keys({ live: true }) }) } });
    const d = emitTs([rawThemeOf("ts", [a])]);
    expect(d).toMatch(/a\?: NumberToken/);
    expect(d).toMatch(/b\?: BToken/);
    expect(d).not.toMatch(/[A-Za-z]\dToken/);
  });
  it("two slots with one explicit name and different keys throw", () => {
    const a = defineSubsystem({ key: "one", schema: { a: token("number", { name: "N" }), b: token("number", { name: "N", extras: keys({ live: true }) }) } });
    expect(() => rawThemeOf("ts", [a])).toThrow(/distinct name/);
  });
  it("a slot with seedKeep must list that key as internal in its seed's settings object: a developer error otherwise", () => {
    const toy = (internal: string[]) =>
      defineSubsystem({ key: "toy", schema: { "*": token("colour", { seed: "ladder", seedKeep: "from", extras: () => ({ ladder: opt(obj({ a: opt(str()), from: opt(str()) }, { what: "a ladder", internal })) }) }) } });
    expect(() => rawThemeOf("ts", [...SUBSYSTEMS, toy([])])).toThrow(/seedKeep "from" must be listed in the `internal` keys of the settings object of the seed "ladder"/);
    expect(() => rawThemeOf("ts", [...SUBSYSTEMS, toy(["from"])])).not.toThrow();
  });
  it("a test subsystem composed beside the six adds its slot to the check, the .d.ts and the JSON Schema", () => {
    const motion = defineSubsystem({ key: "motion", schema: { speed: token("number") } });
    for (const source of ["ts", "json"] as const) {
      const T = rawThemeOf(source, [...SUBSYSTEMS, motion]);
      expect(checkShape(T, theme({ motion: { speed: 3 } }))).toEqual([]);
      expect(at(checkShape(T, theme({ motion: { sped: 3 } })))).toEqual(["shape.unknown-key motion.sped"]);
      expect(at(checkShape(T, theme({ motion: { speed: { base: 3, scale: 2 } } })))).toEqual(["name.reserved motion.speed.scale"]);
      const schema = emitJsonSchema(T) as { $defs: Record<string, { properties?: Record<string, unknown> }> };
      expect(Object.keys(schema.$defs["RawTheme"]!.properties!)).toContain("motion");
      expect(new Ajv2020({ strict: true, allErrors: true }).compile(schema)(theme({ motion: { speed: 3 } }))).toBe(true);
      expect(new Ajv2020({ strict: true, allErrors: true }).compile(schema)(theme({ motion: { sped: 3 } }))).toBe(false);
    }
    const dts = emitTs([rawThemeOf("ts", [...SUBSYSTEMS, motion])]);
    // step 78a: a domain is a named definition (`MotionDomain`), so a brand's entry and the child theme share it.
    expect(dts).toMatch(/motion\?: (\{|MotionDomain\b)/);
    expect(dts).toMatch(/speed\?: NumberToken/);
    // step 78b: `utilities.motion` is a family key now, so the domain is told apart by its type.
    expect(emitTs([RawTheme])).not.toMatch(/motion\?: (\{|MotionDomain\b)/);
  });
  it("the branch rule fires on every quoting and file kind it claims to cover", () => {
    const fires = (line: string): boolean => domainBranch(line);
    for (const q of ['"', "'", "`"]) {
      expect(fires(`if (x === ${q}colors${q}) {}`)).toBe(true);
      expect(fires(`case ${q}layout${q}:`)).toBe(true);
      expect(fires(`const m = { ${q}borders${q}: 1 }`)).toBe(true);
      expect(fires(`table[${q}effects${q}]`)).toBe(true);
      expect(fires(`${q}typography${q} in theme`)).toBe(true);
    }
    expect(fires('const label = "colors are nice"')).toBe(false);
    expect(fires("// if (x === 'colors') {}")).toBe(false);
    expect(SOURCE.test("a.ts")).toBe(true);
    expect(SOURCE.test("a.tsx")).toBe(true);
    expect(SOURCE.test("a.d.ts")).toBe(false);
  });
  it("core code and every adapter package hold no domain branch", () => {
    // core, and the `src` of every other package under packages/ (the adapters and tools; a package with no `src` yet has nothing to branch in)
    const packages = fileURLToPath(new URL("../..", import.meta.url));
    const roots = [fileURLToPath(new URL("../src/core", import.meta.url)), ...readdirSync(packages).filter((p) => p !== "refract" && p !== "theme-fixtures" && p !== "refract-migrate") /* migrate reads 0.1 themes, whose domains it must name (step 215a) */.map((p) => path.join(packages, p, "src"))].filter((d) => {
      try {
        return statSync(d).isDirectory();
      } catch {
        return false;
      }
    });
    expect(roots[0]).toMatch(/core$/);
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : SOURCE.test(f) ? [path.join(d, f)] : []));
    const hits: string[] = [];
    for (const root of roots)
      for (const f of walk(root)) {
        readFileSync(f, "utf8").split("\n").forEach((line, i) => {
          // Code only: a line comment does not count; a branch compares against or indexes by a domain name.
          if (domainBranch(line)) hits.push(`${path.relative(packages, f)}:${i + 1}: ${line.trim()}`);
        });
      }
    expect(hits).toEqual([]);
  });
});

describe("5. kinds (Q564)", () => {
  const both = (subs: Parameters<typeof rawThemeOf>[1]) =>
    (["ts", "json"] as const).map((source) => {
      const T = rawThemeOf(source, subs);
      const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(T));
      return (d: unknown): boolean => {
        const ok = !checkShape(T, d).some((m) => m.level === "error");
        expect({ d, ajv: validate(d) }).toEqual({ d, ajv: ok });
        return ok;
      };
    });
  it("an unknown kind throws at composition, naming it", () => {
    const s = defineSubsystem({ key: "x", schema: { a: token("lenght") } });
    expect(() => rawThemeOf("ts", [s])).toThrow(/x\.a: unknown kind "lenght" \(did you mean "length"\?\)/);
    expect(() => rawThemeOf("json", [s])).toThrow(/unknown kind "lenght"/);
  });
  it("a kind a subsystem declares checks the slots that name it", () => {
    const speed = { literal: grammar.literalOf({ string: (s) => grammar.keywordString(s, ["slow", "fast"], "a speed keyword"), numberFix: "write slow or fast" }) };
    const motion = defineSubsystem({ key: "motion", kinds: { speed }, schema: { fast: token("speed"), also: token("speed") } });
    for (const check of both([motion])) {
      expect(check(theme({ motion: { fast: "slow", also: { base: "fast", turbo: "slow" } } }))).toBe(true);
      expect(check(theme({ motion: { fast: "warp" } }))).toBe(false);
      expect(check(theme({ motion: { fast: 3 } }))).toBe(false);
      expect(check(theme({ motion: { fast: ["slow", "fast"] } }))).toBe(true);
      expect(check(theme({ motion: { fast: ["slow", "warp"] } }))).toBe(false);
    }
    // a kind of the subsystem's own is looked up before core's
    expect(rawThemeOf("ts", [defineSubsystem({ key: "m2", kinds: { length: { join: true } }, schema: { a: token("length") } })])).toBeDefined();
  });
  it("two slots of one kind with different keys compose (no distinct-name throw)", () => {
    const m = defineSubsystem({ key: "m", schema: { a: token("length", { extras: keys({ unit: ["px"] }) }), b: token("length", { extras: keys({ unit: ["em"] }) }) } });
    for (const check of both([m])) {
      expect(check(theme({ m: { a: { base: 1, unit: "px" }, b: { base: 1, unit: "em" } } }))).toBe(true);
      expect(check(theme({ m: { a: { base: 1, unit: "em" } } }))).toBe(false);
      expect(check(theme({ m: { b: { base: 1, unit: "px" } } }))).toBe(false);
    }
  });
  it("core's base kinds are colour, length, number and string, and name no domain", () => {
    for (const k of ["colour", "length", "number", "string"]) expect(() => rawThemeOf("ts", [defineSubsystem({ key: "m", schema: { a: token(k) } })])).not.toThrow();
  });
});
