// Step 185: `refract migrate` of a project on 0.1's SCSS. The scss instance is written live, and every line the report proposes for the fixture is pasted into its stylesheet and compiled by Dart Sass 1.50.0 and 2.x.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sassMaths } from "../src/sass.ts";
import type { ReportItem } from "../src/index.ts";

const PKG = join(__dirname, "..");
const PACKAGES = join(PKG, "..");
const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const VERSIONS = ["sass-1.50.0", "sass-2"];
const read = (dir: string, f: string): string => readFileSync(join(dir, f), "utf8");
const sass = (dir: string, version: string, entry: string) => spawnSync(process.execPath, [join(__dirname, "scss-compile.cjs"), version, dir, join(dir, entry)], { encoding: "utf8" });
const node = (dir: string, bin: string, ...args: string[]) => spawnSync(process.execPath, [join(PACKAGES, bin), ...args], { cwd: dir, encoding: "utf8" });

function project(): string {
  const dir = mkdtempSync(join(tmpdir(), "refract-migrate-scss-"));
  made.push(dir);
  cpSync(join(__dirname, "fixtures/app-scss"), dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "acme-web", type: "module" }));
  mkdirSync(join(dir, "node_modules/@theme-registry"), { recursive: true });
  mkdirSync(join(dir, "node_modules/@refractkit"), { recursive: true });
  for (const n of ["refract", "refract-css", "refract-scss"]) symlinkSync(join(PACKAGES, n), join(dir, "node_modules/@theme-registry", n), "dir");
  for (const [n, folder] of [["core", "refract"], ["css", "refract-css"], ["scss", "refract-scss"]] as const) symlinkSync(join(PACKAGES, folder), join(dir, "node_modules/@refractkit", n), "dir");
  return dir;
}

/** The first text in backticks after `lead`. */
const quoted = (text: string, lead: string): string => {
  const at = text.indexOf(lead);
  expect(at, `${lead} in ${text}`).toBeGreaterThanOrEqual(0);
  return /`([^`]+)`/.exec(text.slice(at + lead.length - (lead.endsWith("`") ? 1 : 0)))![1]!;
};
const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

describe("185. a project on 0.1's SCSS", () => {
  let dir: string;
  let items: ReportItem[];
  let report: string;
  beforeAll(() => {
    dir = project();
    const r = node(dir, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--json", "--scan", "src/**/*");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    items = (JSON.parse(r.stdout) as { result: { items: ReportItem[] } }).result.items;
    report = read(dir, "migrate-report.md");
  });

  it("writes the scss instance live, says what to install and how to load it, and the config builds into scss/", () => {
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('{ use: "scss", out: "./scss" },');
    expect(config).not.toContain("//     {");
    expect(config).not.toContain("not supported yet");
    // the fixture has no compiler of its own; the adapter is linked in, so it is not named
    expect(report).toContain("npm install -D sass@^1.50.0");
    expect(report).toContain('`@use "generated/scss/scss/theme";` once, in the root stylesheet');
    expect(report).toContain('`@use "generated/scss/scss/api" as dt;`');
    expect(report).toContain("no maps, mixins, functions or media helpers");
    const b = node(dir, "refract/dist/cli/bin.cjs", "build");
    expect(b.status, b.stderr + b.stdout).toBe(0);
    expect(read(dir, "generated/scss/scss/_theme.scss")).toContain("@use");
    expect(read(dir, "generated/scss/scss/_api.scss")).toContain('@forward "tokens"');
  });

  /** The fixture's stylesheet with each line the report proposes put where it says. `names` gives what a variable's old name becomes. */
  function rewritten(names: "new" | "old"): string {
    const lines = read(dir, "src/styles/app.scss").split("\n");
    const at = (place: string): number => Number(/:(\d+)$/.exec(place)![1]) - 1;
    for (const i of items) {
      const k = (i.source.line ?? 0) - 1;
      if (i.path === "calls.import-scss") lines[k] = quoted(i.what, "In 0.2: ");
      if (i.path === "calls.media-query") lines[k] = lines[k]!.replace(quoted(i.what, "in place of "), quoted(i.what, "In 0.2: "));
      if (i.path.startsWith("classes.") && i.what.includes("Sass extends it")) for (const e of i.entries) lines[at(e)] = lines[at(e)]!.replace(/@extend [^;]+;/, quoted(i.what, "): write "));
    }
    if (names === "old") {
      // the alias partial takes the old namespace's place
      lines[lines.findIndex((l) => l.includes('/scss/api" as dt;'))] += '\n@use "old-names" as v;';
      return lines.join("\n");
    }
    for (const i of items.filter((x) => x.path.startsWith("variables.$"))) {
      const old = new RegExp(`(?:v\\.)?${escape(i.path.slice("variables.".length))}(?![\\w-])`, "g");
      const calculated = /Sass calculates with it \(([^)]*)\)/.exec(i.what)?.[1]?.split(", ") ?? [];
      for (const e of i.entries) lines[at(e)] = lines[at(e)]!.replace(old, calculated.includes(e) ? quoted(i.what.slice(i.what.indexOf("Sass calculates")), "write ") : quoted(i.what, "module: write "));
    }
    return lines.join("\n");
  }

  it("proposes an exact line for each usage", () => {
    const next = rewritten("new");
    expect(next).toContain('@use "generated/scss/scss/api" as dt;\n@use "generated/scss/scss/theme";');
    expect(next).toContain("$tones: (brand: dt.$color-brand, ink: dt.$color-ink);");
    expect(next).toContain('background: rgba(dt.value("color-brand"), 0.5);');
    expect(next).toContain('margin: dt.value("spacing-md") * 2;');
    expect(next).toContain('top: 0 - dt.value("spacing-sm");');
    expect(next).toContain("width: calc(100% - #{dt.$spacing-md});");
    expect(next).toContain("@include dt.media-up(md) {");
    expect(next).toContain(".action { @include dt.button; }");
    expect(next).toContain(".action-loud { @include dt.button-loud; }");
    expect(next).toContain('.caption { @include dt.typography("text.label"); }');
    expect(next).not.toContain("$dt-");
  });

  it.each(VERSIONS)("the proposed lines compile on %s", (version) => {
    writeFileSync(join(dir, "src/styles/next.scss"), rewritten("new"));
    const r = sass(dir, version, "src/styles/next.scss");
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toContain("var(--dt-color-brand)");
    expect(r.stdout).toContain("font-size: var(--dt-text-sm)");
    expect(r.stdout).toContain("@media (width >= 768px)");
    expect(r.stdout).not.toMatch(/var\([^)]*\) \*|-var\(/);
  });

  it.each(VERSIONS)("the old-names partial keeps the old names on %s, and a prefixed @forward does not", (version) => {
    const alias = items.find((i) => i.path === "sass.old-names")!;
    writeFileSync(join(dir, "src/styles/_old-names.scss"), `${alias.entries.join("\n")}\n`);
    writeFileSync(join(dir, "src/styles/kept.scss"), rewritten("old"));
    const kept = sass(dir, version, "src/styles/kept.scss");
    expect(kept.status, kept.stderr).toBe(0);
    writeFileSync(join(dir, "src/styles/_forwarded.scss"), `@forward ${/@forward ("[^"]+") as/.exec(alias.what)![1]} as dt-*;\n`);
    writeFileSync(join(dir, "src/styles/reader.scss"), '@use "forwarded" as v;\n.a { color: v.$dt-colors-brand; }\n');
    const forwarded = sass(dir, version, "src/styles/reader.scss");
    expect(forwarded.status).toBe(1);
    expect(forwarded.stderr).toContain("Undefined variable");
  });

  it("names no sass to install where the project declares it", () => {
    const other = project();
    writeFileSync(join(other, "package.json"), JSON.stringify({ name: "acme-web", type: "module", devDependencies: { sass: "^1.77.0" } }));
    expect(node(other, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts").status).toBe(0);
    expect(read(other, "migrate-report.md")).not.toContain("npm install -D sass");
  });

  it("knows where Sass calculates", () => {
    for (const line of ["margin: $x * 2;", "margin: 0 - $x;", "top: -$x;", "top: -#{$x};", "a: math.div($x, 2);", "a: darken($x, 10%);", "@media (min-width: $x) {", "@if $x > 4px {", "a: $x + 1px;", "top: -($x);", "a: v.$x*2;"])
      expect(sassMaths(line, "$x"), line).toBe(true);
    for (const line of ["margin: $x $x;", "width: calc(100% - #{$x});", "border: 1px solid $x;", "font: $x/1.5 serif;", "a: $x-large * 2;", "a: $x; // 2 * 3", "@include card($x);", "box-shadow: 0 -2px $x;"])
      expect(sassMaths(line, "$x"), line).toBe(false);
  });
});
