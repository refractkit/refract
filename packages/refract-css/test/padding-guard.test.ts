// M1.T4.S11 part 1, item 4 (ADR 0003 decision 4, "The guard and its removal"; open point 4): the printer half of the padding guard. P1 step 12's `ladder` and `hue01` sets (flip-lab.mjs: `LADDER_MODES`, and 0.1's nine hues) become a test of what the printer
// prints per value: the count of lines, their names, that appending a value changes nothing and that inserting one renumbers the values after it. The WebKit half (the timing of the same sets, which reports the gain and gates nothing) is
// `packages/browser-tests/scripts/padding-timing.ts`, documented in that package's README.
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { PADDING_SETS } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

const SETS: Record<string, Record<string, string[]>> = Object.fromEntries(Object.entries(PADDING_SETS).map(([n, set]) => [n, Object.fromEntries(Object.entries(set).map(([m, v]) => [m, [...v]]))]));
const LADDER = SETS["ladder"]!;

const PADDING_COMMENT = '/* padding: unread on purpose, see the Refract docs, CSS page "Your CSS and the theme", section "Mode padding" */';
type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A theme over the modes: the theme mode (when there is one) has colour tables only; every other mode has one length token its values change, which makes the mode padded by default (a non-colour token on a user-flipped mode, Q793). */
function themeOf(modes: Record<string, string[]>, extra: Record<string, R> = {}): R {
  const colors: R = { ink: modes["theme"] === undefined ? "#111111" : { base: "#111111", modes: { theme: { [modes["theme"][1]!]: "#eeeeee" } } } };
  const gutters: R = {};
  for (const [m, values] of Object.entries(modes)) {
    if (m === "theme") continue;
    gutters[m] = { base: 8, modes: { [m]: Object.fromEntries(values.slice(1).map((v, i) => [v, 8 + 2 * (i + 1)])) } };
  }
  return { format: 2, modes: Object.fromEntries(Object.entries(modes).map(([m, values]) => [m, { values, ...extra[m] }])), colors, layout: { gutters } };
}
const run = async (theme: R) => {
  const r = await build(theme, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  return { r, file: (r.outputs["css"]?.["theme.css"] ?? "") as string };
};
/** The tokens layer's rules by selector, as their declarations (the `@media` bound blocks keep their own selector and are overwritten by nothing here: no mode of these sets is bound). */
function blocks(file: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  postcss.parse(file).walkRules((rule) => {
    out.set(rule.selector, rule.nodes.map((n) => n.toString()));
  });
  return out;
}
const padOf = (b: Map<string, string[]>, mode: string, value: string): string[] => (b.get(`[data-df-${mode}="${value}"]`) ?? []).filter((d) => d.includes("_pad-") || d.includes("padding:"));
/** What the block of `value` should carry, by ADR 0003 decision 4: the default is index 0, the others follow in registry order; index k is the comment and `--df-_pad-<mode>-1 … -k: 0`. */
const expectedPad = (mode: string, k: number): string[] => (k === 0 ? [] : [PADDING_COMMENT, ...Array.from({ length: k }, (_, i) => `--df-_pad-${mode}-${i + 1}: 0`)]);
const ordered = (values: string[], def: string): string[] => [def, ...values.filter((v) => v !== def)];

describe.each(Object.entries(SETS))("the %s set: the padding lines per value (ADR 0003 decision 4)", (_name, modes) => {
  const padded = Object.keys(modes).filter((m) => m !== "theme");
  it("builds with no error, pads every mode with a non-colour token and never the theme mode", async () => {
    const { r, file } = await run(themeOf(modes));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    for (const m of Object.keys(modes)) expect(r.summary!.modes[m]).toMatchObject({ padded: m !== "theme" });
    for (const m of padded) expect(r.summary!.modes[m]).toMatchObject({ why: "non-colour", nonColourTokens: [`layout.gutters.${m}`] });
    if (modes["theme"] !== undefined) expect(file).not.toMatch(/_pad-theme/);
  });
  it("the value at index k carries the comment and k lines, named --<prefix>-_pad-<mode>-1 to -k, each 0; the default (index 0) and the root carry none; the lines add to n(n-1)/2 per mode", async () => {
    const { r, file } = await run(themeOf(modes));
    const b = blocks(file);
    for (const m of padded) {
      const values = modes[m]!;
      values.forEach((v, k) => expect(padOf(b, m, v), `${m}=${v}`).toEqual(expectedPad(m, k)));
      expect(b.get(":root")!.filter((d) => d.includes(`_pad-${m}-`))).toEqual([]);
      const lines = values.reduce((n, v) => n + padOf(b, m, v).filter((d) => d.includes("_pad-")).length, 0);
      expect(lines, m).toBe((values.length * (values.length - 1)) / 2);
      expect(r.summary!.modes[m]!.padLines).toBe(lines);
    }
    // the printed names are the ones core's padName gives, and no other custom property carries the prefix
    const names = new Set([...file.matchAll(/--df-_pad-[a-z0-9-]+(?=:)/g)].map((x) => x[0]));
    expect([...names].sort()).toEqual(padded.flatMap((m) => Array.from({ length: modes[m]!.length - 1 }, (_, i) => `--df-_pad-${m}-${i + 1}`)).sort());
  });
  it("a default that is not the first value is index 0 and the others follow in registry order", async () => {
    const m = padded[0]!;
    const values = modes[m]!;
    const def = values[values.length - 1]!;
    const { file } = await run(themeOf(modes, { [m]: { default: def } }));
    const b = blocks(file);
    ordered(values, def).forEach((v, k) => expect(padOf(b, m, v), `${m}=${v}`).toEqual(expectedPad(m, k)));
  });
  it("appending a value changes nothing for the values before it, and adds the new value's own lines", async () => {
    for (const m of padded) {
      const before = blocks((await run(themeOf(modes))).file);
      const after = blocks((await run(themeOf({ ...modes, [m]: [...modes[m]!, "appended"] }))).file);
      for (const v of modes[m]!) expect(padOf(after, m, v), `${m}=${v}`).toEqual(padOf(before, m, v));
      expect(padOf(after, m, "appended")).toEqual(expectedPad(m, modes[m]!.length));
    }
  });
  it("inserting a value renumbers the values after it (each gets the index of its new place), and not the ones before", async () => {
    for (const m of padded) {
      const values = modes[m]!;
      const before = blocks((await run(themeOf(modes))).file);
      const at = 1; // after the default: every other value moves one place down
      const inserted = [...values.slice(0, at), "inserted", ...values.slice(at)];
      const after = blocks((await run(themeOf({ ...modes, [m]: inserted }))).file);
      inserted.forEach((v, k) => expect(padOf(after, m, v), `${m}=${v}`).toEqual(expectedPad(m, k)));
      expect(padOf(after, m, values[0]!)).toEqual(padOf(before, m, values[0]!)); // the default stays index 0
      for (const v of values.slice(1)) expect(padOf(after, m, v).length, `${m}=${v} gains a line`).toBe(padOf(before, m, v).length + 1);
    }
  });
  it("pad: false removes every line of the mode and pad: true pads a mode with colour tokens only", async () => {
    const m = padded[0]!;
    const off = await run(themeOf(modes, { [m]: { pad: false } }));
    expect(off.file).not.toContain(`_pad-${m}-`);
    expect(off.r.summary!.modes[m]).toMatchObject({ padded: false });
    const colourOnly = await run({ format: 2, modes: { [m]: modes[m]! }, colors: { ink: { base: "#111111", modes: { [m]: Object.fromEntries(modes[m]!.slice(1).map((v, i) => [v, `#22${i}222`])) } } } });
    expect(colourOnly.file).not.toContain("_pad-");
    const on = await run({ format: 2, modes: { [m]: { values: modes[m]!, pad: true } }, colors: { ink: { base: "#111111", modes: { [m]: Object.fromEntries(modes[m]!.slice(1).map((v, i) => [v, `#22${i}222`])) } } } });
    const b = blocks(on.file);
    modes[m]!.forEach((v, k) => expect(padOf(b, m, v)).toEqual(expectedPad(m, k)));
    expect(on.r.summary!.modes[m]).toMatchObject({ padded: true, why: "pad" });
  });
});

describe("a bound value's block carries its padding too (the guard prints it wherever a value is set)", () => {
  it("the hue mode bound to a media query repeats the bound value's padding inside the @media rule, at the same index", async () => {
    const hue = LADDER["hue"]!;
    const theme = themeOf({ hue }, { hue: { bind: { red: "(prefers-contrast: more)" } } });
    const { r, file } = await run(theme);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const media = postcss.parse(file).toString().match(/@media \(prefers-contrast: more\) \{[\s\S]*?\n {4}\}/)![0];
    expect(media).toContain(`${PADDING_COMMENT}\n      --df-_pad-hue-1: 0;`); // red is index 1
    expect(media).not.toContain("--df-_pad-hue-2");
  });
});
