// The packed tarballs of core and this package, installed into an empty folder: they load as ESM and CommonJS and type-check, and no `sass` is needed to install them.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "refract-scss-packed-"));
const app = join(root, "app");
const run = (cmd: string, args: string[], cwd: string) => spawnSync(cmd, args, { cwd, encoding: "utf8" });
let installed = "";

beforeAll(() => {
  mkdirSync(app, { recursive: true });
  mkdirSync(join(root, "tgz"));
  for (const f of ["refract", "refract-scss"]) {
    expect(existsSync(join(PACKAGES, f, "dist")), `${f}/dist is missing: run \`pnpm -r build\``).toBe(true);
    const r = run("pnpm", ["pack", "--pack-destination", join(root, "tgz")], join(PACKAGES, f));
    expect(r.status, r.stderr).toBe(0);
  }
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "packed-app", version: "1.0.0", type: "module" }));
  const i = run("npm", ["install", "--offline", "--no-audit", "--no-fund", "--strict-peer-deps", ...readdirSync(join(root, "tgz")).map((f) => join(root, "tgz", f))], app);
  expect(i.status, i.stderr).toBe(0);
  installed = i.stderr;
}, 60_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("the packed package", () => {
  it("installs without sass and says nothing about peers", () => {
    expect(existsSync(join(app, "node_modules", "sass"))).toBe(false);
    expect(installed).not.toMatch(/peer|ERESOLVE/i);
  });
  it("loads with import and with require", () => {
    const esm = run("node", ["--input-type=module", "-e", `const m = await import("@refractkit/scss"); console.log(m.default.name, m.scssAdapter === m.default)`], app);
    expect([esm.stdout.trim(), esm.stderr]).toEqual(["scss true", ""]);
    const cjs = run("node", ["-e", `const m = require("@refractkit/scss"); console.log(m.default.name, m.scssAdapter === m.default)`], app);
    expect([cjs.stdout.trim(), cjs.stderr]).toEqual(["scss true", ""]);
  });
  it("type-checks under NodeNext as ESM and as CommonJS, with skipLibCheck off", () => {
    mkdirSync(join(app, "node_modules", "@types"), { recursive: true });
    symlinkSync(dirname(createRequire(import.meta.url).resolve("@types/node/package.json")), join(app, "node_modules", "@types", "node"), "dir");
    const files = ["mts", "cts"].map((ext) => {
      const file = join(app, `consumer.${ext}`);
      writeFileSync(file, `import { scssAdapter } from "@refractkit/scss";\nexport const name: string = scssAdapter.name;\n`);
      return file;
    });
    const program = ts.createProgram(files, { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.NodeNext, moduleResolution: ts.ModuleResolutionKind.NodeNext, skipLibCheck: false, types: ["node"], typeRoots: [join(app, "node_modules", "@types")] });
    expect(ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual([]);
  });
});
