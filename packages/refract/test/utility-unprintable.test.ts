// No utility class whose property can't print its token (`KindSpec.readBy`, the check a part's `css` gets), and one note per family.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";

const NONE = { adapters: [] as never[], prefix: "df" } as never;
type R = Record<string, unknown>;
const layer = (more: R = {}): R => ({ offsetY: 1, blur: 2, color: { ref: "colors.ink" }, ...more });
const theme = (shadow: R, utilities: unknown = { shadows: true }, more: R = {}): R => ({ colors: { ink: "#000000" }, effects: { shadow }, utilities, ...more });
const run = async (raw: R) => {
  const r = await build(raw as never, NONE);
  return {
    classes: (r.model?.rules ?? []).filter((x) => x.owner.kind === "utility").map((x) => x.owner.name!.slice(3)),
    notes: r.messages.filter((m) => m.code === "value.utility-unprintable"),
    errors: r.messages.filter((m) => m.level === "error"),
  };
};

describe("a property that can't print a token has no class for it", () => {
  it("a list of layers has no drop-shadow class and keeps the other two; one layer keeps all three", async () => {
    const r = await run(theme({ sm: layer(), md: [layer(), layer({ offsetY: 4 })] }));
    expect(r.errors).toEqual([]);
    expect(r.classes).toEqual(expect.arrayContaining(["drop-shadow-sm", "shadow-md", "text-shadow-md"]));
    expect(r.classes).not.toContain("drop-shadow-md");
    expect(r.notes).toMatchObject([{ level: "note", path: "utilities.shadows", problem: "no filter class for effects.shadow.md: it is a list of 2 layers, and filter takes one drop-shadow()" }]);
  });

  it("a spread or inset takes text-shadow too; one note for the family names each token, also one written in include.tokens", async () => {
    const r = await run(theme({ lg: layer({ spread: 4 }), inner: layer({ inset: true }) }, { shadows: { include: { tokens: ["lg", "inner"] } } }));
    expect(r.classes.sort()).toEqual(["shadow-inner", "shadow-lg", "shadow-none", "text-shadow-none"]);
    expect(r.notes).toHaveLength(1);
    for (const part of ["no textShadow class for effects.shadow.lg: its layer has a spread", "no filter class for effects.shadow.inner: its layer has inset: true"]) expect(r.notes[0]!.problem).toContain(part);
  });

  it("one layer in light and two in dark has no drop-shadow class, and the note says under which mode", async () => {
    const r = await run(theme({ md: { base: layer(), modes: { theme: { dark: [layer(), layer({ offsetY: 4 })] } } } }));
    expect(r.errors).toEqual([]);
    expect(r.classes).not.toContain("drop-shadow-md");
    expect(r.classes).toContain("shadow-md");
    expect(r.notes[0]!.problem).toContain("under mode theme=dark");
  });

  it("a brand's value counts, and the note names the brand", async () => {
    const r = await run(theme({ md: layer() }, undefined, { brands: { two: { effects: { shadow: { md: [layer(), layer({ offsetY: 4 })] } } } } }));
    expect(r.errors).toEqual([]);
    expect(r.classes).not.toContain("drop-shadow-md");
    expect(r.notes[0]!.problem).toContain("(brand two)");
  });

  it("utilities: true and a theme with nothing unprintable", async () => {
    expect((await run(theme({ sm: layer() }))).notes).toEqual([]);
  });
});
