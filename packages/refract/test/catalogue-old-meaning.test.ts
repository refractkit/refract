// A theme that built with 0.2.2 builds the same: where a name added after it meets one the theme uses, the older meaning stays.
import { describe, expect, it } from "vitest";
import catalogueJson from "../schema/catalogue.v1.json";
import { build } from "../src/build";
import { applyIndex, parseApply } from "../src/core/apply";
import { mergeCatalogue } from "../src/core/catalogue";
import type { Catalogue } from "../src/core/catalogue";
import { utilityNames } from "../src/core/names/utility";
import type { CatalogueData } from "../src/query";
import { CORE_SUBSYSTEM } from "../src/core/registry";
import { SUBSYSTEMS } from "../src/subsystems/index";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const base = {
  format: 2,
  colors: { ink: "#000000", strong: "#111111", 2: "#222222", auto: "#333333", "from-font": "#444444" },
  layout: { spacing: { md: 8 }, sizes: { md: 200 } },
  borders: { width: { thin: 1, strong: 5 }, radius: { md: 6 } },
};
const roots = { format: 2, colors: { ink: "#000000" }, borders: { width: { base: 1, s: 2, e: 3 }, radius: { base: 4, s: 2, m: 4, e: 5 } } };

const run = async (theme: R): Promise<R> => (await build(theme as never, { adapters: [], prefix: "x" } as never)) as unknown as R;
/** The declarations of a utility class (`x-p-md`) or a component (`card`), as `property=value` (a token reference by its path). */
const said = (r: R, name: string): string[] =>
  (r["model"]?.rules ?? [])
    .filter((x: R) => x["owner"].name === name || x["owner"].path === `components.${name}`)
    .flatMap((x: R) => x["declarations"].map((d: R) => `${d["property"]}=${JSON.stringify(d["value"])}`));
const properties = (lines: string[]): string[] => lines.map((l) => l.slice(0, l.indexOf("=")));
/** The warnings about a word with two meanings. */
const twice = (r: R): string[] => r["messages"].filter((m: R) => m["code"] === "value.two-meanings").map((m: R) => `${m["level"]} ${m["path"]}: ${m["problem"]} / ${m["fix"]}`);
const applied = async (apply: string, more: R = {}, two = false): Promise<string[]> => {
  const r = await run({ ...base, ...more, components: { card: { apply } } });
  expect(r["messages"].filter((m: R) => m["level"] !== "note" && m["code"] !== "value.two-meanings"), apply).toEqual([]);
  expect(twice(r), apply).toHaveLength(two ? 1 : 0);
  return said(r, "card");
};

describe("apply reads what it read", () => {
  it.each([
    ["border-t-[var(--w)]", ["borderTopWidth", "borderTopStyle"], "--w", false],
    ["border-t-strong", ["borderTopWidth", "borderTopStyle"], "borders.width.strong", true],
    ["decoration-[var(--t)]", ["textDecorationColor"], "--t", false],
    ["decoration-2", ["textDecorationColor"], "colors.2", true],
  ] as const)("%s", async (word, props, value, two) => {
    const lines = await applied(word, {}, two);
    expect(properties(lines)).toEqual(props);
    expect(lines[0]).toContain(value);
  });
  it("a kind hint, a literal and a full path reach the new meaning", async () => {
    expect(properties(await applied("border-t-[color:var(--w)]"))).toEqual(["borderTopColor"]);
    expect(properties(await applied("border-t-[#ff0000]"))).toEqual(["borderTopColor"]);
    expect(properties(await applied("border-t-ink"))).toEqual(["borderTopColor"]);
    expect(properties(await applied("decoration-[2px]"))).toEqual(["textDecorationThickness"]);
    expect(properties(await applied("decoration-[length:var(--t)]"))).toEqual(["textDecorationThickness"]);
    // no token named 2: the number
    expect(properties(await applied("decoration-3"))).toEqual(["textDecorationThickness"]);
  });
  it("a token s or e beside a base token keeps rounded-s and border-e", async () => {
    for (const [word, props, token] of [
      ["rounded-s", ["borderRadius"], "borders.radius.s"],
      ["rounded-e", ["borderRadius"], "borders.radius.e"],
      ["border-s", ["borderWidth", "borderStyle"], "borders.width.s"],
      ["border-e", ["borderWidth", "borderStyle"], "borders.width.e"],
    ] as const) {
      const r = await run({ ...roots, components: { card: { apply: word } } });
      expect(r["messages"].filter((m: R) => m["level"] === "error"), word).toEqual([]);
      expect(properties(said(r, "card")), word).toEqual(props);
      expect(said(r, "card")[0], word).toContain(token);
    }
  });
  it("a side inside a wider side wins, in either order, as pl over px", async () => {
    for (const words of ["rounded-s-md rounded-ss-lg", "rounded-ss-lg rounded-s-md"]) {
      const lines = await applied(words, { borders: { radius: { md: 6, lg: 12 } } });
      expect(properties(lines).sort(), words).toEqual(["borderEndStartRadius", "borderStartStartRadius"]);
      expect(lines.find((l) => l.startsWith("borderStartStartRadius"))).toContain("radius.lg");
    }
    // a physical corner beside a logical side: both are written, the narrower last
    for (const words of ["rounded-s-md rounded-tl-lg", "rounded-tl-lg rounded-s-md"])
      expect(properties(await applied(words, { borders: { radius: { md: 6, lg: 12 } } })).slice(-1)[0], words).toBe("borderTopLeftRadius");
  });
});

/** The one warning for each class that isn't made. */
const notMade = (r: R): string[] => r["messages"].filter((m: R) => m["code"] === "name.class-not-made").map((m: R) => `${m["level"]} ${m["path"]}: ${m["problem"]} / ${m["fix"]}`);
const errors = (r: R): R[] => r["messages"].filter((m: R) => m["level"] === "error");

describe("a word of two meanings", () => {
  const radius = (s: R): R => ({ format: 2, borders: { radius: { base: 4, md: 6, ...s } }, components: { card: { apply: "hover:rounded-s" } } });
  it("one meaning says nothing; a token that takes the word over is said, with a word for each that has one meaning", async () => {
    const before = await run(radius({}));
    expect(twice(before)).toEqual([]);
    expect(properties(said(before, "card"))).toEqual(["borderStartStartRadius", "borderEndStartRadius"]);
    const after = await run(radius({ s: 2 }));
    expect(errors(after)).toEqual([]);
    expect(properties(said(after, "card"))).toEqual(["borderRadius"]);
    const got = twice(after);
    expect(got).toHaveLength(1);
    expect(got[0]).toMatch(/^warning components\.card\.apply: hover:rounded-s/);
    for (const x of ["borders.radius.s (border-radius)", "borders.radius (border-start-start-radius", '"rounded-borders-radius-s"', '"rounded-s-borders-radius"']) expect(got[0]).toContain(x);
    for (const [word, props] of [["rounded-borders-radius-s", ["borderRadius"]], ["rounded-s-borders-radius", ["borderStartStartRadius", "borderEndStartRadius"]]] as const) {
      const r = await run({ ...radius({ s: 2 }), components: { card: { apply: word } } });
      expect(twice(r), word).toEqual([]);
      expect(properties(said(r, "card")), word).toEqual(props);
    }
  });
  it("one token two properties of a short could read is one meaning: no word tells them apart", async () => {
    expect(properties(await applied("border-t-layout-spacing-md"))).toEqual(["borderTopWidth", "borderTopStyle"]);
  });
  it("a negative is said with its dash", async () => {
    const r = await run({ format: 2, layout: { spacing: { base: 8, bs: 4 } }, components: { card: { apply: "-inset-bs" } } });
    expect(properties(said(r, "card"))).toEqual(["inset"]);
    expect(twice(r)).toHaveLength(1);
    expect(twice(r)[0]).toContain('"-inset-layout-spacing-bs"');
    expect(twice(r)[0]).toContain('"-inset-bs-layout-spacing"');
  });
  it("a keyword of a new name holds before a token", async () => {
    const r = await run({ format: 2, layout: { sizes: { full: 1200 } }, components: { card: { apply: "basis-full" } } });
    expect(errors(r)).toEqual([]);
    expect(said(r, "card")).toEqual([expect.stringContaining('"value":100,"unit":"%"')]);
    expect(twice(r)[0]).toContain('"basis-layout-sizes-full"');
    expect(twice(r)[0]).toContain('css: { flexBasis: "100%" }');
  });
  it.each("t r b l x y s e bs be".split(" "))("border-%s: the width before the colour, for a token, a number and a variable", async (side) => {
    for (const [word, two] of [[`border-${side}-strong`, true], [`border-${side}-2`, true], [`border-${side}-[var(--w)]`, false]] as const) {
      const lines = await applied(word, {}, two);
      expect(properties(lines)[0], word).toMatch(/Width$/);
    }
    expect(properties(await applied(`border-${side}-colors-strong`))).toEqual([expect.stringMatching(/Color$/)]);
    expect(properties(await applied(`border-${side}-borders-width-strong`))[0]).toMatch(/Width$/);
  });
});

describe("the classes a theme had are the classes it has", () => {
  it("a size named like a keyword of a new name builds", async () => {
    const sizes = { full: 1200, auto: 10, "1-2": 11, "3-4": 12 };
    const r = await run({ format: 2, layout: { sizes }, utilities: { layout: true } });
    expect(errors(r)).toEqual([]);
    expect(said(r, "x-basis-full")).toEqual([expect.stringContaining('"value":100,"unit":"%"')]);
    expect(notMade(r)).toHaveLength(4);
    expect(notMade(r).join("\n")).toContain('no class "x-basis-full" (flex-basis) for layout.sizes.full: the keyword full has the name / rename layout.sizes.full');
  });
  it("a width and a colour of one name, on every side alike", async () => {
    const r = await run({ ...base, utilities: { borders: true, borderColors: true } });
    expect(errors(r)).toEqual([]);
    for (const side of "t r b l x y s e bs be".split(" ")) expect(properties(said(r, `x-border-${side}-strong`))[0], side).toMatch(/Width$/);
    expect(notMade(r)).toHaveLength(1);
    expect(notMade(r)[0]).toContain('"x-border-y-strong" (border-block-color)');
    expect(notMade(r)[0]).toContain("and 7 more for colors.strong: borders.width.strong has the name");
    expect(notMade(r)[0]).toContain('"name.class-not-made": "off"');
  });
  it("a component takes the negative of its class with it", async () => {
    const r = await run({ ...base, components: { "mbs-md": { css: { color: "red" } } }, utilities: { spacing: true } });
    expect(errors(r)).toEqual([]);
    expect((r["model"].rules as R[]).filter((x) => x["owner"].kind === "utility" && /mbs-md$/.test(x["owner"].name))).toEqual([]);
    expect(notMade(r)).toHaveLength(1);
    expect(notMade(r)[0]).toContain('"x-mbs-md" (margin-block-start), "x--mbs-md" (margin-block-start)');
  });
  it("radius and width tokens s and e beside a base token", async () => {
    const r = await run({ ...roots, utilities: { radii: true, borders: true } });
    expect(errors(r)).toEqual([]);
    for (const [name, props, token] of [
      ["x-rounded-s", ["borderRadius"], "borders.radius.s"],
      ["x-rounded-e", ["borderRadius"], "borders.radius.e"],
      ["x-border-s", ["borderWidth", "borderStyle"], "borders.width.s"],
      ["x-border-e", ["borderWidth", "borderStyle"], "borders.width.e"],
    ] as const) {
      expect(properties(said(r, name)), name).toEqual(props);
      expect(said(r, name)[0], name).toContain(token);
    }
    const warnings = notMade(r);
    expect(warnings).toHaveLength(4);
    expect(warnings.join("\n")).toContain("no class \"x-rounded-s\" (border-start-start-radius and border-end-start-radius) for borders.radius: borders.radius.s has the name");
    expect(warnings.every((w) => w.startsWith("warning utilities."))).toBe(true);
  });
  it("a colour auto or from-font keeps decoration-auto and decoration-from-font", async () => {
    const r = await run({ ...base, utilities: { typography: true, colors: true } });
    expect(errors(r)).toEqual([]);
    expect(properties(said(r, "x-decoration-auto"))).toEqual(["textDecorationColor"]);
    expect(properties(said(r, "x-decoration-from-font"))).toEqual(["textDecorationColor"]);
    expect(notMade(r)).toHaveLength(2);
    expect(notMade(r).join("\n")).toContain("(text-decoration-thickness) for the keyword auto: colors.auto has the name");
  });
  it("a component named like a new class keeps its class", async () => {
    const components = Object.fromEntries(["order-first", "basis-md", "indent-md", "border-s-thin"].map((n) => [n, { apply: "w-md" }]));
    const r = await run({ ...base, components, utilities: { layout: true, typography: true, borders: true } });
    expect(errors(r)).toEqual([]);
    for (const n of Object.keys(components)) expect(properties(said(r, n)), n).toEqual(["width"]);
    expect((r["model"].rules as R[]).filter((x) => x["owner"].kind === "utility" && /^x-(order-first|basis-md|indent-md|border-s-thin)$/.test(x["owner"].name))).toEqual([]);
    expect(notMade(r)).toHaveLength(4);
  });
  it("two names 0.2.2 had are still an error", async () => {
    const r = await run({ ...base, colors: { t: "#000000" }, borders: { width: { t: 1, base: 2 } }, utilities: { borders: true } });
    expect(errors(r).map((m) => m["code"])).toContain("name.clash");
  });
});

describe("a small sweep: the names without `since` against all of them", () => {
  const all = catalogueJson as CatalogueData;
  const merged = mergeCatalogue([CORE_SUBSYSTEM, ...SUBSYSTEMS]);
  // what the first release had: a name with no `since`, on its property or on the short
  const old: CatalogueData = { ...all, properties: Object.fromEntries(Object.entries(all.properties).filter(([, e]) => e.since === undefined).map(([p, e]) => [p, { ...e, shorts: e.shorts.filter((s) => s.since === undefined) }])) };
  const oldMerged: Catalogue = { ...merged, entries: Object.fromEntries(Object.entries(merged.entries).filter(([, e]) => e.since === undefined).map(([p, e]) => [p, { ...e, shorts: e.shorts.filter((s) => s.since === undefined) }])) };
  const DOMAINS = ["colors", "layout.spacing", "layout.sizes", "borders.width", "borders.radius", "borders.offset", "typography.fontSize"];
  const NAMES = "s e t x y ss bs be auto from-font first none full 2 1-2 current screen block mt offset strong s.md bs.s auto.md".split(" ");
  const themes = DOMAINS.flatMap((d) => NAMES.map((n) => [...DOMAINS.flatMap((x, i) => (x === "colors" ? ["colors.ink"] : [x, `${x}.plain${i}`])), `${d}.${n}`]));
  const families = Object.fromEntries(all.families.map((f) => [f, true]));
  it("every class it made is made, and sets the same", () => {
    let n = 0;
    for (const tokens of themes)
      for (const u of [true, families, ...all.families.map((f) => ({ [f]: true }))]) {
        const was = utilityNames(u, old, tokens);
        const is = utilityNames(u, all, tokens);
        expect(is.clashes.map((c) => c.names), tokens[tokens.length - 1]).toEqual(was.clashes.map((c) => c.names));
        const says = (e: (typeof is.names)[number] | undefined): string => `${e?.property} ${e?.token ?? e?.keyword}`;
        const by = new Map(is.names.map((e) => [e.name, e]));
        const twice = new Set(was.clashes.flatMap((c) => c.names));
        for (const e of was.names) if (!twice.has(e.name) && says(by.get(e.name)) !== says(e)) expect(says(by.get(e.name)), `${e.name} ${tokens[tokens.length - 1]}`).toBe(says(e));
        n += was.names.length;
      }
    expect(n).toBeGreaterThan(50_000);
  });
  it("every word of apply it read reads the same", () => {
    const env = { breakpoints: [], containers: {}, modes: {}, states: [], environments: [], isKind: () => undefined };
    let n = 0;
    for (const tokens of themes) {
      const [was, is] = [oldMerged, merged].map((catalogue) => applyIndex({ ...env, catalogue, tokens }));
      const name = tokens[tokens.length - 1]!.replace(/^(?:colors|\w+\.\w+)\./, "").replace(".", "-");
      const words = [...was!.known.filter((w) => w.endsWith(`-${name}`) || !w.includes("-")), ...was!.shorts.map((s) => `${s.short.short}-[var(--v)]`)];
      const [a, b] = [was!, is!].map((ix) => new Map(parseApply(words.join(" "), ix).utilities.map((x) => [x.text, x.declarations])));
      for (const [w, d] of a!) {
        n++;
        if (JSON.stringify(b!.get(w)) !== JSON.stringify(d)) expect(b!.get(w), `${w} ${tokens[tokens.length - 1]}`).toEqual(d);
      }
    }
    expect(n).toBeGreaterThan(5_000);
  });
});
