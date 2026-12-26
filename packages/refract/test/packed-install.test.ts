// R34 (step 279): the packed tarballs, installed into a temp project, run the CLI without a Node warning and load as both ESM and CommonJS.
// A symlinked workspace hides packaging bugs (a missing "type", a wrong file name), so this packs the real tarballs with `pnpm pack`.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));
const FOLDERS = ["refract", "refract-css", "refract-json", "refract-dtcg", "refract-dtcg-import", "refract-tools", "refract-migrate", "refract-starter", "refract-manifest"];
/** Every code entry a package's `exports` names (the data files, `package.json` and the wildcard are not code), as import specifiers; read from the installed packages, so a new subpath is tested without a list to edit. */
const entriesOf = (): string[] =>
  FOLDERS.flatMap((f) => {
    const pkg = JSON.parse(readFileSync(join(app, "node_modules", JSON.parse(readFileSync(join(PACKAGES, f, "package.json"), "utf8")).name, "package.json"), "utf8"));
    return Object.keys(pkg.exports)
      .filter((k) => !k.endsWith(".json") && !k.includes("*"))
      .map((k) => `${pkg.name}${k.slice(1)}`);
  });
const root = mkdtempSync(join(tmpdir(), "refract-packed-"));
const app = join(root, "app");
const run = (cmd: string, args: string[], cwd: string) => spawnSync(cmd, args, { cwd, encoding: "utf8" });

beforeAll(() => {
  mkdirSync(app, { recursive: true });
  mkdirSync(join(root, "tgz"));
  for (const f of FOLDERS) {
    if (f !== "refract-manifest") expect(existsSync(join(PACKAGES, f, "dist")), `${f}/dist is missing: run \`pnpm -r build\``).toBe(true);
    const r = run("pnpm", ["pack", "--pack-destination", join(root, "tgz")], join(PACKAGES, f));
    expect(r.status, r.stderr).toBe(0);
  }
  writeFileSync(join(app, "package.json"), JSON.stringify({ name: "packed-app", version: "1.0.0", type: "module" }));
  writeFileSync(join(app, "refract.config.json"), JSON.stringify({ adapters: [{ use: "css" }] }));
  writeFileSync(join(app, "theme.json"), JSON.stringify({ format: 2, colors: { ink: "#111111" } }));
  const tgz = run("node", ["-e", `console.log(require("fs").readdirSync(${JSON.stringify(join(root, "tgz"))}).map(f=>${JSON.stringify(join(root, "tgz"))}+"/"+f).join("\\n"))`], root).stdout.trim().split("\n");
  const i = run("npm", ["install", "--offline", "--no-audit", "--no-fund", ...tgz], app);
  expect(i.status, i.stderr).toBe(0);
}, 180_000);
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("packed packages (R34)", () => {
  it("every package declares its module type", () => {
    for (const f of FOLDERS) expect(JSON.parse(run("node", ["-p", `JSON.stringify(require("./package.json").type)`], join(PACKAGES, f)).stdout), f).toBe("module");
  });

  it("the packed `refract` bin builds and prints no Node warning", () => {
    const r = run(join(app, "node_modules", ".bin", "refract"), ["build"], app);
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/Warning|MODULE_TYPELESS/);
    expect(r.stderr).toBe("");
    for (const c of [["check"], ["audit", "--help"]]) {
      const x = run(join(app, "node_modules", ".bin", "refract"), c, app);
      expect(x.stderr, c.join(" ")).not.toMatch(/Warning|MODULE_TYPELESS/);
    }
  });

  it("every entry loads with import() and with require()", () => {
    // the manifest stub throws on load by design ("link your theme's manifest"): it is only type-checked below
    const names = entriesOf().filter((n) => n !== "@refractkit/manifest");
    expect(names.length).toBeGreaterThan(12);
    const esm = run("node", ["--input-type=module", "-e", `for (const n of ${JSON.stringify(names)}) await import(n); console.log("ok")`], app);
    expect(esm.stderr).toBe("");
    expect(esm.stdout.trim()).toBe("ok");
    const cjs = run("node", ["-e", `for (const n of ${JSON.stringify(names)}) require(n); console.log("ok")`], app);
    expect(cjs.stderr).toBe("");
    expect(cjs.stdout.trim()).toBe("ok");
  });

  it("a node16 consumer type-checks every entry as ESM (.mts) and as CommonJS (.cts), with skipLibCheck off", () => {
    // core's `./node` entry and its declarations read `typescript` and Node's types, which a consumer of those entries has installed (an optional peer, `@types/node`)
    const need = createRequire(import.meta.url);
    mkdirSync(join(app, "node_modules", "@types"), { recursive: true });
    symlinkSync(dirname(need.resolve("typescript/package.json")), join(app, "node_modules", "typescript"), "dir");
    symlinkSync(dirname(need.resolve("@types/node/package.json")), join(app, "node_modules", "@types", "node"), "dir");
    const names = entriesOf();
    const files = ["mts", "cts"].map((ext) => {
      const file = join(app, `consumer.${ext}`);
      writeFileSync(file, `${names.map((n, i) => `import * as m${i} from ${JSON.stringify(n)};`).join("\n")}\nexport const all = [${names.map((_, i) => `m${i}`).join(", ")}];\n`);
      return file;
    });
    const program = ts.createProgram(files, { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.Node16, moduleResolution: ts.ModuleResolutionKind.Node16, skipLibCheck: false, types: ["node"], typeRoots: [join(app, "node_modules", "@types")] });
    const diagnostics = ts.getPreEmitDiagnostics(program).map((d) => `${d.file?.fileName.replace(app, "") ?? ""}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`);
    expect(diagnostics).toEqual([]);
  });
});
