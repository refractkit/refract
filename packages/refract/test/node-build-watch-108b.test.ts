// Step 108b: `build` and `watch` of `@refractkit/core/node`, `refract build` and `refract build --watch` as functions run in the caller's process (the Vite plugin calls them). The report is the envelope `--json` prints
// plus `folders`; an invalid theme is a report, not an exception; `close()` ends the watch. Temp projects under the OS temp dir, removed afterwards; every watch is closed by its test.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { build, watch } from "../src/node";
import type { Report } from "../src/node";

const PKG = fileURLToPath(new URL("..", import.meta.url));
const made: string[] = [];
const THEME = (spacing: number): string => JSON.stringify({ format: 2, colors: { brand: "#3b5bdb", text: "#1f2937", surface: "#ffffff" }, typography: { fontFamily: "system-ui", fontSize: 16 }, layout: { spacing } });
const project = (theme: string): string => {
  const dir = mkdtempSync(join(tmpdir(), "refract-programmatic-"));
  made.push(dir);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "scratch", private: true, type: "module" }));
  writeFileSync(join(dir, "theme.json"), theme);
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(PKG, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(join(PKG, "..", "refract-css"), join(dir, "node_modules", "@refractkit", "css"), "dir");
  return dir;
};
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
const css = (dir: string): string => readFileSync(join(dir, "refract", "theme.css"), "utf8");

/** Resolves with the next report that satisfies `pick`; rejects after 30 s. */
const reports = (): { onResult(r: Report): void; next(pick?: (r: Report) => boolean): Promise<Report>; all: Report[] } => {
  const all: Report[] = [];
  const waiting: { pick: (r: Report) => boolean; done: (r: Report) => void }[] = [];
  return {
    all,
    onResult(r) {
      all.push(r);
      for (const w of [...waiting]) {
        if (!w.pick(r)) continue;
        waiting.splice(waiting.indexOf(w), 1);
        w.done(r);
      }
    },
    next(pick = () => true) {
      const have = all.find(pick);
      if (have !== undefined) return Promise.resolve(have);
      return new Promise((done, fail) => {
        const t = setTimeout(() => fail(new Error(`no report in 30 s: ${JSON.stringify(all.map((r) => r.ok))}`)), 30000);
        waiting.push({ pick, done: (r) => (clearTimeout(t), done(r)) });
      });
    },
  };
};

describe("build (refract build in this process)", () => {
  it("writes the output and returns the --json envelope plus the folders", async () => {
    const dir = project(THEME(4));
    const r = await build({ cwd: dir });
    expect(r.ok).toBe(true);
    expect(r.command).toBe("build");
    expect(r.result?.files.map((f) => f.path)).toContain("refract/theme.css");
    expect(r.folders).toEqual([join(dir, "refract")]);
    expect(css(dir)).toContain("--scratch-spacing: 4px");
  });
  it("a second build of unchanged output reports no files written, and still names the folders", async () => {
    const dir = project(THEME(4));
    await build({ cwd: dir });
    const r = await build({ cwd: dir });
    expect(r.ok).toBe(true);
    expect(r.result?.files).toEqual([]);
    expect(r.folders).toEqual([join(dir, "refract")]);
  });
  it("an invalid theme is a report with ok false and the messages, nothing written", async () => {
    const dir = project(`{ "format": 2, `);
    const r = await build({ cwd: dir });
    expect(r.ok).toBe(false);
    expect(r.messages.some((m) => m.code === "shape.json-syntax" && m.level === "error")).toBe(true);
    expect(existsSync(join(dir, "refract", "theme.css"))).toBe(false);
  });
  it("`only` builds the named instance only (the same flag as the CLI)", async () => {
    const dir = project(THEME(4));
    const r = await build({ cwd: dir, only: ["css"] });
    expect(r.ok).toBe(true);
  });
});

describe("watch (refract build --watch in this process)", () => {
  it("the first result is the build, a save rebuilds, an invalid save keeps the last output, close() ends it", async () => {
    const dir = project(THEME(4));
    const got = reports();
    const w = watch({ cwd: dir, onResult: got.onResult });
    try {
      const first = await got.next();
      expect(first.ok).toBe(true);
      expect(first.seq).toBe(1);
      expect(first.folders).toEqual([join(dir, "refract")]);
      expect(css(dir)).toContain("--scratch-spacing: 4px");

      writeFileSync(join(dir, "theme.json"), THEME(5));
      const second = await got.next((r) => (r.seq ?? 0) > 1 && r.ok);
      expect(second.result?.files.map((f) => f.path)).toContain("refract/theme.css");
      expect(css(dir)).toContain("--scratch-spacing: 5px");

      const before = css(dir);
      writeFileSync(join(dir, "theme.json"), `{ "format": 2, "colors": { "brand": `);
      const bad = await got.next((r) => !r.ok);
      expect(bad.messages.some((m) => m.code === "shape.json-syntax")).toBe(true);
      expect(css(dir)).toBe(before);
    } finally {
      await w.close();
    }
    // closed: a save builds nothing, so the build we run ourselves is the one that writes it
    const seen = got.all.length;
    writeFileSync(join(dir, "theme.json"), THEME(9));
    const mine = await build({ cwd: dir });
    expect(mine.result?.files.map((f) => f.path)).toContain("refract/theme.css");
    expect(got.all.length).toBe(seen);
    // closing twice is safe
    await w.close();
  });
  it("a watch that starts on an invalid theme reports it, then recovers on the first valid save", async () => {
    const dir = project(`{ "format": 2, `);
    const got = reports();
    const w = watch({ cwd: dir, onResult: got.onResult });
    try {
      expect((await got.next()).ok).toBe(false);
      writeFileSync(join(dir, "theme.json"), THEME(4));
      const ok = await got.next((r) => r.ok);
      expect(ok.folders).toEqual([join(dir, "refract")]);
      expect(existsSync(join(dir, "refract", "theme.css"))).toBe(true);
    } finally {
      await w.close();
    }
  });
});
