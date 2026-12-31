// The "layers" form of the conformance suite (`layers-conformance.test.ts`) on what Sass makes of the SCSS output: the theme as its entry compiles, and the theme with every component styled by its part's mixin on the
// class instead of by the component partial. Computed styles per element, state, mode and scope against the model. The scss package is read from its build (`pnpm -r build` first).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { layerLines, layersConformance } from "@refractkit/conformance";
import { defineAdapter } from "@refractkit/core/adapter";
import { css } from "@refractkit/css";
import { ENGINES, layersRunner } from "../src/index.ts";

const fromScss = createRequire(new URL("../../refract-scss/package.json", import.meta.url));
const { scss } = fromScss("./dist/index.cjs") as { scss: typeof css };
/** An include of every part's mixin on the part's class, or nothing: the entry loads the components itself. */
type Includes = "" | "()" | "($unlayered: true)";

/** An adapter under test that prints the css files a Sass build of the scss output gives; `log` counts them and collects what Sass said. */
const compiled = (sass: string, includes: Includes, log: { files: string[]; parts: number; said: string[] }) =>
  defineAdapter({
    ...css,
    print: async (model, core, ctx) => {
      if (ctx.brand !== undefined) return [];
      const files = (await scss.print(model, core, { ...ctx, options: { ...ctx.options, ...(includes !== "" && { files: "components" }) } })) ?? [];
      const dir = mkdtempSync(join(tmpdir(), "refract-scss-conformance-"));
      const parts = includes === "" ? [] : core.parts(model).map((p) => p.split(".") as [string, string]);
      const name = (c: string, part: string, prefix: string): string => core.className(c, { prefix, part }).replace(/^\d/, (d) => `\\3${d} `);
      try {
        const app = ['@use "theme";', '@use "api" as df;', ...parts.map(([c, p]) => `.${name(c, p, ctx.prefix)} { @include df.${name(c, p, "")}${includes}; }`)].join("\n");
        for (const { path, contents } of [...files, { path: "scss/app.scss", contents: app }]) {
          mkdirSync(dirname(join(dir, path)), { recursive: true });
          writeFileSync(join(dir, path), contents);
        }
        const { compile } = fromScss(sass) as { compile(file: string, o: object): { css: string } };
        const logger = { warn: (m: string) => void log.said.push(m), debug: (m: string) => void log.said.push(m) };
        const islands = files.flatMap((f) => /^scss\/scopes\/_(.+)\.scss$/.exec(f.path)?.[1] ?? []);
        const out = [["scss/app.scss", "theme.css"], ...islands.map((i) => [`scss/scopes/_${i}.scss`, `scopes/${i}.css`])].map(([from, to]) => ({ path: to!, contents: compile(join(dir, from!), { logger }).css }));
        log.files.push(...out.map((f) => f.path));
        log.parts += parts.length;
        return out;
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  });
const fresh = () => ({ files: [] as string[], parts: 0, said: [] as string[] });

describe.each(ENGINES)("the compiled SCSS, %s", (engine) => {
  it.each([["the theme's entry", ""], ["every part by its mixin", "()"]] as const)("%s computes what the model says, per element, state, mode and scope", async (_, includes) => {
    const log = fresh();
    const report = await layersConformance({ adapter: compiled("sass-2", includes, log), run: layersRunner(engine) });
    expect(layerLines(report)).toEqual([]);
    expect(report.counts["checks"]).toBeGreaterThan(10000);
    expect(log.said).toEqual([]);
    expect(log.files).toContain("scopes/blue.css");
    if (includes !== "") expect(log.parts).toBeGreaterThan(5);
  });
});

describe("the compiled SCSS (chromium)", () => {
  it("the oldest Sass gives the same", async () => {
    const report = await layersConformance({ adapter: compiled("sass-1.50.0", "()", fresh()), run: layersRunner("chromium") });
    expect(layerLines(report)).toEqual([]);
  });
  it("catches mixins that print outside the layers: they beat the theme's states and utilities", async () => {
    const report = await layersConformance({ adapter: compiled("sass-2", "($unlayered: true)", fresh()), run: layersRunner("chromium") });
    expect(layerLines(report).length).toBeGreaterThan(0);
  });
});
