// Step 178: the cut goldens on disk. `golden/constructs/<folder>/` holds one file per construct plus `index.json` (the order, names and kinds); `cutGoldens()` rewrites them from the hand-traced `expected/` files
// (`pnpm --filter @theme-registry/theme-fixtures constructs`), a test cuts again and fails on any difference (staleness).
//
// The whitespace contract: a printer's file equals the hand-traced file byte for byte, blank lines and the final newline included; a construct file holds one construct's exact text plus one final newline.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { golden } from "./paths.ts";
import { CONSTRUCT_SOURCES, constructFile, cutConstructs, partLayersUnordered, switchNames } from "./constructs.ts";
import type { CompareOptions, Construct, ConstructSource } from "./constructs.ts";

/** The folder of a source's cut under `golden/constructs/`. */
export const cutFolder = (source: ConstructSource): string => source.id.replace(/\.css$/, "").replace(/\//g, "--");

/** The source with this id; throws on an unknown one. */
export function sourceById(id: string): ConstructSource {
  const s = CONSTRUCT_SOURCES.find((x) => x.id === id);
  if (s === undefined) throw new Error(`no construct source ${id}: ${CONSTRUCT_SOURCES.map((x) => x.id).join(", ")}`);
  return s;
}

/** The switches a source's file reads: those of its `switchesFrom` file (an island), else its own. */
export function switchesOf(source: ConstructSource): readonly string[] | "own" {
  return source.switchesFrom === undefined ? "own" : switchNames(readFileSync(golden(...sourceById(source.switchesFrom).from), "utf8"));
}

/** What to compare unordered for a source: its part layers when it says so. */
export const compareOptionsOf = (source: ConstructSource): CompareOptions => (source.unorderedParts === true ? { unordered: partLayersUnordered } : {});

/** A source's constructs cut from its hand-traced file. */
export function cutSource(source: ConstructSource): Construct[] {
  return cutConstructs(readFileSync(golden(...source.from), "utf8"), { switches: switchesOf(source) });
}

/** A source's constructs as stored under `golden/constructs/`: the reference the printers are compared to. */
export function readCutGolden(source: ConstructSource): Construct[] {
  const dir = golden("constructs", cutFolder(source));
  const index = JSON.parse(readFileSync(`${dir}/index.json`, "utf8")) as (Omit<Construct, "text"> & { file: string })[];
  return index.map(({ file, ...c }) => ({ ...c, text: readFileSync(`${dir}/${file}`, "utf8").replace(/\n$/, "") }));
}

/** The files a cut is stored as: `[file name, contents]`, `index.json` last. Each construct file ends in one newline. */
export function cutFiles(constructs: readonly Construct[]): [string, string][] {
  const files = constructs.map((c, i): [string, string] => [constructFile(i, c), `${c.text}\n`]);
  const index = constructs.map(({ text: _text, ...c }, i) => ({ file: constructFile(i, constructs[i]!), ...c }));
  return [...files, ["index.json", `${JSON.stringify(index, null, 2)}\n`]];
}

/** Rewrites every cut folder from the hand-traced files; returns the number of construct files written. */
export function cutGoldens(): number {
  let n = 0;
  for (const source of CONSTRUCT_SOURCES) {
    const dir = golden("constructs", cutFolder(source));
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    for (const [file, contents] of cutFiles(cutSource(source))) {
      writeFileSync(`${dir}/${file}`, contents);
      n++;
    }
  }
  return n;
}

/** The names of the files stored in a source's cut folder. */
export const storedFiles = (source: ConstructSource): string[] => readdirSync(golden("constructs", cutFolder(source))).sort();
