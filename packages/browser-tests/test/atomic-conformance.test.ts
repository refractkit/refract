// `strategy: "atomic"` in a browser (the "layers" form of the conformance suite, as `layers-conformance.test.ts` and `scss-conformance.test.ts` run it for `composed`): the markup carries the manifest's class strings, the
// part's own class and the shared ones, and every element computes what the model says, per state, mode and scope. So atomic and composed look the same: both equal the model. The scss package is read from its build.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { layerLines, layersConformance } from "@refractkit/conformance";
import type { LayersReport } from "@refractkit/conformance";
import { defineAdapter } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { ENGINES, layersRunner } from "../src/index.ts";
import type { Engine } from "../src/index.ts";

const fromScss = createRequire(new URL("../../refract-scss/package.json", import.meta.url));
const { scss } = fromScss("./dist/index.cjs") as { scss: typeof css };
const { compile } = fromScss("sass-2") as { compile(file: string): { css: string } };
const on = <C extends object>(ctx: C): C => ({ ...ctx, strategy: "atomic" });

/** The css adapter, printing atomic whatever the suite's config says; `plain` keeps composed's class strings beside the atomic sheet. */
const atomic = (plain = false) => defineAdapter({ ...css, print: (m, c, ctx) => css.print(m, c, on(ctx)), markup: (m, c, ctx) => css.markup!(m, c, plain ? ctx : on(ctx)) });
/** What Sass makes of the atomic scss output. */
const sass = defineAdapter({
  ...css,
  markup: (m, c, ctx) => css.markup!(m, c, on(ctx)),
  print: async (model, core, ctx) => {
    if (ctx.brand !== undefined) return [];
    const files = (await scss.print(model, core, on(ctx))) ?? [];
    const dir = mkdtempSync(join(tmpdir(), "refract-scss-atomic-"));
    try {
      for (const { path, contents } of files) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), contents);
      }
      const islands = files.flatMap((f) => /^scss\/scopes\/_(.+)\.scss$/.exec(f.path)?.[1] ?? []);
      return [["scss/_theme.scss", "theme.css"], ...islands.map((i) => [`scss/scopes/_${i}.scss`, `scopes/${i}.css`])].map(([from, to]) => ({ path: to!, contents: compile(join(dir, from!)).css }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
});
/** The report, and how many class attributes carried a shared class. */
async function check(adapter: typeof css, engine: Engine): Promise<{ report: LayersReport; shared: number }> {
  const run = layersRunner(engine);
  let shared = 0;
  const report = await layersConformance({ adapter, run: (page) => { shared += page.html.match(/class="[^" ]+ [^"]*\b\w*_[\w-]/g)?.length ?? 0; return run(page); } });
  return { report, shared };
}

describe.each(ENGINES)("atomic, %s", (engine) => {
  it.each([["the css adapter", atomic()], ["the compiled scss", sass]] as const)("%s computes what the model says, per element, state, mode and scope", async (_, adapter) => {
    const { report, shared } = await check(adapter as typeof css, engine);
    expect(layerLines(report)).toEqual([]);
    expect(report.counts["checks"]).toBeGreaterThan(10000);
    expect(shared).toBeGreaterThan(100);
  });
});
it("catches markup without the shared classes (chromium)", async () => {
  const { report } = await check(atomic(true) as typeof css, "chromium");
  expect(layerLines(report).length).toBeGreaterThan(20);
});
