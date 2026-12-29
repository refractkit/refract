import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const pkgUrl = new URL("../package.json", import.meta.url);
const pkg = JSON.parse(readFileSync(pkgUrl, "utf8"));
const pkgDir = fileURLToPath(new URL("..", import.meta.url));
const built = existsSync(`${pkgDir}/dist`);

describe("0.2 skeleton", () => {
  it.each([
    ["index", () => import("../src/index")],
    ["core", () => import("../src/core/index")],
    ["subsystems", () => import("../src/subsystems/index")],
    ["core/output", () => import("../src/core/output/index")],
    ["core/names", () => import("../src/core/names/index")],
    ["adapter", () => import("../src/adapter")],
    ["cli", () => import("../src/cli/index")],
  ])("the %s barrel exists and loads", async (_name, load) => {
    await expect(load()).resolves.toBeDefined();
  });

  it("declares exactly the subpaths ., ./adapter, ./build, ./config, the five schema files, ./query, ./options, ./node and ./package.json", () => {
    expect(Object.keys(pkg.exports).sort()).toEqual([".", "./adapter", "./build", "./catalogue.json", "./catalogue.v1.json", "./config", "./config.schema.json", "./diagnostics.schema.json", "./diagnostics.v1.schema.json", "./manifest.schema.json", "./manifest.v1.schema.json", "./node", "./options", "./package.json", "./query", "./slots.json", "./slots.v1.json", "./theme.schema.json"]);
  });

  // Runs after `pnpm -r build` (the gate order); skipped on a fresh clone with no dist.
  it.skipIf(!built)("every declared export target exists in the build", () => {
    const targets: string[] = [pkg.main, pkg.module, pkg.types];
    const leaves = (v: unknown): string[] => (typeof v === "string" ? [v] : Object.values(v as Record<string, unknown>).flatMap(leaves));
    for (const entry of Object.values(pkg.exports)) targets.push(...leaves(entry));
    const missing = targets.filter((t) => !existsSync(`${pkgDir}/${t}`));
    expect(missing).toEqual([]);
  });
});
