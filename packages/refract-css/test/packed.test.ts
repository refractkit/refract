// The published package on its own: `@refractkit/css` and core packed, installed in an empty folder outside the workspace. The printing code it shares with the other CSS-family
// adapters is bundled, so nothing installed may need the private package; every root export loads with import and require and type-checks with `skipLibCheck: false`.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "refract-css-packed-"));
const app = join(root, "app");
const installed = join(app, "node_modules", "@refractkit", "css");
const run = (cmd: string, args: string[], cwd: string) => spawnSync(cmd, args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
const ok = (cmd: string, args: string[], cwd: string): string => {
  const r = run(cmd, args, cwd);
  expect(r.status, `${cmd} ${args.join(" ")}\n${r.stdout}${r.stderr}`).toBe(0);
  return r.stdout;
};
const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** The names the installed root declares, each with whether it is a value (what `import` and `require` must hand over) or a type only. */
const rootExports = (): { name: string; value: boolean }[] => {
  const file = join(installed, "dist", "index.d.ts");
  const program = ts.createProgram([file], { noEmit: true, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, skipLibCheck: true });
  const checker = program.getTypeChecker();
  return checker.getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(file)!)!).map((s) => {
    const target = s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
    const typeOnly = s.declarations?.some((d) => ts.isExportSpecifier(d) && (d.isTypeOnly || d.parent.parent.isTypeOnly)) ?? false;
    return { name: s.name, value: !typeOnly && (target.flags & ts.SymbolFlags.Value) !== 0 };
  });
};

beforeAll(() => {
  mkdirSync(app, { recursive: true });
  for (const f of ["refract", "refract-css"]) {
    expect(existsSync(join(PACKAGES, f, "dist")), `${f}/dist is missing: run \`pnpm -r build\``).toBe(true);
    ok("pnpm", ["pack", "--pack-destination", join(root, "tgz")], join(PACKAGES, f));
  }
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "packed-css", version: "1.0.0", type: "module" }));
  ok("npm", ["install", "--offline", "--no-audit", "--no-fund", ...readdirSync(join(root, "tgz")).map((f) => join(root, "tgz", f))], app);
}, 120_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("the packed @refractkit/css", () => {
  it("needs nothing but core: no installed file names the private shared package, and package.json only under devDependencies, which npm never installs", () => {
    expect(walk(installed).filter((f) => !f.endsWith("package.json") && readFileSync(f, "utf8").includes("css-print"))).toEqual([]);
    const { devDependencies: _dev, ...manifest } = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
    expect(JSON.stringify(manifest)).not.toContain("css-print");
    expect(readdirSync(join(app, "node_modules", "@refractkit")).sort()).toEqual(["core", "css"]);
  });

  it("loads every root export with import and with require", () => {
    const values = rootExports().filter((e) => e.value).map((e) => e.name);
    expect(values.length).toBeGreaterThan(10);
    const check = `const missing = ${JSON.stringify(values)}.filter((n) => m[n] === undefined); if (missing.length > 0) throw new Error("missing " + missing.join(", "));`;
    writeFileSync(join(app, "esm.mjs"), `import * as m from "@refractkit/css";\nimport * as p from "@refractkit/css/first-paint";\n${check}\nif (Object.keys(p).length === 0) throw new Error("first-paint is empty");\n`);
    writeFileSync(join(app, "cjs.cjs"), `const m = require("@refractkit/css");\nrequire("@refractkit/css/first-paint");\n${check}\n`);
    ok("node", ["esm.mjs"], app);
    ok("node", ["cjs.cjs"], app);
  });

  it("type-checks every root export with skipLibCheck off (NodeNext, ESM and CommonJS)", () => {
    const all = rootExports();
    const local = (name: string): string => (name === "default" ? "defaultExport" : name);
    const names = all.map((e) => `${e.value ? "" : "type "}${e.name}${local(e.name) === e.name ? "" : ` as ${local(e.name)}`}`).join(", ");
    const source = `import { ${names} } from "@refractkit/css";\nimport * as paint from "@refractkit/css/first-paint";\nexport const used = [${all.filter((e) => e.value).map((e) => local(e.name)).join(", ")}, paint];\n`;
    writeFileSync(join(app, "use.mts"), source);
    writeFileSync(join(app, "use.cts"), source);
    writeFileSync(join(app, "tsconfig.json"), JSON.stringify({ compilerOptions: { module: "NodeNext", moduleResolution: "NodeNext", target: "ES2022", strict: true, noEmit: true, skipLibCheck: false, types: [] }, files: ["use.mts", "use.cts"] }));
    ok("node", [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], app);
  }, 60_000);
});
