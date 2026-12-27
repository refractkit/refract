// Step 305 item 9 (M1.T9.S72): a .ts theme under node_modules fails with Node's raw text; the message now says what to do. The built CLI runs on a real folder (vitest's own import would not refuse the file).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { failureOf } from "../../src/cli/load-module";

const BIN = fileURLToPath(new URL("../../dist/cli/bin.cjs", import.meta.url));
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const fixture = (config: object, theme: object | undefined): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-nm-"));
  made.push(dir);
  mkdirSync(join(dir, "node_modules", "acme-ui"), { recursive: true });
  writeFileSync(join(dir, "package.json"), '{"name":"app"}');
  writeFileSync(join(dir, "node_modules", "acme-ui", "package.json"), '{"name":"acme-ui","version":"1.0.0","type":"module"}');
  writeFileSync(join(dir, "node_modules", "acme-ui", "theme.ts"), "export default { format: 2, colors: { ink: '#111111' } };\n");
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify(config));
  if (theme !== undefined) writeFileSync(join(dir, "theme.json"), JSON.stringify(theme));
  return dir;
};
const run = (dir: string): string => spawnSync(process.execPath, [BIN, "build"], { cwd: dir, encoding: "utf8" }).stderr;

describe("a .ts file under node_modules (the built CLI)", () => {
  it("a theme named in themes: the message says to ship a built .js or .json entry, and names the guide and its section", () => {
    const err = run(fixture({ themes: ["acme-ui/theme.ts"], adapters: [{ use: "css" }] }, undefined));
    expect(err).toContain("config.load-failed");
    expect(err).toMatch(/built \.js or \.json entry/);
    expect(err).toContain("Monorepo, deploy and Docker guide, section Deploy");
    expect(err).not.toContain("docs/guides");
  });
  it("a theme reached by extends says so too", () => {
    const err = run(fixture({ adapters: [{ use: "css" }] }, { format: 2, extends: "acme-ui/theme.ts" }));
    expect(err).toMatch(/built \.js or \.json entry/);
    expect(err).toContain("name that file in extends");
  });
});
describe("the hint alone", () => {
  it("the refusal's code or text is enough", () => {
    const e = Object.assign(new Error("Stripping types is currently unsupported for files under node_modules, for /x"), { code: "ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING" });
    expect(failureOf(e, import.meta.filename).fix).toMatch(/built \.js or \.json entry/);
    expect(failureOf(new Error("Stripping types is currently unsupported for files under node_modules"), import.meta.filename).fix).toMatch(/built \.js or \.json entry/);
  });
});
