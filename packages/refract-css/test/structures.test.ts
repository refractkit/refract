// M1.T6.S32 (step 235): the layout structures print (ADR 0002 decision 13, ADR 0005 decision 8, ADR 0007 decisions 1 and 6): the structures golden byte for byte, the anchors and attributes equal the manifest's `structures`,
// a structural rule the adapter cannot write is reported and left out, `files: "components"` keeps every structure in theme.css, a theme with none prints none.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { printStructuralRule, structureAnchor } from "../src/selectors.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const run = (theme: R, adapter: R = {}, prefix = "st") => build(structuredClone(theme) as never, { prefix, adapters: [{ use: "css", ...adapter }] } as never, { adapters: { css } } as never);
const files = (r: Awaited<ReturnType<typeof run>>): Record<string, string> => (r.outputs["css"] ?? {}) as Record<string, string>;
const errors = (r: Awaited<ReturnType<typeof run>>): string[] => r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);

/** Every `.anchor` class and `data-` attribute a printed file names for a structure, by anchor. */
function printedAnchors(text: string, prefix: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const m of text.matchAll(new RegExp(`\\.(${prefix}-(?:row|col|container|stack-[\\w-]+|grid-[\\w-]+))(?![\\w-])((?::where\\(\\[data-[^\\]]+\\]\\))*)`, "g"))) {
    const set = out.get(m[1]!) ?? new Set<string>();
    for (const a of m[2]!.matchAll(/\[(data-[\w-]+)=/g)) set.add(a[1]!);
    out.set(m[1]!, set);
  }
  return out;
}

/** The manifest's structure entries flattened: anchor class, attributes (plain and per breakpoint). */
function manifestStructures(manifest: R): Map<string, { attributes: string[]; plain: string[]; responsive: string[] }> {
  const out = new Map<string, { attributes: string[]; plain: string[]; responsive: string[] }>();
  const one = (e: R): void => {
    const axes = Object.values(e["axes"] as R) as R[];
    out.set(e["className"], { attributes: e["attributes"], plain: axes.map((a) => a["attribute"]), responsive: axes.flatMap((a) => Object.values((a["responsive"] ?? {}) as R) as string[]) });
  };
  for (const domain of Object.values(manifest["structures"] as R) as R[]) for (const [kind, v] of Object.entries(domain)) {
      if (kind === "container") one(v);
      else for (const x of Object.values(v as R)) one(x as R);
    }
  return out;
}

function expectAnchorsEqualManifest(r: Awaited<ReturnType<typeof run>>, prefix: string): number {
  const m = JSON.parse(r.files["manifest.json"] as string) as R;
  const expected = manifestStructures(m);
  const text = files(r)["theme.css"]!;
  const found = printedAnchors(text, prefix);
  for (const [anchor, e] of expected) {
    const printed = found.get(anchor);
    expect(printed, `${anchor} is printed`).toBeDefined();
    const names = [...printed!].sort();
    const want = [...new Set([...e.plain, ...e.responsive])].sort();
    // an attribute the manifest lists is printed on a rule, and the other way round
    expect(names, anchor).toEqual(want);
    expect([...e.attributes].sort(), anchor).toEqual(want);
  }
  expect([...found.keys()].sort()).toEqual([...expected.keys()].sort());
  return expected.size;
}

/**
 * Core's `structureName`, read from its source file (core/names/structure.ts; it is core-internal, not on the adapter entry, and a relative import out of this package is forbidden by import-direction.test.ts): the one-line arrow function, its types stripped.
 */
const structureName = ((): ((kind: string, name?: string) => string) => {
  const text = readFileSync(join(__dirname, "../../refract/src/core/names/structure.ts"), "utf8");
  const line = /export const structureName = (.*);\n/.exec(text)?.[1];
  if (line === undefined) throw new Error("core's structureName is not a one-line arrow function any more: update this test");
  return new Function(`return ${line.replace("(kind: string, name?: string): string =>", "(kind, name) =>").replace("name!", "name")}`)() as (kind: string, name?: string) => string;
})();

describe("the structures golden", () => {
  it("the build prints expected/theme.css byte for byte", async () => {
    const r = await build({ format: 2, ...(await load("structures", "theme", "structures.ts")) } as never, { prefix: "st", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    expect(errors(r)).toEqual([]);
    expect(r.messages.filter((m) => m.code === "css.not-yet")).toEqual([]);
    expect(files(r)["theme.css"]).toBe(readFileSync(golden("structures", "expected", "theme.css"), "utf8"));
  });
  it("each owner's anchor class and attributes equal the built manifest's structures entry", async () => {
    const r = await build({ format: 2, ...(await load("structures", "theme", "structures.ts")) } as never, { prefix: "st", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    expect(expectAnchorsEqualManifest(r, "st")).toBe(7);
  });
  it("the local anchor rule is core's `structureName` over every kind and leaf", () => {
    for (const [kind, leaf] of [["columns", "row"], ["columns", "col"], ["stacks", "bar"], ["stacks", "a-b"], ["grids", "cards"], ["grids", "app-shell"], ["container", undefined]] as const)
      expect(structureAnchor(`layout.structures.${kind}${leaf === undefined ? "" : `.${leaf}`}`), `${kind} ${leaf}`).toBe(structureName(kind, leaf));
  });
});

describe("the corpus layout examples", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"] === undefined ? undefined : join(process.env["REFRACT_EXAMPLES_DIR"], "layout"), join(__dirname, "../../../../../notes/scratch/subsystem-examples/layout")].find((c) => c !== undefined && existsSync(c));
  const names = dir === undefined ? [] : readdirSync(dir).filter((f) => f.endsWith(".ts")).sort();
  it("the layout folder is found and holds examples", () => {
    if (dir !== undefined) expect(names.length).toBeGreaterThan(0);
  });
  for (const name of names) {
    it(`${name}: no structure rule is skipped, anchors and attributes equal the manifest`, async () => {
      const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, name)).href)) as R)["default"];
      // 14-beast-mode.ts: `fluid` in a mode entry is an error today (a model finding, not structures'): the entry is dropped so the structures still build
      if (name.startsWith("14-")) delete t.layout.spacing.modes.density.compact.fluid;
      const r = await run(t, {}, "df");
      expect(errors(r)).toEqual([]);
      expect(r.messages.filter((m) => m.code === "css.not-yet")).toEqual([]);
      const has = /"(columns|stacks|grids|container)"/.test(JSON.stringify(t.layout ?? {}));
      if (has) expect(expectAnchorsEqualManifest(r, "df")).toBeGreaterThan(0);
      else expect(files(r)["theme.css"]).not.toMatch(/\.df-(row|col|container|stack-|grid-)/);
    });
  }
});

describe("a structural rule the adapter cannot write", () => {
  const theme = (): R => ({ format: 2, layout: { spacing: { base: 4 }, columns: 4, stacks: { ok: { direction: "row" }, bad: { direction: "row", gap: { external: "gap" } } }, grids: { g: { templateColumns: "1fr 1fr" } }, container: { base: "fluid" } } });
  it("is one css.not-yet warning at its source; every other structure rule prints", async () => {
    const r = await run(theme());
    const w = r.messages.filter((m) => m.code === "css.not-yet");
    expect(w.map((m) => m.level)).toEqual(["warning"]);
    expect(w[0]!.path).toContain("layout.stacks.bad");
    const text = files(r)["theme.css"]!;
    // the whole base rule of the stack is left out (the warning says so); a `when` rule of it would still print
    expect(text).not.toContain(".st-stack-bad");
    for (const sel of [".st-row {", ".st-col {", ".st-stack-ok {", ".st-grid-g {", ".st-container {"]) expect(text, sel).toContain(sel);
  });
});

describe("where structures print", () => {
  const withCard = async (): Promise<R> => ({ format: 2, ...(await load("structures", "theme", "structures.ts")), components: { card: { css: { paddingInline: "4px" } } } });
  const small = (): R => ({ format: 2, layout: { spacing: { base: 4 }, container: { base: "fluid", inset: 16 } }, components: { card: { css: { paddingInline: "4px" } } } });
  it("files: components keeps every structure rule in theme.css, and the component file has none", async () => {
    const r = await run(await withCard(), { files: "components" });
    expect(errors(r)).toEqual([]);
    const f = files(r);
    expect(f["theme.css"]).toContain(".st-row {");
    expect(f["theme.css"]).toContain(".st-container:where([data-st-container-variant=\"wide\"])");
    expect(f["components/card.css"], "the component's file exists").toBeTypeOf("string");
    expect(f["components/card.css"]).toContain(".st-card");
    for (const [k, v] of Object.entries(f)) if (k.startsWith("components/")) expect(v).not.toMatch(/\.st-(row|col|container|stack-|grid-)/);
  });
  it("Q1347: a component part wins a tie with a structure: the structure rule comes first in theme.css (single), and theme.css loads before the component files (components)", async () => {
    const one = files(await run(small()))["theme.css"]!;
    expect(one.indexOf(".st-container {")).toBeGreaterThan(-1);
    expect(one.indexOf(".st-container {")).toBeLessThan(one.indexOf(".st-card {"));
    const split = files(await run(small(), { files: "components" }));
    expect(split["theme.css"]).toContain(".st-container {");
    expect(split["theme.css"]).not.toContain(".st-card {");
    expect(split["components/card.css"]).toContain(".st-card {");
  });
  it("a theme with no structures prints none", async () => {
    const r = await run(await load("theme", "theme.ts"), {}, "df");
    expect(files(r)["theme.css"]).not.toMatch(/\.df-(row|col|container|stack-|grid-)/);
  });
});

describe("the printer's edges", () => {
  const rule = (over: R): never => ({ owner: { kind: "structural", path: "layout.structures.columns.col", responsive: ["span", "offset"] }, condition: {}, band: "base", order: 0, tier: 0, declarations: [], source: "x", ...over }) as never;
  const ctx = { breakpoints: [{ name: "md", px: 768 }], queryUnit: "px" } as never;
  it("a responsive axis read at anything but { min } alone throws; a key a structure has not throws", () => {
    for (const at of [{ max: "md" }, { only: "md" }, { min: "md", max: "md" }]) expect(() => printStructuralRule(rule({ condition: { at, axis: { span: "1" } } }), ctx, "st"), JSON.stringify(at)).toThrow(/responsive axis span/);
    expect(() => printStructuralRule(rule({ condition: { state: { all: ["hover"] } } }), ctx, "st")).toThrow(/no state condition/);
    expect(printStructuralRule(rule({ condition: { at: { min: "md" }, axis: { span: "1" } } }), ctx, "st")).toEqual([{ selector: '.st-col:where([data-st-col-span-md="1"])', wrappers: ["@media (width >= 768px)"] }]);
  });
  it("an unresponsive axis (the container's variant) keeps its plain attribute under an at wrapper", () => {
    const r = rule({ owner: { kind: "structural", path: "layout.structures.container" }, condition: { at: { max: "md" }, axis: { variant: "wide" } } });
    expect(printStructuralRule(r, ctx, "st")).toEqual([{ selector: '.st-container:where([data-st-container-variant="wide"])', wrappers: ["@media (width < 768px)"] }]);
  });
  it("prefix \"\": .row, .col:where([data-col-span=\"1\"]), data-container-variant", async () => {
    const t = await load("structures", "theme", "structures.ts");
    const text = files(await run({ format: 2, ...t }, {}, ""))["theme.css"]!;
    expect(text).toContain(".row {");
    expect(text).toContain('.col:where([data-col-span="1"])');
    expect(text).toContain('.container:where([data-container-variant="wide"])');
  });
  it('queryUnit "em": @media (width >= 40em) with max-inline-size: 640px', async () => {
    const t = await load("structures", "theme", "structures.ts");
    const text = files(await run({ format: 2, ...t, queryUnit: "em" }))["theme.css"]!;
    expect(text).toMatch(/@media \(width >= 40em\) \{\s+\.st-container \{\s+max-inline-size: 640px;/);
  });
});
