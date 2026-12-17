// Step 84: grammar fixes found by the examples check (83a): G1 sets in an axis value, G2 name=value in a utility's modes,
// G3 $new on an axis value, U1 fluid: null in a brand, and `use` in a `when` entry (A0004.3, Q375). Each is checked by the
// runtime check, the TS grammar's and the JSON grammar's schemas (Ajv), and the generated TS types (tsc, the end of the file).
import { Ajv2020 } from "ajv/dist/2020.js";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { checkShape, emitJsonSchema } from "../src/core/schema/index";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";

const theme = (o: object) => ({ format: 2, modes: { tone: ["neutral", "danger"], size: ["sm", "md"] }, ...o });
const errs = (g: Parameters<typeof checkShape>[0], d: unknown) => checkShape(g, d).filter((m) => m.level === "error");
const aTs = new Ajv2020({ strict: true, allErrors: true });
const vTs = aTs.compile(emitJsonSchema(RawTheme));
const vJson = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
const vPart = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme.partial()));
const css = { css: { color: "red" } };
const comp = (c: object) => theme({ components: { alert: { parts: { root: {}, label: {} }, ...c } } });
const alert = (c: object) => theme({ components: { alert: c } });

/** runtime (both forms) and the schemas say yes. */
const accepted = (d: object) => {
  expect(errs(RawTheme, d)).toEqual([]);
  expect(errs(RawThemeJson, d)).toEqual([]);
  expect(vTs(d)).toBe(true);
  expect(vJson(d)).toBe(true);
};
/** runtime (both forms) and, unless `schema` is false, the schemas say no; the messages as `code | path | problem | fix` lines. */
const rejected = (d: object, schema = true): string => {
  const m = errs(RawTheme, d);
  expect(m.length).toBeGreaterThan(0);
  expect(errs(RawThemeJson, d).length).toBeGreaterThan(0);
  // `schema: false`: a rule across the entries around, which a schema cannot read (the schemas are looser)
  expect(vTs(d)).toBe(!schema);
  expect(vJson(d)).toBe(!schema);
  return m.map((x) => `${x.code} | ${x.path} | ${x.problem} | ${x.fix}`).join("\n");
};

describe("G1: sets in an axis value (ADR 0003 d6, Q441)", () => {
  it("is allowed in an axis value's content, in a value-map, long and part-keyed form", () => {
    accepted(alert({ axes: { look: { plain: {}, urgent: { sets: { tone: "danger" } } } }, ...css }));
    accepted(comp({ axes: { look: { plain: {}, urgent: { parts: { label: { sets: { tone: "danger" } } } } } } }));
    accepted(alert({ axes: { look: { $default: "plain", plain: {}, urgent: { ...css, sets: { tone: "danger" }, states: { hover: css } } } }, ...css }));
  });
  it("is allowed in a when entry of an axis value, whose condition is a within read", () => {
    accepted(alert({ axes: { look: { urgent: { when: [{ if: { within: { part: "root", axis: { look: "plain" } } }, sets: { tone: "danger" } }] } } }, ...css }));
  });
  it("is still allowed on a part and in its when entry", () => {
    accepted(alert({ sets: { tone: "danger" }, ...css }));
    accepted(alert({ ...css, when: [{ if: { within: { part: "root", aria: "busy" } }, sets: { tone: "danger" } }] }));
  });
  it("never under a state (Q587a): direct, in within or has, or from a state block around it; nor under at, mode, env", () => {
    const sw = (c: object, extra: object = {}) => alert({ ...css, when: [{ if: c, sets: { tone: "danger" } }], ...extra });
    const inAxis = (c: object) => alert({ ...css, axes: { look: { u: { when: [{ if: c, sets: { tone: "danger" } }] } } } });
    for (const c of [{ state: "hover" }, { within: { part: "root", state: "hover" } }, { has: { part: "label", state: "hover" } }, { at: "md" }, { mode: { tone: "danger" } }, { env: { dir: "rtl" } }, { axis: { look: "u" }, state: "focus" }]) {
      for (const d of [sw(c), inAxis(c)]) {
        const m = rejected(d);
        expect(m).toContain("sets reads axis values and within, never a state or another condition");
        expect(m).toContain("within read");
      }
    }
    // the offending key is named
    expect(rejected(sw({ at: "md" }))).toContain('not under "at"');
    expect(rejected(sw({ within: { part: "root", state: "hover" } }))).toContain("a state inside within or has counts");
    // the enclosing entries and blocks count: a rule across entries, runtime only
    rejected(sw({ axis: { look: "u" } }, { when: [{ if: { state: "hover" }, when: [{ if: { within: { part: "root", aria: "busy" } }, sets: { tone: "danger" } }] }] }), false);
    // (a state block's own when takes no sets at all: unknown key, so a state block never wraps one)
    rejected(alert({ ...css, states: { hover: { when: [{ if: { axis: { look: "u" } }, sets: { tone: "danger" } }] } } }));
    rejected(alert({ ...css, when: [{ if: { at: "md" }, when: [{ if: { axis: { look: "u" } }, sets: { tone: "danger" } }] }] }), false);
    // axis values and within reads, in any nesting, pass
    accepted(sw({ axis: { look: "u" } }, { axes: { look: ["u"] } }));
    accepted(alert({ ...css, axes: { look: ["u"] }, when: [{ if: { within: { part: "root", axis: { look: "u" } } }, when: [{ if: { axis: { look: "u" } }, sets: { tone: "danger" } }] }] }));
  });
  it("stays an error in a state or a breakpoint block, and in a global element's axis value, naming the legal places", () => {
    const st = rejected(alert({ ...css, states: { hover: { sets: { tone: "danger" } } } }));
    expect(st).toContain("a mode change on hover would re-style the subtree on every pointer move");
    expect(st).toContain("a conditioned sets goes in a component's axis value");
    const bp = rejected(alert({ ...css, at: { md: { sets: { tone: "danger" } } } }));
    expect(bp).toContain("sets is not a key of a breakpoint's block");
    expect(bp).toContain("within read");
    const el = rejected(theme({ globals: { elements: { a: { name: "link", axes: { kind: { subtle: { sets: { tone: "danger" } } } } } } } }));
    expect(el).toContain("a conditioned sets goes in a component's axis value");
    expect(el).toContain("within read");
    expect(el).not.toContain("goes under parts");
  });
  it("an axis value in a component with no root part: sets of the root form needs a carrier", () => {
    // a rule across keys: runtime only, the schemas are looser
    const d = theme({ components: { menu: { parts: { a: {}, b: {} }, axes: { look: { u: { sets: { tone: "danger" } } } } } } });
    expect(errs(RawTheme, d).map((m) => m.problem)).toEqual([expect.stringContaining("root-form content of axis look (css, states, …)")]);
    expect(errs(RawThemeJson, d)).toHaveLength(1);
    accepted(theme({ components: { menu: { parts: { a: {}, b: {} }, axes: { look: { $part: "a", u: { sets: { tone: "danger" } } } } } } }));
  });
});

describe("G2: name=value in a utility's modes list (ADR 0007 d4, Q417)", () => {
  const u = (modes: unknown[]) => theme({ utilities: { spacing: { modes } } });
  it("is allowed beside bare values", () => {
    accepted(u(["dark", "compact", "size=sm"]));
    accepted(u(["size=sm"]));
    accepted(theme({ utilities: { colors: { modes: ["dark"], include: { properties: ["bg"] } } } }));
  });
  it("is refused when it is not one name, =, one value", () => {
    expect(rejected(u(["size="]))).toContain("not name=value");
    expect(rejected(u(["=sm"]))).toContain("not name=value");
    expect(rejected(u(["a=b=c"]))).toContain("not name=value");
    expect(rejected(u(["size=s m"]))).toContain("not name=value");
    expect(rejected(u(["size = sm"]))).toContain("not name=value");
    expect(rejected(u(["a.b"]))).toContain("names have no dots");
    expect(rejected(u(["size:sm"]))).toContain('write "size=sm"');
  });
  it("a child theme may write it too", () => {
    const d = { format: 2, extends: "./p.json", utilities: { spacing: { modes: ["size=sm"] } } };
    expect(errs(RawTheme.partial(), d)).toEqual([]);
    expect(vPart(d)).toBe(true);
  });
});

describe("G3: $new on an axis value (A0002 d11, Q463, Q401)", () => {
  const child = (v: unknown) => ({ format: 2, extends: "./p.json", components: { card: { axes: { tone: { outlined: v } } } } });
  it("a child theme marks an added value, or a replaced one", () => {
    for (const v of [{ $new: true, css: { borderWidth: 1 } }, { $replace: true, css: { borderWidth: 1 } }, { $new: true, parts: { root: css } }]) {
      expect(errs(RawTheme.partial(), child(v))).toEqual([]);
      expect(vPart(child(v))).toBe(true);
    }
  });
  it("a full theme refuses the marker with the fix", () => {
    const d = theme({ components: { card: { axes: { tone: { outlined: { $new: true, ...css } } }, ...css } } });
    expect(rejected(d)).toContain("only a child theme marks additions or replacements");
  });
  it("a lone marker adds a value with nothing of its own (Q587)", () => {
    for (const v of [{ $new: true }, { $replace: true }]) {
      expect(errs(RawTheme.partial(), child(v))).toEqual([]);
      expect(vPart(child(v))).toBe(true);
    }
  });
  it("on an axis value's part block the marker is refused, naming the value", () => {
    const d = child({ parts: { root: { $new: true, ...css } } });
    const m = errs(RawTheme.partial(), d).map((x) => x.problem);
    expect(m).toEqual(["$new goes on the axis value, not on its part block"]);
    expect(vPart(d)).toBe(false);
  });
  it("false and both markers are errors", () => {
    expect(errs(RawTheme.partial(), child({ $new: false, ...css })).length).toBeGreaterThan(0);
    expect(errs(RawTheme.partial(), child({ $new: true, $replace: true, ...css })).length).toBeGreaterThan(0);
    expect(vPart(child({ $new: true, $replace: true, ...css }))).toBe(false);
  });
  it("a $part list still holds only parts, a marker aside", () => {
    const d = { format: 2, extends: "./p.json", components: { card: { parts: { cell: {} }, axes: { wide: { $part: ["cell"], yes: { $new: true, parts: { cell: css } } } } } } };
    expect(errs(RawTheme.partial(), d)).toEqual([]);
  });
  it("as a value's name it is still not a value", () => {
    expect(rejected(theme({ components: { card: { ...css, axes: { tone: { $new: {}, a: {} } } } } }))).toContain("markers go on a token, a token child, a component, a part, a mixin or an axis value");
  });
});

describe("U1: fluid: null in a brand (A0002 d6, Q478, Q585)", () => {
  const brand = (b: object) => theme({ brands: { roomy: b } });
  const fs = { typography: { fontSize: { fluid: null } } };
  it("removes a scale's fluid", () => {
    accepted(brand(fs));
    accepted(brand({ layout: { spacing: { fluid: null } } }));
    accepted(brand({ layout: { spacing: { fluid: null, base: 8 } } }));
  });
  it("any other null in a brand stays an error (Q575)", () => {
    expect(rejected(brand({ colors: { brand: null } }))).toContain("a brand changes token values only");
    rejected(brand({ typography: { fontSize: { base: null } } }));
    rejected(brand({ typography: { fontSize: { fluid: { to: "xl", base: null } } } }));
    expect(rejected(brand({ layout: { spacing: { md: null } } }))).toContain("a brand changes token values only");
  });
  it("only where the grammar has a fluid field: not a token named fluid (Q575, Q587)", () => {
    for (const b of [{ colors: { fluid: null } }, { colors: { brand: { fluid: null } } }, { layout: { aspectRatio: { fluid: null } } }, { layout: { spacing: { md: { fluid: null } } } }]) {
      const m = rejected(brand(b));
      expect(m.length).toBeGreaterThan(0);
    }
    expect(rejected(brand({ colors: { fluid: null } }))).toContain("a brand changes token values only");
    expect(rejected(brand({ colors: { brand: { fluid: null } } }))).toContain("a brand changes token values only");
  });
  it("in a mode entry of a scaled length slot too", () => {
    accepted(brand({ layout: { spacing: { modes: { size: { sm: { fluid: null } } } } } }));
    accepted(brand({ typography: { fontSize: { modes: { size: { sm: { modes: { tone: { x: { fluid: null } } } } } } } } }));
    rejected(brand({ colors: { brand: { modes: { size: { sm: { fluid: null } } } } } }));
  });
  it("markers stay errors beside it", () => {
    rejected(brand({ typography: { fontSize: { fluid: null, $new: true } } }));
  });
  it("a child theme's brands take it too", () => {
    const d = { format: 2, extends: "./p.json", brands: { roomy: fs } };
    expect(errs(RawTheme.partial(), d)).toEqual([]);
    expect(vPart(d)).toBe(true);
  });
});

describe("use in a when entry (A0004.3, Q375)", () => {
  const w = (ifc: object, extra: object = {}) => alert({ ...css, axes: { type: ["nav", "tab"], tone: ["a", "b"] }, when: [{ if: ifc, use: ["typography.mixins.text.nav"], ...extra }] });
  it("is allowed under a state, a state with a mode, an axis, and a within that reads a state", () => {
    accepted(w({ state: "hover" }));
    accepted(w({ state: ["hover", "focus"] }));
    accepted(w({ mode: { tone: "danger" }, state: "hover" }));
    accepted(w({ axis: { type: "nav" } }));
    accepted(w({ axis: { type: "nav", tone: "a" } }));
    accepted(w({ within: { part: "root", state: "hover" } }));
    accepted(w({ state: "hover", at: "md" }));
    accepted(w({ has: { part: "label", state: "hover" } }));
  });
  it("is an error under at, mode, env, container, data, aria, within and has without a state (a rule across entries: runtime only)", () => {
    for (const c of [{ at: "md" }, { mode: { tone: "danger" } }, { env: { dir: "rtl" } }, { container: { card: "md" } }, { data: "open" }, { aria: "busy" }, { within: { part: "root", axis: { type: "nav" } } }, { has: { part: "label", aria: "busy" } }, { axis: { type: "nav" }, at: "md" }]) {
      const m = rejected(w(c), false);
      expect(m).toContain("use sits under a state or under axis values only");
      expect(m).toContain('write the state form: when: [{ if: { state: "hover" }');
      expect(m).toContain("put the mixin on the part");
    }
  });
  it("the message names the offending key and the use path", () => {
    expect(errs(RawTheme, w({ at: "md" })).map((m) => m.path)).toEqual(["components.alert.when[0].use"]);
    expect(errs(RawTheme, w({ axis: { type: "nav" }, env: { dir: "rtl" } })).map((m) => m.problem)).toEqual(['use sits under a state or under axis values only, not under "env" (the condition, with the entries and blocks around it, holds "axis", "env")']);
  });
  it("the condition is the accumulated one: nesting order does not change legality (Q587)", () => {
    const nu = ["typography.mixins.text.nav"];
    const flat = alert({ ...css, when: [{ if: { state: "hover", at: "md" }, use: nu }] });
    const atThenState = alert({ ...css, when: [{ if: { at: "md" }, when: [{ if: { state: "hover" }, use: nu }] }] });
    const stateThenAt = alert({ ...css, when: [{ if: { state: "hover" }, when: [{ if: { at: "md" }, use: nu }] }] });
    for (const d of [flat, atThenState, stateThenAt]) accepted(d);
    // a state block around it holds a state too; an at block does not
    accepted(alert({ ...css, states: { hover: { when: [{ if: { at: "md" }, use: nu }] } } }));
    rejected(alert({ ...css, at: { md: { when: [{ if: { env: { dir: "rtl" } }, use: nu }] } } }), false);
    // axis values alone pass in any nesting; with at they do not, flat or nested
    accepted(alert({ ...css, axes: { type: ["nav"], tone: ["a"] }, when: [{ if: { axis: { type: "nav" } }, when: [{ if: { axis: { tone: "a" } }, use: nu }] }] }));
    rejected(alert({ ...css, axes: { type: ["nav"] }, when: [{ if: { at: "md" }, when: [{ if: { axis: { type: "nav" } }, use: nu }] }] }), false);
    rejected(alert({ ...css, axes: { type: ["nav"] }, when: [{ if: { axis: { type: "nav" }, at: "md" }, use: nu }] }), false);
  });
  it("an entry without use needs no state", () => {
    accepted(alert({ ...css, when: [{ if: { at: "md" }, css: { color: "blue" } }] }));
  });
  it("applies in a pseudo-less place that holds use: a mixin, a global element, a part of a one-part axis value", () => {
    const mx = rejected(theme({ components: { mixins: { m: { css: {}, when: [{ if: { at: "md" }, use: ["components.mixins.n"] }] } } } }), false);
    expect(mx).toContain("put the mixin in the mixin's own use list");
    accepted(theme({ components: { mixins: { m: { css: {}, when: [{ if: { state: "hover" }, use: ["components.mixins.n"] }] } } } }));
    rejected(theme({ colors: { mixins: { m: { css: {}, when: [{ if: { at: "md" }, use: ["colors.mixins.n"] }] } } } }), false);
    const el = rejected(theme({ globals: { elements: { a: { css: {}, when: [{ if: { at: "md" }, use: ["colors.mixins.n"] }] } } } }), false);
    expect(el).toContain("put the mixin on the element");
    expect(el).not.toContain("on the part");
    accepted(theme({ globals: { elements: { a: { css: {}, when: [{ if: { state: "hover" }, use: ["colors.mixins.n"] }] } } } }));
    rejected(alert({ ...css, axes: { look: { a: { when: [{ if: { at: "md" }, use: ["colors.mixins.n"] }] } } } }), false);
    accepted(alert({ ...css, axes: { look: { a: { when: [{ if: { state: "hover" }, use: ["colors.mixins.n"] }] } } } }));
  });
  it("in a child theme the entry keeps the rule, and removal needs no use", () => {
    const c = (e: object) => ({ format: 2, extends: "./p.json", components: { alert: { when: [e] } } });
    expect(errs(RawTheme.partial(), c({ if: { state: "hover" }, use: ["typography.mixins.text.nav"] }))).toEqual([]);
    expect(errs(RawTheme.partial(), c({ if: { at: "md" }, use: ["typography.mixins.text.nav"] })).length).toBeGreaterThan(0);
    expect(vPart(c({ if: { state: "hover" }, use: ["typography.mixins.text.nav"] }))).toBe(true);
    expect(errs(RawTheme.partial(), c({ if: { at: "md" }, remove: true }))).toEqual([]);
    expect(vPart(c({ if: { at: "md" }, remove: true }))).toBe(true);
  });
});

describe("the generated types read the same cells (tsc)", () => {
  const TYPES = fileURLToPath(new URL("../src/core/types/raw-theme.generated", import.meta.url));
  const cells: [string, "RawTheme" | "RawThemePartial", unknown, boolean][] = [
    ["G1 sets in an axis value", "RawTheme", alert({ axes: { look: { urgent: { sets: { tone: "danger" } } } }, ...css }), true],
    ["G1 sets in an axis part block", "RawTheme", comp({ axes: { look: { urgent: { parts: { label: { sets: { tone: "danger" } } } } } } }), true],
    ["G1 sets in an axis value's when", "RawTheme", alert({ axes: { look: { u: { when: [{ if: { within: { part: "root", aria: "busy" } }, sets: { tone: "danger" } }] } } }, ...css }), true],
    ["G1 sets in a state block", "RawTheme", alert({ ...css, states: { hover: { sets: { tone: "danger" } } } }), false],
    ["G2 name=value", "RawTheme", theme({ utilities: { spacing: { modes: ["dark", "size=sm"] } } }), true],
    ["G3 $new on an axis value", "RawThemePartial", { format: 2, extends: "./p.json", components: { card: { axes: { tone: { outlined: { $new: true, ...css } } } } } }, true],
    ["G3 $new on an axis value in a full theme", "RawTheme", theme({ components: { card: { axes: { tone: { outlined: { $new: true, ...css } } }, ...css } } }), false],
    ["U1 fluid: null in a brand", "RawTheme", theme({ brands: { roomy: { typography: { fontSize: { fluid: null } } } } }), true],
    ["use under a state in a when", "RawTheme", alert({ ...css, when: [{ if: { state: "hover" }, use: ["typography.mixins.text.nav"] }] }), true],
  ];
  it("compiles the accepted cells and the refused ones the types state", () => {
    const dir = mkdtempSync(join(tmpdir(), "fix84-"));
    try {
      const file = join(dir, "cells.ts");
      const header = `import type { RawTheme, RawThemePartial } from ${JSON.stringify(TYPES)};`;
      writeFileSync(file, `${header}\n${cells.map(([, t, d], i) => `const c${i}: ${t} = ${JSON.stringify(d)};`).join("\n")}\nexport {};\n`);
      const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, skipLibCheck: true, types: [] });
      const failed = new Set<number>();
      for (const d of ts.getPreEmitDiagnostics(program)) {
        if (d.file && d.start !== undefined && resolve(d.file.fileName) === resolve(file)) failed.add(d.file.getLineAndCharacterOfPosition(d.start).line - 1);
      }
      expect(cells.map(([n, , , ok], i) => `${n}: ${failed.has(i) ? "fails" : "compiles"}${ok === !failed.has(i) ? "" : " (UNEXPECTED)"}`).filter((x) => x.includes("UNEXPECTED"))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
