// Step 117b: the toy and the CSS adapter print one model; at every token's default their values agree (a colour: the toy's hex within ±1 per 8-bit channel of the CSS `oklch()`, ADR 0008 decision 3;
// a length, a number, a time and text equal). Both adapters are written against the output interface only.
import { pathToFileURL } from "node:url";
import Color from "colorjs.io";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { golden } from "@theme-registry/theme-fixtures";
import { toy } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
/** OKLab distance on the colour module's x100 scale (a step of 0.05 is the build's own tolerance). */
const dE = (a: string, b: string): number => new Color(a).deltaE(new Color(b), "OK") * 100;
/** The CSS colour as the toy's 8-bit hex holds it: the toy quantises, the CSS text does not, so compare after the same rounding. */
const quantised = (c: string): string => { try { return new Color(c).to("srgb").toString({ format: "hex" }); } catch (e) { throw new Error(`cannot read ${JSON.stringify(c)}`, { cause: e }); } };
/** A shadow's CSS text as its layers: [inset] offsetX offsetY blur [spread] color, split at the commas outside parentheses. */
const layersOf = (text: string): string[][] => {
  const parts: string[] = [];
  let depth = 0;
  let from = 0;
  for (const [i, ch] of [...text].entries()) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(text.slice(from, i).trim());
      from = i + 1;
    }
  }
  parts.push(text.slice(from).trim());
  return parts.map((l) => l.match(/oklch\([^)]*\)|\S+/g)!);
};

describe("the toy and the CSS adapter agree on every default of the worked example", () => {
  it("every token: colours within dE 0.05, lengths equal in their unit, numbers, times, text and shadows equal; a var() follows its reference", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const r = await build(worked, { prefix: "df", adapters: ["css", { use: toy }] } as never, { adapters: { css } });
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const tokens = JSON.parse(r.outputs["toy"]!["tokens.json"] as string) as R;
    // the defaults are the root block's: the mode blocks after it (step 122a) re-declare tokens under their mode value
    const sheet = r.outputs["css"]!["theme.css"] as string;
    const root = sheet.slice(sheet.indexOf("  :root {"), sheet.indexOf("\n  }", sheet.indexOf("  :root {")));
    const decl = new Map([...root.matchAll(/^ {4}(--df-[\w-]+): (.+);$/gm)].map((m) => [m[1]!, m[2]!]));
    // a var() anywhere in the text (a shadow's colour field reads its token) is followed to the value
    const valueOf = (name: string): string => decl.get(name)!.replace(/var\((--[\w-]+)\)/g, (_m, n: string) => valueOf(n));
    const seen = { colours: 0, lengths: 0, numbers: 0, text: 0, shadows: 0 };
    const missing: string[] = [];
    for (const [path, t] of Object.entries(tokens)) {
      const name = `--df-${path.split(".").map((x) => x.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)).join("-")}`; // kebab per segment (Q753)
      if (!decl.has(name)) {
        missing.push(path);
        continue;
      }
      const css_ = valueOf(name);
      const want = t.value as unknown;
      if (Array.isArray(want)) {
        seen.shadows++;
        const got = layersOf(css_);
        expect(got.length, `${path} layers`).toBe(want.length);
        want.forEach((layer: R, i) => {
          const f = got[i]!;
          const inset = f[0] === "inset" ? 1 : 0;
          expect(Boolean(layer.inset), `${path} inset`).toBe(inset === 1);
          const len = (v: R | undefined): string => (v === undefined || v.value === 0 ? "0" : `${v.value}${v.unit ?? "px"}`);
          expect(f[inset], `${path} offsetX`).toBe(typeof layer.offsetX === "object" ? len(layer.offsetX) : layer.offsetX === 0 ? "0" : `${layer.offsetX}px`);
          expect(dE(layer.color, quantised(f[f.length - 1]!)), `${path} colour`).toBeLessThanOrEqual(0.05);
        });
      } else if (typeof want === "string" && want.startsWith("#")) {
        seen.colours++;
        expect(dE(want, quantised(css_)), path).toBeLessThanOrEqual(0.05);
      } else if (typeof want === "string" && /^-?[\d.]+(px|rem|ms)$/.test(want)) {
        seen.lengths++;
        expect(css_, path).toBe(want);
      } else if (typeof want === "number") {
        seen.numbers++;
        expect(css_, path).toBe(String(want));
      } else if (typeof want === "string") {
        seen.text++;
        expect(css_, path).toBe(want);
      } else expect.unreachable(`${path} has a value of a shape the test does not know`);
    }
    expect(missing).toEqual([]);
    expect(seen.colours).toBe(85);
    expect(seen.lengths).toBeGreaterThan(10);
    expect(seen.shadows).toBeGreaterThan(0);
    expect(tokens["animation.easing"].value).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(decl.get("--df-animation-easing")).toBe("cubic-bezier(0.2, 0, 0, 1)");
  });
});
