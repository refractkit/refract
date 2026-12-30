// Every declared message code is reported somewhere, and every reported code is declared. The repo's themes, configs and token files are built with each published adapter
// (`codes-reported/corpus.ts`), and what they print is held against core's registry and the codes css, json, dtcg and dtcg-import declare. A declared code the run doesn't print
// names a test that reports it, or stands in the list of unreachable ones with its reason (`codes-reported/lists.ts`). Run `pnpm -r build` first: the adapters and the importer are
// loaded from their built packages.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { CODES } from "../src/core/messages/index";
import { scanReports } from "@theme-registry/theme-fixtures/report-codes";
import { asserts } from "./codes-reported/asserted";
import { ADAPTERS, runCorpus, type CorpusRun } from "./codes-reported/corpus";
import { NAMED, UNREACHABLE } from "./codes-reported/lists";
import { PROBES } from "./codes-reported/probes";

/** What a failure asks for. */
const NEXT = "add it to NAMED in packages/refract/test/codes-reported/lists.ts with the test that asserts it, or write a probe in probes.ts";
/** About 90 % of what each part of the corpus holds: a part that stops being read is seen. */
const FLOORS: CorpusRun["ran"] = { docs: 300, configs: 40, golden: 14, starter: 1, imports: 4, probes: Object.keys(PROBES).length + 2 };
const PACKAGES = fileURLToPath(new URL("../..", import.meta.url));
const REPO = join(PACKAGES, "..");

interface Declared {
  level: string;
  /** The folder of the package that declares it, whose tests may be its named test. */
  folder: string;
}
const declared = new Map<string, Declared>();
let run: CorpusRun;
let secondLevels: Record<string, string[]>;

beforeAll(async () => {
  const add = (folder: string, codes: Record<string, { level: string }>): void => {
    for (const [code, d] of Object.entries(codes)) if (!declared.has(code)) declared.set(code, { level: d.level, folder });
  };
  add("refract", CODES);
  for (const name of ADAPTERS) {
    const built = (await import(pathToFileURL(join(PACKAGES, `refract-${name}`, "dist", "index.esm.js")).href)) as Record<string, { codes?: Record<string, { level: string }> }>;
    add(`refract-${name}`, built[name]!.codes ?? {});
  }
  const importer = JSON.parse(readFileSync(join(PACKAGES, "refract-dtcg-import", "package.json"), "utf8")) as { refract: { importers: { codes: Record<string, { level: string }> }[] } };
  add("refract-dtcg-import", importer.refract.importers[0]!.codes);
  secondLevels = ((await import(pathToFileURL(join(REPO, "scripts", "messages-text.mjs")).href)) as { CORE_ALSO_LEVELS: Record<string, string[]> }).CORE_ALSO_LEVELS;
  run = await runCorpus();
}, 60_000);

const escaped = (code: string): string => code.replace(/\./g, "\\.");
/** The file's lines without the comment ones: a comment that names a code is no mention of it. */
const code = (file: string): string =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
    .join("\n");
const testFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name.startsWith("codes-reported") || e.name === "__snapshots__" ? [] : e.isDirectory() ? testFiles(join(dir, e.name)) : [join(dir, e.name)]));
const seen = (): Set<string> => new Set(run.seen.map((m) => m.code));
const named = (): [string, string][] => Object.entries(NAMED).flatMap(([file, codes]) => codes.map((c): [string, string] => [c, file]));

describe("the codes the run prints", () => {
  it("every part of the corpus ran and answered", () => {
    expect(run.broken).toEqual([]);
    for (const [part, n] of Object.entries(run.ran)) expect(n, part).toBeGreaterThanOrEqual(FLOORS[part as keyof CorpusRun["ran"]]);
    expect(run.seen.filter((m) => m.code === "cli.internal" || m.code === "adapter.failed")).toEqual([]);
  });
  it("each is declared, by core or by the package that owns its area, and printed at the declared level", () => {
    const faults = new Set<string>();
    for (const m of run.seen) {
      const d = declared.get(m.code);
      const area = m.code.split(".")[0]!;
      if (d === undefined) faults.add(`${m.code} is not declared (${m.from})`);
      else if (ADAPTERS.includes(area) && d.folder !== `refract-${area}`) faults.add(`${m.code} is declared by ${d.folder}, not by the ${area} adapter`);
      else if (m.level !== d.level && !secondLevels[m.code]?.includes(m.level)) faults.add(`${m.code} is declared ${d.level} and printed ${m.level} (${m.from})`);
    }
    expect([...faults], `declare the code in the package that reports it, then ${NEXT}`).toEqual([]);
  });
  it("the level an importer's source writes at a report is the declared one", () => {
    const { sites } = scanReports(join(PACKAGES, "refract-dtcg-import", "src"), "import", { warn: "warning", note: "note", bad: "error" });
    expect(sites.length).toBeGreaterThan(40);
    const faults = sites.filter((s) => s.level !== undefined && declared.has(s.code) && s.level !== declared.get(s.code)!.level).map((s) => `${s.code} is declared ${declared.get(s.code)!.level} and reported ${s.level} (${s.at})`);
    expect(faults).toEqual([]);
  });
  it("each probe prints the code it is named for", () => {
    expect(Object.keys(PROBES).filter((c) => !run.seen.some((m) => m.code === c && m.from === `probe ${c}`))).toEqual([]);
  });
});

describe("the declared codes", () => {
  it("each is printed by the run, has a named test, or is listed as unreachable", () => {
    const has = new Set([...seen(), ...named().map(([c]) => c), ...Object.keys(UNREACHABLE)]);
    expect([...declared.keys()].filter((c) => !has.has(c)), NEXT).toEqual([]);
  });
  it("a named test is a test of the declaring package, and asserts that the code is reported", () => {
    const faults: string[] = [];
    const read = new Map<string, string>();
    for (const [c, file] of named()) {
      const d = declared.get(c);
      const path = join(PACKAGES, file);
      if (d === undefined) faults.push(`${c} is named and not declared`);
      else if (!file.startsWith(`${d.folder}/test/`)) faults.push(`${c}: ${file} is not a test of ${d.folder}`);
      else if (!existsSync(path)) faults.push(`${c}: ${file} does not exist`);
      else {
        if (!read.has(path)) read.set(path, readFileSync(path, "utf8"));
        if (!asserts(read.get(path)!, c)) faults.push(`${c}: ${file} no longer asserts it`);
      }
    }
    expect(faults, NEXT).toEqual([]);
  });
  it("an unreachable one is declared, has its reason, and is reported nowhere: not by the run, a named test or another test of its package", () => {
    const faults: string[] = [];
    const tests = new Map<string, string>();
    for (const [c, reason] of Object.entries(UNREACHABLE)) {
      const d = declared.get(c);
      if (d === undefined) {
        faults.push(`${c} is listed and not declared`);
        continue;
      }
      if (reason.trim() === "") faults.push(`${c} has no reason`);
      if (seen().has(c)) faults.push(`${c} is printed by the run: take it off the list`);
      if (named().some(([x]) => x === c)) faults.push(`${c} has a named test: take it off the list`);
      if (!tests.has(d.folder)) tests.set(d.folder, testFiles(join(PACKAGES, d.folder, "test")).map(code).join("\n"));
      if (new RegExp(`["'\`\\[]${escaped(c)}["'\`\\]]`).test(tests.get(d.folder)!)) faults.push(`${c} is named by a test of ${d.folder}: take it off the list`);
    }
    expect(faults).toEqual([]);
  });
  it("the messages page is what the registry says (codes, areas, levels)", () => {
    const r = spawnSync(process.execPath, [join(REPO, "scripts", "messages-docs.mjs"), "--check"], { encoding: "utf8" });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
  });
});
