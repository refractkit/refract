// No utility class whose property can't print its token (`KindSpec.readBy`, the check a part's `css` gets), one note per family, and no class for the numbers a live scale makes beside its steps.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";

const NONE = { adapters: [] as never[], prefix: "df" } as never;
type R = Record<string, unknown>;
const layer = (more: R = {}): R => ({ offsetY: 1, blur: 2, color: { ref: "colors.ink" }, ...more });
const two = (): R[] => [layer(), layer({ offsetY: 4 })];
const theme = (shadow: R, utilities: unknown = { shadows: true }, more: R = {}): R => ({ colors: { ink: "#000000" }, effects: { shadow }, utilities, ...more });
const run = async (raw: R) => {
  const r = await build(raw as never, NONE);
  return {
    classes: (r.model?.rules ?? []).filter((x) => x.owner.kind === "utility").map((x) => x.owner.name!.slice(3)),
    notes: r.messages.filter((m) => m.code === "value.utility-unprintable"),
    errors: r.messages.filter((m) => m.level === "error"),
  };
};
const FIX = "change the token so that property prints it, or name the properties you want in utilities.shadows.include.properties";

describe("a property that can't print a token has no class for it", () => {
  it("a list of layers has no drop-shadow class and keeps the other two; the note names the class", async () => {
    const r = await run(theme({ sm: layer(), md: two() }));
    expect(r.errors).toEqual([]);
    expect(r.classes).toEqual(expect.arrayContaining(["drop-shadow-sm", "shadow-md", "text-shadow-md"]));
    expect(r.classes).not.toContain("drop-shadow-md");
    expect(r.notes).toMatchObject([{ level: "note", path: "utilities.shadows", problem: "no class df-drop-shadow-md for effects.shadow.md: it is a list of 2 layers, and filter takes one drop-shadow()", fix: FIX }]);
  });

  it("following the fix removes the note and keeps shadow-md", async () => {
    const r = await run(theme({ md: two(), lg: layer({ spread: 4 }) }, { shadows: { include: { properties: ["shadow"] } } }));
    expect(r.notes).toEqual([]);
    expect(r.classes).toEqual(expect.arrayContaining(["shadow-md", "shadow-lg"]));
  });

  it("a prefixed class goes with its plain one", async () => {
    const r = await run(theme({ md: two() }, { shadows: { states: ["hover"] } }));
    expect(r.classes).toContain("hover:shadow-md");
    expect(r.classes.filter((c) => c.endsWith("drop-shadow-md"))).toEqual([]);
  });

  it("a spread or inset takes text-shadow too; one note for the family names each class, also of a token written in include.tokens", async () => {
    const r = await run(theme({ lg: layer({ spread: 4 }), inner: layer({ inset: true }) }, { shadows: { include: { tokens: ["lg", "inner"] } } }));
    expect(r.classes.sort()).toEqual(["shadow-inner", "shadow-lg", "shadow-none", "text-shadow-none"]);
    expect(r.notes).toHaveLength(1);
    for (const part of ["no class df-text-shadow-lg for effects.shadow.lg: its layer has a spread", "no class df-drop-shadow-inner for effects.shadow.inner: its layer has inset: true"]) expect(r.notes[0]!.problem).toContain(part);
  });

  it("one layer in light and two in dark has no drop-shadow class, and the note says under which mode", async () => {
    const r = await run(theme({ md: { base: layer(), modes: { theme: { dark: two() } } } }));
    expect(r.errors).toEqual([]);
    expect(r.classes).not.toContain("drop-shadow-md");
    expect(r.classes).toContain("shadow-md");
    expect(r.notes[0]!.problem).toContain("under mode theme=dark");
  });

  it("every failing brand is named; a brand with the theme's own fault is not", async () => {
    const write = (value: unknown): R => ({ effects: { shadow: { md: value } } });
    const some = await run(theme({ md: layer() }, undefined, { brands: { two: write(two()), one: write(layer()), three: write(two()) } }));
    expect(some.errors).toEqual([]);
    expect(some.classes).not.toContain("drop-shadow-md");
    expect(some.notes[0]!.problem).toContain("drop-shadow() (brand two, three)");
    const all = await run(theme({ md: two() }, undefined, { brands: { same: write(two()) } }));
    expect(all.notes[0]!.problem).not.toContain("brand");
  });

  it("a list token read through references counts, also through more than eight; a long chain to one layer keeps its class", async () => {
    const chain = (end: unknown): R => Object.fromEntries([["c0", end], ...Array.from({ length: 10 }, (_, i) => [`c${i + 1}`, { ref: `effects.shadow.c${i}` }])]);
    const list = await run(theme(chain(two())));
    expect(list.classes).not.toContain("drop-shadow-c10");
    expect(list.classes).not.toContain("drop-shadow-c1");
    const one = await run(theme(chain(layer())));
    expect(one.classes).toContain("drop-shadow-c10");
    expect(one.notes).toEqual([]);
  });

  it("an island's two layers take the class from the theme they share it with", async () => {
    const main = theme({ md: layer() });
    const config = { themes: [{ name: "main", theme: main }, { name: "promo", theme: { extends: main, effects: { shadow: { md: two() } } }, route: "island" }], prefix: "df", adapters: [] };
    const r = await build(main as never, config as never, { theme: "main" });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    expect(r.messages.filter((m) => m.code === "value.utility-unprintable")[0]?.problem).toContain("brand promo");
    expect(r.model!.rules.map((x) => x.owner.name)).not.toContain("df-drop-shadow-md");
  });

  it("utilities: true prints the starter families, no shadow class, and says nothing", async () => {
    const r = await run(theme({ md: two() }, true));
    expect(r.errors).toEqual([]);
    expect(r.classes).toContain("bg-ink");
    expect(r.classes.filter((c) => c.includes("shadow"))).toEqual([]);
    expect(r.notes).toEqual([]);
  });

  it("a live scale's ratio and px have no class, silently; a number the author wrote keeps its class", async () => {
    const raw = {
      layout: { sizes: { base: 16, scale: "perfect-fifth", live: true }, spacing: { base: 8, scale: "major-third", live: true } },
      effects: { zIndex: { top: 10 }, opacity: { dim: 0.5 } },
      typography: { fontSize: { base: 16, scale: "major-third", live: true }, lineHeight: { tight: 1.1 } },
      utilities: { sizing: true, spacing: true, typography: true, layout: true, opacity: true },
    };
    const r = await run(raw);
    expect(r.errors).toEqual([]);
    expect(r.classes.filter((c) => /-(ratio|px)$/.test(c) && !c.startsWith("cursor"))).toEqual([]);
    expect(r.classes).toEqual(expect.arrayContaining(["w-sm", "text-sm", "p-sm", "leading-tight", "z-top", "opacity-dim"]));
    expect(r.notes).toEqual([]);
  });

  it("shadows that refer to each other in every mode end, and so does a long chain", async () => {
    const both = (path: string): R => ({ base: { ref: path }, modes: { theme: { dark: { ref: path } } } });
    const round = await run(theme({ a: both("effects.shadow.b"), b: both("effects.shadow.a") }));
    expect(round.errors.length).toBeGreaterThan(0);
    const chain = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`s${i}`, i === 0 ? [layer(), layer({ offsetY: 4 })] : both(`effects.shadow.s${i - 1}`)]));
    const long = await run(theme(chain as R));
    expect(long.classes).toContain("shadow-s39");
    expect(long.classes).not.toContain("drop-shadow-s39");
  });
});
