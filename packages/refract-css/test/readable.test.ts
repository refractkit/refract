// M1.T6.S19 (step 189): the `readable` option (ADR 0010 "Readable print", ADR 0003 decision 4, Q1043, R-BAR-3): after each declaration whose value is an expression, a comment with the value it resolves to in that block at the other modes' defaults.
import { pathToFileURL } from "node:url";
import postcss from "postcss";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { alpha, ref, tokens } from "@theme-registry/refract";
import { golden } from "@theme-registry/theme-fixtures";
import { css, EXPRESSION } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const run = async (theme: R, adapter: R = {}, prefix = "df", config: R = {}) => {
  const r = await build(theme as never, { prefix, adapters: [{ use: "css", ...adapter }], ...config } as never, { adapters: { css }, ...(config["themes"] !== undefined && { theme: "main" }) } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return (r.outputs["css"] ?? {}) as Record<string, string>;
};
/** What `readable` adds, and nothing else: a trailing ` /* = … *\/` or ` /* ≈ … *\/` on a declaration line. */
const stripNotes = (text: string): string => text.replace(/ \/\* [=≈] [^\n]*? \*\//g, "");
const NOTE = /\/\* [=≈] [^\n]*? \*\//;
/** The block of a selector: its text between the braces (the selector is written once in the file). */
const blockOf = (file: string, selector: string): string => {
  const at = file.indexOf(`${selector} {`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return file.slice(at, file.indexOf("\n  }", at));
};
const lineOf = (text: string, name: string): string => text.split("\n").find((l) => l.trim().startsWith(`${name}:`)) ?? "";

/** A theme that prints every form the adapter writes as an expression: a live px scale (multiples) and a live rounded one, a live colour ladder and a derivation, toggles over colour, keyword and length (tokens and part declarations), a join with a token, a brand mode, a media-bound mode, an island. */
const fixture = (): R => ({
  format: 2,
  modes: {
    theme: { values: ["light", "dark"], scheme: { light: "light", dark: "dark" } },
    tone: ["a", "b"],
    contrast: { values: ["normal", "more"], bind: { more: "(prefers-contrast: more)" } },
  },
  colors: {
    brand: { ladder: "#6d28d9", live: true },
    accent: { base: ref("colors.brand"), glow: alpha("colors.brand", 0.3) },
    surface: ["#ffffff", "#0e1117"],
    ink: ["#0e1117", "#f4f4f5"],
    link: ref("colors.ink"),
    border: { base: "#d4d4d8", modes: { theme: { dark: "#3f3f46" }, contrast: { more: ["#000000", "#ffffff"] } } },
    tone: { base: "#ff0000", modes: { theme: { dark: { base: "#00ff00", modes: { tone: { b: "#ffff00" } } } }, tone: { b: "#0000ff" } } },
  },
  layout: {
    spacing: { base: 4, scale: { sm: 2, md: 4 }, live: true },
    sizes: { base: 240, scale: { curve: "modular", ratio: "perfect-fifth", steps: ["xs", "sm", "md", "lg", "xl"], anchor: "md", precision: 0 }, live: true, page: "min(100%, 72rem)", prose: "clamp(20rem, 50%, 40rem)" },
    gutters: { base: 16, modes: { size: { sm: { base: 8, modes: { dense: { true: 6 } } } }, dense: { true: 4 } } },
  },
  components: {
    card: {
      css: { display: "block", background: ref("colors.surface"), padding: ref("layout.spacing.md"), marginInlineStart: tokens`calc(-1 * ${ref("layout.spacing.sm")})`, gap: 12 },
      when: [
        { if: { mode: { theme: "dark" } }, css: { display: "grid", background: ref("colors.ink"), outlineColor: "blue" } },
        { if: { mode: { dense: true } }, css: { padding: ref("layout.spacing.sm"), gap: 8 } },
      ],
    },
  },
  brands: { ocean: { colors: { brand: "#0369a1" } } },
});
const island = (): R => ({ extends: fixture(), layout: { gutters: { base: 20 } } });
const built = async (adapter: R = {}): Promise<Record<string, string>> => {
  const main = fixture();
  return run(main, { readable: true, ...adapter }, "df", { themes: [{ name: "main", theme: main }, { name: "isle", theme: island(), route: "island" }] });
};
const builtOff = async (): Promise<Record<string, string>> => {
  const main = fixture();
  return run(main, {}, "df", { themes: [{ name: "main", theme: main }, { name: "isle", theme: island(), route: "island" }] });
};

describe("readable off (the default)", () => {
  it("prints the golden's files byte for byte as `readable: false` and as no option, with no comment", async () => {
    const theme = await load("theme", "theme.ts");
    const none = await run(theme, { forcedColors: true, files: "components" });
    const off = await run(theme, { forcedColors: true, files: "components", readable: false });
    expect(Object.keys(off)).toEqual(Object.keys(none));
    for (const [path, text] of Object.entries(none)) expect(off[path], path).toBe(text);
    for (const [path, text] of Object.entries(none)) if (path.endsWith(".css")) expect(text, path).not.toMatch(NOTE);
  });
  it("readable adds only the comments: stripped, every css file is byte for byte the off file (the golden and the fixture with its island)", async () => {
    const theme = await load("theme", "theme.ts");
    const off = await run(theme, { forcedColors: true, files: "components" });
    const on = await run(theme, { forcedColors: true, files: "components", readable: true });
    for (const path of Object.keys(off).filter((p) => p.endsWith(".css"))) {
      expect(on[path], path).not.toBe(off[path]);
      expect(stripNotes(on[path]!), path).toBe(off[path]);
    }
    const fOff = await builtOff();
    const fOn = await built();
    for (const path of Object.keys(fOff).filter((p) => p.endsWith(".css"))) expect(stripNotes(fOn[path]!), path).toBe(fOff[path]);
  });
});

describe("a live scale step (`≈`: computed from a live seed)", () => {
  it("prints its value after the semicolon, in the slot's unit", async () => {
    const file = (await built())["theme.css"]!;
    expect(file).toContain("--df-spacing-md: calc(var(--df-spacing) * 4); /* ≈ 16px */");
    expect(file).toContain("--df-spacing-sm: calc(var(--df-spacing) * 2); /* ≈ 8px */");
    expect(file).toContain("--df-sizes-lg: calc(round(calc(var(--df-sizes-px) * pow(var(--df-sizes-ratio), 1)), 1) * 1px); /* ≈ 360px */");
    // a plain value gets none
    expect(lineOf(file, "--df-spacing")).not.toMatch(NOTE);
  });
  it("a rem slot prints in rem", async () => {
    const file = (await run({ format: 2, layout: { spacing: { unit: "rem", base: 4, scale: { sm: 2, md: 4 }, live: true } } }, { readable: true }))["theme.css"]!;
    expect(file).toContain("--df-spacing-md: calc(var(--df-spacing) * 4); /* ≈ 1rem */");
  });
  it("a live colour derivation prints the colour as the sheet prints colours", async () => {
    const file = (await built())["theme.css"]!;
    expect(lineOf(file, "--df-color-accent-glow")).toBe("    --df-color-accent-glow: oklch(from var(--df-color-brand) l c h / 0.3); /* ≈ oklch(0.4907 0.2412 292.5809 / 0.3) */");
    expect(lineOf(file, "--df-color-brand-500")).toMatch(/^ {4}--df-color-brand-500: oklch\(from var\(--df-color-brand\) 65\.3709% c h\); \/\* ≈ oklch\(0\.6537 0\.2034 292\.5809\) \*\/$/);
  });
  it("minify prints no comment", async () => {
    const file = (await run({ format: 2, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 }, live: true } } }, { readable: true, minify: true }))["theme.css"]!;
    expect(file).not.toContain("/*");
  });
  it("css-data.json gives a live rounded step in its slot's unit (a deliberate change: it said `= 240`, a bare number)", async () => {
    const data = JSON.parse((await built())["css-data.json"]!) as { properties: { name: string; description: { value: string } }[] };
    const md = data.properties.find((p) => p.name === "--df-sizes-md")!;
    expect(md.description.value).toContain("= `240px`");
    const rem = JSON.parse((await run({ format: 2, layout: { spacing: { unit: "rem", base: 4, scale: { sm: 2, md: 4 }, live: true } } }))["css-data.json"]!) as typeof data;
    expect(rem.properties.find((p) => p.name === "--df-spacing-md")!.description.value).toContain("= `1rem`");
  });
});

describe("a toggle expression (`=`)", () => {
  const theme = {
    format: 2,
    modes: { theme: { values: ["light", "dark"], scheme: { light: "light", dark: "dark" } }, tone: ["a", "b"] },
    colors: { tone: { base: "#ff0000", modes: { theme: { dark: { base: "#00ff00", modes: { tone: { b: "#ffff00" } } } }, tone: { b: "#0000ff" } } } },
  };
  it("the comment is the value in that block at the other modes' defaults, as an oklch() the sheet prints", async () => {
    const file = (await run(theme, { readable: true }))["theme.css"]!;
    const root = blockOf(file, ":root");
    const dark = blockOf(file, '[data-df-theme="dark"]');
    const toneB = blockOf(file, '[data-df-tone="b"]');
    // in the dark block the tone is its default (a): dark's a, the colour the toggle expression's first leg prints
    expect(lineOf(dark, "--df-color-tone")).toBe("    --df-color-tone: var(--df-tone-a, oklch(0.8664 0.2948 142.4953)) var(--df-tone-b, oklch(0.968 0.211 109.7692)); /* = oklch(0.8664 0.2948 142.4953) */");
    // in tone b's block the theme is its default (light): b's light colour, the first leg of the expression over the theme
    expect(lineOf(toneB, "--df-color-tone")).toBe("    --df-color-tone: var(--df-theme-light, oklch(0.452 0.3132 264.052)) var(--df-theme-dark, oklch(0.968 0.211 109.7692)); /* = oklch(0.452 0.3132 264.052) */");
    // the root holds the plain colour: no expression, no comment; the toggle lines carry none
    expect(lineOf(root, "--df-color-tone")).toBe("    --df-color-tone: oklch(0.628 0.2577 29.2339);");
    expect(root).not.toMatch(NOTE);
  });
  it("a length token toggles too", async () => {
    const file = (await built())["theme.css"]!;
    expect(lineOf(blockOf(file, '[data-df-dense]:not(:where([data-df-dense="false"]))'), "--df-gutter")).toBe("    --df-gutter: var(--df-size-default, 4px) var(--df-size-sm, 6px); /* = 4px */");
  });
  it("a media-bound mode block carries the comments too", async () => {
    const root = postcss.parse((await built())["theme.css"]!);
    let found = 0;
    root.walkAtRules("media", (m) => {
      if (m.params !== "(prefers-contrast: more)") return;
      m.walkDecls("--df-color-border", (d) => {
        found++;
        expect(d.value).toContain("var(--df-theme-light");
        expect(d.next()?.toString()).toBe("/* = oklch(0 0 0) */");
      });
    });
    expect(found).toBe(1);
  });
  it("a brand block carries them (the brand's own seed makes them `≈`)", async () => {
    const file = (await built())["theme.css"]!;
    const ocean = blockOf(file, '[data-df-brand="ocean"]');
    expect(lineOf(ocean, "--df-color-brand-500")).toBe("    --df-color-brand-500: oklch(from var(--df-color-brand) 65.9889% c h); /* ≈ oklch(0.6599 0.1193 242.749) */");
    expect(lineOf(ocean, "--df-color-accent-glow")).toMatch(/\/\* ≈ oklch\(0\.5 0\.1193 242\.749 \/ 0\.3\) \*\/$/);
  });
  it("an island's file (scopeBlock) carries them", async () => {
    const file = (await built())["scopes/isle.css"]!;
    expect(file).toContain("--df-gutter: var(--df-dense-on, 4px) var(--df-dense-off, 20px); /* = 20px */");
    expect(file).toContain("--df-gutter: var(--df-size-default, 20px) var(--df-size-sm, 8px); /* = 20px */");
    expect(file).toMatch(/--df-color-accent-glow: oklch\(from var\(--df-color-brand\) l c h \/ 0\.3\); \/\* ≈ oklch\(/);
  });
});

describe("part toggles (`--_<prefix>-<component>-<part>-<property>`)", () => {
  it("a colour, a keyword and a length each carry the value at the defaults, from the model", async () => {
    const file = (await built())["theme.css"]!;
    expect(lineOf(file, "--_df-card-root-background")).toBe("    --_df-card-root-background: var(--df-theme-light, var(--df-color-surface)) var(--df-theme-dark, var(--df-color-ink)); /* = oklch(1 0 0) */");
    expect(lineOf(file, "--_df-card-root-display")).toBe("    --_df-card-root-display: var(--df-theme-light, block) var(--df-theme-dark, grid); /* = block */");
    // a literal length leaf
    expect(lineOf(file, "--_df-card-root-gap")).toBe("    --_df-card-root-gap: var(--df-dense-on, 8px) var(--df-dense-off, 12px); /* = 12px */");
    // a reference to a live step: `≈`, and exactly 16px
    expect(lineOf(file, "--_df-card-root-padding")).toBe("    --_df-card-root-padding: var(--df-dense-on, var(--df-spacing-sm)) var(--df-dense-off, var(--df-spacing-md)); /* ≈ 16px */");
  });
  it("an on/off mode on plain steps prints exactly 16px, `=`", async () => {
    const dense = {
      format: 2,
      layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } }, gutters: { base: 16, modes: { dense: { true: 8 } } } },
      components: { card: { css: { padding: ref("layout.spacing.md") }, when: [{ if: { mode: { dense: true } }, css: { padding: ref("layout.spacing.sm") } }] } },
    };
    const lines = (await run(dense, { readable: true }))["theme.css"]!.split("\n").filter((l) => /--_df-card-root-padding: /.test(l));
    expect(lines).toEqual(["    --_df-card-root-padding: var(--df-dense-on, var(--df-spacing-sm)) var(--df-dense-off, var(--df-spacing-md)); /* = 16px */"]);
  });
  it("a default leg of `initial` reads `unset`", async () => {
    const file = (await built())["theme.css"]!;
    expect(lineOf(file, "--_df-card-root-outline-color")).toBe("    --_df-card-root-outline-color: var(--df-theme-light, initial) var(--df-theme-dark, blue); /* = unset */");
  });
  it("a join with a token is resolved from the model and folded (`≈` over a live step)", async () => {
    const file = (await built())["theme.css"]!;
    expect(file).toContain("margin-inline-start: calc(-1 * var(--df-spacing-sm)); /* ≈ -8px */");
  });
  it("a join that is a sum, a difference or a quotient folds too; mixed units stay as the substituted text", async () => {
    const theme = {
      format: 2,
      layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } },
      components: { card: { css: { marginInlineStart: tokens`calc(1px + ${ref("layout.spacing.sm")})`, marginInlineEnd: tokens`calc(${ref("layout.spacing.md")} - 1px)`, paddingInline: tokens`calc(${ref("layout.spacing.md")} / 4)`, gap: tokens`calc(1em + ${ref("layout.spacing.sm")})` } } },
    };
    const file = (await run(theme, { readable: true }))["theme.css"]!;
    expect(file).toContain("margin-inline-start: calc(1px + var(--df-spacing-sm)); /* = 9px */");
    expect(file).toContain("margin-inline-end: calc(var(--df-spacing-md) - 1px); /* = 15px */");
    expect(file).toContain("padding-inline: calc(var(--df-spacing-md) / 4); /* = 4px */");
    expect(file).toContain("gap: calc(1em + var(--df-spacing-sm)); /* = calc(1em + 8px) */");
  });
});

describe("a join over a component variable (Q1366, amended)", () => {
  const read = (extra: R) => ({ format: 2, components: extra });
  it("a local reads its default and names it: `= value at --var: default`", async () => {
    const t = read({ slider: { parts: { root: { vars: { from: "0%", to: "10%", gap: "6px" }, css: { width: tokens`calc(${{ local: "to" }} - ${{ local: "from" }})`, insetInlineEnd: tokens`calc(${{ local: "gap" }} / -4)` } } } } });
    const file = (await run(t, { readable: true }))["theme.css"]!;
    expect(file).toContain("width: calc(var(--df-slider-to) - var(--df-slider-from)); /* = 10% at --df-slider-to: 10%, --df-slider-from: 0% */");
    expect(file).toContain("inset-inline-end: calc(var(--df-slider-gap) / -4); /* = -1.5px at --df-slider-gap: 6px */");
  });
  it("the reading part's own declaration wins over another part's", async () => {
    const t = read({ s: { parts: { root: { vars: { to: "1px" } }, thumb: { vars: { to: "5px" }, css: { width: tokens`calc(${{ local: "to" }} * 2)` } } } } });
    expect((await run(t, { readable: true }))["theme.css"]).toContain("width: calc(var(--df-s-to) * 2); /* = 10px at --df-s-to: 5px */");
  });
  it("an axis `$default` that sets the variable wins over the base", async () => {
    const t = read({ av: { axes: { size: { $default: "sm", sm: { vars: { gap: "8px" } }, md: { vars: { gap: "10px" } } } }, parts: { root: { vars: { gap: "6px" }, css: { insetInlineEnd: tokens`calc(${{ local: "gap" }} / -4)` } } } } });
    expect((await run(t, { readable: true }))["theme.css"]).toContain("inset-inline-end: calc(var(--df-av-gap) / -4); /* = -2px at --df-av-gap: 8px */");
  });
  it("an axis default that sets nothing leaves the base", async () => {
    const t = read({ av: { axes: { size: { $default: "xs", xs: {}, md: { vars: { gap: "10px" } } } }, parts: { root: { vars: { gap: "6px" }, css: { insetInlineEnd: tokens`calc(${{ local: "gap" }} / -4)` } } } } });
    expect((await run(t, { readable: true }))["theme.css"]).toContain("/* = -1.5px at --df-av-gap: 6px */");
  });
  it("a variable only a state sets has no value at rest: no note", async () => {
    const t = read({ h: { parts: { root: { states: { hover: { vars: { to: "9px" } } }, css: { width: tokens`calc(${{ local: "to" }} * 2)` } } } } });
    const file = (await run(t, { readable: true }))["theme.css"]!;
    expect(file).toContain("width: calc(var(--df-h-to) * 2);");
    expect(file).not.toMatch(NOTE);
  });
  it("a variable a mode varies has no note (the value depends on the mode)", async () => {
    const t = { format: 2, modes: { tone: ["a", "b"] }, components: { m: { parts: { root: { vars: { to: "1px" }, when: [{ if: { mode: { tone: "b" } }, vars: { to: "3px" } }], css: { width: tokens`calc(${{ local: "to" }} * 2)` } } } } } };
    const file = (await run(t, { readable: true }))["theme.css"]!;
    expect(file).toContain("width: calc(var(--df-m-to) * 2);");
    expect(file).not.toMatch(/--df-m-to\) \* 2\); \/\*/);
  });
  it("a local no part sets is a build error (ref.local-unset), so a read always has a declared default to print", async () => {
    const t = { format: 2, components: { sl: { parts: { root: { vars: { other: "1px" }, css: { width: tokens`calc(${{ local: "to" }} - 1px)` } } } } } };
    const r = await build(t as never, { prefix: "df", adapters: [{ use: "css", readable: true }] } as never, { adapters: { css } } as never);
    expect(r.messages.some((m) => m.code === "ref.local-unset")).toBe(true);
  });
  it("off, the bytes are the notes-stripped readable sheet", async () => {
    const t = read({ slider: { parts: { root: { vars: { from: "0%", to: "10%" }, css: { width: tokens`calc(${{ local: "to" }} - ${{ local: "from" }})`, marginInlineStart: tokens`calc(1px + ${ref("layout.spacing.sm")})` } } } } });
    const theme = { ...t, layout: { spacing: { base: 4, scale: { sm: 2 } } } };
    const on = (await run(theme, { readable: true }))["theme.css"]!;
    expect(on).toMatch(NOTE);
    expect(stripNotes(on)).toBe((await run(theme))["theme.css"]);
  });
});

describe("joins outside a math function, and the folding edges", () => {
  const sheet = async (css: R): Promise<string> => (await run({ format: 2, layout: { spacing: { base: 4, scale: { sm: 2, md: 4 } } }, components: { c: { css } } }, { readable: true }))["theme.css"]!;
  it("a join with a token prints its substituted value whatever the function", async () => {
    const file = await sheet({ gridTemplateColumns: tokens`repeat(7, ${ref("layout.spacing.md")})`, backdropFilter: tokens`blur(${ref("layout.spacing.sm")})`, borderWidth: tokens`0 ${ref("layout.spacing.sm")} ${ref("layout.spacing.sm")} 0` });
    expect(file).toContain("grid-template-columns: repeat(7, var(--df-spacing-md)); /* = repeat(7, 16px) */");
    expect(file).toContain("backdrop-filter: blur(var(--df-spacing-sm)); /* = blur(8px) */");
    expect(file).toContain("border-width: 0 var(--df-spacing-sm) var(--df-spacing-sm) 0; /* = 0 8px 8px 0 */");
  });
  it("every calc of one operation inside the note folds", async () => {
    const file = await sheet({ width: tokens`min(calc(${ref("layout.spacing.sm")} * 2), calc(1px + 1px))` });
    expect(file).toContain("/* = min(16px, 2px) */");
  });
  it("+ and - need white space around them (CSS): calc(x -1px) and calc(x-1px) stay as text", async () => {
    const file = await sheet({ marginInlineStart: tokens`calc(${ref("layout.spacing.sm")} -1px)`, marginInlineEnd: tokens`calc(${ref("layout.spacing.sm")}-1px)`, marginTop: tokens`calc(${ref("layout.spacing.sm")} - -1px)` });
    expect(file).toContain("/* = calc(8px -1px) */");
    expect(file).toContain("/* = calc(8px-1px) */");
    expect(file).toContain("margin-top: calc(var(--df-spacing-sm) - -1px); /* = 9px */");
  });
});

describe("what is not commented", () => {
  const authored = { format: 2, layout: { sizes: { page: "min(100%, 72rem)", prose: "clamp(20rem, 50%, 40rem)", wide: ref("layout.sizes.page") } } };
  it("a CSS string the author wrote, and a lone alias, have no comment", async () => {
    const file = (await run(authored, { readable: true }))["theme.css"]!;
    expect(file).toContain("--df-sizes-page: min(100%, 72rem);\n");
    expect(file).toContain("--df-sizes-prose: clamp(20rem, 50%, 40rem);\n");
    expect(file).toContain("--df-sizes-wide: var(--df-sizes-page);\n");
    expect(file).not.toMatch(NOTE);
  });
});

describe("R-BAR-3: every expression form the adapter prints has a readable form", () => {
  const TOGGLE = /var\(--df-(?:theme|tone|size|dense|contrast|brand)-[a-z0-9-]+,/;
  /** The declarations an author wrote as CSS or aliased: printed as written, so they read as written. */
  const AS_WRITTEN = new Set(["--df-sizes-page", "--df-sizes-prose", "--df-sizes-wide", "--df-color-link"]);
  const check = (path: string, text: string): number => {
    let expressions = 0;
    postcss.parse(text).walkDecls((d) => {
      const isExpression = (EXPRESSION.test(d.value) || TOGGLE.test(d.value)) && !AS_WRITTEN.has(d.prop);
      const next = d.next();
      const note = next?.type === "comment" && /^[=≈] /.test(next.text) ? next.text : undefined;
      // the comment sits on the declaration's own line (Q1043)
      if (note !== undefined) expect(next!.source!.start!.line, `${path}: ${d.prop}`).toBe(d.source!.end!.line);
      expect(note !== undefined, `${path}: ${d.prop}: ${d.value}`).toBe(isExpression);
      if (isExpression) expressions++;
    });
    return expressions;
  };
  it("the fixture: every form in the theme sheet and the island's file; the skips are the as-written declarations", async () => {
    const files = await built();
    expect(Object.keys(files).filter((p) => p.endsWith(".css")).sort()).toEqual(["scopes/isle.css", "theme.css"]);
    const forms = [check("theme.css", files["theme.css"]!), check("scopes/isle.css", files["scopes/isle.css"]!)];
    expect(forms[0]).toBeGreaterThan(60);
    expect(forms[1]).toBeGreaterThan(10);
    // each form of the fixture is in the sheet: multiples, rounded, oklch(from), the three toggle kinds in tokens and parts, a join, `unset`
    const text = files["theme.css"]!;
    for (const form of [/calc\(var\(--df-spacing\) \* 4\)/, /round\(/, /pow\(/, /oklch\(from /, /var\(--df-theme-light, oklch/, /var\(--df-dense-on, 4px\)/, /var\(--df-theme-light, block\)/, /calc\(-1 \* var/, /\/\* = unset \*\//]) expect(text).toMatch(form);
  });
  it("the worked example (theme.css and each component file under files: components), and its single-file form", async () => {
    const theme = await load("theme", "theme.ts");
    const files = await run(theme, { forcedColors: true, files: "components", readable: true });
    const list = Object.entries(files).filter(([p]) => p.endsWith(".css"));
    expect(list.map(([p]) => p).sort()).toEqual(["components/button.css", "theme.css"]);
    let seen = 0;
    for (const [p, text] of list) seen += check(p, text);
    expect(seen).toBeGreaterThan(20);
    expect(files["components/button.css"]).toContain("margin-inline-start: calc(-1 * var(--df-border-width-thin)); /* = -1px */");
    expect(check("theme.css", (await run(theme, { forcedColors: true, readable: true }))["theme.css"]!)).toBeGreaterThan(20);
  });
  it("minify prints no comment and the same bytes as without readable", async () => {
    const min = await built({ minify: true });
    for (const [path, text] of Object.entries(min)) if (path.endsWith(".css")) expect(text, path).not.toMatch(/\/\* [=≈] /);
    const off = await run(fixture(), { minify: true }, "df", { themes: [{ name: "main", theme: fixture() }, { name: "isle", theme: island(), route: "island" }] });
    expect(min["theme.css"]).toBe(off["theme.css"]);
  });
});
