// `npx @refractkit/migrate <args>` runs the package's own bin, `refract-migrate` (Q1413): the same command as `refract migrate`.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pkgDir = `${__dirname}/../`;
const pkg = JSON.parse(readFileSync(`${pkgDir}package.json`, "utf8")) as { bin?: Record<string, string> };

describe("the refract-migrate bin", () => {
  it("is the package's one bin and runs migrate with every argument (needs a build)", () => {
    expect(pkg.bin).toEqual({ "refract-migrate": "./dist/npx.cjs" });
    const help = spawnSync(process.execPath, [`${pkgDir}dist/npx.cjs`, "--help"], { encoding: "utf8" });
    expect(help.status).toBe(0);
    expect(help.stdout).toContain("usage: refract migrate <file>");
    const none = spawnSync(process.execPath, [`${pkgDir}dist/npx.cjs`], { encoding: "utf8" });
    expect(none.status).toBe(2);
  });
});
