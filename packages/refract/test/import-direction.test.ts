import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The import-direction rule (conventions C34/C35), checked on RESOLVED paths: every module specifier of every file
// is resolved with `path.resolve`, source and target are classified by folder, and the pair is checked against the
// table below (the C34 table, as data). Lint (eslint.config.mjs) keeps only what string matching gets exactly right:
// Node built-ins/globals and package names; those cases are the `lintText` tests at the end.
const root = fileURLToPath(new URL("../../..", import.meta.url));
const SRC = path.join(root, "packages/refract/src");

type Kind = "core" | "adapter-kit" | "subsystems-barrel" | "subsystem" | "index" | "adapter" | "config" | "build" | "query" | "options" | "node" | "cli" | "outside";
interface Place {
  kind: Kind;
  name?: string; // the subsystem's folder name
}

function classify(abs: string): Place {
  const rel = path.relative(SRC, abs);
  if (rel === "") return { kind: "index" };
  if (rel.startsWith("..") || path.isAbsolute(rel)) return { kind: "outside" };
  const segs = rel.split(path.sep);
  const strip = (s: string) => s.replace(/\.(d\.)?[cm]?[jt]sx?$/, "");
  if (segs[0] === "core") return { kind: "core" };
  if (segs[0] === "cli") return { kind: "cli" };
  if (segs.length === 1 && strip(segs[0]) === "index") return { kind: "index" };
  if (segs.length === 1 && strip(segs[0]) === "adapter") return { kind: "adapter" };
  if (segs.length === 1 && strip(segs[0]) === "adapter-kit") return { kind: "adapter-kit" };
  if (segs.length === 1 && strip(segs[0]) === "config") return { kind: "config" };
  if (segs.length === 1 && strip(segs[0]) === "build") return { kind: "build" };
  if (segs.length === 1 && strip(segs[0]) === "query") return { kind: "query" };
  if (segs.length === 1 && strip(segs[0]) === "options") return { kind: "options" };
  if (segs.length === 1 && strip(segs[0]) === "node") return { kind: "node" };
  if (segs[0] === "subsystems") {
    if (segs.length === 1 || (segs.length === 2 && strip(segs[1]) === "index")) return { kind: "subsystems-barrel" };
    return { kind: "subsystem", name: strip(segs[1]) };
  }
  return { kind: "outside" };
}

// The C34 table as data: what each folder may import (its own folder is always fine) and what to do instead.
const ALLOWED: Record<string, Kind[]> = {
  core: ["core"],
  subsystem: ["core"], // plus its own subsystem, checked in `check`
  "subsystems-barrel": ["subsystem", "core"],
  index: ["core", "subsystems-barrel", "subsystem"],
  "adapter-kit": ["core"], // printing helpers for the CSS-family printers: spelling a property, a number's unit
  adapter: ["core"],
  config: ["core"], // the ./config entry: the config check, grammar and defaults
  build: ["core", "subsystems-barrel", "subsystem"], // the ./build entry: core's `build` bound to the subsystems' grammars
  query: ["core"], // the ./query entry: the part queries over a build() result (Q902)
  options: ["core"], // the ./options entry: the schema builder a package adapter writes its options with
  node: ["cli", "config"], // the ./node entry (step 195, Q1090): `loadProject` over the CLI's own loader
  cli: ["index", "adapter", "config", "build", "query", "cli"],
};
function refusal(from: Place, to: Place): string {
  if (to.kind === "outside") return "a file under src/ can't import outside src/";
  if (to.kind === "cli") return "cli/ is the command line: only src/node.ts (the ./node entry) imports it";
  if (to.kind === "adapter-kit") return "src/adapter-kit.ts is the printers' helper: no entry re-exports it yet (it needs core's css number rules without the grammar they sit beside)";
  if (to.kind === "index" || to.kind === "adapter" || to.kind === "config" || to.kind === "build" || to.kind === "query" || to.kind === "options" || to.kind === "node") return `src/${to.kind}.ts is a public entry: only cli/ imports it, so import core/ directly`;
  if (from.kind === "core") return "core can't import subsystems/: take it as a hook argument or read it from the model";
  if (from.kind === "subsystem" && to.kind === "subsystem") return "a subsystem can't import another subsystem: read it as a model reference";
  if (from.kind === "subsystem") return "a subsystem imports core/ only";
  if (from.kind === "cli") return "cli/ reaches core and subsystems through ../index.js or ../adapter.js";
  return `${from.kind} can't import ${to.kind}`;
}

const NODE_MSG = "Node built-ins are for cli/ only: core and subsystems run in a Worker";
const OWN_PACKAGE = /^@refractkit\//;
const isBuiltin = (spec: string) => spec.startsWith("node:") || builtinModules.includes(spec) || builtinModules.includes(spec.split("/")[0]);

/** null when `spec` is allowed from `file` (an absolute path under packages/refract/src), else why not. */
function check(file: string, spec: string): string | null {
  const from = classify(file);
  if (!spec.startsWith(".")) {
    if (isBuiltin(spec)) return from.kind === "cli" ? null : NODE_MSG;
    if (from.kind === "cli") return null;
    if (OWN_PACKAGE.test(spec)) return "import the folder (../core/index.js), not the package's own name";
    return null; // third-party packages are not restricted here
  }
  const to = classify(path.resolve(path.dirname(file), spec));
  if (to.kind === from.kind && (from.kind !== "subsystem" || to.name === from.name)) return null;
  if (ALLOWED[from.kind]?.includes(to.kind) && !(from.kind === "index" && to.kind === "index")) return null;
  return refusal(from, to);
}

function specifiers(file: string): string[] {
  const sf = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) out.push(n.moduleSpecifier.text);
    else if (ts.isImportEqualsDeclaration(n) && ts.isExternalModuleReference(n.moduleReference) && ts.isStringLiteral(n.moduleReference.expression)) out.push(n.moduleReference.expression.text);
    else if (ts.isImportTypeNode(n) && ts.isLiteralTypeNode(n.argument) && ts.isStringLiteral(n.argument.literal)) out.push(n.argument.literal.text);
    else if (ts.isCallExpression(n) && n.arguments.length > 0 && ts.isStringLiteralLike(n.arguments[0]) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(n.expression) && n.expression.text === "require"))) out.push(n.arguments[0].text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((e) => {
    const p = path.join(dir, e);
    return statSync(p).isDirectory() ? walk(p) : p.endsWith(".ts") && !p.endsWith(".d.ts") ? [p] : [];
  });
}

describe("import direction, part A: the real tree", () => {
  const files = walk(SRC);
  it("finds the source files", () => {
    expect(files.length).toBeGreaterThanOrEqual(7);
  });
  it("every import in packages/refract/src follows the C34 table", () => {
    const violations = files.flatMap((f) => specifiers(f).flatMap((s) => { const why = check(f, s); return why ? [`${path.relative(root, f)}: "${s}": ${why}`] : []; }));
    expect(violations).toEqual([]);
  });
  it("no relative import in an adapter or tool package leaves the package", () => {
    const pkgs = readdirSync(path.join(root, "packages")).filter((d) => /^(refract-|create-refract|css-print)/.test(d));
    const violations = pkgs.flatMap((p) => {
      const pkgDir = path.join(root, "packages", p);
      return [...walk(path.join(pkgDir, "src")), ...walk(path.join(pkgDir, "test"))].flatMap((f) =>
        specifiers(f).filter((s) => s.startsWith(".") && path.relative(pkgDir, path.resolve(path.dirname(f), s)).startsWith("..")).map((s) => `${path.relative(root, f)}: "${s}"`),
      );
    });
    expect(violations).toEqual([]);
  });
});

describe("import direction, part B: the checker on synthetic files", () => {
  const f = (rel: string) => path.join(SRC, rel);
  // [file under src/, specifier, refused, a word the message must contain]
  const cases: [string, string, boolean, string?][] = [
    // core
    ["core/a.ts", "../subsystems/index.js", true, "hook argument"],
    ["core/a.ts", "../cli/index.js", true],
    ["core/a.ts", "../index.js", true, "public entry"],
    ["core/a.ts", "../adapter.js", true],
    ["core/a.ts", "..", true],
    ["core/a.ts", "./../index.js", true],
    ["core/a.ts", "../index.ts", true],
    ["core/a.ts", "../../src/index.js", true],
    ["core/a.ts", "node:fs", true, "Worker"],
    ["core/a.ts", "fs/promises", true],
    ["core/a.ts", "@refractkit/core", true],
    ["core/a.ts", "@refractkit/core/adapter", true],
    ["core/a/b/c/x.ts", "../../../../index.js", true],
    ["core/a/b/c/x.ts", "../../../../adapter.js", true],
    ["core/a/b/c/x.ts", "../../../index.js", false],
    ["core/a/b/c/x.ts", "../../../../subsystems/index.js", true],
    ["core/output/a.ts", "../names/index.js", false],
    ["core/a.ts", "./output/index.js", false],
    ["core/a.ts", "./cli/parse.js", false], // a core/cli/ folder is core's own (F8)
    ["core/a.ts", "./subsystems/x.js", false],
    ["core/a.ts", "zod", false],
    // subsystems/<name>
    ["subsystems/colors/a.ts", "../borders/index.js", true, "model reference"],
    ["subsystems/colors/a.ts", "..", true],
    ["subsystems/colors/a.ts", "../index.js", true],
    ["subsystems/colors/a.ts", "../../core/../subsystems/borders/index.js", true],
    ["subsystems/colors/a.ts", "../../../refract-css/src/x.js", true],
    ["subsystems/colors/a.ts", "../../cli/index.js", true],
    ["subsystems/colors/a.ts", "../../index.js", true],
    ["subsystems/colors/a.ts", "../../adapter.js", true],
    ["subsystems/colors/a.ts", "node:path", true],
    ["subsystems/colors/a/b/c/x.ts", "../../../../borders/index.js", true],
    ["subsystems/colors/a/b/c/x.ts", "../../../../../index.js", true],
    ["subsystems/colors/a/b/c/x.ts", "../../../y.js", false],
    ["subsystems/colors/a/b/c/x.ts", "../../../../../core/index.js", false],
    ["subsystems/colors/a.ts", "../../core/index.js", false],
    ["subsystems/colors/a.ts", "./b.js", false],
    ["subsystems/colors/a/x.ts", "../../colors/b.js", false],
    // the subsystems barrel
    ["subsystems/index.ts", "./colors/index.js", false],
    ["subsystems/index.ts", "../core/index.js", false],
    ["subsystems/index.ts", "../cli/index.js", true],
    ["subsystems/index.ts", "../index.js", true],
    ["subsystems/index.ts", "../adapter.js", true],
    ["subsystems/index.ts", "node:fs", true],
    // the two entries
    ["index.ts", "./cli/index.js", true],
    ["index.ts", "./cli", true],
    ["index.ts", "node:fs", true],
    ["index.ts", "./core/index.js", false],
    ["index.ts", "./subsystems/index.js", false],
    ["index.ts", "./subsystems/colors/index.js", false],
    ["adapter.ts", "./subsystems/index.js", true],
    ["adapter.ts", "./cli/index.js", true],
    ["adapter.ts", "./index.js", true],
    ["adapter.ts", ".", true],
    ["adapter.ts", "node:os", true],
    ["adapter.ts", "./core/index.js", false],
    // the ./config entry
    ["config.ts", "./core/config/index.js", false],
    ["config.ts", "./core/config/check.js", false],
    ["config.ts", "./index.js", true],
    ["config.ts", "./adapter.js", true],
    ["config.ts", "./subsystems/index.js", true],
    ["config.ts", "./cli/config.js", true],
    ["config.ts", "node:fs", true],
    ["index.ts", "./config.js", true],
    ["adapter.ts", "./config.js", true],
    ["core/a.ts", "../config.js", true, "public entry"],
    ["subsystems/colors/a.ts", "../../config.js", true],
    ["cli/a.ts", "../config.js", false],
    ["cli/a.ts", "../adapter.js", false],
    // cli
    ["cli/a.ts", "../core/index.js", true],
    ["cli/a.ts", "./../core/index.js", true],
    ["cli/a.ts", "../subsystems/index.js", true],
    ["cli/a/b/c/x.ts", "../../../../core/index.js", true],
    ["cli/a.ts", "../index.js", false],
    ["node.ts", "./cli/index.js", false],
    ["node.ts", "./config.js", false],
    ["node.ts", "./core/index.js", true],
    ["node.ts", "./build.js", true],
    ["cli/a.ts", "../node.js", true],
    ["core/a.ts", "../node.js", true, "public entry"],
    ["cli/a.ts", "../adapter.js", false],
    ["cli/a.ts", "node:fs", false],
    ["cli/a/b.ts", "../../index.js", false],
  ];

  it.each(cases)("%s imports %s", (file, spec, refused, word) => {
    const why = check(f(file), spec);
    if (refused) {
      expect(why).not.toBeNull();
      if (word) expect(why).toContain(word);
    } else expect(why).toBeNull();
  });
});

// Lint: bare names, Node built-ins and globals (eslint.config.mjs). Files are virtual.
const eslint = new ESLint({ cwd: root });
async function ruleIds(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: path.join(root, filePath) });
  // One import can match both a `paths` and a `patterns` entry: report each rule once.
  return [...new Set(result.messages.map((m) => m.ruleId ?? `fatal: ${m.message}`))];
}
const imp = (spec: string) => `import ${JSON.stringify(spec)};\n`;

describe("lint: Node outside cli/", () => {
  const core = "packages/refract/src/core/a.ts";
  it.each([
    [core, imp("node:fs"), ["no-restricted-imports"]],
    [core, imp("fs"), ["no-restricted-imports"]],
    [core, imp("async_hooks"), ["no-restricted-imports"]],
    [core, imp("fs/promises"), ["no-restricted-imports"]],
    [core, imp("node:test"), ["no-restricted-imports"]],
    [core, 'export const m = () => import("node:fs");\n', ["no-restricted-syntax"]],
    [core, 'export const m = () => import("path");\n', ["no-restricted-syntax"]],
    [core, "export const c = () => process.cwd();\n", ["no-restricted-globals"]],
    [core, "export const b = () => Buffer.from([]);\n", ["no-restricted-globals"]],
    ["packages/refract/src/subsystems/colors/a.ts", imp("node:path"), ["no-restricted-imports"]],
    ["packages/refract/src/index.ts", "export const c = () => process.cwd();\n", ["no-restricted-globals"]],
    ["packages/refract/src/cli/a.ts", imp("node:fs"), []],
    ["packages/refract/src/cli/a.ts", "export const c = () => process.cwd();\n", []],
    [core, 'export const m = () => import("./b.js");\n', []],
  ])("%s: %s", async (file, code, ids) => {
    expect(await ruleIds(file, code)).toEqual(ids);
  });
});

describe("lint: adapter and tool packages", () => {
  const A = "packages/refract-css/src/x.ts";
  const T = "packages/refract-tools/src/x.ts";
  it.each([
    [A, "@refractkit/core/adapter", false],
    [A, "./y.js", false],
    [A, "@refractkit/core", true],
    [A, "@refractkit/core/kit", true],
    [A, "@refractkit/core/dist/index.esm.js", true],
    [A, "@refractkit/json", true],
    [A, "@refractkit/css-print", false],
    ["packages/refract-scss/src/x.ts", "@refractkit/css-print", false],
    ["packages/refract-styled-components/src/x.ts", "@refractkit/css", true],
    ["packages/refract-json/src/x.ts", "@refractkit/css-print", false], // the one file its build bundles (step 220)
    ["packages/refract-dtcg/src/x.ts", "@refractkit/css-print", true],
    ["packages/css-print/src/x.ts", "@refractkit/core/adapter", false],
    ["packages/css-print/src/x.ts", "@refractkit/core", true],
    ["packages/css-print/src/x.ts", "@refractkit/css", true],
    ["packages/refract-css/test/x.test.ts", "@refractkit/core", false],
    ["packages/refract-css/test/x.test.ts", "@refractkit/core/adapter", false],
    ["packages/refract-css/test/x.test.ts", "@refractkit/core/kit", true],
    ["packages/refract-css/test/x.test.ts", "@refractkit/json", true],
    [T, "@refractkit/core", false],
    [T, "@refractkit/core/adapter", false],
    [T, "@refractkit/css", false],
    [T, "@refractkit/core/kit", true],
    [T, "@refractkit/css/dist/x.js", true],
    ["packages/refract-mcp/src/x.ts", "@refractkit/css", false],
    ["packages/create-refract-theme/src/x.ts", "@refractkit/core/kit", true],
  ])("%s imports %s", async (file, spec, fires) => {
    expect(await ruleIds(file, imp(spec))).toEqual(fires ? ["no-restricted-imports"] : []);
  });
  it.each([T, "packages/refract/src/core/a.ts"])("%s can't import the private printing package", async (file) => {
    expect(await ruleIds(file, imp("@refractkit/css-print"))).toEqual(["@typescript-eslint/no-restricted-imports"]);
  });
});
