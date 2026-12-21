// Step 199 (M1.T6.S23): determinism. The same input builds the same bytes: two builds of a project in one process, and one more in a fresh process, are compared file by file, every output
// (the folder, the ledger, the token types). A second build of the same folder writes 0 files (changed-only). CI runs this file on Linux (`pnpm -r test` of the `build-test` job in `.github/workflows/ci.yml`, which runs on ubuntu: no step of its own).
// The inputs: the worked example (`packages/theme-fixtures/golden`, the golden of the printers) and the largest theme of the examples corpus (`fixtures/determinism/components-21-beast-mode.txt`, a copy of
// `components/21-beast-mode.ts`: 0.2's every-components-feature theme).
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { goldenDir } from "@theme-registry/theme-fixtures";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const BIN = join(PKG, "dist", "cli", "bin.js");
const FIXTURES = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "determinism");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

/** A fresh project folder with the packages linked in (the adapter, and the core under the names a theme imports it by). */
const fresh = (setup: (dir: string) => void): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-determinism-"));
  made.push(dir);
  setup(dir);
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
/** A different time zone and locale for the fresh process: the bytes may not depend on either. */
const OTHER_ENV = { ...process.env, TZ: "Pacific/Kiritimati", LC_ALL: "tr_TR.UTF-8", LANG: "tr_TR.UTF-8" };
const INPUTS: Record<string, (dir: string) => void> = {
  "the worked example": (dir) => {
    cpSync(join(goldenDir, "theme"), join(dir, "theme"), { recursive: true });
    cpSync(join(goldenDir, "types"), join(dir, "types"), { recursive: true });
    cpSync(join(goldenDir, "refract.config.css-only.ts"), join(dir, "refract.config.ts"));
    writeFileSync(join(dir, "package.json"), '{"name":"worked-example"}');
  },
  "the largest theme of the examples corpus (components/21-beast-mode)": (dir) => {
    writeFileSync(join(dir, "theme.ts"), readFileSync(join(FIXTURES, "components-21-beast-mode.txt"), "utf8"));
    writeFileSync(join(dir, "package.json"), '{"name":"beast-mode"}');
  },
};

/** What a build wrote: every file of the output folders and the token types, by relative path, with its bytes. */
const outputs = (dir: string): Map<string, string> => {
  const found = new Map<string, string>();
  const visit = (rel: string): void => {
    for (const e of readdirSync(join(dir, rel), { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) {
      const path = rel === "" ? e.name : `${rel}/${e.name}`;
      if (e.isDirectory()) {
        if (e.name !== "node_modules") visit(path);
      } else if (path.startsWith("refract") || path.endsWith(".tokens.d.ts")) found.set(path, readFileSync(join(dir, path)).toString("latin1"));
    }
  };
  visit("");
  return found;
};
const build = async (dir: string, ...flags: string[]): Promise<{ code: number; out: string; err: string }> => {
  let out = "";
  let err = "";
  const code = await main(["build", ...flags], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
/** Every file equal byte for byte: the same paths, the same bytes (the first differing file is named). */
const same = (a: Map<string, string>, b: Map<string, string>): void => {
  expect([...a.keys()]).toEqual([...b.keys()]);
  for (const [path, bytes] of a) expect(b.get(path) === bytes, `${path} differs`).toBe(true);
};

describe.each(Object.entries(INPUTS))("%s", (_name, setup) => {
  it("two builds in one process and one in a fresh process write byte-equal outputs; a second build of the same folder writes 0 files", async () => {
    const one = fresh(setup);
    const two = fresh(setup);
    const proc = fresh(setup);
    const a = await build(one);
    expect(a.code, a.out + a.err).toBe(0);
    expect((await build(two)).code).toBe(0);
    const child = spawnSync(process.execPath, [BIN, "build"], { cwd: proc, encoding: "utf8", env: OTHER_ENV });
    expect(child.status, `${child.stdout}${child.stderr}`).toBe(0);
    const first = outputs(one);
    expect([...first.keys()].some((p) => p.endsWith(".tokens.d.ts"))).toBe(true);
    expect(first.size).toBeGreaterThan(8);
    same(first, outputs(two));
    same(first, outputs(proc));
    // the golden: the worked example's token types are the committed files (the module name is core's package name today)
    if (_name === "the worked example") {
      for (const f of ["theme.tokens.d.ts", "brand-blue.tokens.d.ts"]) expect(first.get(`theme/${f}`) === readFileSync(join(goldenDir, "expected", "token-types", f)).toString("latin1"), `${f} is not the golden`).toBe(true);
    }
    // changed-only: nothing is written the second time, and the bytes stay
    const again = await build(one, "--json");
    const result = JSON.parse(again.out).result as { files: unknown[]; types: unknown[] };
    expect(result.files).toEqual([]);
    expect(result.types).toEqual([]);
    same(first, outputs(one));
    // `build --check` agrees with the disk
    expect((await build(two, "--check")).code).toBe(0);
    expect(existsSync(join(two, "theme.tokens.d.ts")) || existsSync(join(two, "theme", "theme.tokens.d.ts"))).toBe(true);
  });
});
