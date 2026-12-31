// Step 207: `@refractkit/core` and `@refractkit/json`, packed and installed with nothing else, build theme.json; no DTCG adapter is installed beside them.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";

const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "refract-json-packed-"));
const run = (cmd: string, args: string[], cwd: string) => spawnSync(cmd, args, { cwd, encoding: "utf8" });
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("a packed install of core and json alone", () => {
  it("builds theme.json, with no @refractkit/dtcg in node_modules", { timeout: 180_000 }, () => {
    const app = join(root, "app");
    mkdirSync(app);
    mkdirSync(join(root, "tgz"));
    for (const f of ["refract", "refract-json"]) {
      const r = run("pnpm", ["pack", "--pack-destination", join(root, "tgz")], join(PACKAGES, f));
      expect(r.status, r.stderr).toBe(0);
    }
    writeFileSync(join(app, "package.json"), JSON.stringify({ name: "packed-app", version: "1.0.0", type: "module" }));
    writeFileSync(join(app, "refract.config.json"), JSON.stringify({ adapters: ["json"] }));
    writeFileSync(join(app, "theme.json"), JSON.stringify({ format: 2, colors: { ink: "#111111" } }));
    const i = run("npm", ["install", "--offline", "--no-audit", "--no-fund", ...readdirSync(join(root, "tgz")).map((f) => join(root, "tgz", f))], app);
    expect(i.status, i.stderr).toBe(0);
    expect(readdirSync(join(app, "node_modules", "@refractkit")).sort()).toEqual(["core", "json"]);
    const b = run(join(app, "node_modules", ".bin", "refract"), ["build"], app);
    expect(b.status, b.stderr).toBe(0);
    expect(existsSync(join(app, "refract", "theme.json"))).toBe(true);
    expect(JSON.parse(readFileSync(join(app, "refract", "theme.json"), "utf8")).tokens["colors.ink"].value.hex).toBe("#111111");
  });
});
