// The WebKit half of the padding guard (ADR 0003 decision 4, "The guard and its removal"; open point 4). It times the same sets as the printer test in refract-css (`test/padding-guard.test.ts`: P1 step 12's `ladder` and `hue01`) with padding on and
// off, on the sheets the library builds, and REPORTS the gain; it gates nothing and exits 0 whatever the numbers say. Run it against each new Playwright WebKit: when two consecutive releases show padding gaining less than 1 ms on Diffract's size
// flip, the default turns off (`pad` stays) in the next minor. This script times a synthetic theme (150 colour tokens per mode, re-declared by that mode, one length token per mode, 4000 elements reading them), not Diffract's, so its gain is a signal to look
// at Diffract's flip, not the number the rule names.
//
//   pnpm --filter @theme-registry/browser-tests padding:timing [-- --engine=webkit --pages=7 --reps=15]
//
// Per set and flip: a fresh page per run; the root's mode attribute is set and the layout flushed (`offsetHeight`), timed with `performance.now()`. The first flip of a page is the "first-ever" cell, the batch average the "hot" cell; each cell
// is the median over the pages. WebKit's clock is whole milliseconds, so the first-ever cell (one flip) reads on that grain, while the hot cell is a batch of flips timed as one interval and divided, so it resolves a fraction of a millisecond. The sets are P1 step 12's (flip-lab), exported by `@theme-registry/theme-fixtures` and read by the printer test too.
import { build } from "@theme-registry/refract/build";
import { css } from "@theme-registry/refract-css";
import { PADDING_SETS } from "@theme-registry/theme-fixtures";
import { ENGINES, withPage } from "../src/index.ts";
import type { Engine } from "../src/index.ts";

const SETS: Record<string, Record<string, string[]>> = Object.fromEntries(Object.entries(PADDING_SETS).map(([n, set]) => [n, Object.fromEntries(Object.entries(set).map(([m, v]) => [m, [...v]]))]));

const arg = (name: string, fallback: string): string => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const engine = arg("engine", "webkit") as Engine;
const PAGES = Number(arg("pages", "7"));
const REPS = Number(arg("reps", "15"));
const COLOURS = 150;
const NODES = 4000;

/** A theme over the modes: every non-theme mode re-declares all the colour tokens (a different hue per value) and one length token; `pad` is set on every non-theme mode. */
function themeOf(modes: Record<string, string[]>, pad: boolean): Record<string, unknown> {
  const hues = (n: number): number => (n * 37) % 360;
  const colors: Record<string, unknown> = {};
  // a token varies by one mode (two modes in one table need a combination entry): COLOURS tokens per mode
  for (const [m, values] of Object.entries(modes))
    for (let i = 0; i < COLOURS; i++)
      colors[`${m}${i}`] = { base: `oklch(${0.5 + (i % 5) / 20} 0.1 ${hues(i)})`, modes: { [m]: Object.fromEntries(values.slice(1).map((v, k) => [v, `oklch(${0.5 + (i % 5) / 20} 0.1 ${hues(i + k + 1)})`])) } };
  const gutters: Record<string, unknown> = {};
  for (const [m, values] of Object.entries(modes)) if (m !== "theme") gutters[m] = { base: 8, modes: { [m]: Object.fromEntries(values.slice(1).map((v, i) => [v, 8 + 2 * (i + 1)])) } };
  return { format: 2, modes: Object.fromEntries(Object.entries(modes).map(([m, values]) => [m, { values, ...(m !== "theme" && { pad }) }])), colors, layout: { gutters } };
}
async function sheetOf(modes: Record<string, string[]>, pad: boolean): Promise<string> {
  const r = await build(themeOf(modes, pad) as never, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  const errors = r.messages.filter((m) => m.level === "error");
  if (errors.length > 0) throw new Error(`the timing theme did not build: ${errors.map((m) => m.problem).join("; ")}`);
  return (r.outputs["css"] as Record<string, string>)["theme.css"]!;
}
const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const ms = (x: number): string => x.toFixed(1).padStart(6);

/** Per page: the first flip and the median of the rest, for one mode flipped from its default to its second value and back. */
async function time(sheet: string, modes: Record<string, string[]>, mode: string): Promise<{ first: number; hot: number }> {
  const attr = `data-df-${mode}`;
  const [from, to] = [modes[mode]![0]!, modes[mode]![1]!];
  const names = Object.keys(modes);
  const length = names.find((m) => m !== "theme")!;
  const nodes = Array.from({ length: NODES }, (_, i) => `<div style="background-color:var(--df-colors-${names[i % names.length]}${i % COLOURS});padding-left:var(--df-layout-gutters-${length})">x</div>`).join("");
  const page = `<!doctype html><html><head><meta charset="utf-8"><style>${sheet}*{transition:none!important}</style></head><body>${nodes}</body></html>`;
  const firsts: number[] = [], hots: number[] = [];
  for (let p = 0; p < PAGES; p++) {
    const one = await withPage(engine, page, (pg) =>
      pg.evaluate(([a, f, t, reps]) => {
        const root = document.documentElement;
        const flip = (v: string): number => {
          const t0 = performance.now();
          root.setAttribute(a as string, v);
          void root.offsetHeight;
          return performance.now() - t0;
        };
        flip(f as string); // the attribute is set once, so the next flip changes a value
        const first = flip(t as string); // first-ever: one flip, read on the clock's own grain
        // hot: a batch of flips timed as one interval and divided, so a clock of whole milliseconds still resolves a fraction of one
        const t0 = performance.now();
        for (let i = 0; i < (reps as number); i++) {
          root.setAttribute(a as string, i % 2 === 0 ? (f as string) : (t as string));
          void root.offsetHeight;
        }
        return { first, hot: (performance.now() - t0) / (reps as number) };
      }, [attr, from, to, REPS] as const),
    );
    firsts.push(one.first);
    hots.push(one.hot);
  }
  return { first: median(firsts), hot: median(hots) };
}

if (!ENGINES.includes(engine)) throw new Error(`--engine is one of ${ENGINES.join(", ")}`);
console.log(`padding timing, ${engine}, ${PAGES} pages x ${REPS} flips, ${NODES} elements, ${COLOURS} colour tokens per mode (a report, not a gate)\n`);
console.log("set     flip (default -> second)      padding off: first / hot ms    padding on: first / hot ms    gain (hot)");
for (const [name, modes] of Object.entries(SETS)) {
  const [off, on] = [await sheetOf(modes, false), await sheetOf(modes, true)];
  for (const mode of Object.keys(modes)) {
    const a = await time(off, modes, mode);
    const b = await time(on, modes, mode);
    const note = mode === "theme" ? "  (never padded: a control)" : "";
    console.log(`${name.padEnd(7)} ${`${mode}: ${modes[mode]![0]} -> ${modes[mode]![1]}`.padEnd(29)} ${ms(a.first)} / ${ms(a.hot)}            ${ms(b.first)} / ${ms(b.hot)}           ${ms(a.hot - b.hot)}${note}`);
  }
}
