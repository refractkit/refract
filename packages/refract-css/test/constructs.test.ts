// Step 178 (M1.T6.S18, ADR 0010 decision 10, Q260 B): the printer's constructs against the cut goldens, byte-equal, no canonCss. The goldens are the hand-traced `expected/` files cut by the theme-fixtures
// cutter (`golden/constructs/`); the SCSS and styled-components adapters (M2.2, M2.3) call `expectConstructs` on their compiled CSS the same way.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { CONSTRUCT_SOURCES, expectConstructs, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
type Config = (typeof CONSTRUCT_SOURCES)[number]["build"]["config"];
const printed = async (config: Config): Promise<Record<string, string>> => {
  let r;
  if (config === "extras" || config === "structures") {
    const theme = await load(config, "theme", `${config}.ts`);
    r = await build({ format: 2, ...theme } as never, { prefix: config === "extras" ? "ex" : "st", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  } else {
    const theme = await load("theme", "theme.ts");
    const adapter = config === "css-components" ? { use: "css", forcedColors: true, files: "components" } : { use: "css", forcedColors: true };
    r = await build(theme, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters: [adapter] } as never, { adapters: { css }, theme: "diffract" });
  }
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"] as Record<string, string>;
};

describe("every construct of the goldens prints byte-equal to the hand-traced file", () => {
  for (const source of CONSTRUCT_SOURCES) {
    it(`${source.id}: token blocks, toggle expressions, --_ variables, selectors and layers, the scope and nests chains, the composed rules${source.unorderedParts === true ? " (part layers as a set per key, Q940)" : ", and the whole file"}`, async () => {
      const file = (await printed(source.build.config))[source.build.file];
      if (source.owed?.kinds.includes("font-face") === true) return expect(file, source.owed.why).toBeUndefined(); // owed: flips to a failure when fonts.css prints, so the source is then compared
      expect(file, `the build prints ${source.build.file}`).toBeTypeOf("string");
      expectConstructs(file!, source.id);
    });
  }
  it("a minified build is not cut (it throws, so a drifted compare cannot pass quietly)", async () => {
    const theme = await load("theme", "theme.ts");
    const r = await build(theme, { prefix: "df", adapters: [{ use: "css", minify: true }] } as never, { adapters: { css } } as never);
    expect(() => expectConstructs((r.outputs["css"] as Record<string, string>)["theme.css"]!, "css-only/theme.css")).toThrow(/own line|unbalanced|unknown/);
  });
  it("minified output joins a one-line selector list with no spaces: `*,::before,::after{`", async () => {
    const theme = await load("theme", "theme.ts");
    const r = await build(theme, { prefix: "df", adapters: [{ use: "css", minify: true }] } as never, { adapters: { css } } as never);
    expect((r.outputs["css"] as Record<string, string>)["theme.css"]).toContain("*,::before,::after{");
  });
  it("the block headers of the extras and structures files equal the golden's, block for block (Q1003: one block per wrapper chain, hover aside)", async () => {
    for (const source of CONSTRUCT_SOURCES.filter((s) => s.unorderedParts === true && s.owed === undefined)) {
      const file = (await printed(source.build.config))[source.build.file]!;
      const headers = (t: string): string[] => t.split("\n").filter((l) => /^(@layer| {2}@media| {2}@container| {2}@keyframes| {2}\S)/.test(l) && l.endsWith("{")).sort();
      expect(headers(file)).toEqual(headers(readFileSync(golden(...source.from), "utf8")));
    }
  });
});
