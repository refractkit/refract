// M1.T3.S4 part 2: the colour input parser, normalize (the seed warning), the colour kind's `check` and the format helpers (colour/spell), against 0.1's printed values
// for the worked example's colours.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { formatHex, formatOklch, formatRgb } from "../src/core/colour/spell";
import { BASE_KINDS, colour } from "../src/core/index";
import { CODES } from "../src/core/messages/codes";
import type { KindSpec } from "../src/core/index";
import { golden } from "@theme-registry/theme-fixtures";

const { parseColour, normalizeColour, normalizeText, inGamut, oklchToLinear, oklchPaste, oklchText } = colour;
const check = (BASE_KINDS.colour as KindSpec).check!;
const col = (s: string): colour.ColourValue => {
  const p = parseColour(s);
  if (p.kind !== "colour") throw new Error(`${s}: ${JSON.stringify(p)}`);
  return p.colour;
};
const rgb = (s: string): string => formatRgb(col(s));
const why = (s: string): string => {
  const p = parseColour(s);
  expect(p.kind, s).toBe("problem");
  const q = (p as { problem: { problem: string; fix: string } }).problem;
  expect(q.fix, `${s} has a fix`).not.toBe("");
  return `${q.problem} | ${q.fix}`;
};

describe("1. every grammar form parses", () => {
  it("hex with 3, 4, 6 and 8 digits, any case", () => {
    expect(rgb("#0a5")).toBe("rgb(0 170 85)");
    expect(rgb("#00AA55")).toBe("rgb(0 170 85)");
    expect(rgb("#0a58")).toBe("rgb(0 170 85 / 0.5333)");
    expect(rgb("#00aa5580")).toBe("rgb(0 170 85 / 0.502)");
    expect(col("#fff").alpha).toBe(1);
    expect(col("#ffffff00").alpha).toBe(0);
  });
  it("rgb() and rgba(): modern, legacy comma, percentages, none, alpha", () => {
    expect(rgb("rgb(0 170 85)")).toBe("rgb(0 170 85)");
    expect(rgb("rgb(0, 170, 85)")).toBe("rgb(0 170 85)");
    expect(rgb("rgba(0, 170, 85, 0.5)")).toBe("rgb(0 170 85 / 0.5)");
    expect(rgb("RGB(0 170 85 / 50%)")).toBe("rgb(0 170 85 / 0.5)");
    expect(rgb("rgb(0% 100% 20%)")).toBe("rgb(0 255 51)");
    expect(rgb("rgb(none 170 85)")).toBe("rgb(0 170 85)");
    expect(rgb("rgb(300 -4 85)")).toBe("rgb(255 0 85)"); // CSS clamps
    expect(rgb("rgb(0 170 85 / none)")).toBe("rgb(0 170 85 / 0)");
  });
  it("hsl() and hsla(): modern, legacy, units on the hue, alpha", () => {
    expect(rgb("hsl(0 100% 50%)")).toBe("rgb(255 0 0)");
    expect(rgb("hsl(120, 100%, 30%)")).toBe("rgb(0 153 0)");
    expect(rgb("hsla(240, 100%, 50%, 0.25)")).toBe("rgb(0 0 255 / 0.25)");
    expect(rgb("hsl(0.5turn 100% 50%)")).toBe(rgb("hsl(180deg 100% 50%)"));
    expect(rgb("hsl(-120 100% 50%)")).toBe(rgb("hsl(240 100% 50%)"));
    expect(rgb("hsl(none 0% 40%)")).toBe("rgb(102 102 102)");
    expect(rgb("hsl(0 100 50)")).toBe("rgb(255 0 0)"); // modern: numbers read as percentages
  });
  it("oklch(): lightness a number or a percentage, chroma a number or a percentage, hue with units, alpha", () => {
    for (const s of ["oklch(0.51 0.01 295)", "oklch(51% 0.010 295)", "OKLCH(51% 0.01 295deg)", "oklch(51% 0.01 0.8194444turn)"]) {
      const c = col(s);
      expect(c.l).toBeCloseTo(0.51, 12);
      expect(c.c).toBeCloseTo(0.01, 12);
      expect(c.h).toBeCloseTo(295, 3);
    }
    expect(col("oklch(62% 50% 145)").c).toBeCloseTo(0.2, 12);
    expect(col("oklch(62% 0.1 145 / 40%)").alpha).toBeCloseTo(0.4, 12);
    expect(col("oklch(none 0 none)")).toEqual({ l: 0, c: 0, h: 0, alpha: 1 });
    expect(col("oklch(100% -1 400)")).toEqual({ l: 1, c: 0, h: 40, alpha: 1 }); // chroma and hue clamp as CSS does
  });
  it("the CSS named colours, transparent, and currentColor in any case as a keyword that passes through", () => {
    expect(rgb("rebeccapurple")).toBe("rgb(102 51 153)");
    expect(rgb("RebeccaPurple")).toBe("rgb(102 51 153)");
    expect(rgb("tomato")).toBe("rgb(255 99 71)");
    expect(col("transparent").alpha).toBe(0);
    for (const s of ["currentColor", "currentcolor", "CURRENTCOLOR"]) expect(parseColour(s)).toEqual({ kind: "keyword", keyword: "currentColor" });
  });
  it("whitespace around is ignored", () => {
    expect(rgb("  oklch( 51%   0.01  295 )  ")).toBe(rgb("oklch(51% 0.01 295)"));
  });
});

describe("2. every bad form is a problem with a fix", () => {
  it("names the fault", () => {
    expect(why("#12")).toContain("has 2 digits");
    expect(why("#12345")).toContain("has 5 digits");
    expect(why("#12g")).toContain("not 0–9 or a–f");
    expect(why("")).toContain("empty string");
    expect(why("rgb(1 2)")).toContain("wrong arguments");
    expect(why("rgb(1, 2 3)")).toContain("wrong arguments");
    expect(why("rgb(1, 2, 3 / 0.5)")).toContain("wrong arguments");
    expect(why("rgb(10%, 20, 30)")).toContain("mixes numbers and percentages");
    expect(why("rgb(a b c)")).toContain("not a number or a percentage");
    expect(why("rgb(1 2 3 / x)")).toContain("alpha");
    expect(why("hsl(0 100% 50% 1)")).toContain("wrong arguments");
    expect(why("hsl(0, 100, 50)")).toContain("not a percentage");
    expect(why("hsl(10% 50% 50%)")).toContain("not a number or an angle");
    expect(why("oklch(0.5, 0.1, 200)")).toContain("wrong arguments");
    expect(why("oklch(a 0.1 200)")).toContain("lightness");
    expect(why("oklch(0.5 b 200)")).toContain("chroma");
    expect(why("oklch(0.5 0.1 50%)")).toContain("hue");
  });
  it("names what a near miss is", () => {
    expect(why("rebeccapurpel")).toContain('did you mean "rebeccapurple"');
    expect(why("curentcolor")).toContain("currentcolor");
    expect(why("var(--brand)")).toContain("CSS variable");
    expect(why("var(--brand)")).toContain('ref("colors.name")');
    expect(why("lab(50% 10 10)")).toContain("not a colour syntax Refract reads");
    expect(why("color-mix(in oklch, red, blue)")).toContain("not a colour syntax");
    expect(why("foo(1 2 3)")).toContain("not a colour function");
    expect(why("not a colour")).toContain("is not a colour");
  });
});

describe("3. the colour kind's check reports them", () => {
  it("a good string, a model colour and `{ literal }` pass; a bad string and a number are refused with a fix", () => {
    expect(check("#0a5")).toBeUndefined();
    expect(check("oklch(51% 0.1 295)")).toBeUndefined();
    expect(check({ kind: "color", value: "rgb(0 1 2)" })).toBeUndefined();
    expect(check({ literal: "anything" })).toBeUndefined();
    expect(check({ kind: "css", text: "var(--x)" })).toBeUndefined();
    expect(check("currentColor")).toBeUndefined();
    expect(check("#12")!.problem).toContain("has 2 digits");
    expect(check("#12")!.fix).toContain("3, 4, 6 or 8");
    expect(check({ kind: "color", value: "rgb(1 2)" })!.problem).toContain("wrong arguments");
    expect(check(400)!.problem).toContain("is not a colour");
    expect(check("")).toBeDefined();
  });
});

describe("4. normalize and the seed warning", () => {
  it("a colour inside sRGB is returned as it is, with no warning", () => {
    const c = col("oklch(51% 0.01 295)");
    const r = normalizeColour(c, { seed: true });
    expect(r).toEqual({ colour: c, mapped: false });
  });
  it("a seed outside sRGB is mapped (lightness and hue held) and warned about, with the value ready to paste", () => {
    const c = col("oklch(62% 0.37 145)");
    const r = normalizeColour(c, { seed: true });
    expect(r.mapped).toBe(true);
    expect(r.colour.l).toBe(c.l);
    expect(r.colour.h).toBe(c.h);
    expect(r.colour.c).toBeLessThan(c.c);
    expect(inGamut(oklchToLinear(r.colour.l, r.colour.c, r.colour.h))).toBe(true);
    const w = r.warning!;
    expect(w.code).toBe("value.colour-mapped");
    expect(CODES[w.code as keyof typeof CODES]).toMatchObject({ level: "warning", area: "value" });
    expect(w.problem).toMatch(/^the seed oklch\(0\.62 0\.37 145\) is outside sRGB; the build lowers its chroma from 0\.37 to 0\.\d+ \(lightness and hue kept\)$/);
    const pasted = /write (oklch\([^)]*\))/.exec(w.fix)![1]!;
    expect(pasted).toMatch(/^oklch\(0\.62 0\.\d+ 145\)$/);
    expect(normalizeText(pasted, { seed: true })).toMatchObject({ kind: "colour", result: { mapped: false } }); // pasting it warns no more
  });
  it("a non-seed colour is mapped silently (counted, not warned)", () => {
    const r = normalizeColour(col("oklch(62% 0.37 145)"));
    expect(r.mapped).toBe(true);
    expect(r.warning).toBeUndefined();
  });
  it("alpha is kept and shown in the pasted value", () => {
    const w = normalizeColour(col("oklch(62% 0.37 145 / 0.5)"), { seed: true }).warning!;
    expect(w.fix).toMatch(/oklch\(0\.62 0\.\d+ 145 \/ 0\.5\)/);
  });
  it("normalizeText gives the keyword and the problem through", () => {
    expect(normalizeText("currentColor")).toEqual({ kind: "keyword", keyword: "currentColor" });
    expect(normalizeText("#12").kind).toBe("problem");
  });
});

describe("5. the format helpers print 0.2's golden colours", () => {
  const css = readFileSync(golden("expected", "css-only", "theme.css"), "utf8");
  const printed = [...new Set([...css.matchAll(/oklch\([^)]*\)/g)].map((m) => m[0]))];
  it("the golden has colours to compare", () => {
    expect(printed.length).toBeGreaterThan(40);
  });
  it("each printed oklch() value reads back and prints as the same text, unless the text itself parses outside sRGB (then the clip is under half an 8-bit level)", () => {
    let outside = 0;
    for (const s of printed) {
      const c = col(s);
      const back = formatOklch(c);
      if (back === s) continue;
      outside++;
      expect(inGamut(oklchToLinear(c.l, c.c, c.h)), `${s} printed as ${back}`).toBe(false);
      expect(colour.clipDistance(c), s).toBeGreaterThan(colour.CLIP_TOLERANCE);
    }
    expect(outside).toBeLessThan(printed.length * 0.1);
  });
  it("the seeds as the theme writes them print the golden's text", () => {
    const want: Record<string, string> = {
      "oklch(51% 0.010 295)": "oklch(0.51 0.01 295)",
      "oklch(56% 0.21 295)": "oklch(0.56 0.21 295)",
      "oklch(62% 0.18 245)": "oklch(0.62 0.1561 245)", // outside sRGB: the seed is mapped, and the golden prints the mapped value
      "oklch(60% 0.205 28)": "oklch(0.6 0.205 28)",
      "#ffffff": "oklch(1 0 0)",
    };
    for (const [from, to] of Object.entries(want)) {
      expect(css, to).toContain(to);
      expect(formatOklch(col(from)), from).toBe(to);
    }
  });
  it("the blue seed is the one the golden maps, and warns with its printed chroma", () => {
    const w = normalizeColour(col("oklch(62% 0.18 245)"), { seed: true }).warning!;
    // the warning names the chroma the CSS prints (0.1561, the golden's); the pasted value is rounded down (0.156) so it is inside sRGB and warns no more
    expect(w.problem).toContain("from 0.18 to 0.1561 ");
    expect(w.fix).toBe("write oklch(0.62 0.156 245) to keep the seed inside sRGB, or accept the lowered chroma");
    expect(formatOklch(normalizeColour(col("oklch(62% 0.18 245)")).colour)).toBe("oklch(0.62 0.1561 245)");
  });
  it("hex is lower case, 6 digits, or 8 when translucent; rgb() carries the authored alpha", () => {
    expect(formatHex(col("#FF8800"))).toBe("#ff8800");
    expect(formatHex(col("#ff880080"))).toBe("#ff880080");
    expect(formatHex(col("rgb(0 0 0 / 0.5)"))).toBe("#00000080");
    expect(formatHex(col("rebeccapurple"))).toBe("#663399");
    expect(formatRgb(col("#ff8800"))).toBe("rgb(255 136 0)");
    expect(formatRgb(col("hsl(30 100% 40% / 0.4)"))).toBe("rgb(204 102 0 / 0.4)");
    expect(formatOklch(col("hsl(30 100% 50% / 0.4)"))).toMatch(/ \/ 0\.4\)$/);
  });
  it("hex and rgb of an out-of-sRGB colour print the mapped value", () => {
    const c = col("oklch(62% 0.37 145)");
    expect(formatHex(c)).toBe(formatHex(normalizeColour(c).colour));
    expect(formatHex(c)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

// ---- step 102b (the blind review's decisions)

/** A small seeded generator (mulberry32): the property test is the same on every run. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pasteOf = (w: { fix: string }): string => /write (oklch\([^)]*\))/.exec(w.fix)![1]!;

describe("6. the seed warning's paste text never warns again", () => {
  it("the reviewer's seed", () => {
    const w = normalizeColour(col("oklch(0.92567687 0.4 168.31243523)"), { seed: true }).warning!;
    expect(w).toBeDefined();
    expect(normalizeColour(col(pasteOf(w)), { seed: true }).warning).toBeUndefined();
  });
  it("2,000 random seeds: the pasted value is inside sRGB and warns no more", () => {
    const r = rng(1234);
    let warned = 0;
    for (let i = 0; i < 2000; i++) {
      const seed = `oklch(${r().toFixed(8)} ${(r() * 0.5).toFixed(8)} ${(r() * 360).toFixed(8)})`;
      const w = normalizeColour(col(seed), { seed: true }).warning;
      if (!w) continue;
      warned++;
      const pasted = pasteOf(w);
      expect(normalizeColour(col(pasted), { seed: true }).warning, `${seed} pasted as ${pasted}`).toBeUndefined();
    }
    expect(warned).toBeGreaterThan(500);
  });
  it("the warning echoes the authored text and the chroma the CSS prints", () => {
    const w = normalizeText("OKLCH(62% .37 145deg)", { seed: true });
    expect(w.kind === "colour" && w.result.warning!.problem).toMatch(/^the seed OKLCH\(62% \.37 145deg\) is outside sRGB; the build lowers its chroma from 0\.37 to 0\.\d+ \(/);
  });
});

describe("7. a clip under half an 8-bit level is inside sRGB", () => {
  it("rgb(0 0 250) → its printed text → read again → the same 8-bit colour, with no warning", () => {
    const c = col("rgb(0 0 250)");
    const text = formatOklch(c);
    expect(rgb(text)).toBe("rgb(0 0 250)");
    expect(formatHex(col(text))).toBe("#0000fa");
    expect(normalizeColour(c, { seed: true })).toEqual({ colour: c, mapped: false });
  });
  it("every 8-bit blue-ish colour survives its own text", () => {
    for (const r of [0, 1, 40]) for (const b of [200, 250, 255]) for (const g of [0, 3]) {
      const hex = formatHex(col(`rgb(${r} ${g} ${b})`));
      expect(formatHex(col(formatOklch(col(hex)))), hex).toBe(hex);
    }
  });
  it("a real overshoot is still mapped", () => {
    expect(normalizeColour(col("oklch(62% 0.37 145)")).mapped).toBe(true);
  });
});

describe("8. input hardening", () => {
  it("refuses a number that is not finite", () => {
    for (const s of ["oklch(1e999 0.1 30)", "oklch(50% 0.1 1e999)", "oklch(50% 1e999 30)", "rgb(1e999 0 0)", "hsl(1e999 50% 50%)", "rgb(0 0 0 / 1e999)"]) expect(parseColour(s).kind, s).toBe("problem");
  });
  it("is as strict as CSS: none only in the modern form, no `1.`, a bare `#`", () => {
    expect(why("rgb(none, 1, 2)")).toContain("none in the comma form");
    expect(why("hsl(10, none, 50%)")).toContain("none in the comma form");
    expect(why("rgb(1., 2, 3)")).toContain("not a number or a percentage");
    expect(why("#")).toContain("no digits");
    expect(col("rgb(none 1 2)").alpha).toBe(1);
  });
  it("a unitless lightness above 1 is an error that says 50%", () => {
    expect(why("oklch(50 0.1 30)")).toContain("is above 1");
    expect(why("oklch(50 0.1 30)")).toContain("write 50% (or 0.5)");
    expect(col("oklch(1 0.1 30)").l).toBe(1);
  });
  it("a grey has hue 0; none stays 0", () => {
    expect(col("#808080").h).toBe(0);
    expect(col("white").h).toBe(0);
    expect(col("oklch(50% 0 none)").h).toBe(0);
  });
  it("says what to write for a hex without #, a token path, a bare name, a CSS-wide keyword and a system colour", () => {
    expect(why("4dabf7")).toContain('write "#4dabf7"');
    expect(why("fff")).toContain('write "#fff"');
    expect(why("colors.brand")).toContain('write ref("colors.brand")');
    expect(why("brand")).toContain('ref("colors.brand")');
    expect(why("inherit")).toContain("CSS-wide keyword");
    expect(why("Canvas")).toContain("system colour");
    // step 295: the form the message offers is the one that builds (`{ literal }` is refused for a system colour)
    expect(why("Canvas")).toContain("tokens`Canvas`");
    expect(why("Canvas")).not.toContain("{ literal");
    expect(check({ literal: "Canvas" })).toBeUndefined(); // the kind's own check reads the escape; the build's grammar refuses it for a system colour (what is accepted is unchanged)
    expect(why("var(--x)")).toContain('{ var: "--x" }');
    expect(why("var(--x)")).not.toContain("{ literal");
    expect(parseColour("fade").kind).toBe("problem"); // not a hex: is a name near miss
  });
});

describe("9. alpha and the print edges", () => {
  it("alpha is four decimals in every form, and one that rounds to 1 is opaque", () => {
    const c = col("oklch(50% 0.1 30 / 0.12345678)");
    expect(formatOklch(c)).toMatch(/ \/ 0\.1235\)$/);
    expect(formatRgb(c)).toMatch(/ \/ 0\.1235\)$/);
    const almost = { ...col("#336699"), alpha: 0.99996 };
    expect(formatOklch(almost)).not.toContain("/");
    expect(formatRgb(almost)).toBe("rgb(51 102 153)");
    expect(formatHex(almost)).toBe("#336699");
    expect(formatHex({ ...almost, alpha: 0.5 })).toBe("#33669980");
  });
  it("hue 359.99996 prints 0, and a lightness that rounds to 0 or 1 has no chroma", () => {
    expect(oklchText({ l: 0.5, c: 0.1, h: 359.99996, alpha: 1 })).toBe("oklch(0.5 0.1 0)");
    expect(oklchText({ l: 0.5, c: 0.1, h: 359.99994, alpha: 1 })).toBe("oklch(0.5 0.1 359.9999)");
    expect(formatOklch(col("oklch(0 0.2 100)"))).toBe("oklch(0 0 0)");
    expect(formatOklch(col("oklch(100% 0.2 100)"))).toBe("oklch(1 0 0)");
    expect(oklchPaste({ l: 0.99999, c: 0.3, h: 10, alpha: 1 })).toBe("oklch(1 0 0)");
  });
  it("the public names are the colour namespace's own: no round, no DEG", () => {
    expect(Object.keys(colour)).not.toContain("round");
    expect(Object.keys(colour)).not.toContain("DEG");
  });
});

describe("10. the build reports the seed warning through the kind's normalize", () => {
  it("a colour literal outside sRGB is a warning at the token's path; one inside is not", async () => {
    const { build } = await import("../src/build");
    const run = async (theme: Record<string, unknown>) => (await build({ format: 2, ...theme } as never, { adapters: [] } as never)).messages.filter((m) => m.code === "value.colour-mapped");
    const hot = await run({ colors: { brand: "oklch(62% 0.37 145)" } });
    expect(hot).toHaveLength(1);
    expect(hot[0]).toMatchObject({ level: "warning", path: "colors.brand" });
    expect(hot[0]!.problem).toContain("the seed oklch(62% 0.37 145) is outside sRGB");
    expect(hot[0]!.fix).toMatch(/^write oklch\(0\.62 0\.\d+ 145\)/);
    expect(await run({ colors: { brand: "#0a5" } })).toHaveLength(0);
  });
  it("the hook's result shape: the value as written, messages by code", () => {
    const n = (BASE_KINDS.colour as KindSpec).normalize!;
    expect(n("#0a5", { path: "colors.a", seed: true })).toEqual({ value: "#0a5" });
    // a non-seed value is returned mapped into sRGB (103b: a function's result goes through it once), a text read as a colour first; a seed keeps its text
    const m = n("oklch(62% 0.37 145)", { path: "colors.a", seed: false });
    expect(m.messages).toBeUndefined();
    expect(m.value).toMatchObject({ l: 0.62, h: 145, alpha: 1 });
    expect((m.value as { c: number }).c).toBeLessThan(0.37);
    const r = n({ l: 0.62, c: 0.37, h: 145, alpha: 0.5 }, { path: "colors.a", seed: false });
    expect(r).toEqual({ value: { ...(m.value as object), alpha: 0.5 }, mapped: true });
    expect(n({ l: 0.5, c: 0.1, h: 30, alpha: 1 }, { path: "colors.a", seed: false })).toEqual({ value: { l: 0.5, c: 0.1, h: 30, alpha: 1 } });
    expect(n({ l: 0.62, c: 0.37, h: 145, alpha: 1 }, { path: "colors.a", seed: true }).messages![0]!.code).toBe("value.colour-mapped");
    expect(n(400, { path: "colors.a", seed: true })).toEqual({ value: 400 });
    expect(n({ kind: "color", value: "oklch(62% 0.37 145)" }, { path: "colors.a", seed: true }).messages![0]!.code).toBe("value.colour-mapped");
  });
});
