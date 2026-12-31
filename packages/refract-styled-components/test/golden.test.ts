// The worked example's styled-components golden, `theme-fixtures/golden/expected/full/styled/`: what the adapter prints for `golden/refract.config.ts`, byte for byte (ADR 0010 decision 10). That the CSS
// styled-components injects for it is theme.css's, per parsed rule, is `global.test.ts`'s. After a change of the printer, write the folder again and read the diff:
// `REFRACT_GOLDEN=write pnpm --filter @refractkit/styled-components exec vitest run golden.test`.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { packageFiles } from "@refractkit/core/build";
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
let manifest: R;
let exported: R;
beforeAll(async () => {
  const config = await load("refract.config.ts");
  const themes = await Promise.all((config["themes"] as R[]).map(async (t): Promise<R> => ({ ...t, theme: await load(t["theme"] as string) })));
  const r = await run(config["adapters"] as R[], themes[0]!["theme"], { ...config, themes }, {}, { theme: themes[0]!["name"] });
  manifest = JSON.parse(r["files"]["manifest.json"] as string) as R;
  // what the config resolver makes of these keys, as the css adapter's package writer test has it
  const resolved = { adapters: ["css", "scss", "styled"].map((name, i) => ({ name, use: (config["adapters"] as R[])[i]!["use"], subpath: "" })), themes: [] } as unknown as Parameters<typeof packageFiles>[1];
  const linked = { name: themes[0]!["name"], packageDir: "theme/out/manifest", linked: true, alias: "@refractkit/manifest" } as unknown as Parameters<typeof packageFiles>[2];
  exported = (JSON.parse(packageFiles(r as never, resolved, linked).files["package.json"] as string) as R)["exports"] as R;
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

  it("has the golden package.json's styled exports", () => {
    const styled = (all: R): string => JSON.stringify(Object.entries(all).filter(([k]) => k === "./styled" || k.startsWith("./styled/")));
    expect(styled(exported)).toBe(styled((JSON.parse(readFileSync(golden("expected", "full", "package.json"), "utf8")) as R)["exports"] as R));
  });

  it("has the golden manifest's styled output, options, subpaths and contract included, and its peers", () => {
    const kept = JSON.parse(readFileSync(golden("expected", "full", "manifest.json"), "utf8")) as R;
    expect(JSON.stringify(manifest["outputs"]["styled"])).toBe(JSON.stringify(kept["outputs"]["styled"]));
    expect(manifest["peers"]).toEqual(kept["peers"]);
  });
});
