// M1.T8.S3a (step 190a): the starter theme builds clean with the css and json adapters, its output is a drift snapshot, its text is readable, and a child moves it by a seed.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { json } from "@refractkit/json";
import type { RawThemeInput } from "@refractkit/core";
import starter from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R) => {
  const r = await build(theme as never, { prefix: "st", adapters: [{ use: "css" }, { use: "json", meta: true, modes: true }] } as never, { adapters: { css, json } } as never);
  const text = (name: string, file: string) => (r.outputs[name] as Record<string, string> | undefined)?.[file] ?? "";
  return { r, css: text("css", "theme.css"), json: text("json", "theme.json") };
};
const bad = (r: { messages: { level: string }[] }) => r.messages.filter((m) => m.level === "error" || m.level === "warning");

/** WCAG 2 relative luminance and contrast ratio of two sRGB colours given as 0-1 components. */
const lum = ([r, g, b]: number[]) => {
  const l = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b);
};
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
/** The components of a token's value under a theme mode, from the built JSON. The dark entry must exist: no fallback to the base value. */
const colour = (doc: R, path: string, theme: "light" | "dark", sameInDark = false): number[] => {
  const t = doc.tokens[path];
  if (!t) throw new Error(`no token ${path}`);
  if (theme === "light") return t.value.components;
  const dark = (t.values ?? []).find((e: R) => e.in.some((c: R) => c.theme === "dark")); // `modes: true`: a cell equal to the default is in no entry, so a dark value equal to the light one fails here too: a pair is two different values
  if (!dark && sameInDark) return t.value.components; // no entry: the dark value is the default one
  if (!dark) throw new Error(`${path} has no dark entry`);
  return dark.value.components;
};

describe("the starter theme", () => {
  it("builds with the css and json adapters, with no error and no warning", async () => {
    const { r, css: sheet, json: doc } = await run(starter);
    expect(bad(r)).toEqual([]);
    expect(sheet.length).toBeGreaterThan(1000);
    expect(JSON.parse(doc).tokens["colors.brand"]).toBeTruthy();
  });

  it("holds foundations and their utility classes, no components", () => {
    expect(starter).not.toHaveProperty("components");
    expect(starter.utilities).toBe(true);
  });

  it("a child leaves the classes out with `utilities: null`, and an object adds to the starter set, also through a theme between", async () => {
    const classes = async (utilities: unknown) => {
      const { r } = await run({ format: 2, extends: starter, utilities });
      expect(bad(r)).toEqual([]);
      return new Set((r.model?.rules ?? []).flatMap((x) => (x.owner.kind === "utility" ? [x.owner.name!] : [])));
    };
    const all = await classes(undefined);
    expect(all.size).toBe(843);
    expect(await classes(null)).toEqual(new Set());
    expect(await classes({ keep: ["p-lg"] })).toEqual(all);
    const more = await classes({ radii: true, mixins: ["borders.mixins.hairline"] });
    for (const c of all) expect(more.has(c), c).toBe(true);
    for (const c of ["st-rounded-md", "st-borders-hairline"]) expect(more.has(c)).toBe(true);
    const colours = await classes({ spacing: null });
    expect([colours.has("st-p-md"), colours.has("st-hover:bg-brand")]).toEqual([false, true]);
    // two levels up
    const { r } = await run({ format: 2, extends: { format: 2, extends: starter, colors: { brand: "#0a7d5a" } }, utilities: { radii: true } });
    expect(new Set((r.model?.rules ?? []).flatMap((x) => (x.owner.kind === "utility" ? [x.owner.name!] : []))).size).toBe((await classes({ radii: true })).size);
  });

  it("a component with the class of a utility is an error that names both", async () => {
    const { r } = await run({ format: 2, extends: starter, components: { "text-muted": { css: { padding: 3 } } } });
    expect(r.messages.filter((m) => m.level === "error").map((m) => [m.code, m.path])).toEqual([["name.clash", "components.text-muted"]]);
    const out = await run({ format: 2, extends: starter, components: { "text-muted": { css: { padding: 3 } } }, utilities: { colors: { exclude: ["muted"] } } });
    expect(bad(out.r)).toEqual([]);
  });

  it("turns the reduced-motion floor on", async () => {
    expect(starter.globals).toMatchObject({ reducedMotion: true });
    expect((await run(starter)).css).toContain("prefers-reduced-motion: reduce");
  });

  it("drift snapshot: the built theme.css and the JSON tokens match the committed files", async () => {
    const { css: sheet, json: doc } = await run(starter);
    await expect(sheet).toMatchFileSnapshot("./drift/theme.css");
    await expect(doc).toMatchFileSnapshot("./drift/theme.json");
  });

  it("the contrast pairs hold in light and dark, each with its own dark entry", async () => {
    const doc = JSON.parse((await run(starter)).json);
    const pairs: [string, string, number][] = [];
    for (const bg of ["colors.surface", "colors.raised"]) pairs.push(["colors.text", bg, 4.5], ["colors.muted", bg, 4.5], ["colors.accent.text", bg, 4.5], ["colors.border.strong", bg, 3]);
    pairs.push(["colors.accent.on", "colors.accent", 4.5], ["colors.danger.on", "colors.danger", 4.5], ["colors.danger.text", "colors.surface", 4.5]);
    for (const theme of ["light", "dark"] as const) {
      for (const [fg, bg, min] of pairs) {
        expect(ratio(colour(doc, fg, theme), colour(doc, bg, theme)), `${theme} ${fg} on ${bg} (${min}:1)`).toBeGreaterThanOrEqual(min);
      }
    }
  });

  it("Q1065: the text colour of each role reads on its subtle fill, and on the fill's hover and pressed steps, in both modes", async () => {
    const doc = JSON.parse((await run(starter)).json);
    for (const role of ["accent", "danger"]) {
      for (const theme of ["light", "dark"] as const) {
        for (const bg of ["subtle", "subtle-hover", "subtle-pressed"]) {
          const n = ratio(colour(doc, `colors.${role}.text`, theme), colour(doc, `colors.${role}.${bg}`, theme));
          process.stdout.write(`contrast ${role}.text on ${role}.${bg} ${theme}: ${n.toFixed(2)}\n`);
          expect(n, `${theme} ${role}.text on ${role}.${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("the shadow inks are pairs: a dark entry exists", async () => {
    const doc = JSON.parse((await run(starter)).json);
    for (const p of ["colors.shadow.soft", "colors.shadow.medium"]) expect(() => colour(doc, p, "dark")).not.toThrow();
  });

  it("compact sets the spacing base to 3: a child that moves the base alone gets one merge.hidden-base warning, and sets compact too without one", async () => {
    const alone = await run({ format: 2, extends: starter, layout: { spacing: { base: 5 } } });
    expect(alone.r.messages.filter((m) => m.code === "merge.hidden-base" && m.level === "warning")).toHaveLength(1);
    expect(bad(alone.r).filter((m) => (m as R).code !== "merge.hidden-base")).toEqual([]);
    const both = await run({ format: 2, extends: starter, layout: { spacing: { base: 5, modes: { density: { compact: { base: 4 } } } } } });
    expect(bad(both.r)).toEqual([]);
  });

  it("the two mixins used together in a child component print the focus ring and its forced-colors rule", async () => {
    const { r, css: sheet } = await run({ format: 2, extends: starter, components: { box: { element: "div", use: ["borders.mixins.hairline", "borders.mixins.focus-ring"] } } });
    expect(bad(r)).toEqual([]);
    expect(sheet).toMatch(/\.st-box:where\(:focus-visible\) \{[^}]*outline-width: var\(--st-border-width-focus\);[^}]*outline-color: var\(--st-color-accent\)/);
    expect(sheet).toMatch(/@media \(forced-colors: active\) \{\s*\.st-box:where\(:focus-visible\) \{\s*outline-color: Highlight/);
    expect(sheet).toMatch(/border-color: var\(--st-color-border\)/);
  });

  it("a typed child, written without casts, builds clean", async () => {
    const child = { format: 2, extends: starter, colors: { brand: "#e8590c" } } satisfies RawThemeInput;
    const { r } = await run(child);
    expect(bad(r)).toEqual([]);
  });

  // Q1056, Q1062: `on` is picked over the role's base, hover and pressed, the base first. Per brand, what is expected: the resting state (the base) reads at AA in both modes,
  // and where hover or pressed cannot, the build names the state and the mode in a `value.contrast-low` note. A change in any line shows here.
  const EXPECT: { brand?: string; low: string | null }[] = [
    { low: null }, // the starter's own brand reads on every state in both modes
    { brand: "#e8590c", low: "on over[1] (theme: light)" }, // orange: black at rest (5.63), pressed 2.40
    { brand: "oklch(60% 0.16 150)", low: "on over[1] (theme: light)" }, // green: black at rest (5.44), pressed 2.45
    { brand: "#111111", low: "on over[1] (theme: dark)" }, // near-black: the dark accent is a light step, pressed lighter still
  ];
  for (const { brand, low } of EXPECT) {
    it(`Q1056: accent.on over the accent's states, ${brand ?? "the starter's brand"}`, async () => {
      const theme = brand === undefined ? starter : { format: 2, extends: starter, colors: { brand } };
      const built = await run(theme);
      const doc = JSON.parse(built.json);
      const out: string[] = [];
      for (const mode of ["light", "dark"] as const) {
        const on = colour(doc, "colors.accent.on", mode, true);
        // the resting state always reads at AA
        expect(ratio(on, colour(doc, "colors.accent", mode)), `${mode} rest`).toBeGreaterThanOrEqual(4.5);
        for (const bg of ["colors.accent.hover", "colors.accent.pressed"]) out.push(`${mode} ${bg} ${ratio(on, colour(doc, bg, mode)).toFixed(2)}`);
      }
      const notes = built.r.messages.filter((m) => m.code === "value.contrast-low" && m.path === "colors.accent.on");
      if (low === null) {
        expect(notes, out.join("; ")).toEqual([]);
        expect(out.filter((l) => Number(l.split(" ").pop()) < 4.5)).toEqual([]);
      } else {
        expect(notes).toHaveLength(1);
        expect(notes[0]!.problem).toContain(low);
      }
    });
  }

  it("Q1056: danger.on reads on the danger role's base, hover and pressed in both modes", async () => {
    const built = await run(starter);
    const doc = JSON.parse(built.json);
    for (const mode of ["light", "dark"] as const) {
      const on = colour(doc, "colors.danger.on", mode);
      for (const bg of ["colors.danger", "colors.danger.hover", "colors.danger.pressed"]) expect(ratio(on, colour(doc, bg, mode)), `${mode} ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(built.r.messages.filter((m) => m.code === "value.contrast-low")).toEqual([]);
  });

  it("a child that moves the brand seed builds clean, and the accent and the neutral change", async () => {
    const base = await run(starter);
    const child = await run({ format: 2, extends: starter, colors: { brand: { ladder: "oklch(60% 0.16 150)" } } });
    expect(bad(child.r), JSON.stringify(bad(child.r))).toEqual([]);
    const a = JSON.parse(base.json).tokens;
    const b = JSON.parse(child.json).tokens;
    expect(b["colors.accent"]).not.toEqual(a["colors.accent"]);
    expect(b["colors.neutral.500"]).not.toEqual(a["colors.neutral.500"]);
  });
});
