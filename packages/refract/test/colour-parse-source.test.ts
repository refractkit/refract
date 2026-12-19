// M1.T4.S10: the colour parser the derivations module prints (`color.parse`, derivation-code.ts) against core's own parser (`colour/parse.ts`), over every form core takes and every form it refuses. The printed text is a port, so this is
// what keeps the two from drifting (the relation `GAMUT` has to `colour/gamut.ts`): same colour within 1e-9 on every channel, or both say no.
import { describe, expect, it } from "vitest";
import { derivationFunctions } from "../src/core/build/derivation-code";
import { parseColour as core } from "../src/core/colour/parse";
import { CSS_COLOR_KEYWORDS } from "../src/core/colour/keywords";
import { PARSE_SOURCE } from "../src/core/colour/parse-source";

type Colour = { l: number; c: number; h: number; alpha: number };
const { functions, missing } = derivationFunctions(["color.parse"], {});
const raw = new Function(`${functions.map((f) => f.source).join("\n")}\nreturn parseColour;`)() as (text: string) => Colour | { no: string };
/** The printed text's answer: the colour, or undefined for a refusal (its reason is `raw(text).no`). */
const printed = (text: string): Colour | undefined => {
  const r = raw(text);
  return "no" in r ? undefined : r;
};

const whole = new Function(`${PARSE_SOURCE}\nreturn parseColour;`)() as (text: string) => Colour | { no: string };
/** Only core takes these (Q847): the printed text, with hex and oklch() only, asks for hex. */
const coreOnly = (text: string): boolean => /^(?:rgb|hsl)a?\(/i.test(text.trim());

const ACCEPTED = [
  "#0a5", "#0A5", "#00aa55", "#00AA55", "#0a58", "#00aa5580", "  #336699  ", "#000", "#fff", "#ffffff00",
  "rgb(0 170 85)", "rgb(0 170 85 / 0.5)", "rgb(0 170 85 / 50%)", "rgb(0, 170, 85)", "rgba(0, 170, 85, 0.5)", "rgb(10% 20% 30%)", "rgb(10% 170 85)", "rgb(10%, 20%, 30%)", "RGB(0 170 85)", "rgb(none 170 85)", "rgb(300 -5 85)",
  "hsl(210 50% 40%)", "hsl(210, 50%, 40%)", "hsla(210, 50%, 40%, 0.3)", "hsl(210deg 50% 40% / 0.3)", "hsl(0.5turn 50% 40%)", "hsl(3.14rad 50% 40%)", "hsl(200grad 50% 40%)", "hsl(-30 50% 40%)", "hsl(400 50% 40%)", "hsl(210 50 40)", "hsl(0 0% 100%)", "hsl(120 100% 50%)", "hsl(300 100% 50%)",
  "oklch(62% 0.18 245)", "oklch(0.62 0.18 245)", "oklch(0.62 0.18 245 / 0.5)", "oklch(62% 30% 245deg)", "oklch(51% 0.010 295)", "oklch(0.5 0 none)", "oklch(100% 0 0)", "oklch(0 0 0)", "OKLCH(0.5 0.1 0.5turn)", "oklch(0.5 0.1 -20)", "oklch(0.5 0.1 380)",
  "rebeccapurple", "RebeccaPurple", "red", "white", "black", "transparent", "TRANSPARENT", "grey", "lightgoldenrodyellow",
  ...Object.keys(CSS_COLOR_KEYWORDS),
];
const REFUSED = [
  "", "   ", "#", "#12", "#12345", "#1234567", "#ggg", "#00aa5", "00aa55", "fff",
  "rgb(0 170)", "rgb(0 170 85 85 85)", "rgb(0, 170, 85 / 0.5)", "rgb(0 170, 85)", "rgb(10%, 170, 85)", "rgb(none, 170, 85)", "rgb(0 170 85 / )", "rgb(a b c)", "rgb(0 170 85deg)",
  "hsl(210 50% 40", "hsl(210%, 50%, 40%)", "hsl(210, 50, 40)", "hsl(210 50% 40% / x)", "hsl(abc 50% 40%)",
  "oklch(0.5 0.1)", "oklch(0.5, 0.1, 30)", "oklch(50 0.1 30)", "oklch(2 0.1 30)", "oklch(0.5 0.1 30%)", "oklch(a 0.1 30)", "oklch(0.5 0.1 30 / 2x)",
  "oklab(0.5 0.1 0.1)", "lab(50% 10 10)", "lch(50% 10 10)", "hwb(210 10% 10%)", "color(srgb 1 0 0)", "color-mix(in oklch, red, blue)", "light-dark(red, blue)", "var(--x)", "foo(1 2 3)",
  "currentColor", "currentcolor", "inherit", "initial", "unset", "revert", "revert-layer", "canvas", "ButtonText", "Highlight",
  "colors.brand", "notacolour", "reddish", "blu", "12", "1.5", "#", "rgb", "red blue",
];

const names = [...Object.keys(CSS_COLOR_KEYWORDS), "RebeccaPurple", "GREY"];
describe("the printed colour parser is the parser core runs (one text, Q845); names are core's, not printed (Q846)", () => {
  it("the unit has its source text", () => {
    expect(missing).toEqual([]);
    expect(functions.map((f) => f.name)).toEqual(["color.normalize", "color.parse"]);
  });
  it.each(ACCEPTED.filter((t) => !names.includes(t.trim()) && !coreOnly(t)))("%s: accepted by both, the same colour", (text) => {
    const want = core(text);
    expect(want.kind, text).toBe("colour");
    const got = printed(text);
    expect(got, text).toBeDefined();
    for (const k of ["l", "c", "h", "alpha"] as const) expect(got![k], `${text} ${k}`).toBeCloseTo((want as { colour: Colour }).colour[k], 9);
  });
  it.each(ACCEPTED.filter(coreOnly))("%s: core takes it (the whole text, the same colour); the printed text does not", (text) => {
    const want = core(text) as { colour: Colour };
    const got = whole(text) as Colour;
    for (const k of ["l", "c", "h", "alpha"] as const) expect(got[k], `${text} ${k}`).toBeCloseTo(want.colour[k], 9);
    expect(printed(text), text).toBeUndefined();
  });
  it.each(names)("%s: core takes the name, the printed text does not", (text) => {
    expect(core(text).kind).toBe("colour");
    expect(printed(text)).toBeUndefined();
  });
  it.each(REFUSED)("%s: refused by both", (text) => {
    expect(core(text).kind === "colour", text).toBe(false);
    expect(printed(text), text).toBeUndefined();
  });
  it("the printed module text is the units without rgb() and hsl()", () => {
    const text = functions.map((f) => f.source).join("\n");
    expect(text).not.toContain("hsla");
    expect(text).not.toContain('"rgb"');
    expect(text).toContain("oklch");
  });
  it("the printed module text has no name table", () => {
    expect(functions.map((f) => f.source).join("\n")).not.toContain("rebeccapurple");
  });
});
