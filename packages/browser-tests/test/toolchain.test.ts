// M1.T6.S20: the CSS toolchain check (ADR 0007 decision 6, ADR 0010 decision 1). What refract-css prints for the goldens goes through Lightning CSS (minify, the three floors), cssnano (default preset) and esbuild (css loader, minify, the floors).
// Three parts (Q1002): a static half in node for every tool and golden (the statement, the layers' order per file, the rule order, the functions); the browser half in Chromium for the three tools (the layers form on the suite's fixtures, a read of extras/harmony/the number
// functions built from their own selectors, the load-order read); Firefox and WebKit run Lightning CSS only. The findings are pinned here and stated in the refract-css README, "Toolchains".
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { layerLines, layersConformance, layersFixtures } from "@theme-registry/adapter-conformance";
import { layersRunner } from "../src/index.ts";
import type { Engine } from "../src/index.ts";
import { CASES, MUTATIONS, TOOLS, analyse, compareSheets, componentFiles, cssnanoOptOut, lightningAtViteDefault, devtoolsCss, printed, readFiles, readSheet, sameText, through, unreachable } from "../src/toolchain.ts";
import type { ToolName } from "../src/toolchain.ts";

const NAMES = Object.keys(TOOLS) as ToolName[];
/** Numbers: cssnano and esbuild print them as they were; Lightning CSS reads them as 32-bit floats (about 6 significant digits). */
const REL: Record<ToolName, number> = { lightningcss: 1e-5, cssnano: 0, esbuild: 0 };
const [WORKED, , EXTRAS, NUMBERS, HARMONY] = [0, 1, 2, 3, 4] as const;

// ---- static, node only

/** Where cssnano's default merge moves rules (the files whose rule order is not kept), by case and file. */
const CSSNANO_MOVES = new Set(["worked + island (single file) theme.css", "worked, files: components theme.css", "worked, files: components components/button.css", "extras theme.css"]);

describe.each(CASES)("toolchain, static: $name", (c) => {
  const run = async (tool: (code: string, path: string) => Promise<string>) => {
    const files = await printed(c);
    expect(Object.keys(files).length).toBeGreaterThan(0);
    return Promise.all(Object.entries(files).map(async ([path, text]) => ({ path, text, out: await tool(text, path) })));
  };
  it.each(NAMES)("%s: the layers in the same order in every file, the functions as many, the rule order as the tool is known to keep it", async (tool) => {
    for (const { path, text, out } of await run(TOOLS[tool])) {
      const a = analyse(text, out);
      const where = `${tool} ${path}`;
      expect(a.layerOrderKept, `${where}: the layer order changed`).toBe(true);
      expect(a.functionsChanged, `${where}: a function was rewritten or dropped`).toEqual([]);
      // `fonts.css` holds `@font-face` only, no layered rule, so it prints no layer statement (ADR 0002 decision 9, ADR 0010 decision 2; commit 626508d): the check there is that none appears
      if (path === "fonts.css") expect(a.statement[1], `${where}: a statement appeared`).toEqual([]);
      else if (tool !== "lightningcss") expect(a.statementKept, `${where}: the statement is not the first rule any more`).toBe(true); // Lightning CSS splits it (ADR 0007 decision 6 allows the form)
      if (tool === "cssnano") expect(a.orderKept, `${where}: cssnano's merge moves rules in ${[...CSSNANO_MOVES].join(", ")} and only there`).toBe(!CSSNANO_MOVES.has(`${c.name} ${path}`));
      else expect(a.orderKept, `${where}: ${a.firstDifference}`).toBe(true);
    }
  });
  it("Lightning CSS at Vite 8.1.5's default build target (Chrome 111, Firefox 114, Safari 16.4) keeps the layers' order, the rule order and the functions", async () => {
    for (const { path, text, out } of await run(lightningAtViteDefault)) {
      const a = analyse(text, out);
      expect(a.layerOrderKept && a.orderKept && a.functionsChanged.length === 0, `${path}: ${a.firstDifference ?? a.functionsChanged.join()}`).toBe(true);
    }
  });
  it("cssnano with rule merging off (options.merge.rules: false) keeps the rule order and the statement", async () => {
    for (const { path, text, out } of await run(cssnanoOptOut)) {
      const a = analyse(text, out);
      expect(a.orderKept, `${path}: ${a.firstDifference}`).toBe(true);
      expect((path === "fonts.css" ? a.statement[1]!.length === 0 : a.statementKept) && a.layerOrderKept && a.functionsChanged.length === 0, path).toBe(true);
    }
  });
});

describe("the guard: the functions the check is about are in what the goldens print", () => {
  it("the number functions' sheet prints pow() and round() over live variables, the worked example oklch()", async () => {
    const nums = Object.values(await printed(CASES[NUMBERS]!)).join("\n");
    expect(nums).toMatch(/(?<![\w-])pow\(var\(/);
    expect(nums).toMatch(/(?<![\w-])round\(/);
    expect(Object.values(await printed(CASES[WORKED]!)).join("\n")).toContain("oklch(");
  });
  it("a static pow() or round() is folded by Lightning CSS and cssnano, which is expected; esbuild keeps it; over a variable all three keep it", async () => {
    const src = ".a{width:calc(1px * pow(1.2, 3));height:round(up, 13.3px, 1px);margin:calc(var(--x) * pow(1.2, var(--n)));padding:round(nearest, var(--y), 2px)}";
    const out = Object.fromEntries(await Promise.all(NAMES.map(async (t) => [t, await TOOLS[t](src, "a.css")] as const)));
    expect(out.lightningcss).toContain("width:1.728px");
    expect(out.cssnano).toContain("width:calc(1.728px)");
    expect(out.esbuild).toContain("pow(1.2,3)");
    for (const t of NAMES) { expect(out[t], t).toMatch(/pow\(1\.2, ?var\(--n\)\)/); expect(out[t], t).toMatch(/round\((nearest, ?)?var\(--y\), ?2px\)/); }
  });
});

describe("the number comparison", () => {
  it("is exact at 0, and at 1e-5 takes a 32-bit float and refuses a real difference", () => {
    expect(sameText("oklch(0.2573 0.0861 281.2883)", "oklch(0.2573 0.0861 281.287994)", 0)).toBe(false);
    expect(sameText("oklch(0.2573 0.0861 281.2883)", "oklch(0.2573 0.0861 281.287994)", 1e-5)).toBe(true);
    expect(sameText("oklch(0.2573 0.0861 281.2883)", "oklch(0.2573 0.0861 281.3)", 1e-5)).toBe(false);
    expect(sameText("10px", "10px solid", 1e-5)).toBe(false);
  });
});

describe("pages/layers-devtools.css", () => {
  it("is what the build prints now (run pnpm --filter @theme-registry/browser-tests layers:devtools after a printer change)", async () => {
    const file = readFileSync(fileURLToPath(new URL("../pages/layers-devtools.css", import.meta.url)), "utf8");
    expect(file === (await devtoolsCss())).toBe(true);
  });
});

// ---- browser

/** The sheet of a case as one string and the same through `tool`, file by file. */
async function sheets(c: (typeof CASES)[number], tool: ToolName): Promise<[string, string]> {
  const files = await printed(c);
  return [Object.values(files).join("\n"), (await Promise.all(Object.entries(files).map(([p, t]) => TOOLS[tool](t, p)))).join("\n")];
}

describe("the sheet read sees what it should", () => {
  it("every rule of extras, harmony, the number functions and the worked example meets a generated element (or is listed unreachable), and the read is not empty", async () => {
    for (const i of [EXTRAS, HARMONY, NUMBERS, WORKED]) {
      const r = await readSheet("chromium", (await sheets(CASES[i]!, "esbuild"))[0]);
      expect(r.unmatched.filter((s) => unreachable(s) === undefined), CASES[i]!.name).toEqual([]);
      expect(r.matched.length, CASES[i]!.name).toBeGreaterThan(0);
      if (i === EXTRAS) { expect(Object.keys(r.values).length).toBeGreaterThan(5000); expect(r.states.length).toBeGreaterThan(0); }
    }
  }, 120000);
  it.each(Object.keys(MUTATIONS))("extras with %s differs", async (name) => {
    const [src] = await sheets(CASES[EXTRAS]!, "esbuild");
    expect(await compareSheets("chromium", src, src), "no change, no difference").toEqual([]);
    const mutated = MUTATIONS[name]!(src);
    expect(mutated.length, "the mutation found nothing to change").toBeGreaterThan(0);
    let seen = 0;
    for (const m of mutated) { if ((await compareSheets("chromium", src, m)).length > 0) { seen++; break; } }
    expect(seen, `${name}: the read saw no difference`).toBe(1);
  }, 170000);
});

/** One engine, the tools it runs (Q1002: Chromium all three, Firefox and WebKit Lightning CSS only). */
const RUN: [Engine, readonly ToolName[]][] = [["chromium", NAMES], ["firefox", ["lightningcss"]], ["webkit", ["lightningcss"]]];
const refs = new Map<Engine, Promise<Record<string, string>>>();
const ref = (engine: Engine): Promise<Record<string, string>> => {
  if (!refs.has(engine)) refs.set(engine, componentFiles().then((f) => readFiles(engine, [f.theme!, f.button!, f.island!])));
  return refs.get(engine)!;
};

describe.each(RUN)("toolchain, computed styles after the tool, %s", (engine, tools) => {
  it.each(tools)("%s: the layers form on the suite's fixtures equals the model", async (tool) => {
    const r = await layersConformance({ adapter: through(tool), instance: {}, fixtures: await layersFixtures(), run: layersRunner(engine) });
    expect(layerLines(r), `${tool}`).toEqual([]);
    expect(r.counts["checks"]).toBeGreaterThan(10000);
  }, 300000);
  it.each(tools)("%s: the components build loaded button, island, theme reads the same as theme, button, island unminified", async (tool) => {
    const f = await componentFiles();
    const min = async (t: string): Promise<string> => TOOLS[tool](t, "x.css");
    const got = await readFiles(engine, [await min(f.button!), await min(f.island!), await min(f.theme!)]);
    const want = await ref(engine);
    const bad = Object.keys(want).filter((k) => !sameText(want[k]!, got[k] ?? "", REL[tool]));
    expect(bad.map((k) => `${k}: ${want[k]} vs ${got[k]}`)).toEqual([]);
    expect(Object.keys(want).length).toBeGreaterThan(1000);
  }, 120000);
});

describe("toolchain, extras, harmony and the number functions read the same before and after the tool (chromium)", () => {
  for (const tool of NAMES) for (const i of [EXTRAS, HARMONY, NUMBERS]) it(`${tool} on ${CASES[i]!.name}`, async () => {
    const [before, after] = await sheets(CASES[i]!, tool);
    expect(await compareSheets("chromium", before, after, REL[tool])).toEqual([]);
  }, 120000);
});
