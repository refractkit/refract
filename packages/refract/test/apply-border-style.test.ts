// A border width word also sets the style of its sides to solid, as an outline width does, unless the part sets a border style: `reset: true` and the browser give `none`.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

type R = Record<string, unknown>;
const NONE = { adapters: [] } as unknown as RefractConfig;
/** The border style declarations of a build: `condition property: value`. */
const styles = async (b: R, theme: R = {}): Promise<string[]> => {
  const r = await build({ format: 2, borders: { width: { thin: 1 } }, ...theme, components: { b } } as never, NONE);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.model!.rules.flatMap((x) =>
    x.declarations.filter((d) => /^border\w*Style$/.test(d.property)).map((d) => `${JSON.stringify(x.condition)} ${d.property}: ${d.value.kind === "literal" ? (d.value.value as { value: unknown }).value : d.value.kind}`),
  );
};

describe("a border width word sets a solid style", () => {
  it("a number, a bracket and a token, on every side of the word", async () => {
    for (const w of ["border-2", "border-[3px]", "border-thin"]) expect(await styles({ apply: w })).toEqual(["{} borderStyle: solid"]);
    for (const [k, side] of Object.entries({ t: "Top", r: "Right", b: "Bottom", l: "Left", x: "Inline", y: "Block" })) expect(await styles({ apply: `border-${k}-2` })).toEqual([`{} border${side}Style: solid`]);
  });
  it("a style of the part is kept: a word, `css`, one side's, the `border` shorthand, under a condition", async () => {
    expect(await styles({ apply: "border-2 border-dashed" })).toEqual(["{} borderStyle: dashed"]);
    expect(await styles({ apply: "border-2", css: { borderStyle: "dotted" } })).toEqual(["{} borderStyle: dotted"]);
    expect(await styles({ apply: "border-2", css: { borderTopStyle: "dotted" } })).toEqual(["{} borderTopStyle: dotted"]);
    expect(await styles({ apply: "border-t-2 border-dashed" })).toEqual(["{} borderStyle: dashed"]);
    expect((await styles({ apply: "border-2", css: { border: "none" } })).filter((x) => x.includes("solid"))).toEqual([]);
    expect(await styles({ apply: "border-2 hover:border-dashed" })).toEqual(['{"state":{"all":["hover"]}} borderStyle: dashed']);
  });
  it("the whole border's style covers a side's; a colour or a radius is no style", async () => {
    expect(await styles({ apply: "border-t-4 border-2" })).toEqual(["{} borderStyle: solid"]);
    expect(await styles({ apply: "border-2", css: { borderColor: "red", borderRadius: 4 } })).toEqual(["{} borderStyle: solid"]);
    expect(await styles({ css: { borderWidth: 2 } })).toEqual([]);
  });
  it("as utility classes, the solid of a width comes before the class of a style", async () => {
    const r = await build({ format: 2, borders: { width: { thin: 1 } }, utilities: { borders: true } } as never, NONE);
    const names = r.model!.rules.filter((x) => x.owner.kind === "utility").sort((a, b) => a.order - b.order).map((x) => x.owner.name!);
    const at = (n: string): number => { expect(names).toContain(n); return names.indexOf(n); };
    const style = names.find((n) => n.endsWith("border-dashed"))!;
    const pre = style.slice(0, -"border-dashed".length);
    for (const w of ["border-thin", "border-t-thin"]) expect(at(`${pre}${w}`)).toBeLessThan(at(style));
    expect(at(`${pre}border-thin`)).toBeLessThan(at(`${pre}border-t-thin`));
    expect(at(`${pre}outline-thin`)).toBeLessThan(at(`${pre}outline-dashed`));
  });
});
