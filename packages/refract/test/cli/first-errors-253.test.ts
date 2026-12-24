// Step 253a (Q1381, 8): a `var()` inside a media query in a project CSS file has its own problem and fix (`check.unknown-variable` path).
// Temp projects under the OS temp dir; every one is removed afterwards.
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures", "unknown-variable");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const project = (css: string | undefined = undefined, extra: Record<string, unknown> = {}, more: Record<string, string> = {}): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-unk-"));
  made.push(dir);
  mkdirSync(join(dir, "src"), { recursive: true });
  copyFileSync(join(FIX, "theme.json"), join(dir, "theme.json"));
  if (css === undefined) copyFileSync(join(FIX, "src", "app.css"), join(dir, "src", "app.css"));
  else writeFileSync(join(dir, "src", "app.css"), css);
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ adapters: [{ use: "css" }], ...extra }));
  writeFileSync(join(dir, "package.json"), '{"name":"app"}');
  writeFileSync(join(dir, "package-lock.json"), "");
  for (const [f, text] of Object.entries(more)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@theme-registry", "refract"), "dir");
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
/** Every message line of both codes: a name reported twice shows here. */
const unknown = (err: string): string[] => err.split("\n").filter((l) => l.includes("[check.unknown-variable]") || l.includes("[cli.content-unknown-var]"));
const envelope = (out: string): Record<string, any> => JSON.parse(out); // eslint-disable-line @typescript-eslint/no-explicit-any
const GENERIC = "a media query cannot read a variable; write the width, or use `at` / the `md:` prefix in the theme";
const WIDE = JSON.stringify({ format: 2, colors: { ink: "#111111" }, breakpoints: { md: 800, wide: 1400 } });
const messages = async (dir: string, ...argv: string[]) => (envelope((await run(dir, ...argv, "--json")).out)["messages"] as Record<string, unknown>[]).filter((x) => x["code"] === "check.unknown-variable" || x["code"] === "cli.content-unknown-var");

describe("var() in a media query, in refract check and in refract build", () => {
  for (const cmd of ["check", "build"]) {
    it(`${cmd}: an unknown name in an @media prelude says a media query cannot read a variable; no width is made up`, async () => {
      const m = await messages(project("@media (min-width: var(--app-breakpoint-md)) {\n  .a { margin: 0; }\n}\n"), cmd);
      expect(m).toHaveLength(1);
      expect(m[0]).toMatchObject({ level: "warning", file: "src/app.css", problem: "src/app.css reads --app-breakpoint-md in a media query", fix: GENERIC });
    });
    it(`${cmd}: the breakpoint is named, with the theme's own width, when the name ends in one of the theme's breakpoints`, async () => {
      const css = "@media (min-width: var(--app-breakpoint-md)) { .a { margin: 0; } }\n@media (min-width: var(--app-breakpoint-wide)) { .a { margin: 0; } }\n@media (min-width: var(--app-foo)) { .a { margin: 0; } }\n";
      const m = await messages(project(css, {}, { "theme.json": WIDE }), cmd);
      expect(m.map((x) => [x["problem"], x["fix"]])).toEqual([
        ["src/app.css reads --app-breakpoint-md in a media query", "a media query cannot read a variable; write the width (`md` is 800px), or use `at` / the `md:` prefix in the theme"],
        ["src/app.css reads --app-breakpoint-wide in a media query", "a media query cannot read a variable; write the width (`wide` is 1400px), or use `at` / the `wide:` prefix in the theme"],
        ["src/app.css reads --app-foo in a media query", GENERIC],
      ]);
    });
    it(`${cmd}: the same name outside a media query keeps the unknown-name message`, async () => {
      const m = await messages(project("@media (min-width: 768px) {\n  .a { margin: var(--app-breakpoint-md); }\n}\n"), cmd);
      expect(m).toHaveLength(1);
      expect(String(m[0]!["fix"])).not.toContain("media query");
      expect(String(m[0]!["problem"])).not.toContain("media query");
    });
  }
  it("a theme with no md does not name the md: prefix (N5)", async () => {
    const theme = JSON.stringify({ format: 2, colors: { ink: "#111111" }, breakpoints: { sm: 500, lg: 1200 } });
    const m = await messages(project("@media (min-width: var(--app-foo)) { .a { margin: 0; } }\n", {}, { "theme.json": theme }), "check");
    expect(m[0]!["fix"]).toBe("a media query cannot read a variable; write the width, or use `at` / the `sm:` prefix in the theme");
  });
  it("check: two uses on one line, one in the prelude and one in the block: each its own message", async () => {
    const m = await messages(project("@media (min-width: var(--app-bp)) { .a { margin: var(--app-gap); } }\n"), "check");
    expect(m.map((x) => [x["path"], String(x["fix"]) === GENERIC])).toEqual([["--app-bp", true], ["--app-gap", false]]);
  });
  it("check --strict makes it an error, with the same text", async () => {
    const r = await run(project("@media (max-width: var(--app-breakpoint-md)) {\n  .a { margin: 0; }\n}\n"), "check", "--strict");
    expect(r.code).not.toBe(0);
    expect(unknown(r.err)[0]).toContain("in a media query");
  });
});
