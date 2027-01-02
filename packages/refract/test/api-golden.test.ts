// Step 158 (M2.1.T1.S2, part B): the public API of `./adapter` and `./options` against its golden, `test/api/*.txt` (docs/output-interface-0.2.md, "The freeze at M2.1"). It reads the built package.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { beforeAll, describe, expect, it } from "vitest";
import { DIST, ENTRIES, apiLines, compare, format, parse, stale } from "./api-golden";
import type { Entry } from "./api-golden";

const REWRITE = "pnpm --filter @refractkit/core api:write";
const golden = (entry: string): URL => new URL(`api/${entry}.txt`, import.meta.url);
const header = (entry: string): string => `# The public API of @refractkit/core/${entry}. Written by \`${REWRITE}\`; do not edit.\n`;

describe("the public API golden", () => {
  beforeAll(() => {
    const old = stale();
    if (old !== undefined) throw new Error(old);
  });

  it.each(ENTRIES)("./%s is what the golden says", (entry) => {
    const built = apiLines(entry);
    if (process.env["API_GOLDEN"] === "write") writeFileSync(golden(entry), header(entry) + built.map((l) => `${format(l)}\n`).join(""));
    const { breaking, allowed } = compare(parse(readFileSync(golden(entry), "utf8")), built);
    expect(breaking, `./${entry} changed in a way that is BREAKING (a minor 0.x release with a migration note): a stable line removed or changed, or a new required member of a type authors write. Undo it, unless the freeze table allows it`).toEqual([]);
    expect(allowed, `./${entry} changed in a way that is allowed (an added line, or an experimental one): rewrite the golden with \`${REWRITE}\``).toEqual([]);
  });

  // the freeze table's experimental rows: everything else is stable
  it("marks experimental exactly the rows that stay experimental", () => {
    const lines = ENTRIES.flatMap((e) => parse(readFileSync(golden(e), "utf8")));
    const whole = new Set(lines.filter((l) => l.experimental && !/[.[]/.test(l.key)).map((l) => l.key));
    const marked = lines.filter((l) => l.experimental && !whole.has(l.key.split(/[.[]/)[0]!)).map((l) => l.key);
    const members = (type: string, names: string): string[] => names.split(" ").map((n) => `${type}.${n}`);
    expect([...new Set([...whole, ...marked])].sort()).toEqual([
      // the part queries, until the React Native adapter
      "PartContext", "PartEntry", "Resolved", ...members("Core", "entries resolve contexts mergeEntries"),
      // derivations, the floor, the raw theme and the tools' queries
      "AdapterFloor", "AdapterSpec.floor", "AdapterSpec.themePeers", "ColourCheck", "TokenInfo", ...members("PrintContext", "raw layers subpath strategy"), ...members("Core", "atomName checks tokenInfo uncovered twinsOf"),
      "ThemeModel.derivations", "DerivationCell", "DerivationFunction", "DerivationLadder", "DerivationResolved", "DerivationScale", "DerivationSeed", "DerivationToken", "Derivations",
      // until styled-components; until scoped themes print their rule changes
      "AdapterSpec.contract", "ScopeInfo", "ScopeCopy", ...members("ThemeModel", "scope scopes"),
      // CSS mechanics, until a second adapter that prints CSS
      "SurfaceSubjects", "Core.surfaceSubjects", ...members("Context", "tokens containerOrder nests"), ...members("Varying", "hash at suffix fallback unlisted"), "VaryingFallback", "VaryingUnlisted",
      "Owner.selector", ...members("ModeCommon", "pad padded flip generated"),
      // the build's message (`Edit` and `Suggestion` are reached from it alone, so they have no lines)
      "Message",
      // the option builder's workings
      ...members("NodeBase", "atomic reads generates pageWide hints check partial"), ...members("Prop", "missingEdit missingHint tsOptional tsRequired"),
      ...members("StrNode", "tag opts"), ...members("NumNode", "tag opts"), "BoolNode.tag", ...members("LitNode", "tag value"), ...members("OneOfNode", "tag values"), "UnknownNode.tag", "NilNode.tag",
      ...members("ArrNode", "tag item opts partial"), ...members("ObjNode", "tag props opts partial"), ...members("ChoiceNode", "tag cases opts partial"), ...members("DefNode", "tag name get partial"),
    ].sort());
  });
});

// each case changes a copy of a built declaration (in memory) and reads what the golden says of it
describe("what the golden calls breaking", () => {
  const change = (entry: Entry, path: string, from: string | RegExp, to: string): { breaking: string; allowed: string } => {
    const text = readFileSync(`${DIST}${path}`, "utf8");
    const next = text.replace(from, to);
    expect(next, `${String(from)} is not in ${path}`).not.toBe(text);
    const { breaking, allowed } = compare(parse(readFileSync(golden(entry), "utf8")), apiLines(entry, new Map([[`${DIST}${path}`, next]])));
    return { breaking: breaking.join("\n"), allowed: allowed.join("\n") };
  };
  const adapter = (from: string | RegExp, to: string) => change("adapter", "core/output/adapter.d.ts", from, to);
  const types = (from: string | RegExp, to: string) => change("adapter", "core/model/types.d.ts", from, to);
  const none = { breaking: "", allowed: "" };

  it("names a removed export, a removed member and a changed type", () => {
    expect(change("adapter", "adapter.d.ts", "isColor, ", "").breaking).toContain("removed: stable isColor |");
    expect(adapter("    fix?: string;\n", "").breaking).toContain("removed: stable ReportInput.fix |");
    expect(adapter("    prefix: string;", "    prefix: number;").breaking).toContain("changed: stable PrintContext.prefix | prefix: string;");
  });
  it("walks a type no entry exports, and fails on a name with no declaration", () => {
    expect(change("options", "core/schema/builder.d.ts", /\n {4}readonly __type\?: T;/, "").breaking).toContain("removed: stable NodeBase.__type |");
    expect(() => adapter("    prefix: string;", "    prefix: Missing;")).toThrow("PrintContext.prefix names Missing, which has no line");
  });
  it("takes a new member of an open union as an addition, and a removed one as breaking", () => {
    const added = types('"structural" | "utility"', '"structural" | "utility" | "atom"');
    expect(added.breaking).toBe("");
    expect(added.allowed).toContain('added: stable Owner.kind["atom"]');
    expect(types('"mixin" | "global"', '"global"').breaking).toContain('removed: stable Owner.kind["mixin"]');
    const role = adapter('role?: "derivations";', 'role?: "derivations" | "fonts";');
    expect(role.breaking).toBe("");
    expect(role.allowed).toContain('added: stable File.role["fonts"]');
    const node = types(/readonly kind: "ref";\n {4}readonly path: string;\n/, 'readonly kind: "ref";\n    readonly path: string;\n} | {\n    readonly kind: "clamp";\n');
    expect(node.breaking).toBe("");
    expect(node.allowed).toContain('added: stable Expr["clamp"]');
  });
  it("takes an added optional member of a type written in a union as an addition, and a required one as breaking", () => {
    const number = (more: string) => types(/readonly kind: "number";\n {4}readonly value: number;\n/, `readonly kind: "number";\n    readonly value: number;\n    ${more}\n`);
    expect(number("readonly precision?: { readonly places: number };")).toMatchObject({ breaking: "", allowed: expect.stringContaining('changed: stable TypedValue["number"]') });
    expect(number("readonly precision: number;").breaking).toContain('changed: stable TypedValue["number"]');
    expect(types(/readonly kind: "number";\n {4}readonly value: number;\n/, 'readonly kind: "number";\n    readonly value?: number;\n').breaking).toContain('changed: stable TypedValue["number"]');
  });
  it("does not read a parameter's name or a union's order", () => {
    expect(adapter("camel(s: string)", "camel(text: string)")).toEqual(none);
    expect(adapter('export type Cascade = "tokens" | "layers" | "resolve";', 'export type Cascade = "resolve" | "tokens" | "layers";')).toEqual(none);
  });
  it("takes an added optional parameter as an addition, and a required one as breaking", () => {
    const optional = adapter("unknown(member: unknown): never;", "unknown(member: unknown, at?: (x: string, y: string) => void): never;");
    expect(optional.breaking).toBe("");
    expect(optional.allowed).toContain("changed: stable Core.unknown |");
    expect(adapter("unknown(member: unknown): never;", "unknown(member: unknown, at: string): never;").breaking).toContain("changed: stable Core.unknown |");
  });
  it.each(["AdapterSpec<", "Capabilities ", "File ", "ReportInput "])("takes a new required member of %s as breaking, an optional one as an addition", (name) => {
    const opening = new RegExp(`(export interface ${name}[^{]*\\{)`);
    expect(adapter(opening, "$1\n    mustHave: boolean;").breaking).toContain(".mustHave | mustHave: boolean;");
    expect(adapter(opening, "$1\n    mayHave?: boolean;")).toMatchObject({ breaking: "" });
  });
});

describe("a dist older than src", () => {
  it("says build first", () => {
    const root = `${mkdtempSync(`${tmpdir()}/refract-api-`)}/`;
    for (const dir of ["src", "dist"]) mkdirSync(`${root}${dir}`);
    for (const f of ["src/a.ts", "dist/adapter.d.ts", "dist/options.d.ts"]) writeFileSync(`${root}${f}`, "");
    expect(stale(`${root}src/`, `${root}dist/`)).toBeUndefined();
    utimesSync(`${root}src/a.ts`, new Date(), new Date(Date.now() + 60_000));
    expect(stale(`${root}src/`, `${root}dist/`)).toContain("build first");
    rmSync(root, { recursive: true });
  });
});
