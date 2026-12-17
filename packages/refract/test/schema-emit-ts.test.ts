import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { arr, atomic, def, emitTs, lit, num, obj, opt, req, SchemaEmitError, str } from "../src/core/schema/index";
import { RawTheme, RawThemePartial, validTheme } from "./schema/p7-grammar";

const emitted = () => emitTs([RawTheme, RawThemePartial], { input: [RawTheme, RawThemePartial] });
const names = (s: string) => [...s.matchAll(/^export type (\w+) = /gm)].map((m) => m[1]!);
/** The text of one `export type`, from its `=` to the next definition (its own JSDoc line excluded). */
const line = (s: string, n: string) => {
  const at = s.indexOf(`export type ${n} = `);
  const next = s.indexOf("\nexport type ", at + 1);
  return s.slice(at, next < 0 ? undefined : next).replace(/\n\/\*\*[^\n]*$/, "");
};
/** The top-level members of an object type's text: [name, optional]. */
const members = (body: string) => [...body.matchAll(/^ {2}(?:\/\*\*[^\n]*\n {2})?("?[\w$-]+"?)(\?)?: /gm)].map((m) => [m[1], m[2] === "?"] as const);

describe("1. named types", () => {
  const out = emitted();
  it("writes each named type once", () => {
    for (const n of ["TokenColour", "Colour", "RawTheme", "RawThemeInput", "RawThemePartial", "RawThemePartialInput"]) expect(out).toContain(`export type ${n} = `);
    const all = names(out);
    expect(new Set(all).size).toBe(all.length);
    expect(all[0]).toBe("RawTheme");
    expect(all.indexOf("RawThemeInput")).toBe(all.indexOf("RawTheme") + 1);
    expect(out.endsWith("\n")).toBe(true);
  });
  it("format, optional keys and atomic defs", () => {
    expect(line(out, "RawTheme")).toContain("format: 2");
    expect(line(out, "RawThemeInput")).toContain("format?: 2");
    expect(line(out, "RawThemePartial")).toContain("format: 2");
    const top = members(line(out, "RawThemePartial"));
    expect(top.length).toBeGreaterThan(2);
    for (const [k, optional] of top) expect(optional).toBe(k === "format" ? false : true);
    for (const n of ["Ref", "Modifier", "External", "Colour", "LadderPin"]) {
      expect(names(out)).toContain(n);
      expect(names(out)).not.toContain(`${n}Partial`);
    }
    expect(line(out, "RawThemePartial")).toContain("colors?: DomainColourPartial");
  });
  it("is deterministic", () => expect(emitted()).toBe(out));
});

describe("2. it type-checks and means what the check means", () => {
  const theme = JSON.stringify(validTheme(), null, 2);
  const { format: _f, ...noFormat } = validTheme();
  const probe = `
const a: RawTheme = ${theme};
const b: RawThemeInput = ${JSON.stringify(noFormat)};
const c: RawThemePartial = { format: 2, colors: { red: null } };
const cc: RawThemePartialInput = { colors: { red: null } };
// @ts-expect-error format is required
const f1: RawTheme = ${JSON.stringify(noFormat)};
// @ts-expect-error a token base is a string
const f2: RawTheme = { format: 2, colors: { red: { base: [255, 0, 0] } } };
// @ts-expect-error unknown top-level key
const f3: RawTheme = { format: 2, nope: 1 };
// @ts-expect-error alpha is a number
const f4: RawTheme = { format: 2, colors: { red: { base: { ref: "x", modifiers: [{ alpha: "x" }] } } } };
// @ts-expect-error null is partial-only
const f5: RawTheme = { format: 2, colors: { red: null } };
// @ts-expect-error a partial needs format
const g1: RawThemePartial = { colors: { red: null } };
// @ts-expect-error unknown top-level key in a partial
const g2: RawThemePartial = { format: 2, nope: 1 };
// @ts-expect-error a reference with a base
const h1: RawTheme = { format: 2, colors: { red: { ref: "a", base: "#f00" } } };
// @ts-expect-error a reference with an external
const h2: RawTheme = { format: 2, colors: { red: { ref: "a", external: "b" } } };
// @ts-expect-error a modifier with two functions
const h3: RawTheme = { format: 2, colors: { red: { base: { ref: "a", modifiers: [{ alpha: 0.5, shift: 2 }] } } } };
export { a, b, c, cc, f1, f2, f3, f4, f5, g1, g2, h1, h2, h3 };
`;
  it("compiles with zero diagnostics", () => {
    const dir = mkdtempSync(join(tmpdir(), "emit-ts-"));
    try {
      const file = join(dir, "probe.ts");
      writeFileSync(file, `${emitted()}${probe}`);
      const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
      const diags = ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
      expect(diags).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("3. dedupe and clash", () => {
  it("atomic(X) and X print one X", () => {
    const X = def("X", () => obj({ a: str() }));
    const R = def("R", () => obj({ p: X, q: atomic(X) }));
    expect(names(emitTs([R]))).toEqual(["R", "X"]);
  });
  it("two defs with one name and different bodies throw", () => {
    const R = def("R", () => obj({ p: def("Y", () => str()), q: def("Y", () => obj({}, {})) }));
    expect(() => emitTs([R])).toThrow(SchemaEmitError);
    expect(() => emitTs([R])).toThrow('"Y"');
  });
  it("two defs with one name and the same body print one", () => {
    const R = def("R", () => obj({ p: def("Z", () => str()), q: def("Z", () => str()) }));
    expect(names(emitTs([R]))).toEqual(["R", "Z"]);
  });
  it("a tsOptional prop below the root's top object throws", () => {
    const R = def("R", () => obj({ inner: obj({ f: req(lit(2), undefined, { tsOptional: true }) }) }));
    expect(() => emitTs([R])).toThrow(/tsOptional is only allowed on a root's own keys/);
  });
  it("recursion works", () => {
    const N: ReturnType<typeof def> = def("N", () => obj({ next: opt(N), kids: opt(arr(N)) }));
    expect(emitTs([N])).toBe("export type N = {\n  next?: N;\n  kids?: readonly N[];\n};\n");
  });
});

describe("4. partialProps and rest.near show", () => {
  const G = def("G", () => obj({ ladder: opt(str()) }, { partialProps: { $replace: opt(lit(true)) }, rest: { key: str(), value: str(), near: ["ladder"] } }));
  const P = G.partial();
  it("shows $replace in the partial only", () => {
    const out = emitTs([G, P]);
    expect(line(out, "G")).not.toContain("$replace");
    expect(line(out, "GPartial")).toContain("$replace?: true;");
    expect(line(out, "G")).toContain("warns: ladder.");
    expect(line(out, "GPartial")).toContain("warns: ladder.");
  });
  it("rest type includes the props and undefined", () => {
    expect(line(emitTs([G]), "G")).toContain("[k: string]: string | undefined;");
  });
});

describe("emitTs: a clash met inside the first body", () => {
  it("throws once the first body is done", () => {
    const inner = def("W", () => obj({ a: num() }));
    const W = def("W", () => obj({ w: opt(str()), x: opt(inner) }));
    expect(() => emitTs([W])).toThrow(SchemaEmitError);
  });
});

describe("5. Q524 to Q527: never keys, layout, prose, names", () => {
  const out = emitted();
  it("the other branches' keys are never", () => {
    expect(line(out, "Colour")).toContain("Ref & { external?: never }");
    expect(line(out, "Colour")).toContain("External & { ref?: never }");
    expect(line(out, "Modifier")).toContain("shift?: never;");
    expect(line(out, "TokenColour")).toContain("ref?: never;");
  });
  it("is multi-line with the choice's prose as a JSDoc line", () => {
    expect(line(out, "TokenColour").split("\n").length).toBeGreaterThan(5);
    expect(out).toContain("/** a colour string, { ref } or { external }, or a token object */\nexport type TokenColour = ");
    expect(out).toContain("add format: 2 (refract check --fix)");
  });
  it("an empty object is Record<string, never>", () => {
    expect(emitTs([def("E", () => obj({}))])).toBe("export type E = Record<string, never>;\n");
  });
  it("def names must be identifiers, not keywords or built-in types", () => {
    for (const n of ["Bad-Name", "string", "A/B", "class"]) expect(() => emitTs([def(n, () => str())])).toThrow(SchemaEmitError);
  });
  it("an input root outside roots throws", () => {
    expect(() => emitTs([RawTheme], { input: [RawThemePartial] })).toThrow(/not in roots/);
  });
});
