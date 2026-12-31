// Step 185: `refract migrate` of a project on 0.1's SCSS. The scss instance is written live, and every line the report proposes for the fixture is pasted into its stylesheet and compiled by Dart Sass 1.50.0 and 2.x.
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readSass, sassUse } from "../src/sass.ts";
import { fromOklch, toHex } from "../src/colour.ts";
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

  it("writes the scss instance live, says what to install and how to load it, and the config builds into scss/, not scss/scss/", () => {
    const config = read(dir, "refract.config.ts");
    expect(config).toContain('    "scss",\n');
    expect(config).not.toContain("//     {");
    expect(config).not.toContain("not supported yet");
    // the fixture has no compiler of its own; the adapter is linked in, so it is not named
    expect(report).toContain("npm install -D sass@^1.50.0");
    expect(report).toContain('`@use "generated/scss/theme";` once, in the root stylesheet');
    expect(report).toContain('`@use "generated/scss/api" as dt;`');
    expect(report).toContain("no maps, mixins, functions or media helpers");
    const b = node(dir, "refract/dist/cli/bin.cjs", "build");
    expect(b.status, b.stderr + b.stdout).toBe(0);
    expect(read(dir, "generated/scss/_theme.scss")).toContain("@use");
    expect(read(dir, "generated/scss/_api.scss")).toContain('@forward "tokens"');
  });

  const SHEETS = ["app.scss", "indented.sass", "parts/_tokens.scss", "parts/_reader.scss", "parts/_negated.scss"];

  /** The fixture's stylesheets with each line the report proposes put where it says, as a reader of the report would. `names`: what a variable's old name becomes. */
  function rewritten(names: "new" | "old"): Record<string, string> {
    const files = Object.fromEntries(SHEETS.map((f) => [`src/styles/${f}`, read(dir, `src/styles/${f}`).split("\n")]));
    const at = (place: string): [string[], number] => {
      const m = /^(.*):(\d+)$/.exec(place)!;
      return [files[m[1]!]!, Number(m[2]) - 1];
    };
    for (const i of items) {
      const [lines, k] = i.source.line === undefined ? [[], 0] : at(`${i.source.file}:${i.source.line}`);
      if (i.path === "calls.import-scss") lines[k] = quoted(i.what, "In 0.2: ");
      if (i.path === "calls.media-query") lines[k] = lines[k]!.replace(quoted(i.what, "in place of "), quoted(i.what, "In 0.2: "));
      if (i.path.startsWith("classes.") && i.what.includes("Sass extends it"))
        for (const e of i.entries) {
          const [l, n] = at(e);
          const include = e.includes(".sass:") && i.what.includes("in the indented syntax") ? quoted(i.what.slice(i.what.indexOf("): write ")), "` (") : quoted(i.what, "): write ");
          l[n] = l[n]!.replace(new RegExp(`@extend ${escape(`.${i.path.slice("classes.".length)}`)}(?![\\w-]);?`), include);
        }
    }
    if (names === "new")
      for (const i of items.filter((x) => x.path.startsWith("variables.$") && x.what.includes("module"))) {
        const old = new RegExp(`(?:\\b[a-z]\\.)?${escape(i.path.slice("variables.".length))}(?![\\w-])`, "g");
        const some = /not a plain CSS value \(([^)]*)\)/.exec(i.what)?.[1]?.split(", ");
        for (const e of i.entries) {
          const [l, n] = at(e);
          const minus = /a - stands against it \(([^)]*)\)/.exec(i.what)?.[1]?.split(", ");
          if (minus?.includes(e)) l[n] = l[n]!.replace(new RegExp(`-${escape(i.path.slice("variables.".length))}(?![\\w-])`, "g"), quoted(i.what.slice(i.what.indexOf("a - stands against")), "write "));
          l[n] = l[n]!.replace(old, some?.includes(e) ? quoted(i.what.slice(i.what.indexOf("not a plain CSS value")), "write ") : quoted(i.what, "module: write "));
        }
      }
    for (const i of items.filter((x) => x.path === "calls.import-add")) files[i.source.file!]!.unshift(quoted(i.what, "add "));
    if (names === "old") {
      // the alias partial takes the old namespaces' place
      for (const [f, lines] of Object.entries(files)) {
        const semi = f.endsWith(".sass") ? "" : ";";
        const k = lines.findIndex((l) => /\/scss\/api" as dt;?$/.test(l));
        if (k === -1) continue;
        if (lines[k]!.startsWith("@use") && f.endsWith("_tokens.scss")) continue;
        const as = f.endsWith("_negated.scss") ? "*" : f.endsWith("_reader.scss") ? undefined : "v";
        if (as !== undefined) lines.splice(k + 1, 0, `@use "old-names" as ${as}${semi}`);
      }
      // the app's own partial forwarded the variables: it forwards the old names now
      files["src/styles/parts/_tokens.scss"] = ['@forward "old-names";'];
      files["src/styles/parts/_reader.scss"] = read(dir, "src/styles/parts/_reader.scss").split("\n");
    }
    return Object.fromEntries(Object.entries(files).map(([f, l]) => [f, l.join("\n")]));
  }
  /** The rewritten stylesheets compiled in a copy of the project that holds the built theme. */
  function compiled(files: Record<string, string>, version: string, name: string, partial?: string): { css: string; stderr: string; status: number | null } {
    const copy = join(dir, name);
    rmSync(copy, { recursive: true, force: true });
    cpSync(join(dir, "generated"), join(copy, "generated"), { recursive: true });
    cpSync(join(dir, "src"), join(copy, "src"), { recursive: true });
    for (const [f, text] of Object.entries(files)) writeFileSync(join(copy, f), text);
    if (partial !== undefined) writeFileSync(join(copy, "_old-names.scss"), partial);
    const r = sass(copy, version, "src/styles/app.scss");
    return { css: r.stdout, stderr: r.stderr, status: r.status };
  }
  /** What 0.1 printed for the same stylesheets: its variables were the literal values, its classes plain rules. */
  function baseline(version: string): string {
    const copy = join(dir, "baseline");
    rmSync(copy, { recursive: true, force: true });
    cpSync(join(__dirname, "fixtures/app-scss/src"), join(copy, "src"), { recursive: true });
    mkdirSync(join(copy, "generated/scss"), { recursive: true });
    writeFileSync(join(copy, "generated/scss/_variables.scss"), Object.entries({ "colors-ink": "#222222", "colors-brand": "#3b7a57", "layout-spacing-sm": "8px", "layout-spacing-md": "16px", "typography-fontsize-sm": "14px", "breakpoints-md": "768px" }).map(([k, v]) => `$dt-${k}: ${v};\n`).join(""));
    const rules = { "button-root": "display: inline-flex", "button-loud": "opacity: 0.9", "pill-solid": "display: inline-flex; background-color: #000000", "pill-soft": "display: inline-flex; background-color: #ffffff", "chip-root": "display: inline-block; padding: 4px", "chip-root-size-lg": "padding: 8px" };
    writeFileSync(join(copy, "generated/scss/styles.scss"), `${Object.entries(rules).map(([k, v]) => `.dt-components-${k} { ${v}; }\n`).join("")}.dt-typography-text-label { font-size: 14px; }\n`);
    const r = sass(copy, version, "src/styles/app.scss");
    expect(r.status, r.stderr).toBe(0);
    return r.stdout;
  }
  /** The declarations each selector of the app's own ends up with, per media query: layers aside, `var()` read from the theme's `:root`, colours as hex, rem as px. */
  function own(css: string): Record<string, Record<string, string>> {
    const vars = new Map<string, string>();
    const out: Record<string, Record<string, string>> = {};
    const stack: string[] = [];
    for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{|([^{};]+);|\}|([^{};]+)(?=\})/g)) {
      if (m[1] !== undefined) stack.push(m[1].trim());
      else if (m[0] === "}") stack.pop();
      else {
        const decl = /^\s*([\w-]+)\s*:\s*([\s\S]*?)\s*$/.exec(m[2] ?? m[3] ?? "");
        const sel = stack.filter((x) => !x.startsWith("@"));
        if (decl === null) continue;
        if (decl[1]!.startsWith("--") && sel.join() === ":root" && !stack.some((x) => x.startsWith("@media"))) vars.set(decl[1]!, decl[2]!);
        const media = stack.filter((x) => x.startsWith("@media")).join(" ").replace("(min-width: 768px)", "(width >= 768px)").replace("(min-width: 576px) and (max-width: 767px)", "(576px <= width < 768px)");
        for (const one of (sel[sel.length - 1] ?? "").split(",").map((x) => x.trim()).filter((x) => x.startsWith(".app-") && !x.includes(":where("))) (out[`${media} ${one}`] ??= {})[decl[1]!] = decl[2]!;
      }
    }
    const value = (v: string): string => {
      let x = v;
      for (let k = 0; k < 5; k++) x = x.replace(/var\((--[\w-]+)\)/g, (all, n: string) => vars.get(n) ?? all);
      return x
        .replace(/oklch\(([\d.]+)(%?) ([\d.]+) ([\d.]+|none)\)/g, (_, l: string, pc: string, c: string, h: string) => toHex(fromOklch({ L: Number(l) * (pc === "" ? 100 : 1), C: Number(c), h: h === "none" ? 0 : Number(h) })))
        .replace(/([\d.]+)rem\b/g, (_, n: string) => `${Number(n) * 16}px`)
        .replace(/calc\((\d+)px \* (\d+)\)/g, (_, a: string, b: string) => `${Number(a) * Number(b)}px`)
        .toLowerCase();
    };
    for (const decls of Object.values(out)) for (const [k, v] of Object.entries(decls)) decls[k] = value(v);
    return out;
  }

  it("proposes an exact line for each usage, and nothing from a comment or a string", () => {
    const next = rewritten("new");
    const app = next["src/styles/app.scss"]!;
    expect(app).toContain('@use "generated/scss/api" as dt;\n@use "generated/scss/theme";');
    expect(app).toContain('$tones: (brand: dt.value("color-brand"), ink: dt.value("color-ink"));');
    expect(app).toContain("@include inset(dt.value(\"spacing-sm\"));");
    expect(app).toContain("width: calc(100% - #{dt.$spacing-md});");
    expect(app).toContain("height: calc(dt.$spacing-md * 2);");
    expect(app).toContain("padding: dt.$spacing-md dt.$spacing-sm; border: 1px solid dt.$color-ink;");
    expect(app).toContain("@include dt.media-up(md) {");
    expect(app).toContain("@include dt.media-between(sm, md) {");
    expect(app).toContain('.app-cta { @include dt.pill($kind: "solid"); }');
    expect(app).toContain(".app-tag { @include dt.chip; @include dt.chip($size: \"lg\"); }");
    expect(app).toContain('.app-caption { @include dt.typography("text.label"); }');
    expect(app).toContain('content: "$dt-colors-brand"; background: url("img/$dt-colors-brand.png");');
    expect(app).toContain("// $dt-colors-brand * 2 is not code, and neither is v.$dt-layout-spacing-md");
    expect(next["src/styles/parts/_negated.scss"]).toContain('margin-left: -1 * dt.value("spacing-sm"); margin-top: -#{dt.value("spacing-md")};');
    expect(next["src/styles/parts/_reader.scss"]).toContain('@use "generated/scss/api" as dt;\n');
    // the indented syntax takes no `;`
    const indented = next["src/styles/indented.sass"]!;
    expect(indented).toContain('@use "generated/scss/api" as dt\n@use "generated/scss/theme"\n');
    expect(indented).toContain("  @include dt.button-loud\n");
    expect(indented).not.toContain(";");
    const places = items.flatMap((i) => i.entries.filter((e) => /:\d+$/.test(e)).map((e) => `${i.path} ${e}`));
    expect(new Set(places).size).toBe(places.length);
    expect(report).toContain("### 0.1 classes\n");
    expect(report).toContain("### 0.1 variables\n\n`value()` does not follow modes; use `dt.$x` where the value should.");
    expect(report).toContain("### Keeping the old Sass names\n");
  });

  it.each(VERSIONS)("the report followed to the letter prints the CSS 0.1 printed, on %s", (version) => {
    const r = compiled(rewritten("new"), version, "next");
    expect(r.status, r.stderr).toBe(0);
    const before = own(baseline(version));
    expect(Object.keys(before).length).toBeGreaterThan(20);
    expect(own(r.css)).toEqual(before);
    expect(r.css).not.toMatch(/-var\(|var\([^()]*\)[\w(]|var\([^()]*\)\/\d/);
  });

  it.each(VERSIONS)("the old-names partial keeps the CSS on %s, and a prefixed @forward does not keep the names", (version) => {
    const alias = items.find((i) => i.path === "sass.old-names")!;
    expect(alias.what).toContain("_old-names.scss in the project root");
    for (const line of alias.entries.slice(1)) expect(line).toContain(": dt.value(");
    const kept = compiled(rewritten("old"), version, "kept", `${alias.entries.join("\n")}\n`);
    expect(kept.status, kept.stderr).toBe(0);
    expect(own(kept.css)).toEqual(own(baseline(version)));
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

  /** A project of the fixture's theme with other targets and sheets, migrated; returns the folder. */
  function migrated(targets: string, sheets: Record<string, string>, ...args: string[]): string {
    const other = project();
    rmSync(join(other, "src"), { recursive: true });
    writeFileSync(join(other, "theme.config.ts"), read(other, "theme.config.ts").replace(/targets: \[[\s\S]*\],\n/, `targets: [${targets}],\n`));
    for (const [f, text] of Object.entries(sheets)) {
      mkdirSync(dirname(join(other, f)), { recursive: true });
      writeFileSync(join(other, f), text);
    }
    const r = node(other, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", ...args);
    expect(r.status, r.stderr + r.stdout).toBe(0);
    return other;
  }
  const scssTarget = (out: string, options = "{}"): string => `{ name: "scss", adapter: createScssAdapter(${options}), outDir: "${out}", emit: "split" }`;

  it("leaves a scss target's out away only where no other instance writes the same files, and both shapes build", () => {
    // the css target at the root of out, the scss one in scss/ under it
    const beside = migrated(`{ name: "css", adapter: createCssAdapter(), outDir: "generated" }, ${scssTarget("generated/scss")}`, {});
    expect(read(beside, "refract.config.ts")).toContain('    "css",\n    "scss",\n');
    expect(read(beside, "migrate-report.md")).toContain("delete 0.1's files there");
    const b = node(beside, "refract/dist/cli/bin.cjs", "build");
    expect(b.status, b.stderr + b.stdout).toBe(0);
    for (const f of ["generated/theme.css", "generated/scss/_theme.scss"]) expect(existsSync(join(beside, f)), f).toBe(true);
    // a second scss target at the root would write the same files: the folder keeps its out
    const two = migrated(`${scssTarget("generated")}, { name: "more", adapter: createScssAdapter(), outDir: "generated/scss" }`, {});
    expect(read(two, "refract.config.ts")).toContain('out: "./scss"');
  });

  it("says the command that scans a Sass project that was not scanned", () => {
    const other = migrated(scssTarget("generated/scss"), {});
    expect(read(other, "migrate-report.md")).toContain('run `refract migrate theme.config.ts --scan "src/**/*.scss" --force`');
    const r = node(other, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--scan", "src/**/*.scss", "--force");
    expect(r.status, r.stderr).toBe(0);
  });

  it("reads none of the Sass module a build printed, on a second run", () => {
    const other = migrated(scssTarget("generated/scss"), { "generated/scss/app.scss": '@use "variables" as v;\n' });
    const b = node(other, "refract/dist/cli/bin.cjs", "build");
    expect(b.status, b.stderr + b.stdout).toBe(0);
    expect(node(other, "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--scan", "generated/**/*.scss", "--force").status).toBe(0);
    const text = read(other, "migrate-report.md");
    expect(text).toContain("generated/scss/app.scss:1");
    expect(text).not.toContain("- [ ] generated/scss/scss/");
  });

  it("claims no variable of the app's own under an empty prefix", () => {
    const other = migrated(scssTarget("generated/scss", '{ prefix: "" }'), { "src/app.scss": '@use "../generated/scss/variables" as *;\n$colors-mine: blue;\n.a { color: $colors-brand; background: $colors-mine; border-color: $colors-theirs; }\n' }, "--scan", "src/**/*.scss");
    const text = read(other, "migrate-report.md");
    expect(text).not.toContain("$colors-mine");
    expect(text).not.toContain("as *;` does not do it");
    expect(text).toContain("cannot tell whether it is 0.1's or your own");
    expect(text).toContain("$colors-brand is $color-brand");
  });

  it("proposes no line for a variable the app sets", () => {
    const other = migrated(scssTarget("generated/scss"), { "src/app.scss": '@use "../generated/scss/variables" as v with ($dt-colors-brand: red);\n.a { color: v.$dt-colors-brand; }\n' }, "--scan", "src/**/*.scss");
    const text = read(other, "migrate-report.md");
    expect(text).toContain("there is no line that keeps what this does");
    expect(text).not.toContain("_old-names.scss");
  });

  it("reads `0 -$x` as the subtraction Sass 1 makes of it, a Vue template as text, and names what the partial leaves out", () => {
    const sheet = '@use "../generated/scss/variables" as *;\n.a { margin: 0 -$dt-layout-spacing-sm; }\n.b { margin: (9px)-$dt-layout-spacing-sm; }\n.c { margin: 0, -$dt-layout-spacing-sm; }\n@function f() { @return -$dt-layout-spacing-sm; }\n@media (min-width: $dt-breakpoints-md) { .d { top: 0; } }\n';
    const other = migrated(scssTarget("generated/scss"), { "src/app.scss": sheet, "src/App.vue": "<template>\n<p>$dt-colors-brand</p>\n</template>\n" }, "--scan", "src/**/*");
    const text = read(other, "migrate-report.md");
    expect(text).toContain('before the - (src/app.scss:2, src/app.scss:3) write `- dt.value("spacing-sm")`');
    expect(text).toContain('stands against it (src/app.scss:4, src/app.scss:5) write `-1 * dt.value("spacing-sm")`');
    expect(text).toContain("0.2 has no name for it: $dt-breakpoints-md.");
    expect(text).not.toContain("App.vue");
  });

  it("looks for an installed package no higher than core does", () => {
    const above = mkdtempSync(join(tmpdir(), "refract-migrate-above-"));
    made.push(above);
    const other = project();
    cpSync(join(other, "node_modules"), join(above, "node_modules"), { recursive: true, verbatimSymlinks: true });
    cpSync(other, join(above, "app"), { recursive: true, verbatimSymlinks: true });
    const r = node(join(above, "app"), "refract-migrate/dist/bin.cjs", "migrate", "theme.config.ts", "--out", "sub/theme.json");
    expect(r.status, r.stderr + r.stdout).toBe(0);
    expect(read(join(above, "app"), "sub/migrate-report.md")).toContain("npm install -D @refractkit/scss");
  });

  /** What each `$x` of a source stands in. */
  const uses = (source: string, indented = false): string[] => {
    const read = readSass(source, indented);
    return [...read.bare.matchAll(/\$x(?![\w-])/g)].map((m) => sassUse(read, m.index!, m.index! + 2));
  };

  it("proposes a variable only where it stands directly in a plain CSS value", () => {
    for (const source of [
      "a { margin: $x $x; }", "a { width: calc(100% - #{$x}); }", "a { width: calc($x * 2 + 1px); }", "a { width: calc(($x + 1px) * 2); }", "a { width: clamp($x, 5vw, 2 * $x) }",
      "a { b: var(--q, $x); }", "a { border: 1px solid $x !important; }", "a { b: drop-shadow(0 0 2px $x); }", "a { b: repeat(2, $x); }",
      "a { margin-#{$side}: $x }", "a { --q: #{$x}; }", "a { b: v.$x, ns-2.$x; }", "a { b: 0 50% $x; }", "a { b: 0 -2px $x; }", "a:hover { b: $x; }", "@media print { a { b: $x; } }", "@font-face { src: url(a.woff); }\na { b: $x; }", "a { --site: http://x.test/a; b: $x; }",
    ])
      for (const use of uses(source)) expect(use, source).toBe("plain");
    for (const source of [
      "$o: $x;", "$o: (k: $x);", "$o: (\n  k: $x,\n);", "$o: $x !default;", "a { @include m($x); }", "@include m((k: $x));", "@mixin m($a: $x) {}", "a { b: darken($x, 10%); }", "a { b: math.div($x, 2); }",
      "a { b: half($x); }", "a { b: if($x == 1px, 1, 2); }", "a { b: $x == 1px; }", "a { b: 1px != $x; }", "a { b: $x < 2px; }", "a { b: $x and true; }", "a { b: $x * 2; }", "a { b: $x*2; }", "a { b: $x/2; }",
      "a { b: 12px/#{$x} serif; }", "a { b: $x+1px; }", "a { b: $x + v.$y; }", "a { b: v.$y + $x; }", "a { b: v.$y+v.$x; }", "a { b: $x - 2px; }", "a { b: 0 - $x; }", "a { b: -$x; }", "a { b: -#{$x}; }", "a { b: -($x); }", "a { b: ($x); }",
      "a { b: #{$x}px; }", "a { b: calc(100% - #{$x * 2}); }", "a { b: calc(-$x); }", "a { b: calc(math.div($x, 2)); }", "a { b: min($x * 2, 1px); }", "a { b: min($x, 0); }", "a { b: max(1px, $x); }",
      "a { b: calc(1px / $x); }", "a { b: calc($x / v.$y); }", ":export { b: $x; }", "@font-face { size-adjust: $x; }", "@property --a { initial-value: $x; }", "@media print { @page { margin: $x; } }",
      "a { b: $x\n * 2; }", "a { b: 1px\n  $x; }", "@media (min-width: $x) {}", "@media (min-width: #{$x}) {}", "@if $x > 4px {}", "@each $a in ($x, 1px) {}", "@return $x;",
      ".t-#{$x} {}", "a:not(.#{$x}) {}", "a { #{$x}: 1px; }", 'a { content: "#{$x}"; }', "a { b: url($x); }", "a { b: url(#{$x}/a.png); }", "a { b: $x { c: d; } }",
    ])
      expect(uses(source), source).toEqual(["value"]);
    expect(uses("$x: 1px;\n@use 'a' with ($x: 2px, $b: 1);")).toEqual(["set", "set"]);
    for (const source of ["// $x * 2", "/* a\n $x\n */", 'a { b: "$x"; }', "a { b: url(img/$x.png); }", "a { --q: $x; }"]) expect(uses(source).filter((u) => u !== "text"), source).toEqual([]);
    // the indented syntax: a statement is a line, a comment goes on over the lines under it
    expect(uses(".a\n  b: $x\n  +m($x)\n\n// no\n   $x\n/* no\n   $x\n.c\n  d: -$x\n", true)).toEqual(["plain", "value", "value"]);
    expect(uses("@font-face\n  font-family: a\n  size-adjust: $x\n.a\n  b: $x\n", true)).toEqual(["value", "plain"]);
    expect(uses("@media (min-width: 1px)\n  .a:hover #{$x}\n    b: 1", true)).toEqual(["value"]);
  });
});
