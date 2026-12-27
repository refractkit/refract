// Step 305 item 9 (M1.T9.S72): a .ts theme under node_modules fails with Node's raw text; the message now says what to do.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { failureOf, importConfigModule } from "../../src/cli/load-module";

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

describe("a .ts file under node_modules", () => {
  it("a real import of one says to ship a built .js or .json entry, and where the docs say so", async () => {
    const dir = mkdtempSync(join(tmpdir(), "refract-nm-"));
    made.push(dir);
    mkdirSync(join(dir, "node_modules", "acme-ui"), { recursive: true });
    writeFileSync(join(dir, "node_modules", "acme-ui", "theme.ts"), "export default { format: 2 };\n");
    const r = await importConfigModule(join(dir, "node_modules", "acme-ui", "theme.ts"), 1);
    // Node 22.18 and later refuse the file; an older Node has no stripping and fails otherwise: the hint is for the refusal
    if (!("failure" in r)) return;
    if (!/node_modules/.test(r.failure.problem)) return;
    expect(r.failure.fix).toMatch(/built \.js or \.json entry/);
    expect(r.failure.fix).toContain("Monorepo, deploy and Docker");
  });
  it("the refusal's code or text alone is enough", () => {
    const e = Object.assign(new Error("Stripping types is currently unsupported for files under node_modules, for /x/node_modules/a/theme.ts"), { code: "ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING" });
    const f = failureOf(e, import.meta.filename);
    expect(f.fix).toMatch(/built \.js or \.json entry/);
    expect(f.fix).not.toMatch(/^fix the error in the file/);
    expect(failureOf(new Error("Stripping types is currently unsupported for files under node_modules"), import.meta.filename).fix).toMatch(/built \.js or \.json entry/);
  });
});
