// The importer's message codes: what the sources report is what `refract.importers[].codes` of package.json declares, and the config's `messages` can switch each warning and note off or raise it,
// through `refract import` (the built command line and the built importer: run `pnpm -r build` first).
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { scanReports } from "@theme-registry/theme-fixtures/report-codes";

type Declared = Record<string, { level: string; doc?: string }>;
const HERE = fileURLToPath(new URL("..", import.meta.url));
const CORE = fileURLToPath(new URL("../../refract", import.meta.url));
/** The `import.` codes of core's registry, read from its text (a package's test imports no source of another). */
const CORE_CODES = [...readFileSync(join(CORE, "src", "core", "messages", "codes.ts"), "utf8").matchAll(/^ {2}"(import\.[a-z-]+)": code\(/gm)].map((m) => m[1]!);
const declared = (JSON.parse(readFileSync(join(HERE, "package.json"), "utf8")) as { refract: { importers: { codes: Declared }[] } }).refract.importers[0]!.codes;

/** A literal that looks like a code and is not reported: the mark of a token already reported as `import.value-unread`. */
const NOT_CODES = ["import.value-unread-kept"];

describe("the codes dtcg-import declares", () => {
  const found = scanReports(join(HERE, "src"), "import", { warn: "warning", note: "note", bad: "error" });
  const names = Object.keys(declared).sort();
  it("are the codes its sources report, none built from parts", () => {
    expect(found.built).toEqual([]);
    // a code of core the package reports as well (`import.missing-file`) is core's to declare
    const own = (c: string) => !CORE_CODES.includes(c);
    expect([...new Set(found.sites.map((s) => s.code))].filter(own).sort(), "a new code also needs its place in packages/refract/test/codes-reported: add it to NAMED in lists.ts with the test that asserts it, or write a probe in probes.ts").toEqual(names);
    expect([...new Set(found.literals)].filter((c) => own(c) && !NOT_CODES.includes(c)).sort()).toEqual(names);
  });
  it("carry the one level the sources give them", () => {
    const at = (c: string) => [...new Set(found.sites.filter((s) => s.code === c).map((s) => s.level))].sort();
    for (const c of names) expect([c, at(c)]).toEqual([c, [declared[c]!.level]]);
  });
  it("leave core's codes to core", () => {
    expect(names.filter((c) => CORE_CODES.includes(c))).toEqual([]);
    expect(CORE_CODES).toContain("import.missing-file"); // the text was read
  });
});

const made: string[] = [];
afterAll(() => {
  for (const d of made) rmSync(d, { recursive: true, force: true });
});
/** A project with the importer installed and a token file that gets one warning (a token with no `$type` is unplaced) and the summary note. */
const run = (messages: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), "dtcg-import-codes-"));
  made.push(dir);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "@acme/app", devDependencies: { "@refractkit/core": "*", "@refractkit/dtcg-import": "*" } }));
  writeFileSync(join(dir, "refract.config.json"), JSON.stringify({ messages }));
  writeFileSync(join(dir, "base.tokens.json"), JSON.stringify({ brand: { $type: "color", $value: "#3b5bdb" }, odd: { $value: "x" } }));
  mkdirSync(join(dir, "node_modules", "@refractkit"), { recursive: true });
  symlinkSync(CORE, join(dir, "node_modules", "@refractkit", "core"), "dir");
  symlinkSync(HERE, join(dir, "node_modules", "@refractkit", "dtcg-import"), "dir");
  const r = spawnSync(process.execPath, [join(CORE, "dist", "cli", "bin.cjs"), "import", "base.tokens.json"], { cwd: dir, encoding: "utf8" });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
};

describe("the config's messages over the importer's codes", () => {
  it("each prints at its declared level", () => {
    const r = run({});
    expect(r.code, r.text).toBe(0);
    expect(r.text).toContain("warning[import.unplaced]");
    expect(r.text).toContain("note[import.summary]");
  });
  it("switches a warning and a note off", () => {
    const r = run({ "import.unplaced": "off", "import.summary": "off" });
    expect(r.code, r.text).toBe(0);
    expect(r.text).not.toContain("import.unplaced");
    expect(r.text).not.toContain("import.summary");
    expect(r.text).not.toContain("config.message");
  });
  it("raises a note to a warning, and a warning to an error that stops the run", () => {
    expect(run({ "import.summary": "warning" }).text).toContain("warning[import.summary]");
    const r = run({ "import.unplaced": "error" });
    expect(r.code, r.text).toBe(1);
    expect(r.text).toContain("error[import.unplaced]");
  });
  it("answers a misspelt code with the nearest", () => {
    const r = run({ "import.sumary": "off" });
    expect(r.text).toMatch(/config\.message-unknown[^\n]*import\.sumary is not a message code of @refractkit\/dtcg-import; did you mean "import\.summary"\?/);
  });
});
