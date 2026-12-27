// Step 232a item 1 (Q1314, ADR 0009 decision 5): the project scan never reads `migrate-report.md` or `migrate-classes.json`, wherever they are.
// A report quotes 0.1's and 0.2's variable names; read as project text it warned `cli.content-unknown-var` and kept tokens from trimming.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
const project = (more: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-mig-"));
  made.push(dir);
  mkdirSync(join(dir, "src"), { recursive: true });
  copyFileSync(join(FIX, "theme.json"), join(dir, "theme.json"));
  writeFileSync(join(dir, "src", "app.css"), ".a { margin: var(--app-spacing-md); }\n");
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ adapters: [{ use: "css" }] }));
  writeFileSync(join(dir, "package.json"), '{"name":"app"}');
  for (const [f, text] of Object.entries(more)) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
const build = async (cwd: string) => {
  let err = "";
  const code = await main(["build"], { cwd, stdout: { write: () => undefined }, stderr: { write: (t) => (err += t) } });
  return { code, err };
};
/** Every css file the build wrote, by path. */
const printed = (dir: string, at = join(dir, "refract")): Record<string, string> =>
  Object.fromEntries(readdirSync(at, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(".css")).map((e) => [join(e.parentPath, e.name).slice(dir.length), readFileSync(join(e.parentPath, e.name), "utf8")]));

describe("the scan skips migrate's files", () => {
  const report = "# migrate report\n\n`var(--acme-x)` became `var(--app-color-ink)`; the 0.1 name was `--app-zzzzzzzzzzzz`.\n";
  it("a report quoting variables adds no cli.content-unknown-var and changes no printed token", async () => {
    const bare = project({});
    const without = await build(bare);
    const here = project({ "migrate-report.md": report, "migrate-classes.json": JSON.stringify({ variables: ["--app-color-ink"] }), "nested/migrate-report.md": report });
    const withFiles = await build(here);
    expect(without.code).toBe(0);
    expect(withFiles.code).toBe(0);
    expect(withFiles.err).not.toContain("--acme-x");
    expect(withFiles.err).not.toContain("--app-zzzzzzzzzzzz");
    expect(withFiles.err).toBe(without.err);
    const a = printed(bare);
    const b = printed(here);
    expect(Object.values(b)).toEqual(Object.values(a));
    // the css it printed lacks the token the report named (--app-color-ink is read by nothing else), as without the file
    expect(Object.values(b).join("\n")).not.toContain("--app-color-ink");
  });
  it("the same text in another file is read, as before", async () => {
    const dir = project({ "notes.md": report });
    const r = await build(dir);
    expect(r.err).toContain("--app-zzzzzzzzzzzz");
    // positive control: the variable notes.md quotes is kept (it prints), which the report file's copy of the text does not do
    expect(Object.values(printed(dir)).join("\n")).toContain("--app-color-ink");
  });
});

describe("step 232a item 3: adapter.not-installed names one package spelling", () => {
  it("the problem and the fix both name @refractkit/json, and neither the 0.1 package", async () => {
    const themes = [{ name: "main", theme: "./theme.json" }, { name: "native", theme: "./native.json" }];
    const theme = JSON.stringify({ format: 2, colors: { ink: "#111111" } });
    const dir = project({ "native.json": theme, "refract.config.json": JSON.stringify({ themes, adapters: ["css", { use: "json", name: "json-native", theme: "native" }] }) });
    let out = "";
    const code = await main(["build", "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
    expect(code).toBe(1);
    const m = JSON.parse(out).messages.find((x: { code: string }) => x.code === "adapter.not-installed");
    expect(m.problem).toContain("@refractkit/json");
    expect(m.fix).toContain("npm install -D @refractkit/json");
    expect(m.problem + m.fix).not.toContain("@theme-registry/refract-json");
  });
});

describe("step 261a: an adapter is the 0.2 package or nothing", () => {
  it("a 0.1 adapter installed alone is not the css adapter: adapter.not-installed names @refractkit/css", async () => {
    const dir = project({});
    rmSync(join(dir, "node_modules", "@refractkit", "css"));
    mkdirSync(join(dir, "node_modules", "@theme-registry"), { recursive: true });
    symlinkSync(CSS_PKG, join(dir, "node_modules", "@theme-registry", "refract-css"), "dir");
    let out = "";
    const code = await main(["build", "--json"], { cwd: dir, stdout: { write: (t) => (out += t) }, stderr: { write: () => undefined } });
    expect(code).toBe(1);
    const m = JSON.parse(out).messages.find((x: { code: string }) => x.code === "adapter.not-installed");
    expect(m.problem).toContain("@refractkit/css");
    expect(m.fix).toContain("npm install -D @refractkit/css");
  });
});

describe("step 305 item 7: the scan skips the files a build wrote (its ledger), in every output folder, never a folder", () => {
  it("after out changes, the old folder's css-data.json and manifest.json are not read (no cli.content-unknown-var on them)", async () => {
    const dir = project({});
    const writeConfig = (out: string): void => writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ out, adapters: [{ use: "css" }] }));
    writeConfig("gen");
    const first = await build(dir);
    expect(first.code).toBe(0);
    expect(readdirSync(join(dir, "gen"))).toContain("css-data.json");
    // an old variable the new theme no longer has, named by the old output (its css-data.json is a property list)
    writeFileSync(join(dir, "gen", "css-data.json"), readFileSync(join(dir, "gen", "css-data.json"), "utf8").replace("--app-spacing-md", "--app-spacing-gone"));
    writeConfig("gen3");
    const second = await build(dir);
    expect(second.code).toBe(0);
    expect(second.err).not.toContain("css-data.json");
    expect(second.err).not.toContain("--app-spacing-gone");
  });
  it("a user's own css-data.json and manifest.json beside src/app.css are read: the tokens they name are printed", async () => {
    const data = JSON.stringify({ version: 1.1, properties: [{ name: "--app-color-ink" }] });
    const dir = project({ "src/css-data.json": data, "src/manifest.json": JSON.stringify({ manifest: 2, note: "var(--app-color-ink)" }) });
    const r = await build(dir);
    expect(r.code).toBe(0);
    expect(Object.values(printed(dir)).join("\n")).toContain("--app-color-ink");
    // the same folder without those files does not print the token
    const bare = project({});
    await build(bare);
    expect(Object.values(printed(bare)).join("\n")).not.toContain("--app-color-ink");
  });
  it("a file of the project that only looks like one (an app's own manifest.json) is still read", async () => {
    const dir = project({ "public/manifest.json": JSON.stringify({ name: "app", note: "var(--app-zzzzzzzzzzzz)" }) });
    const r = await build(dir);
    expect(r.err).toContain("--app-zzzzzzzzzzzz");
  });
});
