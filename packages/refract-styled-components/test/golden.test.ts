// The worked example's styled-components golden, `theme-fixtures/golden/expected/full/styled/`: what the adapter prints for `golden/refract.config.ts`, byte for byte (ADR 0010 decision 10). That the CSS
// styled-components injects for it is theme.css's, per parsed rule, is `global.test.ts`'s. After a change of the printer, write the folder again and read the diff:
// `REFRACT_GOLDEN=write pnpm --filter @refractkit/styled-components exec vitest run golden.test`.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { errors, run } from "./built.js";
import type { R } from "./built.js";

const FOLDER = golden("expected", "full", "styled");

const load = async (...path: string[]): Promise<R> => ((await import(pathToFileURL(golden(...path)).href)) as { default: R }).default;
const filesIn = (folder: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => join(e.parentPath, e.name))
      .map((f) => [relative(folder, f), readFileSync(f, "utf8")]),
  );

let printed: Record<string, string>;
beforeAll(async () => {
  const config = await load("refract.config.ts");
  const themes = await Promise.all((config["themes"] as R[]).map(async (t): Promise<R> => ({ ...t, theme: await load(t["theme"] as string) })));
  // the config asks styled-components for `forcedColors`, which it takes from M2.3.T4.S7 on: take this line out then
  const adapters = (config["adapters"] as R[]).map((a) => (a["use"] === "styled-components" ? { use: a["use"] } : a));
  const r = await run(adapters, themes[0]!["theme"], { ...config, themes }, {}, { theme: themes[0]!["name"] });
  expect(errors(r)).toEqual([]);
  printed = Object.fromEntries(Object.entries(r["outputs"]["styled"] as Record<string, string>).map(([path, text]) => [relative("styled", path), text]));
  if (process.env["REFRACT_GOLDEN"] === "write") {
    rmSync(FOLDER, { recursive: true, force: true });
    for (const [path, text] of Object.entries(printed)) {
      mkdirSync(dirname(join(FOLDER, path)), { recursive: true });
      writeFileSync(join(FOLDER, path), text);
    }
  }
});

describe("the worked example's styled golden", () => {
  it("is what the adapter prints: the same files, byte for byte", () => {
    const kept = filesIn(FOLDER);
    expect(Object.keys(printed).sort()).toEqual(Object.keys(kept).sort());
    for (const [path, text] of Object.entries(printed)) expect(text, path).toBe(kept[path]);
  });
});
