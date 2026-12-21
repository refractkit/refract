// Step 201 (M1.T8.S17): `check.unknown-variable` in the app's CSS, the nearest-name fix on the build's `cli.content-unknown-var`, and the lines that say where the variable names are listed.
// Temp projects under the OS temp dir; every one is removed afterwards.
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";
import { makeNearest, normalise, segments } from "../../src/cli/nearest";
import type { PrintedNames } from "../../src/cli/nearest";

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
const RUN = "npx"; // the project has a package-lock.json
const LIST = `${RUN} refract check --list=variables`;
const names = (err: string): string[] => unknown(err).map((l) => /reads (--[\w-]+)/.exec(l)![1]!);
const sized = JSON.stringify({ format: 2, colors: { ink: "#111111" }, modes: { size: ["md", "sm"] }, layout: { spacing: { base: 4, modes: { size: { sm: 2 } } } } });
const css = (...uses: string[]): string => `.a {\n${uses.map((u) => `  margin: var(${u});`).join("\n")}\n}\n`;

describe("1. the misspelt names name the printed variable, once", () => {
  it("--app-colorInk, --app-fontSans and the token path spelling each get the real printed variable as the fix; no name is reported twice", async () => {
    const r = await run(project(), "check");
    const lines = unknown(r.err);
    expect(r.code).toBe(0);
    expect(lines.find((l) => l.includes("--app-colorInk"))).toContain(`use --app-color-ink (all names: ${LIST})`);
    expect(lines.find((l) => l.includes("--app-fontSans"))).toContain("use --app-font-sans");
    expect(lines.find((l) => l.includes("--app-typography-font-family-sans"))).toContain("use --app-font-sans");
    expect(r.err).toContain("src/app.css:6");
    // the duplicate count: both codes together, one line per use
    expect(names(r.err).sort()).toEqual(["--app-colorInk", "--app-fontSans", "--app-typography-font-family-sans", "--app-zzzzzzzzzzzz"]);
    expect(lines.every((l) => l.includes("check.unknown-variable"))).toBe(true);
  });
  it("--json: code, level, file, line and the fix", async () => {
    const r = await run(project(), "check", "--json");
    const msgs = (envelope(r.out)["messages"] as Record<string, unknown>[]).filter((m) => m["code"] === "check.unknown-variable");
    const ink = msgs.find((m) => String(m["problem"]).includes("--app-colorInk"))!;
    expect(ink).toMatchObject({ level: "warning", file: "src/app.css", line: 6 });
    expect(String(ink["fix"])).toContain("--app-color-ink");
  });
});

describe("2. what is not flagged", () => {
  it("another prefix, the app's own declared name, a printed name, a comment: not flagged; a far name names the list command", async () => {
    const r = await run(project(), "check");
    const text = unknown(r.err).join("\n");
    expect(text).not.toContain("--other-x");
    expect(text).not.toContain("--app-local");
    expect(text).not.toContain("--app-spacing-md");
    expect(text).not.toContain("commentedOut");
    const far = unknown(r.err).find((l) => l.includes("--app-zzzzzzzzzzzz"))!;
    expect(far).not.toContain("use --app");
    expect(far).toContain(`${LIST} zzzzzzzzzzzz`);
  });
  it("content: [] reads no app file: no finding", async () => {
    const r = await run(project(undefined, { content: [] }), "check");
    expect(unknown(r.err)).toEqual([]);
  });
  it("var(--a, var(--b)): both are judged; // in scss, a string, an interpolated name, a trailing dash and a .vue script string are not names", async () => {
    const dir = project(".a { margin: var(--app-colorInk, var(--app-spacingMd)); }\n", {}, {
      "src/b.scss": `// var(--app-lineComment)\n.b { color: var(--app-color-#{$n}); width: var(--app-size-); content: "var(--app-inString)"; background: url(//cdn.example/x.png); margin: var(--app-colour-ink); }\n`,
      "src/c.vue": `<template><div style="--app-viaAttr: 1px; margin: var(--app-viaAttr)"></div></template>\n<script>const s = "var(--app-inScript)";</script>\n<style>.c { margin: var(--app-badStyle); }</style>\n`,
    });
    // the fixture's app.css is replaced by the first argument; its own name list is the four below
    const r = await run(dir, "check");
    expect(names(r.err).sort()).toEqual(["--app-badStyle", "--app-colorInk", "--app-colour-ink", "--app-spacingMd"]);
    expect(unknown(r.err).find((l) => l.includes("--app-colour-ink"))).toContain("use --app-color-ink");
  });
});

describe("3. the build carries the same fix; --strict makes the check an error", () => {
  it("a trimming build: cli.content-unknown-var names the nearest printed variable", async () => {
    const r = await run(project(), "build");
    const line = r.err.split("\n").find((l) => l.includes("cli.content-unknown-var") && l.includes("--app-colorInk"))!;
    expect(line).toContain("use --app-color-ink");
    const far = r.err.split("\n").find((l) => l.includes("cli.content-unknown-var") && l.includes("--app-zzzzzzzzzzzz"))!;
    expect(far).toContain(`${LIST} zzzzzzzzzzzz`);
  });
  it("--strict: exit 1 and level error", async () => {
    const r = await run(project(), "check", "--strict", "--json");
    expect(r.code).toBe(1);
    const msgs = (envelope(r.out)["messages"] as Record<string, unknown>[]).filter((m) => m["code"] === "check.unknown-variable");
    expect(msgs.length).toBe(4);
    expect(msgs.every((m) => m["level"] === "error")).toBe(true);
  });
});

describe("4. the build summary and --list=variables say where the names are", () => {
  it("the summary names the check's list (with the project's runner) and the manifest", async () => {
    const r = await run(project(), "build");
    expect(r.out).toContain(`variable names: ${LIST} (or "tokens" in ./refract/manifest.json)`);
  });
  it("--list=variables lists every name an app may read with its kind, the filter keeps a path or a part of a name, and --json has the same", async () => {
    const dir = project(css("--app-ink"), {}, { "theme.json": sized });
    const all = await run(dir, "check", "--list=variables");
    expect(all.out).toMatch(/variables\n {2}--app-color-ink {2}token {2}colors\.ink\n {2}--app-spacing {2}token {2}layout\.spacing\n(?:.*\n)* {2}--app-_pad-size-1 {2}private {2}mode size/);
    const some = await run(dir, "check", "--list=variables", "spacing");
    expect(some.out).toContain("--app-spacing  token");
    expect(some.out).not.toContain("--app-color-ink");
    const json = envelope((await run(dir, "check", "--list=variables", "--json")).out)["result"].list.themes[0].variables as { name: string; kind: string }[];
    expect(json).toContainEqual({ name: "--app-_pad-size-1", kind: "private", source: "mode size" });
  });
});

describe("5. several themes, a stopped theme", () => {
  const two = { themes: [{ name: "a", theme: "./a.json" }, { name: "b", theme: "./b.json" }] };
  const a = JSON.stringify({ format: 2, colors: { ink: "#111111" } });
  const b = JSON.stringify({ format: 2, colors: { brand: "#2563eb" } });
  it("one merged set: the other theme's names are not unknown, in check or in build, and the fix is the same", async () => {
    const dir = project(css("--app-color-brand", "--app-color-ink", "--app-color-brnd"), two, { "a.json": a, "b.json": b });
    for (const cmd of ["check", "build"]) {
      const r = await run(dir, cmd);
      expect(names(r.err), cmd).toEqual(["--app-color-brnd"]);
      expect(unknown(r.err)[0]).toContain("use --app-color-brand");
    }
  });
  it("a theme that did not build: nothing is judged, one note names the theme", async () => {
    const dir = project(css("--app-color-brand", "--app-color-nope"), two, { "a.json": a, "b.json": JSON.stringify({ format: 2, colorz: {} }) });
    const r = await run(dir, "check");
    expect(names(r.err)).toEqual([]);
    expect(r.err.split("\n").filter((l) => l.includes("check.unknown-variable-skipped"))).toHaveLength(1);
    expect(r.err).toMatch(/the theme b did not build/);
  });
});

describe("6. private names, end to end", () => {
  it("a name only a private variable is near gets the private wording; a public one is preferred", async () => {
    const dir = project(css("--app-padSize1", "--app-color-inkk"), {}, { "theme.json": sized });
    const r = await run(dir, "check");
    expect(unknown(r.err).find((l) => l.includes("--app-padSize1"))).toMatch(/--app-_pad-size-1 is the nearest, but it is private/);
    expect(unknown(r.err).find((l) => l.includes("--app-color-inkk"))).toContain("use --app-color-ink");
  });
  it("mode toggles and generated variables are valid names but never suggested", async () => {
    const dir = project(css("--app-size-md", "--app-size-mdd"), {}, { "theme.json": sized });
    const r = await run(dir, "check");
    expect(names(r.err)).toEqual(["--app-size-mdd"]);
    expect(unknown(r.err)[0]).not.toContain("use --app-size-md");
  });
});

describe("7. the monorepo init line", () => {
  it("names the list command with the project's runner", async () => {
    const { listCommand } = await import("../../src/cli/nearest");
    expect(listCommand("pnpm exec")).toBe("pnpm exec refract check --list=variables");
  });
});

describe("8. the nearest-name function", () => {
  const readable = (...rows: [string, "token" | "component" | "private", string?][]): PrintedNames => ({ names: new Set(rows.map((r) => r[0])), readable: new Map(rows.map(([n, kind, path]) => [n, { kind, source: path ?? "", ...(path !== undefined && { path })}] as const)) });
  const fix = (p: PrintedNames, name: string) => makeNearest("app", p, "npx")(name);
  it("segments: camelCase, dashes, underscores, token paths", () => {
    expect(segments("--app-fontFamily", "app")).toEqual(["font", "family"]);
    expect(segments("typography.fontFamily.sans", "app")).toEqual(["typography", "font", "family", "sans"]);
    expect(normalise("--app-font-family", "app")).toBe("fontfamily");
  });
  const p = readable(["--app-color-ink", "token", "colors.ink"], ["--app-color-link", "token", "colors.link"], ["--app-font-sans", "token", "typography.fontFamily.sans"], ["--app-spacing", "token", "layout.spacing"], ["--app-spacing-md", "token", "layout.spacing.md"], ["--app-_pad-size-1", "private"]);
  it("dropped and swapped segments; a token path spelling", () => {
    expect(fix(p, "--app-ink-color").suggestions).toEqual(["--app-color-ink"]);
    expect(fix(p, "--app-sans").suggestions).toEqual(["--app-font-sans"]);
    expect(fix(p, "--app-typography-font-family-sans").suggestions).toEqual(["--app-font-sans"]);
  });
  it("a tie names both", () => {
    const f = fix(p, "--app-color-lnk");
    expect(f.suggestions).toEqual(["--app-color-ink", "--app-color-link"]);
    expect(f.fix).toContain("use --app-color-ink or --app-color-link");
  });
  it("a printed name plus an extra segment suggests nothing shorter and names the filter; a name far from all has the list command", () => {
    const only = readable(["--app-spacing", "token", "layout.spacing"]);
    const f = fix(only, "--app-spacing-lg");
    expect(f.suggestions).toEqual([]);
    expect(f.fix).toContain("npx refract check --list=variables spacing");
    expect(fix(p, "--app-qqqqqq").suggestions).toEqual([]);
  });
  it("private last: only when no public name is near", () => {
    expect(fix(p, "--app-padSize1")).toMatchObject({ suggestions: ["--app-_pad-size-1"], private: true });
    expect(fix(p, "--app-padSize1").fix).toContain("private");
  });
});
