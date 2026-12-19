// M1.T3.S6 item 2: the colours the build resolves and prints as `oklch()` (the worked example's), computed in each engine against the build's unrounded value: within 0.05 ΔE (ADR 0008 decision 3), and the same colour as
// the hex a value output prints, within ±1 per 8-bit channel (question 72). The printed `oklch()` is a literal, so the Chrome low-chroma exception (hue of a host-supplied sRGB value, P3) cannot apply here: every engine,
// Chrome included, must be within tolerance on every colour, and any failure fails the test.
import { describe, expect, it } from "vitest";
import { ENGINES, withPage } from "../src/index.ts";
import { deltaE, fromOklch, parseComputed, readHex, srgb255 } from "../src/colour.ts";
import { pageOf, valueModes, worked } from "../src/worked.ts";

const COLOUR_TOLERANCE = 0.05;
const ALPHA_TOLERANCE = 0.005;

interface Colour {
  l: number;
  c: number;
  h: number;
  alpha: number;
}
interface Sample {
  path: string;
  variable: string;
  /** The modes set on the root for this reading (`{}` is the defaults). */
  combo: Record<string, string>;
  hex: string;
  value: Colour;
}

/** Every colour token under the defaults and under each mode value alone, de-duplicated by what the build resolves. The expectation is the model's unrounded value (`entryAt`) and the hex a value output prints; the engine reads the sheet's own declarations. */
async function samples(): Promise<Sample[]> {
  const w = await worked();
  const combos: Record<string, string>[] = [{}, ...valueModes(w.model).flatMap(([mode, info]) => info.values.map((v) => ({ [mode]: v })))];
  const seen = new Set<string>();
  const out: Sample[] = [];
  for (const e of w.core.values(w.model)) {
    if (e.kind !== "color") continue;
    for (const combo of combos) {
      const entry = w.core.entryAt(w.model, e.path, combo);
      if (entry?.value === undefined) continue;
      const hex = w.core.spell(entry.value, "hex");
      const id = `${e.path} ${JSON.stringify(combo)} ${hex}`;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ path: e.path, variable: w.core.variableName(e.path, { prefix: w.prefix }), combo, hex, value: (entry.value as unknown as { value: Colour }).value });
    }
  }
  return out;
}

describe("the colours the build resolves and prints as oklch()", () => {
  it("the sample is the worked example's colours across its modes", async () => {
    const s = await samples();
    expect(s.length).toBeGreaterThan(80);
    expect(s.some((x) => x.value.alpha < 1), "a translucent colour is in the sample").toBe(true);
    expect(new Set(s.map((x) => x.path)).size).toBeGreaterThan(80);
    expect(s.filter((x) => Object.keys(x.combo).length > 0).length, "some readings are under a mode value").toBeGreaterThan(0);
  });

  describe.each(ENGINES)("%s", (engine) => {
    it(`each colour, read from the built sheet under each mode value, is within ${COLOUR_TOLERANCE} ΔE of the unrounded resolved colour, and the engine's own sRGB conversion is within ±1 per channel of the printed hex`, async () => {
      const w = await worked();
      const list = await samples();
      const attr = (mode: string): string => w.core.modeAttributeName(mode, { prefix: w.prefix });
      const got = await withPage(engine, pageOf(w.css, `<div id="p"></div>`, "<style>*{transition:none!important}</style>"), (page) =>
        page.evaluate(([rows, attrs]) => {
          const root = document.documentElement;
          const el = document.querySelector("#p") as HTMLElement;
          return (rows as { variable: string; combo: Record<string, string> }[]).map((r) => {
            for (const name of Object.values(attrs as Record<string, string>)) root.removeAttribute(name);
            for (const [mode, value] of Object.entries(r.combo)) root.setAttribute((attrs as Record<string, string>)[mode]!, value);
            const read = (value: string): string => {
              el.style.backgroundColor = "";
              el.style.backgroundColor = value;
              return getComputedStyle(el).backgroundColor;
            };
            // the colour as the engine holds it, and its own conversion to sRGB (relative colour in `rgb()`): the hex is held against that, not against a conversion of ours
            return [read(`var(${r.variable})`), read(`rgb(from var(${r.variable}) r g b / alpha)`)] as const;
          });
        }, [list.map((s) => ({ variable: s.variable, combo: s.combo })), Object.fromEntries(valueModes(w.model).map(([m]) => [m, attr(m)]))] as const),
      );
      const bad: string[] = [];
      let maxDE = 0;
      let maxChannel = 0;
      list.forEach((s, i) => {
        const [held, rgb] = got[i]!;
        const browser = parseComputed(held);
        const de = deltaE(browser, fromOklch(s.value));
        const dAlpha = Math.abs(browser.alpha - s.value.alpha);
        const hex = readHex(s.hex);
        const channels = srgb255(rgb).map((c, k) => Math.abs(c - hex.rgb[k]!));
        const dChannel = Math.max(...channels, Math.abs(Math.round(parseComputed(rgb).alpha * 255) - Math.round(hex.alpha * 255)));
        maxDE = Math.max(maxDE, de);
        maxChannel = Math.max(maxChannel, dChannel);
        if (!(de <= COLOUR_TOLERANCE) || !(dAlpha <= ALPHA_TOLERANCE) || !(dChannel <= 1)) bad.push(`${s.path} ${JSON.stringify(s.combo)}: engine ${held} (sRGB ${rgb}) ΔE ${de.toFixed(3)} alpha ${dAlpha.toFixed(4)} channel ${dChannel} vs ${s.hex}`);
      });
      console.log(`${engine}: ${list.length} readings, max ΔE ${maxDE.toFixed(4)}, max hex channel difference ${maxChannel}`);
      expect(bad).toEqual([]);
    });
  });
});
