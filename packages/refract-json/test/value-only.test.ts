// Step 250 (M1.T9.S23): the token part prints each token's default value and nothing else; `meta` and `modes` are opt-in.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { readFileSync } from "node:fs";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R, instance: R = {}) => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "json", ...instance }] } as never, { adapters: { json } });
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { r, doc: JSON.parse(r.outputs["json"]!["theme.json"] as string) as R };
};
const theme = (): R => ({
  format: 2,
  modes: { theme: ["light", "dark"], density: ["cozy", "compact"] },
  colors: {
    ink: { base: "#111111", $description: "Body text", modes: { theme: { dark: "#eeeeee" } } },
    alias: { ref: "colors.ink" },
    plain: "#336699",
    kw: "currentColor",
    // 2x2: (light,cozy) default #111111; (light,compact) and (dark,cozy) share #222222; (dark,compact) #333333
    grid: { base: "#111111", modes: { theme: { dark: "#222222" }, density: { compact: { base: "#222222", modes: { theme: { dark: "#333333" } } } } } },
  },
});

describe("value-only token part (step 250)", () => {
  it("1. by default an entry is exactly { value }: a moded colour, an alias, a described token", async () => {
    const { doc } = await run(theme());
    for (const p of ["colors.ink", "colors.alias", "colors.plain", "colors.grid"]) expect(Object.keys(doc.tokens[p])).toEqual(["value"]);
    expect(doc.tokens["colors.ink"]).toEqual({ value: { colorSpace: "srgb", components: [expect.any(Number), expect.any(Number), expect.any(Number)], alpha: 1, hex: "#111111" } });
    expect(doc.tokens["colors.kw"]).toEqual({ unknown: "keyword", derivation: "currentColor" });
  });

  it("2. meta: true adds kind, $description, source, alias and derivation back", async () => {
    const { doc } = await run(theme(), { meta: true });
    const ink = doc.tokens["colors.ink"];
    expect(Object.keys(ink)).toEqual(["kind", "$description", "source", "value"]);
    expect(ink.$description).toBe("Body text");
    expect(ink.values).toBeUndefined();
    expect(doc.tokens["colors.alias"]).toMatchObject({ kind: "color", source: "colors.alias", alias: "colors.ink" });
    expect(doc.tokens["colors.kw"]).toMatchObject({ kind: "color", unknown: "keyword", derivation: "currentColor" });
  });

  it("3. modes: true lists the distinct non-default cells with the combinations that hold them", async () => {
    const { doc } = await run(theme(), { modes: true });
    const g = doc.tokens["colors.grid"];
    expect(g.values.map((v: R) => v.value.hex)).toEqual(["#222222", "#333333"]);
    expect(g.values[0].in).toEqual([{ theme: "light", density: "compact" }, { theme: "dark", density: "cozy" }]);
    expect(g.values[1].in).toEqual([{ theme: "dark", density: "compact" }]);
    expect(JSON.stringify(g.values)).not.toContain('"#111111"'); // the default combination is in no entry
    // a reader: the combination's entry, else the default value; the same as core.entryAt
    const seen: string[] = [];
    const spy = { ...json, print: (model: any, core: any, ctx: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      for (const theme of ["light", "dark"]) for (const density of ["cozy", "compact"]) seen.push(JSON.stringify(core.entryAt(model, "colors.grid", { theme, density }).value));
      return json.print(model, core, ctx);
    } };
    await build(theme() as never, { prefix: "df", adapters: [{ use: "json", modes: true }] } as never, { adapters: { json: spy as never } });
    const read = (c: R): string => (g.values.find((v: R) => v.in.some((x: R) => Object.entries(x).every(([k, val]) => c[k] === val)))?.value ?? g.value).hex as string;
    const got: string[] = [];
    for (const t of ["light", "dark"]) for (const d of ["cozy", "compact"]) got.push(read({ theme: t, density: d }));
    const classes = (xs: string[]): number[] => xs.map((x) => xs.indexOf(x)); // the model holds colours in its own shape: compare which combinations share a value
    expect(classes(got)).toEqual(classes(seen));
    expect(got).toEqual(["#111111", "#222222", "#222222", "#333333"]);
    expect(new Set(got).size).toBe(3);
    // a token with one mode and a cell equal to its default prints no values
    expect(doc.tokens["colors.plain"].values).toBeUndefined();
    expect(doc.tokens["colors.ink"].values).toHaveLength(1);
    // without modes the token prints no values key
    const off = await run(theme());
    expect(off.doc.tokens["colors.grid"].values).toBeUndefined();
  });

  it("meta + modes: each cell also carries its alias, and cells that differ only in alias stay apart", async () => {
    const t = theme();
    t.colors.b = { base: { ref: "colors.ink" }, modes: { theme: { dark: "#abcdef" } } };
    const { doc } = await run(t, { meta: true, modes: true });
    const b = doc.tokens["colors.b"];
    expect(b.alias).toBe("colors.ink");
    expect(b.values).toHaveLength(1);
    expect(b.values[0]).toMatchObject({ in: [{ theme: "dark" }] });
    expect(b.values[0].alias).toBeUndefined();
  });

  it("every option combination validates against the published schema", async () => {
    const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
    for (const instance of [{}, { meta: true }, { modes: true }, { meta: true, modes: true }]) expect(validateSchema(schema, (await run(theme(), instance)).doc)).toEqual([]);
  });

  it("a keyword in a mode cell names the keyword as its derivation", async () => {
    const t = { format: 2, modes: { theme: ["light", "dark"] }, colors: { k2: { base: "#111111", modes: { theme: { dark: "currentColor" } } } } };
    const { doc } = await run(t, { modes: true });
    expect(doc.tokens["colors.k2"].values).toEqual([{ unknown: "keyword", derivation: "currentColor", in: [{ theme: "dark" }] }]);
  });

  it("a token that reads an unknowable token: the reason is what it reads, and the default prints no derivation tree", async () => {
    const t = { format: 2, colors: { v: { var: "--host" }, av: { ref: "colors.v" }, k: "currentColor", dk: { ref: "colors.k", modifiers: [{ alpha: 0.5 }] } } };
    const { doc } = await run(t);
    expect(doc.tokens["colors.v"]).toEqual({ unknown: "var", var: "--host" }); // step 313: names the variable
    expect(doc.tokens["colors.av"]).toEqual({ unknown: "var", var: "--host" });
    expect(doc.tokens["colors.k"]).toEqual({ unknown: "keyword", derivation: "currentColor" });
    expect(doc.tokens["colors.dk"]).toEqual({ unknown: "keyword" });
    const meta = (await run(t, { meta: true })).doc;
    expect(meta.tokens["colors.av"]).toMatchObject({ unknown: "var", alias: "colors.v" });
    expect(meta.tokens["colors.dk"].derivation).toEqual({ fn: "alpha", args: [{ ref: "colors.k" }, 0.5] });
  });

  it("cells that differ only in alias stay apart with meta, and fold without it", async () => {
    const t = theme();
    t.colors.c = { base: { ref: "colors.plain" }, modes: { theme: { dark: "#336699" } } }; // the dark cell has the base's value, but is a literal, not an alias
    const both = (await run(t, { meta: true, modes: true })).doc.tokens["colors.c"];
    expect(both.alias).toBe("colors.plain");
    expect(both.values).toHaveLength(1);
    expect(both.values[0].in).toEqual([{ theme: "dark" }]);
    expect(both.values[0].value).toEqual(both.value);
    expect(both.values[0].alias).toBeUndefined();
    expect((await run(t, { modes: true })).doc.tokens["colors.c"].values).toBeUndefined();
  });

  it("a breakpoint entry prints as `responsive`, its value resolved as the default is (S55 item 7)", async () => {
    const t = { format: 2, breakpoints: { md: 768 }, layout: { spacing: { md: { base: 16, at: { md: 24 } } } }, colors: { ink: { base: "#111111", at: { md: "#222222" } } }, typography: { fontSize: { base: 16, big: { base: 16, at: { md: 18 } }, lit: { literal: "12px" } } } };
    const { doc } = await run(t);
    expect(doc.tokens["layout.spacing.md"]).toEqual({ value: { value: 16, unit: "px" }, responsive: [{ condition: { at: { min: "md" } }, value: { value: 24, unit: "px" } }] });
    expect(doc.tokens["colors.ink"].responsive[0].value).toMatchObject({ colorSpace: "srgb", hex: "#222222" });
    const big = doc.tokens["typography.fontSize.big"];
    expect(big.responsive[0].value.unit).toBe(big.value.unit); // a rem slot answers in rem, both ways
    expect(doc.tokens["typography.fontSize.lit"]).toEqual({ value: { value: 12, unit: "px" } });
    const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R;
    expect(validateSchema(schema, doc)).toEqual([]);
  });

  it("the schema refuses what the adapter never prints", async () => {
    const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R;
    const good = (await run(theme(), { modes: true })).doc;
    const bad = (f: (d: R) => void): string[] => { const d = structuredClone(good); f(d); return validateSchema(schema, d); };
    expect(bad(() => undefined)).toEqual([]);
    expect(bad((d) => { delete d.tokens["colors.grid"].values[0].value; }).length).toBeGreaterThan(0); // an entry with neither value nor unknown
    expect(bad((d) => { d.tokens["colors.grid"].values[0].in = []; }).length).toBeGreaterThan(0);
    expect(bad((d) => { d.tokens["colors.grid"].values = []; }).length).toBeGreaterThan(0);
    expect(bad((d) => { d.tokens["colors.plain"].unknown = "var"; }).length).toBeGreaterThan(0); // both value and unknown
    expect(bad((d) => { d.tokens["colors.plain"] = {}; }).length).toBeGreaterThan(0);
  });
});
