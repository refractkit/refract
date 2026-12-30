// The public API of `./adapter` and `./options` as text, one line per export and per member of an interface, read from the built declarations (`dist/*.d.ts`) with the TypeScript compiler. `api-golden.test.ts` holds it.
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
export const ENTRIES = ["adapter", "options"] as const;
export type Entry = (typeof ENTRIES)[number];

/** A line of the golden: `<status> <key> | <declaration>`. */
export interface Line {
  experimental: boolean;
  key: string;
  text: string;
}
export const format = (l: Line): string => `${l.experimental ? "experimental" : "stable"} ${l.key} | ${l.text}`;
export const parse = (text: string): Line[] =>
  text.split("\n").filter((l) => l !== "" && !l.startsWith("#")).map((l) => {
    const m = /^(stable|experimental) (.+?) \| (.*)$/.exec(l);
    if (m === null) throw new Error(`not a golden line: ${l}`);
    return { experimental: m[1] === "experimental", key: m[2]!, text: m[3]! };
  });

// types an adapter writes that no entry exports by name: their members are part of the surface all the same
const UNEXPORTED: Record<Entry, readonly string[]> = { adapter: ["CodeDeclaration", "CodeDeclarations", "NameOptionsOf", "OptionsOf", "Level", "Edit", "Suggestion", "Bps"], options: [] };
// a list that grows in any release: one line per element, so a new one is an added line and a removed one is named
const BY_ELEMENT = ["FIRST_PARTY_KINDS"];

const printer = ts.createPrinter({ removeComments: true });
const options: ts.CompilerOptions = { noLib: true, types: [], module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ESNext };

const isExperimental = (node: ts.Node): boolean => ts.getJSDocTags(node).some((t) => t.tagName.text === "experimental");
const print = (node: ts.Node): string =>
  printer.printNode(ts.EmitHint.Unspecified, node, node.getSourceFile()).replace(/\s+/g, " ").replace(/^(export )?(declare )?/, "").trim();

/** The lines of one entry, sorted by key. `overrides` replaces declaration files by path (for the test that changes them). */
export function apiLines(entry: Entry, overrides: ReadonlyMap<string, string> = new Map()): Line[] {
  const host = ts.createCompilerHost(options, true);
  const read = host.readFile.bind(host);
  host.readFile = (f) => overrides.get(f) ?? read(f);
  const file = `${DIST}${entry}.d.ts`;
  const program = ts.createProgram([file], options, host);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  if (source === undefined) throw new Error(`${file} is not there: build the package first`);
  const resolved = (s: ts.Symbol): ts.Symbol => (s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s);
  const exported = checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).map((s) => [s.name, resolved(s)] as const);
  for (const name of UNEXPORTED[entry]) {
    const found = program.getSourceFiles().flatMap((f) => f.statements).find((n) => (ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) && n.name.text === name) as ts.InterfaceDeclaration | undefined;
    if (found === undefined) throw new Error(`${name} is in no declaration file`);
    exported.push([name, checker.getSymbolAtLocation(found.name)!]);
  }
  const lines: Line[] = [];
  for (const [name, symbol] of exported) {
    const declarations = symbol.declarations ?? [];
    if (declarations.length === 0) throw new Error(`${name} has no declaration: a built file it comes from is missing`);
    const experimental = declarations.some(isExperimental);
    const members = new Map<string, { experimental: boolean; texts: string[] }>();
    const add = (key: string, text: string, marked: boolean): void => {
      const held = members.get(key) ?? { experimental: marked, texts: [] };
      held.texts.push(text);
      members.set(key, held);
    };
    for (const d of declarations) {
      const literal = ts.isInterfaceDeclaration(d) ? d.members : ts.isTypeAliasDeclaration(d) && ts.isTypeLiteralNode(d.type) ? d.type.members : undefined;
      if (literal !== undefined) {
        const named = d as ts.InterfaceDeclaration | ts.TypeAliasDeclaration;
        const parameters = named.typeParameters === undefined ? "" : `<${named.typeParameters.map(print).join(", ")}>`;
        const heritage = ts.isInterfaceDeclaration(d) ? (d.heritageClauses ?? []).map((h) => ` ${print(h)}`).join("") : "";
        add(name, `${ts.isInterfaceDeclaration(d) ? "interface" : "type"} ${name}${parameters}${heritage}`, experimental);
        for (const m of literal) {
          const member = m.name === undefined ? "[index]" : print(m.name);
          add(`${name}.${member}`, print(m), experimental || isExperimental(m));
        }
      } else if (BY_ELEMENT.includes(name) && ts.isVariableDeclaration(d) && d.type !== undefined && ts.isTypeOperatorNode(d.type) && ts.isTupleTypeNode(d.type.type)) {
        add(name, `const ${name}: readonly [...]`, experimental);
        for (const e of d.type.type.elements) add(`${name}[${print(e)}]`, print(e), experimental);
      } else add(name, ts.isVariableDeclaration(d) ? `const ${print(d)}` : print(d), experimental);
    }
    for (const [key, m] of members) lines.push({ experimental: m.experimental, key, text: m.texts.join(" & ") });
  }
  return lines.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** What differs between the golden and the built surface: `breaking` is a removed or changed stable line, `allowed` everything else. */
export function compare(golden: readonly Line[], built: readonly Line[]): { breaking: string[]; allowed: string[] } {
  const now = new Map(built.map((l) => [l.key, l]));
  const before = new Set(golden.map((l) => l.key));
  const breaking: string[] = [];
  const allowed: string[] = [];
  for (const old of golden) {
    const next = now.get(old.key);
    if (next !== undefined && format(next) === format(old)) continue;
    const what = next === undefined ? `removed: ${format(old)}` : `changed: ${format(old)}\n      now: ${format(next)}`;
    (old.experimental ? allowed : breaking).push(what);
  }
  for (const l of built) if (!before.has(l.key)) allowed.push(`added: ${format(l)}`);
  return { breaking, allowed };
}
