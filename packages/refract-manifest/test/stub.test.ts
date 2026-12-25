import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const MESSAGE = "link your theme's manifest: run `refract init`";

describe("@refractkit/manifest stub", () => {
  it("import of the package and of a subpath rejects with the fix", async () => {
    await expect(import("@refractkit/manifest")).rejects.toThrow(MESSAGE);
    await expect(import("@refractkit/manifest/components/button")).rejects.toThrow(MESSAGE);
  });
  it("require of the package and of a subpath throws the same message", () => {
    const require = createRequire(import.meta.url);
    expect(() => require("@refractkit/manifest")).toThrow(MESSAGE);
    expect(() => require("@refractkit/manifest/components/button")).toThrow(MESSAGE);
  });
  it("a static default import of a subpath prints the stub message, not a link error", () => {
    // a file inside the package folder resolves the package by its own name (self-reference through `exports`)
    const dir = mkdtempSync(join(here, "..", ".tmp-static-"));
    const entry = join(dir, "app.mjs");
    writeFileSync(entry, 'import x from "@refractkit/manifest/components/button";\nconsole.log(x);\n');
    const r = spawnSync(process.execPath, [entry], { encoding: "utf8", cwd: here });
    rmSync(dir, { recursive: true, force: true });
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain(MESSAGE);
    expect(r.stderr).not.toContain("does not provide an export");
  });
});
