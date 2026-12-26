// M1.T8.S4a (Q1082-Q1086): `include` and `content` are defaults, not lines `init` writes. No config: the first theme's `src/**/*.theme.ts` are its partials, and the whole project is scanned for token trimming
// (every text file except git-ignored files, node_modules, dot-folders, the output folders and binaries); a default that reads nothing is silent and changes nothing.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
const project = (files: Record<string, string>): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-defaults-"));
  made.push(dir);
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
/** The adapter and the library, linked into a folder that is a project of its own. */
const link = (dir: string): void => {
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const mod = (o: unknown): string => `export default ${JSON.stringify(o)};\n`;
const cssAt = (dir: string, folder = "refract"): string => readFileSync(join(dir, folder, "theme.css"), "utf8");
const css = (dir: string): string => cssAt(dir);
/** The custom properties a sheet declares, sorted. */
const declared = (text: string): string[] => [...new Set([...text.matchAll(/(--app-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!))].sort();
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const until = async (ok: () => boolean, ms = 20_000): Promise<void> => { // 20 s: under the full suite's load a watch rebuild can pass 10 s (the block allows 60 s)
  const t0 = Date.now();
  while (!ok()) {
    if (Date.now() - t0 > ms) throw new Error("timed out waiting");
    await sleep(25);
  }
};

const THEME = { format: 2, colors: { brand: "#0a0a0a", unread: "#123456", accent: "#ff0000", muted: "#999999" }, components: { chip: { css: { color: "red" } } } };
const PINNED = ["--app-color-accent", "--app-color-brand", "--app-color-muted", "--app-color-unread"];
const BUTTON = { components: { button: { css: { padding: 8 } } } };
const PKGJSON = '{"name":"app"}';
const base = (extra: Record<string, string> = {}): Record<string, string> => ({ "theme.ts": mod(THEME), "package.json": PKGJSON, ...extra });
const reads = (...names: string[]): string => `export const a = [${names.map((n) => `"var(--app-color-${n})"`).join(", ")}];\n`;
const has = (text: string, name: string): boolean => text.includes(`--app-color-${name}:`);
const codes = (out: string): string[] => (JSON.parse(out) as R)["messages"].map((m: R) => m["code"]);

describe("include default", () => {
  it("1: no config, src/Button.theme.ts is a partial of theme.ts; include: [] turns it off", async () => {
    const dir = project(base({ "src/Button.theme.ts": mod(BUTTON) }));
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(css(dir)).toMatch(/\.app-button\b/);
    expect(JSON.parse(r.out)["result"].summary.themes[0].includes).toEqual(["src/Button.theme.ts"]);
    const off = project(base({ "src/Button.theme.ts": mod(BUTTON), "refract.config.json": JSON.stringify({ themes: [{ theme: "./theme.ts", include: [] }] }) }));
    expect((await run(off, "build", "--json")).code).toBe(0);
    expect(css(off)).not.toMatch(/\.app-button\b/);
    expect(css(off)).toMatch(/\.app-chip\b/);
  });
  it("2: a theme file is never a partial: two themes in src/ do not include each other, and the first theme alone takes the default", async () => {
    const dir = project({
      "package.json": PKGJSON,
      "src/a.theme.ts": mod({ format: 2, colors: { brand: "#111111" }, components: { alpha: { css: { color: "red" } } } }),
      "src/b.theme.ts": mod({ format: 2, colors: { brand: "#222222" }, components: { beta: { css: { color: "blue" } } } }),
      "src/Button.theme.ts": mod(BUTTON),
      "refract.config.json": JSON.stringify({ themes: [{ name: "a", theme: "./src/a.theme.ts" }, { name: "b", theme: "./src/b.theme.ts" }] }),
    });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)["messages"].filter((m: R) => m["level"] === "error")).toEqual([]);
    const themes = JSON.parse(r.out)["result"].summary.themes as R[];
    expect(themes.find((t) => t["theme"] === "a")!["includes"]).toEqual(["src/Button.theme.ts"]);
    expect(themes.find((t) => t["theme"] === "b")!["includes"]).toBeUndefined();
    expect(cssAt(dir, "refract")).not.toMatch(/\.app-beta\b/);
  });
  it("3: a file an extends reaches is never a partial", async () => {
    const dir = project({
      "package.json": PKGJSON,
      "theme.ts": `import base from "./src/base.theme.ts";\nexport default { extends: base, components: { chip: { css: { color: "red" } } } };\n`,
      "src/base.theme.ts": mod({ format: 2, colors: { brand: "#111111" } }),
      "src/Button.theme.ts": mod(BUTTON),
    });
    const r = await run(dir, "build", "--json");
    expect(JSON.parse(r.out)["result"].summary.themes[0].includes).toEqual(["src/Button.theme.ts"]);
  });
  it("4: a scoped child takes no default include and the build has no duplicate", async () => {
    const dir = project({
      "theme.ts": mod(THEME),
      "acme.ts": `import main from "./theme.ts";\nexport default { extends: main, colors: { brand: "#abcdef" } };\n`,
      "package.json": PKGJSON,
      "src/Button.theme.ts": mod(BUTTON),
      "refract.config.json": JSON.stringify({ themes: [{ name: "main", theme: "./theme.ts" }, { name: "acme", theme: "./acme.ts", route: "mode", selector: ".acme" }] }),
    });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)["messages"].filter((m: R) => m["code"] === "config.include-duplicate")).toEqual([]);
    expect(JSON.parse(r.out)["result"].summary.themes[0].includes).toEqual(["src/Button.theme.ts"]);
  });
});

describe("an imported theme is never a partial (Q1085)", () => {
  const files = (theme: string): Record<string, string> => ({ "package.json": PKGJSON, "theme.ts": theme, "src/base.theme.ts": mod({ format: 2, colors: { brand: "#111111" } }), "src/Button.theme.ts": mod(BUTTON) });
  it("3b: extends a spread or wrapped import of a file under src/**/*.theme.ts", async () => {
    for (const t of [
      `import base from "./src/base.theme.ts";\nexport default { extends: { ...base, colors: { brand: "#333333" } }, components: { chip: { css: { color: "red" } } } };\n`,
      `import base from "./src/base.theme.ts";\nconst wrap = (x: object) => ({ ...x });\nexport default { extends: wrap(base), components: { chip: { css: { color: "red" } } } };\n`,
    ]) {
      const dir = project(files(t));
      const r = await run(dir, "build", "--json");
      expect(r.code, r.out).toBe(0);
      expect(JSON.parse(r.out)["result"].summary.themes[0].includes).toEqual(["src/Button.theme.ts"]);
    }
  });
});

describe("content default: the whole project", () => {
  it("5: a token read in a .tsx is kept and the unread ones dropped; the full list is pinned", async () => {
    const dir = project(base({ "src/App.tsx": reads("brand") }));
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(has(css(dir), "brand")).toBe(true);
    for (const n of ["unread", "accent", "muted"]) expect(has(css(dir), n)).toBe(false);
    expect(JSON.parse(r.out)["result"].summary.themes[0].trimmed[0].tokens).toEqual(expect.arrayContaining(["colors.unread", "colors.accent", "colors.muted"]));
  });
  it("5b: the theme's own sources and the config are no readers: a variable named in their comments keeps no token (step 265, ADR 0007 decision 8)", async () => {
    const note = (n: string): string => `// the page reads --app-color-${n} somewhere\n`;
    const dir = project({
      "theme.ts": `${note("unread")}import base from "./base/colors.ts";\nexport default { ...base, components: { chip: { css: { color: "red" } } } };\n`,
      "base/colors.ts": `${note("accent")}export default ${JSON.stringify({ format: 2, colors: { brand: "#0a0a0a", unread: "#123456", accent: "#ff0000", muted: "#999999" } })};\n`,
      "refract.config.ts": `${note("muted")}export default { prefix: "app" };\n`,
      "package.json": PKGJSON,
      "src/App.tsx": reads("brand"),
    });
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(has(css(dir), "brand")).toBe(true);
    for (const n of ["unread", "accent", "muted"]) expect(has(css(dir), n), n).toBe(false);
    // a file a written glob names is read, whatever it is
    const written = project({ "theme.ts": `${note("unread")}export default ${JSON.stringify(THEME)};\n`, "package.json": PKGJSON, "src/App.tsx": reads("brand"), "refract.config.json": JSON.stringify({ prefix: "app", content: ["theme.ts"] }) });
    expect((await run(written, "build")).code).toBe(0);
    expect(has(css(written), "unread")).toBe(true);
  });
  it("6: a variable read only in a .scss, in a .ts and in an .html is kept (no extension list)", async () => {
    const dir = project(base({ "app/Card.component.scss": ".a { color: var(--app-color-unread); }\n", "lib/theme-hook.ts": reads("accent"), "index.html": '<div style="color: var(--app-color-brand)"></div>\n' }));
    expect((await run(dir, "build")).code).toBe(0);
    for (const n of ["unread", "accent", "brand"]) expect(has(css(dir), n)).toBe(true);
    expect(has(css(dir), "muted")).toBe(false);
  });
  it("7: no file reads a variable (no src/ at all): every token prints, the sheet is the no-scan one, and nothing is said about content", async () => {
    const dir = project(base());
    const r = await run(dir, "build", "--json");
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)["messages"].filter((m: R) => /content|scan/.test(`${m["code"]} ${m["path"]}`))).toEqual([]);
    expect(r.err).toBe("");
    // every declared custom property, pinned
    expect(declared(css(dir))).toEqual(PINNED);
  });
  it("8: a binary, a file over 1 MB, node_modules, a dot-folder and the output folder are not scanned", async () => {
    const dir = project(
      base({
        "src/App.tsx": reads("brand"),
        "src/logo.bin": `\0\0binary var(--app-color-unread)\n`,
        "src/big.txt": `${" ".repeat(1_100_000)}var(--app-color-accent)\n`,
        ".cache/x.ts": reads("muted"),
        "node_modules/pkg/index.js": reads("muted"),
        "refract/old.css": ":root { --app-color-muted: 1 }",
      }),
    );
    expect((await run(dir, "build")).code).toBe(0);
    expect(has(css(dir), "brand")).toBe(true);
    for (const n of ["unread", "accent", "muted"]) expect(has(css(dir), n)).toBe(false);
  });
  it("9: in a git work tree the lister decides: git-ignored files are not scanned, a tracked dot-folder is; the line names the lister", async () => {
    const files = base({ "src/App.tsx": reads("brand"), "gen/Out.tsx": reads("unread"), ".storybook/preview.ts": reads("accent"), ".gitignore": "gen/\nrefract/\n" });
    const dir = project(files);
    execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
    execFileSync("git", ["add", "-A"], { cwd: dir, stdio: "ignore" });
    expect((await run(dir, "build")).code).toBe(0);
    expect(has(css(dir), "brand")).toBe(true);
    expect(has(css(dir), "accent")).toBe(true);
    expect(has(css(dir), "unread")).toBe(false);
    expect((await run(dir, "check")).out).toMatch(/content: whole project, \d+ files \(git\)/);
    // outside git a walk lists: the root .gitignore applies, a dot-folder is skipped
    const plain = project(files);
    expect((await run(plain, "build")).code).toBe(0);
    expect(has(css(plain), "brand")).toBe(true);
    expect(has(css(plain), "accent")).toBe(false);
    expect(has(css(plain), "unread")).toBe(false);
    expect((await run(plain, "check")).out).toMatch(/content: whole project, \d+ files \(walk\)/);
  });
  it("9b: git missing: the walk applies the root .gitignore and the build folders, like git does", async () => {
    const dir = project(base({ "src/App.tsx": reads("brand"), "gen/Out.tsx": reads("unread"), "dist/bundle.js": reads("accent"), ".gitignore": "gen/\n" }));
    execFileSync("git", ["init", "-q"], { cwd: dir, stdio: "ignore" });
    const withGit = await run(dir, "build");
    const path = process.env["PATH"];
    process.env["PATH"] = join(dir, "no-git-here");
    try {
      const r = await run(dir, "check");
      expect(r.out).toMatch(/\(walk\)/);
      expect((await run(dir, "build")).code).toBe(0);
    } finally {
      if (path === undefined) delete process.env["PATH"];
      else process.env["PATH"] = path;
    }
    expect(withGit.code).toBe(0);
    expect(has(css(dir), "brand")).toBe(true);
    expect(has(css(dir), "unread")).toBe(false);
    expect(has(css(dir), "accent")).toBe(false);
  });
  it("9c: a package below the git root scans its own folder (git paths relative to it); a submodule's files are not read", async () => {
    const root = project({ "pkg/theme.ts": mod(THEME), "pkg/package.json": PKGJSON, "pkg/src/App.tsx": reads("brand"), "other/Else.tsx": reads("unread") });
    execFileSync("git", ["init", "-q"], { cwd: root, stdio: "ignore" });
    const pkg = join(root, "pkg");
    link(pkg);
    const b = await run(pkg, "build", "--json");
    expect(b.code).toBe(0);
    expect(has(css(pkg), "brand")).toBe(true);
    expect(has(css(pkg), "unread")).toBe(false);
    expect((await run(pkg, "check")).out).toMatch(/\(git\)/);
    // a submodule is one entry of `git ls-files` that is no file: nothing under it is read
    const sub = project({ "Mod.tsx": reads("muted") });
    const gitIn = (cwd: string, ...args: string[]): void => void execFileSync("git", ["-c", "user.email=a@b.c", "-c", "user.name=t", "-c", "protocol.file.allow=always", ...args], { cwd, stdio: "ignore" });
    gitIn(sub, "init", "-q");
    gitIn(sub, "add", "Mod.tsx");
    gitIn(sub, "commit", "-q", "-m", "x");
    gitIn(root, "submodule", "add", "-q", sub, "pkg/mod");
    expect((await run(pkg, "build")).code).toBe(0);
    expect(has(css(pkg), "muted")).toBe(false);
  });
  it("10: a written content that matches nothing still warns; package and link print every token", async () => {
    const dir = project(base({ "refract.config.json": JSON.stringify({ content: ["web/**/*.tsx"] }) }));
    expect(codes((await run(dir, "build", "--json")).out)).toEqual(expect.arrayContaining(["cli.content-no-match", "cli.content-no-files"]));
    for (const [key, value, folder] of [["package", "@acme/theme", join("theme", "out", "manifest")], ["link", true, join("theme", "out", "manifest")]] as const) {
      const p = project(base({ "src/App.tsx": reads("brand"), "refract.config.json": JSON.stringify({ [key]: value }) }));
      const r = await run(p, "build", "--json");
      expect(r.code, r.out).toBe(0);
      const text = cssAt(p, folder);
      for (const n of ["brand", "unread", "accent", "muted"]) expect(has(text, n)).toBe(true);
    }
  });
  it("10b: a written content adds to the project: node_modules and a sibling package are honoured, a !glob leaves files out", async () => {
    const nm = project(base({ "src/App.tsx": reads("brand"), "node_modules/ui/dist/ui.js": reads("unread"), "refract.config.json": JSON.stringify({ content: ["node_modules/ui/dist/*.js"] }) }));
    const nb = await run(nm, "build", "--json");
    expect(nb.code).toBe(0);
    expect(has(css(nm), "brand")).toBe(true);
    expect(has(css(nm), "unread")).toBe(true);
    const sib = project({ "app/theme.ts": mod(THEME), "app/package.json": PKGJSON, "app/src/App.tsx": reads("brand"), "ui/src/card.css": ".c { color: var(--app-color-accent); }\n", "app/refract.config.json": JSON.stringify({ content: ["../ui/src/**/*.css"] }) });
    const app = join(sib, "app");
    link(app);
    expect((await run(app, "build")).code).toBe(0);
    expect(has(css(app), "accent")).toBe(true);
    expect(has(css(app), "muted")).toBe(false);
    const files = { "src/App.tsx": reads("brand"), "src/Skip.tsx": reads("unread") };
    const kept = project(base(files));
    await run(kept, "build");
    expect(has(css(kept), "unread")).toBe(true);
    const skipped = project(base({ ...files, "refract.config.json": JSON.stringify({ content: ["!src/Skip.tsx"] }) }));
    const r = await run(skipped, "build", "--json");
    expect(r.code).toBe(0);
    expect(has(css(skipped), "unread")).toBe(false);
    expect(has(css(skipped), "brand")).toBe(true);
    expect(codes(r.out)).not.toContain("cli.content-no-match");
  });
  it("10c: under the default a name built at run time is a note, and the build says it trimmed", async () => {
    const dir = project(base({ "src/App.tsx": `${reads("brand")}export const b = (n: string) => \`var(--app-color-\${n})\`;\n` }));
    const r = await run(dir, "build", "--json");
    expect(JSON.parse(r.out)["messages"].filter((m: R) => m["code"] === "cli.content-partial-name")).toMatchObject([{ level: "note", file: "src/App.tsx" }]);
    const text = await run(dir, "build");
    expect(text.out).toMatch(/^tokens: 1 of 4 printed \(3 unread; content scan: (?:git|walk), \d+ files; tokens: "all" keeps them/m);
  });
  it("11: content: [] is no scan; a written tokens: used with no scan keeps its note, pointing at content", async () => {
    const off = project(base({ "src/App.tsx": reads("brand"), "refract.config.json": JSON.stringify({ content: [] }) }));
    const r = await run(off, "build", "--json");
    expect(r.code).toBe(0);
    expect(has(css(off), "unread")).toBe(true);
    expect(JSON.parse(r.out)["messages"].filter((m: R) => m["code"] === "config.tokens-used-without-scan")).toEqual([]);
    for (const config of [{ content: [], adapters: [{ use: "css", tokens: "used" }] }, { adapters: [{ use: "css", tokens: { keep: ["colors.brand"] } }] }]) {
      const dir = project(base({ "refract.config.json": JSON.stringify(config) }));
      const n = await run(dir, "build", "--json");
      expect(n.code).toBe(0);
      const note = JSON.parse(n.out)["messages"].filter((m: R) => m["code"] === "config.tokens-used-without-scan");
      expect(note).toMatchObject([{ level: "note", path: "adapters[0].tokens" }]);
      expect(note[0].fix).toContain("content");
      expect(has(css(dir), "unread")).toBe(true);
    }
  });
});

describe("check and build agree", () => {
  it("12: check reports the same partials and trimming as build, and one line about the scan", async () => {
    const dir = project(base({ "src/Button.theme.ts": mod(BUTTON), "src/App.tsx": reads("brand") }));
    const b = JSON.parse((await run(dir, "build", "--json")).out)["result"].summary.themes[0] as R;
    const c = JSON.parse((await run(dir, "check", "--json")).out)["result"].summary.themes[0] as R;
    expect(c["includes"]).toEqual(b["includes"]);
    expect(c["trimmed"]).toEqual(b["trimmed"]);
    expect(b["includes"]).toEqual(["src/Button.theme.ts"]);
    expect(b["trimmed"][0]).toMatchObject({ kept: 1, total: 4 });
    expect((await run(dir, "check")).out).toMatch(/content: whole project, \d+ files/);
    const none = project(base());
    expect((await run(none, "check")).out).toMatch(/content: default, no variable read in \d+ files?, every token printed/);
    expect((await run(project(base({ "refract.config.json": JSON.stringify({ content: [] }) })), "check")).out).toContain("content: [], no scan, every token printed");
  });
});

// Watch tests wait on file events; under the full suite's load they can pass 5 s, so the block gets 60 s (they take ~2 s alone; each test chains up to three 20 s waits).
describe("a token with breakpoint values (step 265)", () => {
  it("12b: check and build say nothing of it, it is kept when read and printed with its media block; `check --list` shows the entry", async () => {
    const at = { format: 2, breakpoints: { md: 768 }, layout: { gutters: { base: 16, at: { md: 24 } } }, colors: { brand: "#0a0a0a" } };
    const dir = project({ "theme.ts": mod(at), "package.json": PKGJSON, "src/App.css": ".a { padding: var(--app-gutter); color: var(--app-color-brand); }\n" });
    for (const command of ["build", "check"]) {
      const r = await run(dir, command, "--json");
      expect(r.code, command).toBe(0);
      const said = (JSON.parse(r.out)["messages"] as R[]).filter((m) => m["level"] !== "note" || /gutter/.test(`${m["path"]}${m["problem"]}`));
      expect(said, command).toEqual([]);
    }
    expect(css(dir)).toContain("@media (width >= 768px) {\n    :root {\n      --app-gutter: 24px;");
    expect((await run(dir, "check", "--list=tokens")).out).toMatch(/layout\.gutters\[at=md\]\s+24px/);
  });
});

describe("watch trims and rebuilds when a scanned file changes (Q1084)", { timeout: 60_000 }, () => {
  const watching = (cwd: string) => {
    const ac = new AbortController();
    let out = "";
    const done = main(["build", "--watch"], { cwd, stdout: { write: (t) => void (out += t) }, stderr: { write: () => undefined }, signal: ac.signal });
    return { out: () => out, stop: async (): Promise<void> => (ac.abort(), void (await done)) };
  };
  it("13: a var(--…) added to a scanned file, and a new scanned file, rebuild and the CSS gains the variable", async () => {
    const dir = project(base({ "src/App.tsx": reads("brand") }));
    const w = watching(dir);
    try {
      await until(() => w.out().includes("built"));
      expect(has(css(dir), "brand")).toBe(true);
      expect(has(css(dir), "accent")).toBe(false);
      writeFileSync(join(dir, "src", "App.tsx"), reads("brand", "accent"));
      await until(() => has(css(dir), "accent"));
      expect(has(css(dir), "unread")).toBe(false);
      // a new file in a new folder
      mkdirSync(join(dir, "src", "more"), { recursive: true });
      writeFileSync(join(dir, "src", "more", "B.scss"), ".b { color: var(--app-color-muted); }\n");
      await until(() => has(css(dir), "muted"));
    } finally {
      await w.stop();
    }
  });
  it("13b: a same-size edit is read again, and a new folder outside src/ with a file written later is seen; a build's temporary files are not changes", async () => {
    const dir = project(base({ "app/Main.tsx": reads("brand"), "refract.config.json": JSON.stringify({ themes: [{ theme: "./theme.ts", include: [] }] }) }));
    const w = watching(dir);
    const runs = (): number => (w.out().match(/\(\d+ ms\)$/gm) ?? []).length;
    try {
      await until(() => runs() >= 1);
      // the same size, written within the same second
      writeFileSync(join(dir, "app", "Main.tsx"), reads("muted").replace("muted", "unread"));
      await until(() => has(css(dir), "unread"));
      expect(has(css(dir), "brand")).toBe(false);
      // a folder, then (after the debounce and the run) a file in it
      mkdirSync(join(dir, "web", "more"), { recursive: true });
      await until(() => runs() >= 3);
      await sleep(300);
      writeFileSync(join(dir, "web", "more", "B.vue"), "<style>.b { color: var(--app-color-muted) }</style>\n");
      await until(() => has(css(dir), "muted"));
      // what a bundler leaves in the root, and an image, start no run
      const n = runs();
      writeFileSync(join(dir, "vite.config.ts.timestamp-1700000000-abc.mjs"), "x");
      writeFileSync(join(dir, "tsconfig.tsbuildinfo"), "{}");
      writeFileSync(join(dir, "web", "logo.png"), "x");
      await sleep(500);
      expect(runs()).toBe(n);
    } finally {
      await w.stop();
    }
  });
  it("14: a written content is watched too", async () => {
    const dir = project(base({ "src/App.tsx": reads("brand"), "refract.config.json": JSON.stringify({ content: ["src/**/*.tsx"] }) }));
    const w = watching(dir);
    try {
      await until(() => w.out().includes("built"));
      expect(has(css(dir), "accent")).toBe(false);
      writeFileSync(join(dir, "src", "App.tsx"), reads("brand", "accent"));
      await until(() => has(css(dir), "accent"));
      writeFileSync(join(dir, "src", "C.tsx"), reads("muted"));
      await until(() => has(css(dir), "muted"));
    } finally {
      await w.stop();
    }
  });
});
