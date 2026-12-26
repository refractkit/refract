// Step 192b (M1.T8.S1b): `refract build --check`. Run in memory against temp projects under the OS temp dir; the git tests make their own temp repos. Every temp folder is removed afterwards.
// GIT_CEILING_DIRECTORIES keeps git from finding a repository above the OS temp dir, so "outside git" is outside git wherever the temp dir is.
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli/index";

const PKG = fileURLToPath(new URL("../..", import.meta.url));
const CSS_PKG = join(PKG, "..", "refract-css");
const made: string[] = [];
/** A temp folder; the project is `<root>/<sub>` (the root holds what sits above a project: a repo, a workspace file, a sibling output folder). */
const project = (files: Record<string, string>, sub = ""): string => {
  const root = mkdtempSync(join(tmpdir(), "refract-check-"));
  made.push(root);
  const dir = sub === "" ? root : join(root, sub);
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CSS_PKG, join(dir, "node_modules", "@refractkit", "css"), "dir");
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  return dir;
};
const put = (root: string, name: string, text: string): void => {
  mkdirSync(dirname(join(root, name)), { recursive: true });
  writeFileSync(join(root, name), text);
};
let ceiling: string | undefined;
beforeAll(() => {
  ceiling = process.env["GIT_CEILING_DIRECTORIES"];
  process.env["GIT_CEILING_DIRECTORIES"] = [realpathSync(tmpdir()), tmpdir()].join(process.platform === "win32" ? ";" : ":");
});
afterAll(() => {
  if (ceiling === undefined) delete process.env["GIT_CEILING_DIRECTORIES"];
  else process.env["GIT_CEILING_DIRECTORIES"] = ceiling;
  for (const d of made) rmSync(d, { recursive: true, force: true });
});

const run = async (cwd: string, ...argv: string[]) => {
  let out = "";
  let err = "";
  const code = await main(argv, { cwd, stdout: { write: (t) => (out += t) }, stderr: { write: (t) => (err += t) } });
  return { code, out, err };
};
const envelope = (out: string): Record<string, any> => JSON.parse(out); // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (ink: string): string => JSON.stringify({ format: 2, colors: { ink }, layout: { spacing: { base: 4, scale: { md: 4 } } } });
const CONFIG = JSON.stringify({ adapters: [{ use: "css" }] });
const base = (ink = "#111111"): Record<string, string> => ({ "refract.config.json": CONFIG, "theme.json": theme(ink), "package.json": '{"name":"app"}' });
const codesOf = (r: { out: string }): string[] => [...envelope(r.out).messages, ...envelope(r.out).findings].map((m: { code: string }) => m.code);
/** Every file and folder of a project (not node_modules) with its size and mtime: a check must leave it as it was. */
const snapshot = (dir: string, rel = ""): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = rel === "" ? e.name : `${rel}/${e.name}`;
    const s = lstatSync(join(dir, p));
    out[p] = `${s.size}:${s.mtimeMs}`;
    if (e.isDirectory()) Object.assign(out, snapshot(dir, p));
  }
  return out;
};
const git = (cwd: string, ...args: string[]): void => void spawnSync("git", args, { cwd, stdio: "ignore" });
const files = (dir: string): string[] => readdirSync(dir).sort();
const crlf = (file: string): void => writeFileSync(file, readFileSync(file, "utf8").replace(/\n/g, "\r\n"));

describe("1. freshness", () => {
  it("a fresh output is exit 0 and nothing in the project changes; a stale seed, a missing file and an extra file are named", async () => {
    const dir = project(base());
    expect((await run(dir, "build")).code).toBe(0);
    const before = snapshot(dir);
    const ledger = readFileSync(join(dir, "refract", ".refract-files"), "utf8");

    const fresh = await run(dir, "build", "--check");
    expect(fresh.code).toBe(0);
    expect(fresh.err).toBe("");
    expect(fresh.out).toMatch(/^refract\/ is up to date \(\d+ files\)$/m);
    expect(fresh.out).not.toContain("wrote");
    expect(snapshot(dir)).toEqual(before);

    // a seed edit
    writeFileSync(join(dir, "theme.json"), theme("#222222"));
    const edited = await run(dir, "build", "--check");
    expect(edited.code).toBe(1);
    expect(edited.err).toContain("error[project.stale]");
    expect(edited.err).toContain("theme.css differs");
    expect(edited.err).toContain("run refract build and commit refract/");
    expect(edited.err).not.toContain("(root)");
    expect(edited.err).not.toContain("a different Refract version");
    expect((await run(dir, "build")).code).toBe(0);

    // a deleted output file
    unlinkSync(join(dir, "refract", "css-data.json"));
    const missing = await run(dir, "build", "--check");
    expect(missing.code).toBe(1);
    expect(missing.err).toContain("css-data.json is missing");
    expect(existsSync(join(dir, "refract", "css-data.json"))).toBe(false);
    expect((await run(dir, "build")).code).toBe(0);

    // a file the ledger owns that the build no longer writes
    writeFileSync(join(dir, "refract", "old.css"), "a{}");
    writeFileSync(join(dir, "refract", ".refract-files"), `${ledger}old.css\n`);
    const extra = await run(dir, "build", "--check");
    expect(extra.code).toBe(1);
    expect(extra.err).toContain("old.css is extra");
    expect(existsSync(join(dir, "refract", "old.css"))).toBe(true);
  });

  it("the ledger is part of the output: missing or different is stale (Q1074)", async () => {
    const dir = project(base());
    await run(dir, "build");
    const ledger = join(dir, "refract", ".refract-files");
    const text = readFileSync(ledger, "utf8");
    unlinkSync(ledger);
    const gone = await run(dir, "build", "--check");
    expect(gone.code).toBe(1);
    expect(gone.err).toContain(".refract-files is missing");
    writeFileSync(ledger, text.split("\n").slice(1).join("\n"));
    const different = await run(dir, "build", "--check");
    expect(different.code).toBe(1);
    expect(different.err).toContain(".refract-files differs");
  });

  it("--json carries stale: [{ folder, changed, missing, extra }] and no files", async () => {
    const dir = project(base());
    await run(dir, "build");
    const ok = envelope((await run(dir, "build", "--check", "--json")).out);
    expect(ok).toMatchObject({ command: "build", ok: true, result: { stale: [], lineEndings: [] } });
    writeFileSync(join(dir, "theme.json"), theme("#333333"));
    unlinkSync(join(dir, "refract", "manifest.json"));
    const r = await run(dir, "build", "--check", "--json");
    const e = envelope(r.out);
    expect(r.code).toBe(1);
    expect(e["ok"]).toBe(false);
    expect(e["result"].stale).toEqual([{ folder: "refract", changed: expect.arrayContaining(["theme.css"]), missing: ["manifest.json"], extra: [] }]);
    expect("files" in e["result"]).toBe(false);
    expect(e["findings"].map((m: { code: string }) => m.code)).toContain("project.stale");
  });

  it("lists up to 10 paths, then and N more (N from the real list); every file different adds the version hint", async () => {
    const dir = project(base());
    await run(dir, "build");
    writeFileSync(join(dir, "theme.json"), theme("#444444"));
    const everything = files(join(dir, "refract"));
    for (const f of everything) writeFileSync(join(dir, "refract", f), "x"); // the ledger too: package.json is then no file the build can call its own, and is left out of the comparison
    const all = everything.filter((f) => f !== "package.json");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(1);
    expect(r.err).toContain(`, and ${all.length - 10} more`);
    expect(r.err).toContain("(a different Refract version, or line endings?)");
  });

  it("a theme error is exit 1 and still writes nothing", async () => {
    const dir = project({ ...base(), "theme.json": JSON.stringify({ format: 2, colors: { ink: 12 } }) });
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(1);
    expect(existsSync(join(dir, "refract"))).toBe(false);
    expect(r.err).not.toContain("project.");
  });
});

describe("2. CRLF (Q1073)", () => {
  it("every file with CRLF is one project.line-endings, not stale", async () => {
    const dir = project(base());
    await run(dir, "build");
    const names = files(join(dir, "refract"));
    const changed: string[] = [];
    for (const f of names) {
      const before = readFileSync(join(dir, "refract", f), "utf8");
      crlf(join(dir, "refract", f));
      if (readFileSync(join(dir, "refract", f), "utf8") !== before) changed.push(f);
    }
    const r = await run(dir, "build", "--check", "--json");
    const e = envelope(r.out);
    expect(r.code).toBe(1);
    expect(codesOf(r)).toEqual(["project.line-endings"]);
    expect(e["result"].stale).toEqual([]);
    expect(e["result"].lineEndings).toEqual([{ folder: "refract", files: changed.sort() }]);
    const m = e["findings"][0];
    expect(m.fix).toContain("refract/** linguist-generated eol=lf");
    expect(m.fix).toContain(".gitattributes");
    expect(m.file).toBe("refract");
    const text = await run(dir, "build", "--check");
    expect(text.err).toContain("error[project.line-endings]");
    expect(text.err).not.toContain("(root)");
  });

  it("one CRLF file is named; a real difference beside it is still stale", async () => {
    const dir = project(base());
    await run(dir, "build");
    crlf(join(dir, "refract", "theme.css"));
    const one = await run(dir, "build", "--check");
    expect(one.code).toBe(1);
    expect(one.err).toContain("1 file in refract/ has CRLF line endings where the build writes LF: theme.css");
    expect(one.err).not.toContain("project.stale");
    writeFileSync(join(dir, "refract", "index.js"), "changed");
    const both = await run(dir, "build", "--check");
    expect(both.err).toContain("project.line-endings");
    expect(both.err).toContain("index.js differs");
    expect(both.err).not.toContain("theme.css differs");
  });

  it("a ledger written with CRLF names its extra files without the CR", async () => {
    const dir = project(base());
    await run(dir, "build");
    const ledger = join(dir, "refract", ".refract-files");
    writeFileSync(join(dir, "refract", "old.css"), "a{}");
    writeFileSync(ledger, `${readFileSync(ledger, "utf8")}old.css\n`.replace(/\n/g, "\r\n"));
    const r = await run(dir, "build", "--check");
    expect(r.err).toContain("old.css is extra");
    expect(r.err).not.toContain("\r");
  });
});

describe("3. a missing folder", () => {
  it("in a git work tree: project.folder-missing naming the folder and the fix", async () => {
    const dir = project(base());
    git(dir, "init", "-q");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[project.folder-missing]");
    expect(r.err).toContain("run refract build and commit refract/");
    expect(r.err).not.toContain("project.stale");
    expect(r.err).not.toContain("(root)");
    expect(existsSync(join(dir, "refract"))).toBe(false);
    expect(codesOf(await run(dir, "build", "--check", "--json"))).toEqual(["project.folder-missing"]);
  });

  it("outside git: one message naming both causes (never committed, or hidden by a .dockerignore)", async () => {
    const dir = project(base());
    const r = await run(dir, "build", "--check", "--json");
    expect(codesOf(r)).toEqual(["project.folder-missing"]);
    const m = envelope(r.out).findings[0];
    expect(m.problem).toContain("never committed");
    expect(m.problem).toContain(".dockerignore");
  });

  it("outside git with a .dockerignore that hides it: the one message names the file and the exact ! line", async () => {
    const dir = project({ ...base(), ".dockerignore": "node_modules\nrefract\n" });
    const r = await run(dir, "build", "--check", "--json");
    expect(codesOf(r)).toEqual(["project.folder-missing"]);
    const m = envelope(r.out).findings[0];
    expect(m.problem).toContain('the pattern "refract" in .dockerignore does');
    expect(m.fix).toContain("add the line !refract/ to .dockerignore");
  });

  it("a folder git ignores that is missing is one project.folder-ignored", async () => {
    const dir = project({ ...base(), ".gitignore": "refract/\n" });
    git(dir, "init", "-q");
    const r = await run(dir, "build", "--check", "--json");
    expect(codesOf(r)).toEqual(["project.folder-ignored"]);
  });

  it("the config's out is the folder named; an out outside the project is named as written", async () => {
    const a = project({ ...base(), "refract.config.json": JSON.stringify({ out: "./gen", adapters: ["css"] }) });
    git(a, "init", "-q");
    expect((await run(a, "build", "--check")).err).toContain("commit gen/");
    const dir = project({ ...base(), "refract.config.json": JSON.stringify({ out: "../gen", adapters: ["css"] }) }, "app");
    expect((await run(dir, "build")).code).toBe(0);
    expect(existsSync(join(dir, "..", "gen", "theme.css"))).toBe(true);
    const ok = await run(dir, "build", "--check");
    expect(ok.code).toBe(0);
    expect(ok.out).toContain("../gen/ is up to date");
    unlinkSync(join(dir, "..", "gen", "theme.css"));
    expect((await run(dir, "build", "--check")).err).toContain("theme.css is missing");
  });
});

describe("4. a git-ignored folder", () => {
  it("with the folder in .gitignore: project.folder-ignored, and no stale beside it", async () => {
    const dir = project({ ...base(), ".gitignore": "refract/\n" });
    git(dir, "init", "-q");
    await run(dir, "build");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(1);
    expect(r.err).toContain("error[project.folder-ignored]");
    expect(r.err).toContain("commit refract/");
    expect(r.err).not.toContain("project.stale");
    expect(r.err).not.toContain("(root)");
  });

  it("a pattern that ignores only some files lists them", async () => {
    const dir = project({ ...base(), ".gitignore": "*.css\n" });
    git(dir, "init", "-q");
    await run(dir, "build");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(1);
    expect(r.err).toContain("git ignores theme.css in refract/");
  });

  it("in a work tree that does not ignore it: nothing said", async () => {
    const dir = project(base());
    git(dir, "init", "-q");
    await run(dir, "build");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(0);
    expect(r.err).toBe("");
  });

  it("outside git: no such message, even with a .gitignore", async () => {
    const dir = project({ ...base(), ".gitignore": "refract/\n" });
    await run(dir, "build");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(0);
    expect(r.err).not.toContain("project.folder-ignored");
  });

  it("a project nested in a repo: the repo's .gitignore applies", async () => {
    const dir = project({ ...base() }, "app");
    const top = dirname(dir);
    git(top, "init", "-q");
    put(top, ".gitignore", "app/refract/\n");
    await run(dir, "build");
    expect(codesOf(await run(dir, "build", "--check", "--json"))).toEqual(["project.folder-ignored"]);
  });
});

describe("5. .dockerignore", () => {
  const hits: [string, string?][] = [["refract"], ["refract/"], ["./refract"], ["/refract/"], ["**/refract"], ["refract/*"], ["refract/**"], ["refr?ct"], ["refr[a-c]ct"], ["re*"], ["*"], ["*", ".gen"]];
  it.each(hits)("%s (out %s) hides the folder: a warning, exit 0 when fresh, and the ! line it names removes it", async (line, out) => {
    const folder = out ?? "refract";
    const dir = project({ ...base(), ...(out !== undefined && { "refract.config.json": JSON.stringify({ out: `./${out}`, adapters: ["css"] }) }), ".dockerignore": `# a comment\n\n${line}\n` });
    await run(dir, "build");
    const r = await run(dir, "build", "--check", "--json");
    const e = envelope(r.out);
    expect(r.code, line).toBe(0);
    const m = e["findings"].find((x: { code: string }) => x.code === "project.dockerignore");
    expect(m, line).toBeDefined();
    expect(m).toMatchObject({ level: "warning", file: ".dockerignore" });
    expect(m.fix).toContain(`!${folder}/`);
    writeFileSync(join(dir, ".dockerignore"), `${line}\n!${folder}/\n`);
    expect(codesOf(await run(dir, "build", "--check", "--json")), `${line} then its ! line`).not.toContain("project.dockerignore");
  });

  it("the text form is a warning naming the file, not (root)", async () => {
    const dir = project({ ...base(), ".dockerignore": "node_modules\nrefract\n" });
    await run(dir, "build");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(0);
    expect(r.err).toContain(".dockerignore: warning[project.dockerignore] refract:");
    expect(r.err).toContain("add the line !refract/ after it, or build the output inside the image");
    const strict = await run(dir, "build", "--check", "--strict");
    expect(strict.code).toBe(1);
    expect(strict.err).toContain("error[project.dockerignore]");
  });

  it("a later ! line, braces and unrelated patterns do not hide it", async () => {
    const dir = project(base());
    await run(dir, "build");
    for (const text of ["refract\n!refract\n", "{refract,dist}\n", "dist\n*.log\n", "refract2\n", "other/refract\n", "refract/theme.cs\n"]) {
      writeFileSync(join(dir, ".dockerignore"), text);
      const r = await run(dir, "build", "--check");
      expect(r.err, JSON.stringify(text)).toBe("");
      expect(r.code).toBe(0);
    }
  });

  it("a pattern that hides some files of the folder is named, with the count", async () => {
    const dir = project({ ...base(), ".dockerignore": "refract/*.css\n" });
    await run(dir, "build");
    const r = await run(dir, "build", "--check");
    expect(r.code).toBe(0);
    expect(r.err).toContain('the pattern "refract/*.css" hides 1 file of refract/ from an image');
  });

  it("a BOM and CRLF in the file are read", async () => {
    const dir = project({ ...base(), ".dockerignore": "﻿refract\r\n" });
    await run(dir, "build");
    expect(codesOf(await run(dir, "build", "--check", "--json"))).toEqual(["project.dockerignore"]);
  });

  it("the workspace root's file is read, and its ! line is relative to it", async () => {
    const dir = project(base(), "packages/app");
    const root = join(dir, "..", "..");
    put(root, "pnpm-workspace.yaml", "packages:\n  - packages/*\n");
    put(root, ".dockerignore", "packages/app/refract\n");
    await run(dir, "build");
    const r = await run(dir, "build", "--check", "--json");
    const m = envelope(r.out).findings[0];
    expect(m).toMatchObject({ code: "project.dockerignore", file: "../../.dockerignore" });
    expect(m.fix).toContain("!packages/app/refract/");
    put(root, ".dockerignore", "packages/app/refract\n!packages/app/refract/\n");
    expect(codesOf(await run(dir, "build", "--check", "--json"))).toEqual([]);
  });

  it("the git top-level's file is read too, once when it is also the project", async () => {
    const dir = project(base(), "app");
    const top = dirname(dir);
    git(top, "init", "-q");
    put(top, ".dockerignore", "app/refract\n");
    await run(dir, "build");
    expect(envelope((await run(dir, "build", "--check", "--json")).out).findings).toMatchObject([{ code: "project.dockerignore", file: "../.dockerignore" }]);
    const same = project({ ...base(), ".dockerignore": "refract\n" });
    git(same, "init", "-q");
    await run(same, "build");
    expect(codesOf(await run(same, "build", "--check", "--json"))).toEqual(["project.dockerignore"]);
  });
});

describe("6. --only, several themes, usage", () => {
  const two = (): string =>
    project({
      "refract.config.json": JSON.stringify({ themes: [{ name: "light", theme: "./light.json", out: "./out-light" }, { name: "dark", theme: "./dark.json", out: "./out-dark" }], adapters: [{ use: "css" }] }),
      "light.json": theme("#111111"),
      "dark.json": theme("#eeeeee"),
      "package.json": '{"name":"app"}',
    });
  it("two themes: each folder is compared; --only <theme> compares only that theme's folder", async () => {
    const dir = two();
    expect((await run(dir, "build")).code).toBe(0);
    expect((await run(dir, "build", "--check")).code).toBe(0);
    writeFileSync(join(dir, "dark.json"), theme("#dddddd"));
    const r = await run(dir, "build", "--check", "--json");
    expect(r.code).toBe(1);
    expect(envelope(r.out).result.stale.map((s: { folder: string }) => s.folder)).toEqual(["out-dark"]);
    const light = await run(dir, "build", "--check", "--only", "light");
    expect(light.code).toBe(0);
    expect(light.out).toContain("out-light/ is up to date");
    expect(light.out).not.toContain("out-dark");
    expect((await run(dir, "build", "--check", "--only", "dark")).code).toBe(1);
  });

  it("--only <instance>: the ledger and extra files are not compared, a changed file of the instance is", async () => {
    const dir = project({ ...base(), "refract.config.json": JSON.stringify({ adapters: [{ use: "css" }, { use: "css", name: "alt" }] }) });
    expect((await run(dir, "build")).code).toBe(0);
    // a partial build rewrites diagnostics.json (it holds only the built instances' findings), so the check after a full build would name it: build the same part first
    expect((await run(dir, "build", "--only", "alt")).code).toBe(0);
    unlinkSync(join(dir, "refract", ".refract-files"));
    const part = await run(dir, "build", "--check", "--only", "alt");
    expect(part.code, part.err).toBe(0);
    writeFileSync(join(dir, "theme.json"), theme("#999999"));
    const stale = await run(dir, "build", "--check", "--only", "alt", "--json");
    expect(stale.code).toBe(1);
    const changed: string[] = envelope(stale.out).result.stale[0].changed;
    expect(changed.length).toBeGreaterThan(0);
    expect(changed.some((p) => p.startsWith("alt/"))).toBe(true);
  });

  it("--check with --watch is cli.usage, exit 2", async () => {
    const dir = project(base());
    const r = await run(dir, "build", "--check", "--watch");
    expect(r.code).toBe(2);
    expect(r.err).toContain("cli.usage");
    expect(codesOf(await run(dir, "build", "--check", "--watch", "--json"))).toEqual(["cli.usage"]);
    expect(existsSync(join(dir, "refract"))).toBe(false);
  });

  it("dev with --check is still cli.usage", async () => {
    const dir = project(base());
    expect((await run(dir, "dev", "--check", "--", "true")).code).toBe(2);
  });
});
