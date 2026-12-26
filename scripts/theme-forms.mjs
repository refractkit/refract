// The JS and JSON forms of a `ts theme` block (step 278, Part A). Shared by `docs-check.mjs` (which builds both forms and fails if
// their output differs from the TS form's) and by the docs site's builder (the TS · JS · JSON tabs on a theme block).
//
// JS   the TS source with only the type syntax cut out, by the syntax tree, so every other character stays as written:
//      `import type …` statements, `type`/`interface` declarations, `satisfies …` and `as …` tails, `: Type` annotations of
//      variables, parameters and return types, call type arguments `f<T>()`, a non-null `!`, and a relative `./x.ts` import
//      written `./x.js`. An enum, a namespace, `import x = require()` and a `type` import specifier throw. Other TypeScript-only syntax
//      (an optional parameter, function type parameters, `declare`, `export type { … } from`) is NOT handled: it would give invalid JS,
//      which docs:check reports because the JS form would not build. The examples use none of it.
// JSON the theme file run (its JS form, in a temp project that sees the workspace packages) and its default export written as JSON:
//      `"format": 2` first, 2-space indent, small values on one line, comments gone. Helpers are plain objects already:
//      `extends: starter` (a package's default export) is `"extends": "@refractkit/starter"`, the package name the library accepts there.
//      a bare `ref("colors.brand")` is written `"{colors.brand}"` (the library reads that string form in JSON only, same build); a derivation,
//      `adjust(…)`, keeps the object form `{ "ref": …, "modifiers": […] }`; `tokens` is `{ "join": […] }`.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import ts from "typescript";

const WORKSPACE = { core: "refract", css: "refract-css", json: "refract-json", dtcg: "refract-dtcg", starter: "refract-starter" };

/** The JS form of a TS theme source. */
export function toJs(source) {
  const sf = ts.createSourceFile("theme.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  /** @type {[number, number, string][]} */
  const edits = [];
  const cut = (from, to) => edits.push([from, to, ""]);
  const cutStatement = (n) => {
    let end = n.end;
    if (source[end] === "\r") end++;
    if (source[end] === "\n") end++;
    cut(n.getStart(sf), end);
  };
  const visit = (n) => {
    const K = ts.SyntaxKind;
    if (ts.isImportDeclaration(n)) {
      const c = n.importClause;
      if (c?.isTypeOnly) return cutStatement(n);
      if (c?.namedBindings && ts.isNamedImports(c.namedBindings) && c.namedBindings.elements.some((e) => e.isTypeOnly)) throw new Error("a `type` import specifier: write `import type { … }` on its own line");
      const m = n.moduleSpecifier;
      if (ts.isStringLiteral(m) && /^\.\.?\/.*\.ts$/.test(m.text)) edits.push([m.getStart(sf) + 1, m.end - 1, m.text.replace(/\.ts$/, ".js")]);
      return;
    }
    if (ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n)) return cutStatement(n);
    if (ts.isEnumDeclaration(n) || ts.isModuleDeclaration(n) || ts.isImportEqualsDeclaration(n) || ts.isExportAssignment(n) && n.isExportEquals) throw new Error(`TypeScript-only syntax (${K[n.kind]})`);
    if (ts.isSatisfiesExpression(n) || ts.isAsExpression(n)) {
      visit(n.expression);
      cut(n.expression.end, n.end);
      return;
    }
    if (ts.isNonNullExpression(n)) {
      visit(n.expression);
      cut(n.expression.end, n.end);
      return;
    }
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isPropertyDeclaration(n)) && n.type) {
      cut((n.questionToken ?? n.exclamationToken ?? n.name).end, n.type.end);
      if (n.initializer) visit(n.initializer);
      return;
    }
    if ((ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isMethodDeclaration(n)) && n.type) {
      const close = n.getChildren(sf).find((c) => c.kind === K.CloseParenToken);
      if (close) cut(close.end, n.type.end);
    }
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && n.typeArguments?.length) {
      const lt = n.getChildren(sf).find((c) => c.kind === K.LessThanToken), gt = n.getChildren(sf).find((c) => c.kind === K.GreaterThanToken);
      if (lt && gt) cut(lt.getStart(sf), gt.end);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  edits.sort((a, b) => b[0] - a[0]);
  let out = source;
  for (const [from, to, text] of edits) out = out.slice(0, from) + text + out.slice(to);
  return out.replace(/^\s*\n/, "");
}

/** A bare reference `{ ref: "x" }` (that key alone) as the string `"{x}"`; every other value as is. */
const refStrings = (v) => {
  if (Array.isArray(v)) return v.map(refStrings);
  if (v && typeof v === "object") {
    const k = Object.keys(v);
    if (k.length === 1 && k[0] === "ref" && typeof v.ref === "string") return `{${v.ref}}`;
    // the backgrounds in a contrast's `over` are `{ ref }` entries in JSON (the library has no string form there)
    return Object.fromEntries(k.map((x) => [x, x === "over" && Array.isArray(v[x]) ? v[x] : refStrings(v[x])]));
  }
  return v;
};

/**
 * JSON text of a value: 2-space indent, `"format": 2` first. An object or list stays on one line only when it is not the top level, its
 * values are all leaves (a string, number, boolean, null) or it has one key or item, and `indent + "key": ` + the text fits 78 columns.
 */
export function toJsonText(value) {
  const { format: _f, ...rest } = value;
  const leaf = (x) => x === null || typeof x !== "object";
  const flat = (v) => (Array.isArray(v) ? (v.length ? `[${v.map(flat).join(", ")}]` : "[]") : v && typeof v === "object" ? (Object.keys(v).length ? `{ ${Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${flat(x)}`).join(", ")} }` : "{}") : JSON.stringify(v));
  const write = (v, indent, top, lead) => {
    if (v && typeof v === "object") {
      const items = Array.isArray(v) ? v : Object.values(v);
      if (!top && items.length <= 1 ? true : !top && items.every(leaf)) {
        const one = flat(v);
        if (indent.length + lead + one.length <= 78) return one;
      }
      const next = indent + "  ";
      if (Array.isArray(v)) return `[\n${v.map((x) => next + write(x, next, false, 0)).join(",\n")}\n${indent}]`;
      return `{\n${Object.entries(v).map(([k, x]) => `${next}${JSON.stringify(k)}: ${write(x, next, false, JSON.stringify(k).length + 2)}`).join(",\n")}\n${indent}}`;
    }
    return JSON.stringify(v);
  };
  return write(refStrings({ format: 2, ...rest }), "", true, 0) + "\n";
}

let tmp = null;
const cache = new Map();

/**
 * The forms of one theme source: { js, json } or { js, json: null, why } when the theme cannot be written as JSON (it did not
 * evaluate, or its default export has a function or a symbol in it; `exempt: true` when the library has no JSON form for something the
 * theme writes: the object preset). `packages` is the workspace packages folder.
 */
export function themeForms(source, packages) {
  const key = createHash("sha1").update(packages).update("\0").update(source).digest("hex");
  if (cache.has(key)) return cache.get(key);
  let js;
  try {
    js = toJs(source);
  } catch (e) {
    const r = { js: null, json: null, why: `the JS form: ${e.message}` };
    cache.set(key, r);
    return r;
  }
  if (!tmp) {
    tmp = mkdtempSync(join(tmpdir(), "refract-theme-forms-"));
    process.on("exit", () => rmSync(tmp, { recursive: true, force: true }));
  }
  const dir = join(tmp, key);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  writeFileSync(join(dir, "package.json"), '{"name":"acme-web","type":"module"}');
  for (const [x, folder] of Object.entries(WORKSPACE)) if (existsSync(join(packages, folder))) symlinkSync(join(packages, folder), join(dir, "node_modules", "@refractkit", x), "dir");
  writeFileSync(join(dir, "theme.js"), js);
  const run = spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", 'const m = await import("./theme.js"); const t = m.default; if (t === undefined) throw new Error("no default export"); const pkgs = [...(await import("node:fs")).readFileSync("./theme.js", "utf8").matchAll(/^import (\\w+) from "(@refractkit\\/[\\w-]+)";/gm)]; if (t.extends && typeof t.extends === "object") for (const [, , name] of pkgs) { const d = (await import(name)).default; if (JSON.stringify(d) === JSON.stringify(t.extends)) { t.extends = name; break; } } let bad = null; const s = JSON.stringify(t, (k, v) => { if (typeof v === "function" || typeof v === "symbol") bad ??= k; return v; }); if (bad !== null) throw new Error("a function or symbol under " + bad); process.stdout.write(s);'], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 28 });
  let r;
  if (run.status !== 0) r = { js, json: null, why: (run.stderr || run.stdout || `exit ${run.status}`).trim().split("\n").filter((l) => /Error/.test(l))[0] ?? "the theme did not evaluate" };
  else {
    const value = JSON.parse(run.stdout);
    // a preset written as an object is the TypeScript form (accepted, skipped with `build.not-yet`); JSON names a package
    const objectPreset = Object.values(value.presets ?? {}).some((p) => p && typeof p === "object");
    r = objectPreset ? { js, json: null, exempt: true, why: "a preset written as an object has no JSON form (the JSON form of a preset names a package)" } : { js, json: toJsonText(value) };
  }
  cache.set(key, r);
  return r;
}
