// Step 295 guard: no internal id (ADR n, a Q-number, a plan id such as M1.T8) reaches a user in anything the build writes, or in the published schema.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ID = /\b(ADR \d|Q\d{3,4}\b|M\d\.T\d|decisions? \d)/;
const hits = (text: string): string[] => text.split("\n").filter((l) => ID.test(l)).map((l) => l.trim().slice(0, 140));

describe("no plan id in what a build writes", () => {
  it("every file of a component theme (one sheet, and a sheet per component), and the published schema", async () => {
    const theme = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const found: string[] = [];
    for (const extra of [{}, { files: "components", forcedColors: true }]) {
      const r = await build(theme as never, { prefix: "df", adapters: [{ use: "css", ...extra }] } as never, { adapters: { css } } as never);
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      for (const [adapter, files] of Object.entries(r.outputs as Record<string, Record<string, string>>))
        for (const [file, text] of Object.entries(files)) for (const h of hits(text)) found.push(`${adapter}/${file}: ${h}`);
    }
    for (const h of hits(readFileSync("../refract/schema/theme.schema.json", "utf8").replace(/,/g, ",\n"))) found.push(`theme.schema.json: ${h}`);
    expect(found).toEqual([]);
  });
});

// Step 305: the same ids in the words the code says (a note, a message, a comment or header it prints, the CLI's lines): found in the strings of every package's source.
const SRC_ID = /\b(ADR \d|Q\d{3,4}\b|decisions? \d|goal \d)/;
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|mjs|js)$/.test(f) && !/printed-min/.test(f) ? [p] : [];
  });
/** A line's code part: a comment line is nothing, and a trailing `// …` (outside a string) is cut. */
const code = (line: string): string => {
  if (/^\s*(\/\/|\*|\/\*)/.test(line)) return "";
  for (let i = line.indexOf("//"); i >= 0; i = line.indexOf("//", i + 1)) {
    const before = line.slice(0, i);
    const open = (q: string): boolean => (before.split(q).length - 1) % 2 === 1;
    if (!open('"') && !open("`") && !open("'") && before.at(-1) !== ":") return before;
  }
  return line;
};
describe("no plan id in the strings of the source (step 305)", () => {
  it("every package's src has no ADR / decision / Q-number / goal in a string", () => {
    const found: string[] = [];
    for (const pkg of readdirSync("..")) {
      const src = join("..", pkg, "src");
      if (!existsSync(src)) continue;
      for (const file of sources(src))
        readFileSync(file, "utf8").split("\n").forEach((l, i) => {
          if (SRC_ID.test(code(l))) found.push(`${file}:${i + 1}: ${l.trim().slice(0, 120)}`);
        });
    }
    expect(found).toEqual([]);
  });
  it("no package's published schema (schema/*.json) names an ADR, decision, Q-number or goal", () => {
    const found: string[] = [];
    for (const pkg of readdirSync("..")) {
      const dir = join("..", pkg, "schema");
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith(".json")))
        readFileSync(join(dir, f), "utf8").replace(/,/g, ",\n").split("\n").forEach((l, i) => {
          if (SRC_ID.test(l)) found.push(`${pkg}/schema/${f}:${i + 1}: ${l.trim().slice(0, 120)}`);
        });
    }
    expect(found).toEqual([]);
  });
  it("the mode-padding comment points at a heading the docs have", () => {
    const text = readFileSync("../css-print/src/tokens.ts", "utf8");
    const m = /section "([^"]+)"/.exec(text.split("\n").find((l) => l.includes("padding: unread on purpose")) ?? "");
    expect(m).not.toBeNull();
    expect(readFileSync("../../docs/adapters/css/your-css.md", "utf8")).toContain(`### ${m![1]}`);
  });
});

// Step 314: the same ids in what a user sees on hover: the built declarations (`dist/**/*.d.ts`) and the schema of every published package.
const DTS_ID = /\b(ADR \d|Q\d{3,4}\b|M\d\.T\d|decisions? \d|goal \d|A\d{4}\.\d|R-[A-Z]+-\d)|\bsteps? \d{2,3}[a-z]?\b|\bT\d+\.S\d+|\bS\d{1,2}\b|§ ?\d|\bR\d{1,3}\b/;
/** A sentence a cut id left broken (an empty-led parenthesis, a stray `*` from a joined line), on a comment line. */
const BROKEN = /\(: |\S \* [a-z]/;
const files = (dir: string, ext: RegExp): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p, ext) : ext.test(f) ? [p] : [];
  });
describe("no plan id in a published package's declarations or schema (step 314)", () => {
  it("every dist/**/*.d.ts and schema/*.json of a published package is free of ADR / Q-number / plan id / decision / goal", () => {
    const found: string[] = [];
    let packages = 0;
    for (const pkg of readdirSync("..")) {
      const manifest = join("..", pkg, "package.json");
      if (!existsSync(manifest) || JSON.parse(readFileSync(manifest, "utf8")).private === true) continue;
      const dist = join("..", pkg, "dist");
      if (!existsSync(dist)) continue;
      packages++;
      const targets = [...files(dist, /\.d\.c?ts$/), ...(existsSync(join("..", pkg, "schema")) ? files(join("..", pkg, "schema"), /\.json$/) : [])];
      for (const file of targets)
        readFileSync(file, "utf8").replace(/,/g, ",\n").split("\n").forEach((l, i) => {
          if (DTS_ID.test(l) || (/^\s*(\/\*\*|\*)/.test(l) && BROKEN.test(l))) found.push(`${file}:${i + 1}: ${l.trim().slice(0, 120)}`);
        });
    }
    expect(packages).toBeGreaterThan(3);
    expect(found).toEqual([]);
  });
});
