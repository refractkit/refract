// M1.T3.S6: every function with a CSS form, JS form against CSS form, in the three engines (ADR 0008 decision 5, "a function's JS and CSS forms must agree"; ADR 0001 section 3). The colour functions print as relative colour over a live
// seed (`oklch(from var(--seed) …)`): the engine's computed colour against the JS form, which is the printed derivations module's own function (Q817), within 0.05 ΔE. The number functions print as `calc()`, `round()`, `pow()`: the
// engine's computed value against the model's resolved value, within 0.01 px. The one listed exception is Chrome over a host-supplied low-chroma sRGB seed (P3, `notes/reference/probes-0.2/p3-colour.md`): it is named below, and any other
// Chrome failure fails the test.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ENGINES, withPage } from "../src/index.ts";
import type { Engine, Page } from "../src/index.ts";
import { COLOUR_FUNCTIONS } from "../../refract/src/subsystems/colors/functions.ts";
import { deltaE, fromOklch, parseComputed, rgb255 } from "../src/colour.ts";
import { buildTheme, casesFor, colourTheme, jsForms, ladderLightnessOf, numberTheme, runChain } from "../src/parity.ts";
import type { Built, Colour, ColourCase, NumberCase } from "../src/parity.ts";
import { pageOf } from "../src/worked.ts";

const COLOUR_TOLERANCE = 0.05; // ΔE OK × 100 (ADR 0008 decision 3, question 72)
const ALPHA_TOLERANCE = 0.005; // an engine may round an alpha to three decimals
const PX_TOLERANCE = 0.01; // numbers, after printing (ADR 0008 decision 3, "functions")

/**
 * The Chrome exception (P3 S1, question 72, Q834): over a host-supplied sRGB seed (a `{ var }` the page sets to a hex) whose chroma is below 0.02, Chrome treats the seed's hue as missing, so a function that reads the hue differs.
 * It is excused in Chromium only, for a ΔE miss up to 4 (P3 measured 3.56 for relative colour); a larger miss, an alpha miss or a NaN stays a failure. The pinned Chromium (147) does not show it at all: a run on the current Chrome channel is a follow-up.
 */
const CHROME_LOW_CHROMA_CHROMA = 0.02;
const CHROME_EXCEPTION_MAX_DE = 4;
const readsHue = (c: ColourCase): boolean => c.steps.some((s) => "adjust" in s && s.adjust.h !== undefined);

interface Row {
  fn: string;
  engine: Engine;
  n: number;
  max: number;
  /** The engine's value clipped per channel to 8-bit sRGB (what it paints) against the JS form mapped as the build maps: the largest channel difference (reported, not tested: ADR 0001 section 3). */
  clip: number;
  unit: "ΔE" | "px";
  /** Cases in the Chrome exception (the failures that are the listed exception). */
  exception: number;
}
const rows: Row[] = [];
const note = (row: Row): void => void rows.push(row);

/** Computed values of `var(--x)` through a property, per variable, on one page. */
async function read(page: Page, items: readonly (readonly [string, string])[]): Promise<string[]> {
  return page.evaluate((list) => {
    const el = document.querySelector("#p") as HTMLElement;
    return (list as readonly (readonly [string, string])[]).map(([variable, prop]) => {
      el.style.setProperty(prop, `var(${variable})`);
      const v = getComputedStyle(el).getPropertyValue(prop);
      el.style.removeProperty(prop);
      return v;
    });
  }, items);
}

describe("colour functions: the CSS form against the JS form", () => {
  let built: Built;
  let fixture: ReturnType<typeof colourTheme>;
  beforeAll(async () => {
    fixture = colourTheme();
    built = await buildTheme(fixture.theme);
  });

  it("the fixture covers every colour function that has a CSS form, and every kind of input", () => {
    // every colour function the colours subsystem lists with a CSS form (no `live: false`) is in the fixture, on its own or in a chain: a new one fails here until it has cases
    const withCssForm = Object.entries(COLOUR_FUNCTIONS).filter(([, f]) => (f as { live?: false }).live !== false).map(([name]) => name).sort();
    const used = new Set(fixture.cases.flatMap((c) => c.steps.flatMap((st) => Object.keys(st))));
    expect(withCssForm.filter((f) => !used.has(f))).toEqual([]);
    expect(Object.entries(COLOUR_FUNCTIONS).filter(([, f]) => (f as { live?: false }).live === false).map(([name]) => name)).toEqual(["contrast"]);
    expect([...new Set(fixture.cases.map((c) => c.fn))].sort()).toEqual(["adjust", "alpha", "chain", "shift"]);
    const inputs = new Set(fixture.cases.flatMap((c) => c.steps.map((s) => ("adjust" in s ? Object.keys(s.adjust).join("") : Object.keys(s)[0]))));
    expect(inputs).toEqual(new Set(["l", "c", "h", "ch", "lch", "alpha", "shift"]));
    expect(casesFor(fixture.cases[0]!.seed).length).toBe(fixture.cases.filter((c) => c.seed === fixture.cases[0]!.seed).length);
    // the build prints every case as relative colour over its seed's variable (not a resolved value)
    for (const c of fixture.cases) expect(built.css, c.key).toMatch(new RegExp(`--df-colors-${c.key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}:\\s*oklch\\(from `));
  });

  describe.each(ENGINES)("%s", (engine) => {
    it(`each case computes within ${COLOUR_TOLERANCE} ΔE of its JS form${engine === "chromium" ? "; the only failures are the listed Chrome low-chroma exception" : ""}`, async () => {
      const f = await jsForms(built);
      const { core, model } = built;
      const seedOf = (c: ColourCase): Colour => (core.entryAt(model, `colors.${c.seed.source === "var" ? `${c.seed.key}Twin` : c.seed.key}`, {})!.value as unknown as { value: Colour }).value;
      type Item = { key: string; fn: string; variable: string; js: Colour; seedC: number; exception: boolean };
      const items: Item[] = [];
      for (const c of fixture.cases) {
        const seed = seedOf(c);
        items.push({ key: c.key, fn: c.fn, variable: core.variableName(`colors.${c.key}`, { prefix: "df" }), js: runChain(f, seed, c.steps), seedC: seed.c, exception: c.seed.source === "var" && seed.c < CHROME_LOW_CHROMA_CHROMA && readsHue(c) });
      }
      // the ladder steps: `ladder(seed, l, c, h)` from the derivation data's own parameters
      for (const [path, r] of Object.entries(model.derivations!.resolved)) {
        if (r.fn !== "ladder") continue;
        const src = r as unknown as { source: string; label?: number; l?: number; c?: number; h?: number };
        const seed = (core.entryAt(model, src.source, {})!.value as unknown as { value: Colour }).value;
        // a step that sits on the seed (the anchor) has no parameters and prints `var(--seed)`: not a ladder computation, not counted. A table step carries its label, and its lightness is the curve's for this seed (Q839)
        const lad = model.derivations!.ladders[src.source]!;
        const l = src.l ?? (src.label === undefined ? undefined : ladderLightnessOf(built.derivations)(src.label, lad.anchor!, seed.l * 100, lad.row === "neutral"));
        if (l === undefined) continue;
        items.push({ key: path, fn: "ladder", variable: core.variableName(path, { prefix: "df" }), js: f.ladder(seed, l, src.c!, src.h!), seedC: seed.c, exception: false });
      }
      expect(items.filter((i) => i.fn === "ladder").length).toBeGreaterThanOrEqual(28);

      const got = await withPage(engine, pageOf(built.css, `<div id="p"></div>`, `<style>:root{${Object.entries(fixture.hostVars).map(([k, v]) => `${k}:${v}`).join(";")}}*{transition:none!important}</style>`), (page) => read(page, items.map((i) => [i.variable, "background-color"] as const)));

      const failures: string[] = [];
      const exceptions: string[] = [];
      const byFn = new Map<string, Row>();
      items.forEach((it, i) => {
        const browser = parseComputed(got[i]!);
        const want = fromOklch(it.js);
        const de = deltaE(browser, want);
        const dAlpha = Math.abs(browser.alpha - it.js.alpha);
        // what the engine paints (its value clipped per channel to 8-bit sRGB) against the JS form mapped as the build maps: the largest channel difference
        const mapped = rgb255(fromOklch(f.normalize(it.js, false)));
        const painted = rgb255(browser);
        const clip = Math.max(...painted.map((c, k) => Math.abs(c - mapped[k]!)));
        const row = byFn.get(it.fn) ?? { fn: it.fn, engine, n: 0, max: 0, clip: 0, unit: "ΔE" as const, exception: 0 };
        byFn.set(it.fn, row);
        row.n++;
        row.clip = Math.max(row.clip, clip);
        const bad = !(de <= COLOUR_TOLERANCE) || !(dAlpha <= ALPHA_TOLERANCE); // a NaN is a failure, never a pass
        // the excused case: Chromium only, a ΔE miss up to 4 over a host seed under chroma 0.02 whose hue is read; alpha and NaN stay fatal
        const excused = bad && engine === "chromium" && it.exception && de <= CHROME_EXCEPTION_MAX_DE && dAlpha <= ALPHA_TOLERANCE;
        if (excused) {
          row.exception++;
          exceptions.push(`${it.key} ${de.toFixed(2)}`);
        } else {
          row.max = Math.max(row.max, de);
          if (bad) failures.push(`${it.key} (${it.fn}): ΔE ${de.toFixed(3)}, alpha ${dAlpha.toFixed(4)}: engine ${got[i]} vs JS oklch(${it.js.l.toFixed(4)} ${it.js.c.toFixed(4)} ${it.js.h.toFixed(2)} / ${it.js.alpha})`);
        }
      });
      byFn.forEach(note);
      // no silent exception: every other case is within tolerance in every engine; the exception exists only in Chrome
      expect(failures).toEqual([]);
      if (engine !== "chromium") expect(exceptions, "the low-chroma exception is Chromium's only").toEqual([]);
      else console.log(`chromium low-chroma exception (host-supplied sRGB, chroma < ${CHROME_LOW_CHROMA_CHROMA}, hue read): ${exceptions.length} cases beyond ${COLOUR_TOLERANCE}: ${exceptions.join(", ")}`);
    });
  });
});

describe("the Chrome low-chroma exception, probed directly (P3 S1)", () => {
  // `oklch(from <hex> l c calc(h + 90))` against the same function over the hex's own oklch(): in Chrome (the exception) a hex whose chroma is below about 0.02 may lose its hue. Firefox and WebKit must agree; Chromium's gap is reported
  // (the pinned Chromium may or may not show it: the P3 probe ran Chrome 159.0.8154.58, the channel build, and Playwright's build is another).
  const HEXES = ["#1b1b1f", "#2b2b30", "#3a3d4a", "#0a5"];
  it.each(ENGINES)("%s", async (engine) => {
    const built = await buildTheme({ format: 2, colors: Object.fromEntries(HEXES.map((h, i) => [`h${i}`, h])) });
    const gaps = await withPage(engine, pageOf("", `<div id="p"></div>`), async (page) => {
      const version = await page.evaluate(() => navigator.userAgent);
      const out: { hex: string; chroma: number; gap: number }[] = [];
      for (const [i, hex] of HEXES.entries()) {
        const lab = (built.core.entryAt(built.model, `colors.h${i}`, {})!.value as unknown as { value: Colour }).value;
        const [over, twin] = await page.evaluate(([h, o]) => {
          const el = document.querySelector("#p") as HTMLElement;
          const one = (v: string): string => { el.style.backgroundColor = ""; el.style.backgroundColor = v; return getComputedStyle(el).backgroundColor; };
          return [one(`oklch(from ${h} l c calc(h + 90))`), one(`oklch(from ${o} l c calc(h + 90))`)];
        }, [hex, `oklch(${lab.l} ${lab.c} ${lab.h})`] as const);
        out.push({ hex, chroma: lab.c, gap: deltaE(parseComputed(over!), parseComputed(twin!)) });
      }
      console.log(`${engine} (${version.match(/(Chrome|Firefox|Version)\/[\d.]+/)?.[0]}): relative-colour hue over a hex vs over its oklch(): ${out.map((g) => `${g.hex} c=${g.chroma.toFixed(4)} ΔE ${g.gap.toFixed(3)}`).join("; ")}`);
      return out;
    });
    if (engine !== "chromium") for (const g of gaps) expect(g.gap, `${engine} ${g.hex}`).toBeLessThanOrEqual(COLOUR_TOLERANCE);
    else for (const g of gaps) expect(g.gap, `chromium ${g.hex}: ${g.chroma < CHROME_LOW_CHROMA_CHROMA ? `the exception (below chroma ${CHROME_LOW_CHROMA_CHROMA}) is excused up to ${CHROME_EXCEPTION_MAX_DE}` : "no exception above it"}`).toBeLessThanOrEqual(g.chroma < CHROME_LOW_CHROMA_CHROMA ? CHROME_EXCEPTION_MAX_DE : COLOUR_TOLERANCE);
  });
});

describe("number functions: the CSS form against the model's resolved value", () => {
  let built: Built;
  let fixture: ReturnType<typeof numberTheme>;
  beforeAll(async () => {
    fixture = numberTheme();
    built = await buildTheme(fixture.theme);
  });

  it("covers multiply, add, pow, round and the scales' calc(), and each prints as an expression over a live seed", () => {
    expect(new Set(fixture.cases.map((c) => c.fn))).toEqual(new Set(["scale", "multiply", "add", "round", "pow"]));
    for (const c of fixture.cases) expect(built.core.entryAt(built.model, c.path, {})!.print, c.path).toBe("expression");
    expect(built.css).toContain("pow(var(--df-layout-sizes-ratio)");
    expect(built.css).toContain("round(");
  });

  /** Every case's engine reading against the model's value, in one page: the case, how far off, and the reading. */
  async function measure(engine: Engine): Promise<{ c: NumberCase; d: number; got: string; want: number }[]> {
    const { core, model } = built;
    const px = (path: string): number => {
      const v = core.entryAt(model, path, {})!.value as unknown as { value: number; unit?: string };
      return v.unit === "rem" ? v.value * 16 : v.value;
    };
    const got = await withPage(engine, pageOf(built.css, `<div id="p"></div>`, "<style>*{transition:none!important}</style>"), (page) => read(page, fixture.cases.map((c) => [core.variableName(c.path, { prefix: "df" }), c.prop] as const)));
    return fixture.cases.map((c, i) => {
      const want = c.prop === "margin-left" ? px(c.path) : (core.entryAt(model, c.path, {})!.value as unknown as { value: number }).value;
      const have = parseFloat(got[i]!);
      return { c, d: Number.isNaN(have) ? Infinity : Math.abs(have - want), got: got[i]!, want };
    });
  }

  describe.each(ENGINES)("%s", (engine) => {
    it(`each token computes within ${PX_TOLERANCE} of the value the model resolved`, async () => {
      const results = await measure(engine);
      const byFn = new Map<string, Row>();
      for (const { c, d } of results) {
        const key = c.note === undefined ? c.fn : `${c.fn} (${c.note})`;
        const row = byFn.get(key) ?? { fn: key, engine, n: 0, max: 0, clip: 0, unit: "px" as const, exception: 0 };
        byFn.set(key, row);
        row.n++;
        row.max = Math.max(row.max, d);
      }
      byFn.forEach(note);
      expect(results.filter((r) => !(r.d <= PX_TOLERANCE)).map((r) => `${r.c.path} (${r.c.fn}): engine ${r.c.prop} ${JSON.stringify(r.got)} vs model ${r.want}`)).toEqual([]);
    });
  });
});

afterAll(() => {
  const fns = [...new Set(rows.map((r) => `${r.fn} (${r.unit})`))];
  const cell = (fn: string, engine: Engine): string => {
    const r = rows.find((x) => `${x.fn} (${x.unit})` === fn && x.engine === engine);
    return r === undefined ? "-" : `${r.max.toFixed(r.unit === "px" ? 4 : 4)}${r.unit === "ΔE" ? ` (painted vs mapped: ${r.clip} levels${r.exception > 0 ? `, ${r.exception} in exception` : ""})` : ""} n=${r.n}`;
  };
  console.log(["| function | " + ENGINES.join(" | ") + " |", "|---|" + ENGINES.map(() => "---|").join(""), ...fns.map((f) => `| ${f} | ${ENGINES.map((e) => cell(f, e)).join(" | ")} |`)].join("\n"));
});
