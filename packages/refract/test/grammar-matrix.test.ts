// M1.T1.S10 (and 79b): the three readers of the grammar agree at every schema position (ADR 0002 decisions 2 and 11, Q525, Q574).
// Every leaf shape is put at every position, one theme per cell. The runtime check (checkShape) is the reference:
//   runtime <=> Ajv: equal verdicts, except JSON_SCHEMA_CANT (runtime-invalid, Ajv-valid: what a JSON Schema cannot say) and EMITTER_TODO.
//   TS ⊇ runtime: every runtime-valid cell compiles; a runtime-invalid cell that compiles needs a TS_LOOSER rule.
// A looser cell is covered by a rule on its first runtime error code. Every cell needs a rule and every rule a cell: nothing goes stale.
import { Ajv2020 } from "ajv/dist/2020.js";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { golden } from "@theme-registry/theme-fixtures";
import ts from "typescript";
import { beforeAll, describe, expect, it } from "vitest";
import { checkShape, emitJsonSchema } from "../src/core/schema/index";
import type { AnyNode } from "../src/core/schema/index";
import { CODES } from "../src/core/messages/codes";
import type { Code } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/message";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";

type Form = "ts" | "json";
type Cell = { id: string; theme: unknown };

const TYPES = fileURLToPath(new URL("../src/core/types/raw-theme.generated", import.meta.url));
const GOLDEN_SRC = ["theme.ts", "brand-blue.ts"];

// ---- the leaves: every shape a value can take -------------------------------------------------------------------
/** A reference as the form writes it: `{ ref }` in TS, DTCG's alias string in JSON (decision 7). */
const R = (f: Form): unknown => (f === "json" ? "{colors.x}" : { ref: "colors.x" });
const LEAVES: Record<string, (form: Form) => unknown> = {
  colour: () => "#fff",
  name: () => "a",
  number: () => 12,
  width: () => 768,
  length: () => "12px",
  badLength: () => "12pz",
  time: () => "200ms",
  true: () => true,
  null: () => null,
  pair: () => [600, 300],
  emptyList: () => [],
  emptyObject: () => ({}),
  ref: R,
  alias: () => "{colors.x}",
  refBadModifier: () => ({ ref: "colors.x", modifiers: [{ alpha: 2 }] }),
  join: (f) => ({ join: ["a", R(f)] }),
  var: () => ({ var: "--x" }),
  badVar: () => ({ var: "x" }),
  local: () => ({ local: "pad" }),
  step: () => ({ step: 300 }),
  literal: () => ({ literal: "x" }),
  shadowLayer: (f) => ({ offsetX: 0, offsetY: 2, blur: 4, color: R(f) }),
  tokenObject: () => ({ base: "#fff" }),
  entryObject: () => ({ base: "#fff", modes: { theme: { dark: "#000" } } }),
  stray: () => ({ stops: 1, base: "#fff" }),
  // the valid shapes of the positions that take nothing above
  alphaModifier: () => ({ alpha: 0.5 }),
  fluidRange: () => ({ to: "xl", base: 20 }),
  fluidRatio: () => ({ ratio: 1.3 }),
  fontUrl: () => "/fonts/inter.woff2",
  fontFace: () => ({ src: "/fonts/inter.woff2", weight: 400 }),
  fontFaceList: () => [{ src: "/fonts/inter.woff2" }],
  paletteToken: () => ({ palette: "blue", base: 300 }),
  transitionToken: () => ({ property: "opacity", duration: "200ms" }),
  modeValue: () => "size=sm", // step 84: name=value in a utility's modes
  axisValueSets: () => ({ sets: { tone: "x" } }), // step 84: sets in an axis value
  stateCondition: () => ({ state: "hover" }), // step 84: use in a when entry
  envCondition: () => ({ env: { dir: "rtl" } }),
  withinCondition: () => ({ within: { part: "root", aria: "busy" } }), // step 84b: sets reads within, never a state
};

// ---- the positions: where a leaf can sit ------------------------------------------------------------------------
const BASE = { format: 2, modes: { theme: ["light", "dark"], tone: ["x", "y"] } };
const FULL: Record<string, (v: unknown) => object> = {
  "colors token": (v) => ({ colors: { p: v } }),
  "fontWeight token": (v) => ({ typography: { fontWeight: v } }),
  "spacing token": (v) => ({ layout: { spacing: v } }),
  "shadow token": (v) => ({ effects: { shadow: v } }),
  "borders token": (v) => ({ borders: { width: v } }),
  "duration token": (v) => ({ animation: { duration: v } }),
  "fontWeight child": (v) => ({ typography: { fontWeight: { p: v } } }),
  "spacing child": (v) => ({ layout: { spacing: { p: v } } }),
  "shadow child": (v) => ({ effects: { shadow: { p: v } } }),
  "borders child": (v) => ({ borders: { width: { p: v } } }),
  base: (v) => ({ colors: { p: { base: v } } }),
  child: (v) => ({ colors: { p: { base: "#fff", c: v } } }),
  "colour on": (v) => ({ colors: { p: { base: "#fff", on: v } } }),
  "palette token": (v) => ({ colors: { p: { palette: "blue", base: v } } }),
  "mode entry": (v) => ({ colors: { p: { base: "#fff", modes: { theme: { dark: v } } } } }),
  "nested mode entry": (v) => ({ colors: { p: { base: "#fff", modes: { theme: { dark: { base: "#000", modes: { tone: { x: v } } } } } } } }),
  "when value": (v) => ({ colors: { p: { base: "#fff", when: [{ if: { at: "md" }, value: v }] } } }),
  "at value": (v) => ({ colors: { p: { base: "#fff", at: { md: v } } } }),
  "ladder pin": (v) => ({ colors: { p: { base: "#fff", ladder: { at: { 50: v } } } } }),
  modifier: (v) => ({ colors: { p: { ref: "colors.x", modifiers: [v] } } }),
  "transition duration": (v) => ({ animation: { transitions: { t: { property: "opacity", duration: v } } } }),
  "part css": (v) => ({ components: { m: { parts: { root: { css: { color: v } } } } } }),
  "part vars": (v) => ({ components: { m: { parts: { root: { vars: { pad: v } } } } } }),
  "state css": (v) => ({ components: { m: { parts: { root: { states: { hover: { css: { color: v } } } } } } } }),
  "axis value css": (v) => ({ components: { m: { axes: { kind: { a: { css: { color: v } } } }, parts: { root: {} } } } }),
  "axis part css": (v) => ({ components: { m: { axes: { kind: { a: { parts: { root: { css: { color: v } } } } } }, parts: { root: {} } } } }),
  "axis default": (v) => ({ components: { m: { axes: { kind: { $default: v, a: {}, b: {} } }, parts: { root: {} } } } }),
  "component when": (v) => ({ components: { m: { css: {}, when: [{ if: { state: "hover" }, css: { color: v } }] } } }),
  "component at": (v) => ({ components: { m: { css: {}, at: { md: { css: { color: v } } } } } }),
  "component mixin": (v) => ({ components: { mixins: { x: { css: { color: v } } } } }),
  "global element css": (v) => ({ globals: { elements: { body: { css: { color: v } } } } }),
  fluid: (v) => ({ typography: { fontSize: { base: 16, scale: "major-third", fluid: v } } }),
  "font face": (v) => ({ typography: { fontFaces: { Inter: v } } }),
  breakpoint: (v) => ({ breakpoints: { md: 768, tablet: v } }),
  "brand token": (v) => ({ brands: { b: { colors: { p: v } } } }),
  "brand child": (v) => ({ brands: { b: { colors: { p: { base: "#fff", c: v } } } } }),
  "utilities family": (v) => ({ utilities: { colors: v } }),
  "utility mode": (v) => ({ utilities: { colors: { modes: [v] } } }), // step 84 (G2)
  "brand fluid": (v) => ({ brands: { b: { typography: { fontSize: { fluid: v } } } } }), // step 84 (U1)
  "axis value": (v) => ({ components: { m: { axes: { kind: { a: v } }, parts: { root: {} } } } }), // step 84 (G1)
  "when use": (v) => ({ components: { m: { css: {}, when: [{ if: v, use: ["typography.mixins.text.nav"] }] } } }), // step 84 (A0004.3)
  "when sets": (v) => ({ components: { m: { css: {}, when: [{ if: v, sets: { tone: "x" } }] } } }), // step 84b (Q587a)
  "axis when sets": (v) => ({ components: { m: { axes: { kind: { a: { when: [{ if: v, sets: { tone: "x" } }] } } }, parts: { root: {} } } } }), // step 84b (Q587a)
};
const PARTIAL_LEAVES: Record<string, (form: Form) => unknown> = {
  null: () => null,
  step: () => ({ step: 300 }),
  bareStep: () => 300,
  string: () => "#fff",
  emptyObject: () => ({}),
  emptyList: () => [],
  new: () => ({ base: "#fff", $new: true }),
  replace: () => ({ base: "#fff", $replace: true }),
  newFalse: () => ({ base: "#fff", $new: false }),
  newOnly: () => ({ $new: true }),
  both: () => ({ base: "#fff", $new: true, $replace: true }),
  newContent: () => ({ css: { color: "red" }, $new: true }),
  replaceContent: () => ({ css: { color: "red" }, $replace: true }),
  newComponent: () => ({ parts: { root: { css: { color: "red" } } }, $new: true }),
  fluidRange: () => ({ to: "xl" }),
  axisValueSets: () => ({ sets: { tone: "x" } }),
  stateCondition: () => ({ state: "hover" }),
  envCondition: () => ({ env: { dir: "rtl" } }),
  withinCondition: () => ({ within: { part: "root", aria: "busy" } }), // step 84b: sets reads within, never a state
};
const PARTIAL: Record<string, (v: unknown) => object> = {
  "colors token": (v) => ({ colors: { p: v } }),
  child: (v) => ({ colors: { p: { base: "#fff", c: v } } }),
  "mode entry": (v) => ({ colors: { p: { base: "#fff", modes: { theme: { dark: v } } } } }),
  "brand token": (v) => ({ brands: { b: { colors: { p: v } } } }),
  "utilities family": (v) => ({ utilities: { colors: v } }),
  component: (v) => ({ components: { m: v } }),
  part: (v) => ({ components: { m: { parts: { root: v } } } }),
  mixin: (v) => ({ components: { mixins: { x: v } } }),
  "part css": (v) => ({ components: { m: { parts: { root: { css: { color: v } } } } } }),
  fluid: (v) => ({ typography: { fontSize: { fluid: v } } }),
  "axis value": (v) => ({ components: { m: { axes: { kind: { a: v } }, parts: { root: {} } } } }), // step 84 (G1, G3)
  "brand fluid": (v) => ({ brands: { b: { typography: { fontSize: { fluid: v } } } } }), // step 84 (U1)
  "when use": (v) => ({ components: { m: { css: {}, when: [{ if: v, use: ["typography.mixins.text.nav"] }] } } }), // step 84 (A0004.3)
  "when sets": (v) => ({ components: { m: { css: {}, when: [{ if: v, sets: { tone: "x" } }] } } }), // step 84b (Q587a)
  "axis when sets": (v) => ({ components: { m: { axes: { kind: { a: { when: [{ if: v, sets: { tone: "x" } }] } } }, parts: { root: {} } } } }), // step 84b (Q587a)
};

const cells = (positions: Record<string, (v: unknown) => object>, leaves: Record<string, (f: Form) => unknown>, form: Form): Cell[] =>
  Object.entries(leaves).flatMap(([ln, leaf]) => Object.entries(positions).map(([pn, put]) => ({ id: `${pn} <- ${ln}`, theme: { ...BASE, ...put(leaf(form)) } })));

// ---- the readers ------------------------------------------------------------------------------------------------
type Root = Parameters<typeof emitJsonSchema>[0];
const ajv = (node: Root) => new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(node));
const errorsOf = (node: AnyNode, theme: unknown): Message[] => checkShape(node, theme).filter((m) => m.level === "error");

type Row = { id: string; rt: boolean; aj: boolean; first: Message | undefined };
const rows = (node: Root, list: Cell[]): Row[] => {
  const v = ajv(node);
  return list.map((c) => {
    const errs = errorsOf(node, c.theme);
    return { id: c.id, rt: errs.length === 0, aj: v(c.theme) as boolean, first: errs[0] };
  });
};

type Typed = { id: string; theme: unknown; type: "RawTheme" | "RawThemePartial" };
/** The TS reader: every cell in one program, one `const` per line; returns the ids of the cells that fail to compile. */
const compile = (typed: Typed[]): { failed: Set<string>; extraErrors: string[]; ms: number } => {
  const t0 = Date.now();
  const dir = mkdtempSync(join(tmpdir(), "matrix-"));
  try {
    const file = join(dir, "cells.ts");
    // a child theme names its parent in TS (RawThemePartial requires `extends`, ADR 0001 d9): the cell gets one unless it writes its own
    const withParent = (c: Typed): unknown => (c.type === "RawThemePartial" && c.theme !== null && typeof c.theme === "object" && !Array.isArray(c.theme) ? { extends: "./parent.json", ...c.theme } : c.theme);
    const lines = typed.map((c, i) => `const c${i}: ${c.type} = ${JSON.stringify(withParent(c))};`);
    const header = [`import type { RawTheme, RawThemePartial } from ${JSON.stringify(TYPES)};`];
    writeFileSync(file, `${header.join("\n")}\n${lines.join("\n")}\nexport {};\n`);
    const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, skipLibCheck: true, types: [] });
    const failed = new Set<string>();
    const extraErrors: string[] = [];
    for (const d of ts.getPreEmitDiagnostics(program)) {
      // ts writes file names with forward slashes: compare resolved paths
      if (!d.file || d.start === undefined || resolve(d.file.fileName) !== resolve(file)) {
        extraErrors.push(ts.flattenDiagnosticMessageText(d.messageText, "\n"));
        continue;
      }
      const line = d.file.getLineAndCharacterOfPosition(d.start).line - header.length;
      const cell = typed[line];
      if (cell) failed.add(cell.id);
      else extraErrors.push(`line ${line}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
    }
    return { failed, extraErrors, ms: Date.now() - t0 };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

// ---- where the readers differ by design: rules, each reason written once -----------------------------------------
// A looser cell is classified by its first runtime error: the message code, and where several rules share a code, the problem
// text. Every cell needs a rule and every rule needs a cell, so a new cell of a known kind needs no edit and an unknown kind fails.
type Rule = { name: string; reason: string; codes: Code[]; problem?: RegExp };
const covers = (rule: Rule, m: Message): boolean => rule.codes.includes(m.code as Code) && (rule.problem === undefined || rule.problem.test(m.problem));

/** JSON_SCHEMA_CANT: runtime-invalid, Ajv-valid, and a JSON Schema cannot say it. */
const JSON_SCHEMA_CANT: Rule[] = [
  { name: "palette", codes: ["shape.wrong-form"], problem: /palette step needs/, reason: "a step or a number needs the palette of the role, which sits at another depth: the check reads siblings across depths, a schema cannot" },
  { name: "axis-default", codes: ["shape.wrong-form"], problem: /\$default .* is not one of the values/, reason: "an axis default must be one of the values listed beside it: a value of the data, which a schema cannot refer to" },
  { name: "same-width", codes: ["name.clash"], problem: /same width/, reason: "two breakpoints with one width, after the unit is read: arithmetic over sibling keys" },
  { name: "use-condition", codes: ["shape.wrong-form"], problem: /use sits under a state or under axis values/, reason: "use needs the condition accumulated from the entries and blocks around it to hold a state or only axis values: a schema reads one entry, not the ones around it" },
];
/** EMITTER_TODO: runtime-invalid, Ajv-valid, and a JSON Schema could say it, but the emitter does not yet. Empty. */
const EMITTER_TODO: Rule[] = [];

/** TS_LOOSER: runtime-invalid, compiles. The types are a superset by design (Q525, Q568), or a union is not written yet. */
// Order matters: the first rule that covers the first error wins, so the specific rules come before the index signature.
const TS_LOOSER: Rule[] = [
  { name: "palette", codes: ["shape.wrong-form"], problem: /palette step needs/, reason: "a step or a number needs the palette of the role: a rule across depths, runtime only" },
  { name: "use-condition", codes: ["shape.wrong-form"], problem: /use sits under a state or under axis values/, reason: "use in a when entry needs the accumulated condition to hold a state or only axis values (A0004.3, Q587): a rule across the entries around, the type keeps `if` and `use` independent" },
  { name: "sets-condition", codes: ["shape.wrong-form"], problem: /sets reads axis values and within/, reason: "sets in a when entry reads axis values and within, never a state (ADR 0003 d6, Q587a): a rule across the entry's two keys, the type keeps `if` and `sets` independent" },
  { name: "axis-default", codes: ["shape.wrong-form", "shape.no-branch", "name.invalid"], problem: /\$default|axis value|a name is|names have no dots/, reason: "an axis default must be one of the values listed beside it: a value of the data, the type is `string | number | true`" },
  { name: "same-width", codes: ["name.clash"], problem: /same width/, reason: "two breakpoints with one width, after the unit is read: runtime only" },
  { name: "string-pattern", codes: ["shape.pattern", "ref.alias-in-ts", "shape.old-spelling"], reason: "a patterned string (a length, a time, a keyword, a var name, a pin, an alias, a shadow's CSS string) is `string` in the types: the pattern is a runtime rule" },
  { name: "name-pattern", codes: ["name.invalid", "name.reserved"], reason: "a name's characters, and a reserved name, are runtime rules: a key is `string` in the types" },
  { name: "range", codes: ["shape.out-of-range"], reason: "a number's range or whole-number rule (an alpha, a weight, a step) is a runtime rule: the type is `number`" },
  { name: "count", codes: ["shape.empty"], reason: "an empty list, token or entry is a count: the types do not count" },
  { name: "pair-count", codes: ["shape.wrong-form"], problem: /light\/dark pair/, reason: "a pair's length is a runtime rule where the index signature admits a list" },
  { name: "markers", codes: ["name.clash", "shape.missing-key", "name.invalid", "shape.unknown-key", "shape.wrong-form"], problem: /\$new|\$replace|a brand changes token values only/, reason: "a marker's place, a lone marker, both markers, and a brand's null and markers: runtime rules over the child form's types (Q575)" },
  { name: "fluid-union", codes: ["shape.wrong-form"], problem: /no large end/, reason: "a fluid range needs base or ratio: the type keeps both optional (the union is not written yet)" },
  { name: "font-src", codes: ["value.relative-src"], problem: /the src .* is relative/, reason: "a font src must be absolute: `string` in the types" },
  { name: "index-signature", codes: ["shape.too-deep", "shape.unknown-key", "shape.missing-key", "shape.no-branch"], reason: "an index signature admits sibling key types: a token's or child's children, a mode entry's and a part's open keys; it must absorb $description and the metadata keys (Q568, Q525)" },
  { name: "local", codes: ["value.local-place"], reason: "local() is allowed only in a component's declarations: the types have `local` everywhere" },
];

const FULL_TS = cells(FULL, LEAVES, "ts");
const FULL_JSON = cells(FULL, LEAVES, "json");
const PART_TS = cells(PARTIAL, PARTIAL_LEAVES, "ts");
const PART_JSON = cells(PARTIAL, PARTIAL_LEAVES, "json");

type State = {
  scopes: [string, Row[], Cell[]][];
  tsRun: ReturnType<typeof compile>;
  ms: number;
};
let S: State;
beforeAll(() => {
  const t0 = Date.now();
  const scopes: State["scopes"] = [
    ["ts", rows(RawTheme, FULL_TS), FULL_TS],
    ["json", rows(RawThemeJson, FULL_JSON), FULL_JSON],
    ["ts partial", rows(RawTheme.partial(), PART_TS), PART_TS],
    ["json partial", rows(RawThemeJson.partial(), PART_JSON), PART_JSON],
  ];
  const tsRun = compile([
    ...FULL_TS.map((c) => ({ ...c, id: `full: ${c.id}`, type: "RawTheme" as const })),
    ...PART_TS.map((c) => ({ ...c, id: `partial: ${c.id}`, type: "RawThemePartial" as const })),
  ]);
  S = { scopes, tsRun, ms: Date.now() - t0 };
});

const positionOf = (id: string): string => id.slice(0, id.indexOf(" <- "));
const compiles = (scope: string, id: string): boolean => !S.tsRun.failed.has(`${scope.endsWith("partial") ? "partial" : "full"}: ${id}`);
/** The rule that covers a looser cell, by its first runtime error. */
const classify = (rules: Rule[], r: Row): Rule | undefined => (!r.first ? undefined : rules.find((x) => covers(x, r.first!)));

describe("grammar matrix", () => {
  it("every position has a valid and an invalid cell, in each form", () => {
    const bad: string[] = [];
    for (const [scope, list] of S.scopes) {
      const by = new Map<string, { ok: number; no: number }>();
      for (const r of list) {
        const c = by.get(positionOf(r.id)) ?? { ok: 0, no: 0 };
        if (r.rt) c.ok++;
        else c.no++;
        by.set(positionOf(r.id), c);
      }
      for (const [pos, c] of by) {
        if (c.ok === 0) bad.push(`${scope}: ${pos} has no valid cell`);
        if (c.no === 0) bad.push(`${scope}: ${pos} has no invalid cell`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("runtime <=> Ajv: JSON_SCHEMA_CANT and EMITTER_TODO cover the rest (exact)", () => {
    const wrong: string[] = [];
    const used = new Set<string>();
    for (const [scope, list] of S.scopes) {
      for (const r of list) {
        if (r.rt === r.aj) continue;
        const rule = !r.rt && r.aj ? classify([...JSON_SCHEMA_CANT, ...EMITTER_TODO], r) : undefined;
        if (rule) used.add(rule.name);
        else wrong.push(`${scope}: ${r.id}: runtime ${r.rt ? "valid" : "invalid"}, Ajv ${r.aj ? "valid" : "invalid"} (${r.first?.problem ?? "-"})`);
      }
    }
    expect(wrong).toEqual([]);
    expect([...JSON_SCHEMA_CANT, ...EMITTER_TODO].map((x) => x.name).filter((n) => !used.has(n))).toEqual([]);
  });

  it("TS ⊇ runtime: TS_LOOSER covers the rest (exact)", () => {
    expect(S.tsRun.extraErrors).toEqual([]);
    const wrong: string[] = [];
    const used = new Set<string>();
    for (const [scope, list] of S.scopes) {
      if (scope.startsWith("json")) continue;
      for (const r of list) {
        const ok = compiles(scope, r.id);
        if (r.rt && !ok) wrong.push(`${scope}: ${r.id}: runtime-valid but does not compile`);
        else if (!r.rt && ok) {
          const rule = classify(TS_LOOSER, r);
          if (rule) used.add(rule.name);
          else wrong.push(`${scope}: ${r.id}: runtime-invalid but compiles (${r.first?.code}: ${r.first?.problem})`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(TS_LOOSER.map((x) => x.name).filter((n) => !used.has(n))).toEqual([]);
  });

  it("the goldens pass all three readers (the TS ones as built data)", async () => {
    const t = (await import(pathToFileURL(golden("theme", "theme.ts")).href)) as { default: unknown };
    const b = (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)) as { default: unknown };
    const json = (f: string) => JSON.parse(readFileSync(golden("json", f), "utf8")) as unknown;
    // the TS goldens: runtime, Ajv on the TS schema, tsc against the generated types. The fixture builders are typed against
    // the P7 stand-in (looser than the generated types), so the compile check takes the built data as a literal (see the report: step 79b item 5).
    expect(errorsOf(RawTheme, t.default)).toEqual([]);
    expect(ajv(RawTheme)(t.default)).toBe(true);
    expect(errorsOf(RawTheme.partial(), b.default)).toEqual([]);
    expect(ajv(RawTheme.partial())(b.default)).toBe(true);
    const g = compile([
      { id: GOLDEN_SRC[0]!, theme: t.default, type: "RawTheme" },
      { id: GOLDEN_SRC[1]!, theme: b.default, type: "RawThemePartial" },
    ]);
    expect(g.failed.size).toBe(0);
    expect(g.extraErrors).toEqual([]);
    // the JSON goldens: runtime and Ajv on the JSON schema (the aliases are strings)
    expect(errorsOf(RawThemeJson, json("theme.json"))).toEqual([]);
    expect(ajv(RawThemeJson)(json("theme.json"))).toBe(true);
    expect(errorsOf(RawThemeJson.partial(), json("brand-blue.json"))).toEqual([]);
    expect(ajv(RawThemeJson.partial())(json("brand-blue.json"))).toBe(true);
  });

  it("every rule names registered codes, a reason and a name once", () => {
    const rules = [...JSON_SCHEMA_CANT, ...EMITTER_TODO, ...TS_LOOSER];
    for (const r of rules) {
      expect(r.reason.length).toBeGreaterThan(20);
      for (const c of r.codes) expect(Object.keys(CODES), `${r.name}: ${c}`).toContain(c);
    }
    for (const list of [JSON_SCHEMA_CANT, EMITTER_TODO, TS_LOOSER]) expect(new Set(list.map((r) => r.name)).size).toBe(list.length);
  });

  it("a pair says how many values it got", () => {
    const m = (v: unknown) => errorsOf(RawTheme, { ...BASE, typography: { fontWeight: { base: v } } }).map((x) => x.problem);
    expect(m([])).toContain("a light/dark pair has two values, got 0");
    expect(m([400])).toContain("a light/dark pair has two values, got 1");
    expect(m([400, 500, 600])).toContain("a light/dark pair has two values, got 3");
  });

  it("a ladder pin is a colour, never a reference (A0002 d9)", () => {
    const pin = (v: unknown) => errorsOf(RawTheme, { ...BASE, colors: { p: { base: "#fff", ladder: { at: { 50: v } } } } });
    expect(pin("#eee")).toEqual([]);
    expect(pin("{colors.x}").map((x) => x.problem)).toEqual(['"{colors.x}" is a reference, and a pin is a colour']);
    expect(pin({ ref: "colors.x" }).length).toBeGreaterThan(0);
  });

  it("prints the summary", () => {
    const n = (i: number) => S.scopes[i]![1].length;
    const valid = (i: number) => S.scopes[i]![1].filter((r) => r.rt).length;
    const all = S.scopes.flatMap(([, l]) => l);
    const ajvLoose = all.filter((r) => !r.rt && r.aj).length;
    const tsLoose = S.scopes.filter(([s]) => !s.startsWith("json")).flatMap(([s, l]) => l.filter((r) => !r.rt && compiles(s, r.id))).length;
    const byRule = (rules: Rule[], list: Row[]) => rules.map((x) => `${x.name} ${list.filter((r) => classify(rules, r)?.name === x.name).length}`).join(", ");
    console.info(
      `grammar matrix: ${n(0)} full + ${n(2)} partial TS cells, ${n(1)} full + ${n(3)} partial JSON cells; ` +
        `runtime-valid ${valid(0)} / ${valid(2)} / ${valid(1)} / ${valid(3)} (full TS / partial TS / full JSON / partial JSON); ` +
        `JSON_SCHEMA_CANT ${ajvLoose} cells (${byRule(JSON_SCHEMA_CANT, all.filter((r) => !r.rt && r.aj))}), EMITTER_TODO ${EMITTER_TODO.length} rules; ` +
        `TS_LOOSER ${tsLoose} cells (${byRule(TS_LOOSER, S.scopes.filter(([s]) => !s.startsWith("json")).flatMap(([s, l]) => l.filter((r) => !r.rt && compiles(s, r.id))))}); ` +
        `tsc ${S.tsRun.ms} ms; setup ${S.ms} ms`,
    );
    expect(all.length).toBeGreaterThan(0);
  });
});
