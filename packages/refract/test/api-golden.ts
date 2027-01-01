// The public API of `./adapter` and `./options` as text, one line per export and per member, read from the built declarations (`dist/*.d.ts`) with the TypeScript compiler. `api-golden.test.ts` holds it.
// Every type a stable line names has lines of its own, exported or not. Only `.d.ts` is read: the `.d.cts` twins are the same text with other import specifiers (`scripts/gen-dcts.mjs`) and are not compared.
import { readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

export const DIST = fileURLToPath(new URL("../dist/", import.meta.url));
const SRC = fileURLToPath(new URL("../src/", import.meta.url));
export const ENTRIES = ["adapter", "options"] as const;
export type Entry = (typeof ENTRIES)[number];

/** What to say when `dist` is older than `src`: the golden would pass on the last build. */
export function stale(src = SRC, dist = DIST): string | undefined {
  const newest = (dir: string): number =>
    Math.max(0, ...readdirSync(dir, { withFileTypes: true }).map((e) => (e.isDirectory() ? newest(`${dir}${e.name}/`) : statSync(`${dir}${e.name}`).mtimeMs)));
  const built = Math.min(...ENTRIES.map((e) => statSync(`${dist}${e}.d.ts`, { throwIfNoEntry: false })?.mtimeMs ?? 0));
  return newest(src) > built ? "dist is older than src: build first (pnpm --filter @refractkit/core build)" : undefined;
}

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

// unions that take new members in any release (the freeze table): one line per member, so a new one is an added line and a removed one is named
const OPEN = new Set(["TypedValue", "Expr", "CoreDeriveFn", "Owner.kind", "File.role"]);
// the same for a list
const BY_ELEMENT = new Set(["FIRST_PARTY_KINDS"]);
// the types adapter authors write objects of: a new REQUIRED member breaks them
const AUTHORED = /^(AdapterSpec|Capabilities|File|ReportInput)\.[^.[]+$/;
// TypeScript's own names (the program reads no `lib`, so they resolve to nothing)
const LIB = new Set(["Array", "Exclude", "Extract", "Map", "NonNullable", "Omit", "Partial", "Pick", "Promise", "Readonly", "ReadonlyArray", "ReadonlyMap", "ReadonlySet", "Record", "RegExp", "Required", "ReturnType", "Set", "Uint8Array"]);

const printer = ts.createPrinter({ removeComments: true });
const options: ts.CompilerOptions = { noLib: true, types: [], module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, target: ts.ScriptTarget.ESNext };

const isExperimental = (node: ts.Node): boolean => ts.getJSDocTags(node).some((t) => t.tagName.text === "experimental");

/** A node as one line. Parameter names and the order of a union's members say nothing about the type, so the first are written `_` and the second sorted. */
function print(node: ts.Node): string {
  const file = node.getSourceFile();
  const text = (n: ts.Node): string => printer.printNode(ts.EmitHint.Unspecified, n, file);
  const result = ts.transform(node, [
    (context) => (root) => {
      const f = context.factory;
      const visit = (n: ts.Node): ts.Node => {
        const v = ts.visitEachChild(n, visit, context);
        if (ts.isParameter(v)) return f.updateParameterDeclaration(v, v.modifiers, v.dotDotDotToken, f.createIdentifier("_"), v.questionToken, v.type, v.initializer);
        if (ts.isTypePredicateNode(v)) return f.updateTypePredicateNode(v, v.assertsModifier, f.createIdentifier("_"), v.type);
        if (ts.isUnionTypeNode(v)) return f.updateUnionTypeNode(v, f.createNodeArray([...v.types].sort((a, b) => (text(a) < text(b) ? -1 : 1))));
        return v;
      };
      return ts.visitNode(root, visit) as ts.Node;
    },
  ]);
  const out = text(result.transformed[0]!).replace(/\s+/g, " ").replace(/^(export )?(declare )?/, "").trim();
  result.dispose();
  return out;
}

/** The name an open union's member goes by: its `kind`, else its text. */
function memberName(t: ts.TypeNode): string {
  if (ts.isTypeLiteralNode(t)) {
    const kind = t.members.find((m) => ts.isPropertySignature(m) && m.name.getText() === "kind") as ts.PropertySignature | undefined;
    if (kind?.type !== undefined) return print(kind.type);
  }
  return print(t);
}

/** The lines of one entry, sorted by key. `overrides` replaces declaration files by path (for the tests that change them). */
export function apiLines(entry: Entry, overrides: ReadonlyMap<string, string> = new Map()): Line[] {
  const host = ts.createCompilerHost(options, true);
  const read = host.readFile.bind(host);
  host.readFile = (f) => overrides.get(f) ?? read(f);
  const file = `${DIST}${entry}.d.ts`;
  const program = ts.createProgram([file], options, host);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(file);
  if (source === undefined) throw new Error(`${file} is not there: build first`);
  const resolved = (s: ts.Symbol): ts.Symbol => (s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s);
  const queue = checker.getExportsOfModule(checker.getSymbolAtLocation(source)!).map((s) => [s.name, resolved(s)] as const);
  const taken = new Map<string, ts.Symbol>(queue.map(([name, s]) => [name, s]));
  const queued = new Set(queue.map(([, s]) => s));
  const lines = new Map<string, Line>();

  // what a stable line names gets lines too; a name that reaches no declaration is a fault
  const follow = (node: ts.Node, from: string): void => {
    const name = ts.isTypeReferenceNode(node) ? node.typeName : ts.isExpressionWithTypeArguments(node) ? node.expression : ts.isTypeQueryNode(node) ? node.exprName : undefined;
    if (ts.isImportTypeNode(node)) throw new Error(`${from} names ${node.getText()}, which has no line: export the type or name it`);
    if (name !== undefined) {
      const found = checker.getSymbolAtLocation(name);
      const symbol = found === undefined ? undefined : resolved(found);
      if (symbol === undefined || (symbol.declarations ?? []).length === 0) {
        if (!LIB.has(name.getText())) throw new Error(`${from} names ${name.getText()}, which has no line: no declaration of it was found`);
      } else if (!(symbol.flags & ts.SymbolFlags.TypeParameter) && !queued.has(symbol)) {
        const held = taken.get(symbol.name);
        if (held !== undefined && held !== symbol) throw new Error(`${from} names a second type called ${symbol.name}: rename one`);
        taken.set(symbol.name, symbol);
        queued.add(symbol);
        queue.push([symbol.name, symbol]);
      }
    }
    ts.forEachChild(node, (child) => follow(child, from));
  };
  const add = (key: string, text: string, experimental: boolean, names: readonly ts.Node[]): void => {
    const held = lines.get(key);
    // overloads share a key
    lines.set(key, held === undefined ? { experimental, key, text } : { ...held, text: `${held.text} & ${text}` });
    if (!experimental) for (const n of names) follow(n, key);
  };
  const addUnion = (key: string, label: string, type: ts.TypeNode, experimental: boolean): void => {
    add(key, `${label}(open union)`, experimental, []);
    for (const t of ts.isUnionTypeNode(type) ? type.types : [type]) add(`${key}[${memberName(t)}]`, print(t), experimental, [t]);
  };

  // the queue grows while it is read
  for (let i = 0; i < queue.length; i++) {
    const [name, symbol] = queue[i]!;
    const declarations = symbol.declarations ?? [];
    if (declarations.length === 0) throw new Error(`${name} has no declaration: a built file it comes from is missing`);
    const experimental = declarations.some(isExperimental);
    for (const d of declarations) {
      const literal = ts.isInterfaceDeclaration(d) ? d.members : ts.isTypeAliasDeclaration(d) && ts.isTypeLiteralNode(d.type) ? d.type.members : undefined;
      if (literal !== undefined) {
        const named = d as ts.InterfaceDeclaration | ts.TypeAliasDeclaration;
        const parameters = named.typeParameters === undefined ? "" : `<${named.typeParameters.map(print).join(", ")}>`;
        const heritage = ts.isInterfaceDeclaration(d) ? [...(d.heritageClauses ?? [])] : [];
        add(name, `${ts.isInterfaceDeclaration(d) ? "interface" : "type"} ${name}${parameters}${heritage.map((h) => ` ${print(h)}`).join("")}`, experimental, [...(named.typeParameters ?? []), ...heritage]);
        for (const m of literal) {
          const key = `${name}.${m.name === undefined ? "[index]" : print(m.name)}`;
          const marked = experimental || isExperimental(m);
          if (OPEN.has(key) && ts.isPropertySignature(m) && m.type !== undefined) addUnion(key, `${print(m.name)}${m.questionToken === undefined ? "" : "?"}: `, m.type, marked);
          else add(key, print(m), marked, [m]);
        }
      } else if (OPEN.has(name) && ts.isTypeAliasDeclaration(d)) addUnion(name, `type ${name} = `, d.type, experimental);
      else if (BY_ELEMENT.has(name) && ts.isVariableDeclaration(d) && d.type !== undefined && ts.isTypeOperatorNode(d.type) && ts.isTupleTypeNode(d.type.type)) {
        add(name, `const ${name}: readonly [...]`, experimental, []);
        for (const e of d.type.type.elements) add(`${name}[${print(e)}]`, print(e), experimental, [e]);
      } else add(name, ts.isVariableDeclaration(d) ? `const ${print(d)}` : print(d), experimental, [d]);
    }
  }
  return [...lines.values()].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

/** The text without its last optional parameter, when it has one that only `)` follows. */
function withoutLastOptional(text: string): string | undefined {
  const at = text.lastIndexOf("_?: ");
  if (at < 0) return undefined;
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i]!;
    if (depth === 0 && c === ",") return undefined;
    if (depth === 0 && c === ")") return text.slice(0, at).replace(/, $/, "") + text.slice(i);
    if ("([{<".includes(c)) depth++;
    else if (")]}".includes(c) || (c === ">" && text[i - 1] !== "=")) depth--;
  }
  return undefined;
}
const addsOptionalParameters = (before: string, now: string): boolean => {
  for (let t = withoutLastOptional(now); t !== undefined; t = withoutLastOptional(t)) if (t === before) return true;
  return false;
};
/** The members of an object type written in place (`{ readonly kind: "length"; readonly fluid?: { … }; }`), or undefined when the text is no such type. */
function membersOf(text: string): string[] | undefined {
  if (!text.startsWith("{ ") || !text.endsWith(" }")) return undefined;
  const out: string[] = [];
  let depth = 0;
  let from = 1;
  for (let i = 1; i < text.length - 1; i++) {
    const c = text[i]!;
    if ("([{<".includes(c)) depth++;
    else if (")]}".includes(c) || (c === ">" && text[i - 1] !== "=")) depth--;
    else if (c === ";" && depth === 0) {
      out.push(text.slice(from, i).trim());
      from = i + 1;
    }
    if (depth < 0) return undefined;
  }
  return text.slice(from, -1).trim() === "" ? out : undefined;
}
/** A member of a union that gained optional members only: what reads it reads it as before. */
const addsOptionalMembers = (before: string, now: string): boolean => {
  const [a, b] = [membersOf(before), membersOf(now)];
  return a !== undefined && b !== undefined && b.length > a.length && b.filter((m) => a.includes(m) || !isOptional(m)).join(";") === a.join(";");
};
const isOptional = (text: string): boolean => /^(readonly )?[^(:<]+\?[(:<]/.test(text);

/** What differs between the golden and the built surface: `breaking` is a removed or changed stable line or a new required member of a type authors write, `allowed` everything else. */
export function compare(golden: readonly Line[], built: readonly Line[]): { breaking: string[]; allowed: string[] } {
  const now = new Map(built.map((l) => [l.key, l]));
  const before = new Set(golden.map((l) => l.key));
  const breaking: string[] = [];
  const allowed: string[] = [];
  for (const old of golden) {
    const next = now.get(old.key);
    if (next !== undefined && format(next) === format(old)) continue;
    const what = next === undefined ? `removed: ${format(old)}` : `changed: ${format(old)}\n      now: ${format(next)}`;
    const harmless = old.experimental || (next !== undefined && !next.experimental && (addsOptionalParameters(old.text, next.text) || addsOptionalMembers(old.text, next.text)));
    (harmless ? allowed : breaking).push(what);
  }
  for (const l of built)
    if (!before.has(l.key)) (AUTHORED.test(l.key) && !isOptional(l.text) ? breaking : allowed).push(`added: ${format(l)}`);
  return { breaking, allowed };
}
