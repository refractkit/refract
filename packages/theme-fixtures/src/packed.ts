// The suite for an adapter's published package on its own: it and core packed, installed in an empty folder outside the workspace. An adapter bundles the private printing
// package it shares with the others, so nothing installed may need that package; the entries export the committed names, load with import and require, and type-check with
// `skipLibCheck: false`.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

export interface PackedAdapter {
  /** The adapter's folder under `packages/`. */
  folder: string;
  /** Its published name. */
  name: `@refractkit/${string}`;
  /** Every entry of its `exports` that is code (`"."`, `"./first-paint"`), with the names it exports, types included. A name added or removed is changed here by hand. */
  entries: Readonly<Record<string, readonly string[]>>;
  /** Its optional peers: installing the package installs none of them and says nothing about peers. */
  optionalPeers?: readonly string[];
}

/** The private package an adapter's build bundles. */
const SHARED = "css-print";
const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));

export function packedSuite({ folder, name, entries, optionalPeers = [] }: PackedAdapter): void {
  const short = name.slice("@refractkit/".length);
  const root = mkdtempSync(join(tmpdir(), `refract-${short}-packed-`));
  const app = join(root, "app");
  const installed = join(app, "node_modules", "@refractkit", short);
  let said = "";
  const specifier = (entry: string): string => `${name}${entry.slice(1)}`;
  const run = (cmd: string, args: string[], cwd: string) => spawnSync(cmd, args, { cwd, encoding: "utf8", shell: process.platform === "win32" });
  const ok = (cmd: string, args: string[], cwd: string): void => {
    const r = run(cmd, args, cwd);
    expect(r.status, `${cmd} ${args.join(" ")}\n${r.stdout}${r.stderr}`).toBe(0);
  };
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

  /** The names an installed entry declares, each with whether it is a value (what `import` and `require` must hand over) or a type only. */
  const declared = (entry: string): { name: string; value: boolean }[] => {
    const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
    const file = join(installed, manifest.exports[entry].import.types);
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
    for (const f of ["refract", folder]) {
      expect(existsSync(join(PACKAGES, f, "dist")), `${f}/dist is missing: run \`pnpm -r build\``).toBe(true);
      ok("pnpm", ["pack", "--pack-destination", join(root, "tgz")], join(PACKAGES, f));
    }
    writeFileSync(join(app, "package.json"), JSON.stringify({ name: "packed-adapter", version: "1.0.0", type: "module" }));
    const install = run("npm", ["install", "--offline", "--no-audit", "--no-fund", "--strict-peer-deps", ...readdirSync(join(root, "tgz")).map((f) => join(root, "tgz", f))], app);
    expect(install.status, `npm install\n${install.stdout}${install.stderr}`).toBe(0);
    said = install.stderr;
  }, 120_000);
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  describe(`the packed ${name}`, () => {
    it("needs nothing but core: no installed file names the private shared package, and package.json only under devDependencies, which npm never installs", () => {
      expect(walk(installed).filter((f) => !f.endsWith("package.json") && readFileSync(f, "utf8").includes(SHARED))).toEqual([]);
      const { devDependencies: _dev, ...manifest } = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
      expect(JSON.stringify(manifest)).not.toContain(SHARED);
      expect(readdirSync(join(app, "node_modules", "@refractkit")).sort()).toEqual(["core", short].sort());
    });

    it("installs no optional peer and says nothing about peers", () => {
      expect(optionalPeers.filter((p) => existsSync(join(app, "node_modules", p)))).toEqual([]);
      expect(said).not.toMatch(/peer|ERESOLVE/i);
    });

    it("exports the committed names from every code entry", () => {
      const manifest = JSON.parse(readFileSync(join(installed, "package.json"), "utf8"));
      expect(Object.keys(manifest.exports).filter((k) => !k.endsWith(".json")).sort()).toEqual(Object.keys(entries).sort());
      for (const [entry, names] of Object.entries(entries)) expect(declared(entry).map((e) => e.name).sort(), specifier(entry)).toEqual([...names].sort());
    });

    it("loads every committed value export with import and with require", () => {
      Object.keys(entries).forEach((entry, i) => {
        const values = declared(entry).filter((e) => e.value).map((e) => e.name);
        const check = `const missing = ${JSON.stringify(values)}.filter((n) => m[n] === undefined); if (missing.length > 0) throw new Error("missing " + missing.join(", "));`;
        writeFileSync(join(app, `esm${i}.mjs`), `import * as m from "${specifier(entry)}";\n${check}\n`);
        writeFileSync(join(app, `cjs${i}.cjs`), `const m = require("${specifier(entry)}");\n${check}\n`);
        ok("node", [`esm${i}.mjs`], app);
        ok("node", [`cjs${i}.cjs`], app);
      });
    });

    it("type-checks every export with skipLibCheck off (NodeNext, ESM and CommonJS)", () => {
      const imports: string[] = [];
      const used: string[] = [];
      Object.keys(entries).forEach((entry, i) => {
        const all = declared(entry);
        imports.push(`import { ${all.map((e) => `${e.value ? "" : "type "}${e.name} as e${i}_${e.name}`).join(", ")} } from "${specifier(entry)}";`);
        used.push(...all.filter((e) => e.value).map((e) => `e${i}_${e.name}`));
      });
      const source = `${imports.join("\n")}\nexport const used = [${used.join(", ")}];\n`;
      writeFileSync(join(app, "use.mts"), source);
      writeFileSync(join(app, "use.cts"), source);
      writeFileSync(join(app, "tsconfig.json"), JSON.stringify({ compilerOptions: { module: "NodeNext", moduleResolution: "NodeNext", target: "ES2022", strict: true, noEmit: true, skipLibCheck: false, types: [] }, files: ["use.mts", "use.cts"] }));
      ok("node", [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], app);
    }, 60_000);
  });
}
