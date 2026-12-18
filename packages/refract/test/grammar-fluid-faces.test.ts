// M1.T1.S15: `fluid`, `typography.fontFaces`, and the length and time strings (A0002 decisions 6 and 9; step 77).
import { Ajv2020 } from "ajv/dist/2020.js";
import { describe, expect, it } from "vitest";
import { golden } from "@theme-registry/theme-fixtures";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { RawTheme, RawThemeJson } from "../src/subsystems/index";
import type { RawTheme as RawThemeType } from "../src/core/types/index";
import { checkShape, emitJsonSchema, emitTs } from "../src/core/schema/index";

const theme = (o: object) => ({ format: 2, ...o });
const errors = (node: typeof RawTheme, d: unknown) => checkShape(node, d).filter((m) => m.level === "error");
const validate = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawThemeJson));
const validateTs = new Ajv2020({ strict: true, allErrors: true }).compile(emitJsonSchema(RawTheme));
const ref = (path: string) => ({ ref: path });
const type = (d: unknown) => errors(RawTheme, d);

/** Accepted by the TS check, the JSON check and Ajv. */
const pass = (d: unknown) => {
  expect(errors(RawTheme, d)).toEqual([]);
  expect(errors(RawThemeJson, d)).toEqual([]);
  expect(validate(d)).toBe(true);
  expect(validateTs(d)).toBe(true);
};
/** Rejected with a fix by both checks; `carried`: Ajv rejects it too (false: a `refine` rule, which JSON Schema can't carry). */
const fail = (d: unknown, carried = true) => {
  const ms = errors(RawTheme, d);
  expect(ms.length).toBeGreaterThan(0);
  for (const m of ms) expect(m.fix, `${m.path}: ${m.problem}`).toBeTruthy();
  expect(errors(RawThemeJson, d).length).toBeGreaterThan(0);
  expect(validate(d)).toBe(!carried);
  return ms;
};
const text = (ms: { problem: string; fix?: string }[]) => ms.map((m) => `${m.problem} / ${m.fix}`).join("\n");
const font = (fontFaces: unknown) => theme({ typography: { fontFaces } });
const fs = (fluid: unknown) => theme({ typography: { fontSize: { base: 16, scale: "major-third", fluid } } });
const sp = (fluid: unknown) => theme({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, fluid } } });

describe("1. accepted", () => {
  it("the two ADR examples", () => {
    pass(theme({ typography: { fontSize: { base: 16, scale: "major-third", fluid: { to: "xl", base: 20, ratio: "perfect-fourth" } } } }));
    pass(theme({ layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, fluid: { to: "xl", base: 5 } } } }));
  });
  it("every field, a width, and a container range", () => {
    pass(fs({ from: "sm", to: "xl", base: 20, ratio: 1.3, follow: "viewport" }));
    pass(fs({ from: 320, to: "1200px", base: 20 }));
    pass(fs({ from: "20rem", to: "75rem", ratio: 1.3 }));
    pass(sp({ follow: "container", from: "@card/sm", to: "@card/lg", base: 5 }));
    pass(sp({ follow: "container", from: 320, to: "800px", base: 5 }));
  });
  it("fluid on every scaled length slot, and in a mode entry", () => {
    pass(theme({ borders: { width: { base: 1, scale: 1.5, fluid: { to: "xl", base: 2 } }, radius: { base: 4, fluid: { to: "lg", base: 6 } } } }));
    pass(theme({ layout: { gutters: { base: 16, fluid: { base: 24 } } }, effects: { blur: { base: 4, fluid: { to: "xl", base: 8 } } } }));
    pass(theme({ layout: { spacing: { base: 4, scale: 1.5, modes: { density: { compact: { base: 3, fluid: { to: "xl", base: 4 } } } } } } }));
  });
  it("the one-token form: a role between two steps", () => {
    pass(theme({ layout: { spacing: { base: 4, scale: { md: 4, "2xl": 12 }, hero: { ref: "layout.spacing.md", fluid: { to: "xl", value: ref("layout.spacing.2xl") } } } } }));
    pass(theme({ layout: { spacing: { base: 4, hero: { base: { ref: "layout.spacing.md", fluid: { to: "xl", value: { ref: "layout.spacing.2xl" } } } } } } }));
    pass(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { from: "sm", to: "xl", value: { ref: "layout.spacing.2xl" } } } } }));
    pass(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { follow: "container", from: "@card/sm", to: "@card/lg", value: { ref: "layout.spacing.2xl" } } } } }));
  });
  it("fluid: null in a child theme", () => {
    expect(checkShape(RawTheme.partial(), { format: 2, typography: { fontSize: { fluid: null } } })).toEqual([]);
    expect(checkShape(RawTheme.partial(), { format: 2, layout: { spacing: { fluid: { to: "xl" } } } })).toEqual([]);
  });
  it("fontFaces, the four forms", () => {
    pass(font({ Inter: "/fonts/inter-var.woff2" }));
    pass(font({ Inter: { src: "/fonts/inter.woff2", weight: 400, style: "italic", stretch: "75% 125%", display: "swap", unicodeRange: "U+0000-00FF", preload: true } }));
    pass(font({ Inter: [{ src: "/fonts/inter-400.woff2", weight: 400 }, { src: ["https://cdn.example/inter-700.woff2", "data:font/woff2;base64,AAAA"], weight: 700 }] }));
    pass(font({ "Source Sans 3": { faces: [{ src: "/fonts/ss.woff2" }], fallback: { local: "Arial", sizeAdjust: "105%", ascentOverride: "90%", descentOverride: "22.5%", lineGapOverride: "0%" } } }));
    pass(font({ Inter: { faces: "/fonts/a.woff2", fallback: { local: "Arial" } }, Mono: { faces: { src: "/m.woff2" }, fallback: { local: "Courier New" } } }));
  });
  it("a variable font range and a fallback on a face", () => {
    pass(font({ Inter: { src: "/fonts/inter-var.woff2", weight: "100 900", style: "oblique 10deg", fallback: { local: "Arial", sizeAdjust: "107%" } } }));
  });
  it("a family may be null in a child theme", () => {
    expect(checkShape(RawTheme.partial(), { format: 2, typography: { fontFaces: { Inter: null, Mono: "/m.woff2" } } })).toEqual([]);
  });
  it("lengths and times", () => {
    for (const v of ["12px", "1.5rem", "50%", "100vw", "-0.25em", "0", "calc(100% - 2rem)", "clamp(1rem, 2vw, 3rem)", "var(--gap)", "env(safe-area-inset-top)", "min(1px, 2px)", "auto", "none", "10cqi", "2fr", 0, 12]) {
      pass(theme({ layout: { gutters: { base: v } } }));
    }
    pass(theme({ typography: { lineHeight: { base: "1.5rem", tight: "normal", loose: 1.6 } } }));
    for (const v of ["200ms", "0.3s", "calc(1s * 2)", "var(--d)", 200]) pass(theme({ animation: { duration: { base: v } } }));
    pass(theme({ effects: { shadow: { soft: { offsetX: "2px", offsetY: 4, blur: "calc(1rem / 2)", color: { ref: "colors.shadow" } } } } }));
  });
});

describe("2. rejected, with a fix", () => {
  it("fluid: { steps } and the other shared keys name the rule", () => {
    for (const k of ["factors", "steps", "anchor", "precision"]) {
      const ms = fail(fs({ base: 20, [k]: k === "precision" ? 2 : k === "anchor" ? "md" : k === "steps" ? ["a"] : { a: 1 } }));
      expect(ms[0]!.path).toBe(`typography.fontSize.fluid.${k}`);
      expect(text(ms)).toContain("shared with the small end");
      expect(text(ms)).toContain("set it on scale");
    }
  });
  it("follow: container needs from and to", () => {
    expect(text(fail(sp({ follow: "container", base: 5 }), false))).toContain('needs both from and to');
    expect(text(fail(sp({ follow: "container", from: "@card/sm", base: 5 }), false))).toContain("needs both");
    expect(text(fail(sp({ follow: "container", from: "md", to: "@card/lg", base: 5 }), false))).toContain("viewport size");
    expect(text(fail(sp({ from: "@card/sm", to: "@card/lg", base: 5 }), false))).toContain("container size");
  });
  it("a follow that is not a range to follow", () => {
    const [m] = fail(fs({ follow: "page", base: 20 }));
    expect(m!.path).toBe("typography.fontSize.fluid.follow");
    expect(m!.fix).toContain("container");
  });
  it("from equal to to, both px numbers", () => {
    expect(text(fail(fs({ from: 480, to: 480, base: 20 }), false))).toContain("a point");
    expect(text(fail(fs({ from: 480, to: "480px", base: 20 }), false))).toContain("a point");
    pass(fs({ from: "sm", to: "sm", base: 20 })); // names compare in the model
  });
  it("bad edges, base and ratio", () => {
    fail(fs({ from: "12" }));
    fail(fs({ to: "12em" }));
    fail(fs({ from: 0 }));
    fail(fs({ base: 0 }));
    fail(fs({ ratio: 1 }));
    fail(fs({ ratio: "major-fourth" }));
    fail(fs({ nope: 1 }));
    fail(fs(1));
  });
  it("a step named fluid", () => {
    const ms = fail(theme({ layout: { spacing: { base: 4, scale: { fluid: 2, md: 4 } } } }));
    expect(ms.map((m) => m.code)).toContain("name.reserved");
    expect(fail(theme({ layout: { spacing: { base: 4, scale: { ratio: 1.2, steps: ["sm", "fluid"] } } } })).map((m) => m.code)).toContain("name.reserved");
  });
  it("fluid on a slot that takes no scale", () => {
    expect(text(fail(theme({ typography: { fontWeight: { base: 400, fluid: { to: "xl" } } } })))).toContain("fluid");
  });
  it("the one-token form takes value, a ref, and no base or ratio", () => {
    fail(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl" } } } }));
    expect(text(fail(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl", value: { ref: "x.y", modifiers: [{ multiply: 2 }] } } } } })))).toContain("reference alone");
    expect(text(fail(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl", base: 5, value: { ref: "x.y" } } } } })))).toContain("no base");
    expect(text(fail(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl", ratio: 1.2, value: { ref: "x.y" } } } } })))).toContain("no ratio");
    fail(theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl", value: "layout.spacing.2xl" } } } }));
  });
  it("fluid: null outside a child theme", () => {
    fail(fs(null));
  });
  it("fontFaces: a mode entry, a relative src", () => {
    const [m] = fail(theme({ typography: { fontFamily: { base: "Inter", modes: { theme: { dark: { fontFaces: "/a.woff2" } } } } } }));
    expect(m).toMatchObject({ code: "shape.face-placement", path: "typography.fontFamily.modes.theme.dark.fontFaces" });
    expect(m!.fix).toContain("typography.fontFaces");
    fail(theme({ typography: { fontSize: { base: 16, modes: { density: { compact: { fontFaces: "/a.woff2" } } } } } }));
    const rel = fail(font({ Inter: "fonts/inter.woff2" }));
    expect(rel[0]!.path).toBe("typography.fontFaces.Inter");
    expect(rel[0]!.problem).toContain("fontsBase");
    fail(font({ Inter: { src: "./inter.woff2" } }));
    fail(font({ Inter: { src: ["/a.woff2", "b.woff2"] } }));
    fail(font({ Inter: [{ src: "../inter.woff2" }] }));
  });
  it("fontFaces: display, weight, style, stretch and the rest", () => {
    expect(text(fail(font({ Inter: { src: "/a.woff2", display: "fast" } })))).toContain("swap");
    fail(font({ Inter: { src: "/a.woff2", weight: 1200 } }));
    fail(font({ Inter: { src: "/a.woff2", weight: 0 } }));
    fail(font({ Inter: { src: "/a.woff2", weight: 450.5 } }));
    fail(font({ Inter: { src: "/a.woff2", weight: "100-900" } }));
    fail(font({ Inter: { src: "/a.woff2", weight: "100 1200" } }));
    fail(font({ Inter: { src: "/a.woff2", style: "slanted" } }));
    fail(font({ Inter: { src: "/a.woff2", stretch: "" } }));
    fail(font({ Inter: { src: "/a.woff2", preload: "yes" } }));
    fail(font({ Inter: { weight: 400 } }));
    fail(font({ Inter: { src: "/a.woff2", nope: 1 } }));
    fail(font({ Inter: { src: [] } }));
    fail(font({ Inter: [] }));
    fail(font({ Inter: ["/a.woff2", "/b.woff2"] }));
    fail(font({ Inter: [["/a.woff2", "/b.woff2"]] }));
    fail(font({ Inter: 400 }));
    fail(font({ Inter: null }));
    fail(font({}));
  });
  it("fontFaces: fallback metrics", () => {
    fail(font({ Inter: { src: "/a.woff2", fallback: { sizeAdjust: "105%" } } }));
    fail(font({ Inter: { src: "/a.woff2", fallback: { local: "Arial", sizeAdjust: 1.05 } } }));
    fail(font({ Inter: { src: "/a.woff2", fallback: { local: "Arial", sizeAdjust: "105" } } }));
    fail(font({ Inter: { faces: "/a.woff2" } }));
    fail(font({ Inter: { faces: ["/a.woff2"], fallback: { local: "Arial" }, extra: 1 } }));
  });
  it("a length string", () => {
    for (const v of ["12pz", "px", "1.5.2rem", "1.px", "calc 1px", "wide", ""]) {
      const [m] = fail(theme({ layout: { gutters: { base: v } } }));
      expect(m!.problem, v).toContain("is not a length");
    }
    const text12 = text(fail(theme({ layout: { gutters: { base: "12pz" } } })));
    expect(text12).toContain("12px");
    expect(text12).toContain("rem");
    expect(text12).toContain("…"); // 99b: the list is the common units and an ellipsis, not all forty
    fail(theme({ typography: { lineHeight: { base: "tall" } } }));
    fail(theme({ effects: { shadow: { soft: { offsetX: "2pz", offsetY: 4, blur: 2, color: { ref: "colors.shadow" } } } } }));
  });
  it("a time string", () => {
    for (const v of ["1m", "fast", "1px"]) {
      const [m] = fail(theme({ animation: { duration: { base: v } } }));
      expect(m!.problem, v).toContain("is not a time");
      expect(m!.fix).toContain("ms");
      expect(m!.fix).toContain(" or ");
    }
    expect(fail(theme({ animation: { duration: { base: "300" } } }))[0]!.fix).toContain('"300ms"');
  });
  it("an alias stays a reference in JSON, and braced text is refused in TS", () => {
    expect(errors(RawThemeJson, theme({ layout: { gutters: { base: "{layout.spacing.md}" } } }))).toEqual([]);
    expect(errors(RawThemeJson, theme({ animation: { duration: { base: "{animation.duration.md}" } } }))).toEqual([]);
    expect(type(theme({ layout: { gutters: { base: "{layout.spacing.md}" } } }))[0]!.code).toBe("ref.alias-in-ts");
  });
});

describe("3. goldens and agreement", () => {
  const readJson = (f: string): unknown => JSON.parse(readFileSync(golden(...f.split("/")), "utf8"));
  it("every golden still checks clean, in TS and JSON", async () => {
    for (const f of ["json/theme.json", "json/brand-blue.json", "extras/json/extras.json", "harmony/json/harmony.json", "harmony/json/clash.json", "structures/json/structures.json"]) {
      expect(errors(RawThemeJson, readJson(f)), f).toEqual([]);
      expect(validate(readJson(f)), f).toBe(true);
    }
    for (const f of ["theme/theme.ts", "theme/brand-blue.ts", "extras/theme/extras.ts", "harmony/theme/harmony.ts", "harmony/theme/clash.ts", "structures/theme/structures.ts"]) {
      const mod = (await import(pathToFileURL(golden(...f.split("/"))).href)) as { default: unknown };
      expect(errors(RawTheme, mod.default), f).toEqual([]);
      expect(validateTs(mod.default), f).toBe(true);
    }
  });
  it("Ajv agrees with the check but for the refine-only rules (listed above: follow without from/to, container/viewport size, from equal to)", () => {
    // Carried by Ajv: the shapes. Not carried: `refine` rules, which `fail(…, false)` lists in section 2.
    expect(validate(fs({ follow: "container", base: 20 }))).toBe(true);
    expect(validate(fs({ from: 480, to: 480, base: 20 }))).toBe(true);
    expect(validate(fs({ follow: "page" }))).toBe(false);
    expect(validate(fs({ steps: ["a"] }))).toBe(false);
  });
  it("the types carry the shapes (tsc strict)", () => {
    const probe = `
const ok1: RawTheme = { format: 2, typography: { fontSize: { base: 16, scale: "major-third", fluid: { to: "xl", base: 20, ratio: "perfect-fourth" } }, fontFaces: { Inter: "/fonts/inter.woff2" } } };
const ok2: RawTheme = { format: 2, layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, fluid: { to: "xl", base: 5 } } } };
const ok3: RawTheme = { format: 2, layout: { spacing: { base: 4, hero: { ref: "layout.spacing.md", fluid: { to: "xl", value: { ref: "layout.spacing.2xl" } } } } } };
const ok4: RawTheme = { format: 2, layout: { spacing: { base: 4, fluid: { follow: "container", from: "@card/sm", to: "@card/lg" } } } };
const ok5: RawTheme = { format: 2, typography: { fontFaces: { A: [{ src: "/a.woff2", weight: "100 900" }], B: { faces: { src: ["/b.woff2"] }, fallback: { local: "Arial", sizeAdjust: "105%" } }, C: { src: "/c.woff2", display: "swap", fallback: { local: "Arial" } } } } };
const ok6: RawTheme = { format: 2, layout: { gutters: { base: "calc(100% - 2rem)", at: { md: "1.5rem" } } }, animation: { duration: { base: "200ms", fast: "0.1s" } } };
// @ts-expect-error a fluid follow is viewport or container
const bad1: RawTheme = { format: 2, layout: { spacing: { base: 4, fluid: { follow: "page" } } } };
// @ts-expect-error steps are the small end's
const bad2: RawTheme = { format: 2, layout: { spacing: { base: 4, fluid: { steps: ["a"] } } } };
// @ts-expect-error a face display is one of five words
const bad3: RawTheme = { format: 2, typography: { fontFaces: { A: { src: "/a", display: "fast" } } } };
// Q574: a length, a time and an easing are string in the types (a computed string type-checks); the check and the JSON Schema hold the pattern.
const gap: string = String(4 * 3) + "px";
const bad4: RawTheme = { format: 2, layout: { gutters: { base: gap } }, animation: { duration: { base: gap }, easing: { base: gap } } };
// @ts-expect-error a token's fluid is the range only: the pair form is on a reference
const bad5: RawTheme = { format: 2, layout: { spacing: { base: 16, fluid: { to: "xl", value: { ref: "layout.spacing.2xl" } } } } };
// @ts-expect-error the one-token form needs value
const bad6: RawTheme = { format: 2, layout: { spacing: { base: 4, hero: { ref: "layout.spacing.md", fluid: { to: "xl" } } } } };
export { ok1, ok2, ok3, ok4, ok5, ok6, bad1, bad2, bad3, bad4, bad5, bad6 };
`;
    const dir = mkdtempSync(join(tmpdir(), "fluid-faces-"));
    try {
      const file = join(dir, "probe.ts");
      writeFileSync(file, `${emitTs([RawTheme])}${probe}`);
      const program = ts.createProgram([file], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, skipLibCheck: true, types: [] });
      expect(ts.getPreEmitDiagnostics(program).map((d) => `${d.start}: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}`).slice(0, 5)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("RawThemeType accepts the ADR examples (pnpm typecheck)", () => {
    const a: RawThemeType = { format: 2, typography: { fontSize: { base: 16, scale: "major-third", fluid: { to: "xl", base: 20, ratio: "perfect-fourth" } } } };
    const b: RawThemeType = { format: 2, layout: { spacing: { base: 4, scale: { xs: 1, sm: 2, md: 4 }, fluid: { to: "xl", base: 5 } } } };
    // @ts-expect-error follow is viewport or container
    const c: RawThemeType = { format: 2, layout: { spacing: { base: 4, fluid: { follow: "page" } } } };
    void [a, b, c];
  });
});

describe("77b. review fixes (Q573, Q574, F3-F11)", () => {
  const code = (d: unknown) => errors(RawTheme, d).map((m) => `${m.code} ${m.path}`);
  const lay = (base: unknown) => theme({ layout: { gutters: { base } } });

  it("Q573: any function passes, stretch is a keyword, { literal } is the escape on every kind", () => {
    for (const v of ["fit-content(20rem)", "minmax(0, 1fr)", "anchor-size(width)", "calc(1px + (2px * (3 + (4))))", "stretch", "+5px", "1e3px".replace("1e3px", "1.5px")]) pass(lay(v));
    for (const v of ["1e3px", "12PX", "-"]) fail(lay(v));
    const ms = fail(lay("1e3px"));
    expect(ms[0]!.fix).toContain('{ literal: "1e3px" }');
    pass(lay({ literal: "1e3px" }));
    pass(theme({ animation: { duration: { base: { literal: "1e3ms" } }, easing: { base: { literal: "spring(1)" } } } }));
    pass(theme({ typography: { fontWeight: { base: { literal: "heavy" } }, textTransform: { base: { literal: "x" } } } }));
    pass(theme({ borders: { style: { base: { literal: "wavy" } } }, layout: { aspectRatio: { base: { literal: "auto 16/9" } } } }));
    pass(theme({ animation: { duration: { base: "minmax(0, 1s)" } } }));
  });

  it("Q574: the length, time and easing strings are plain strings in the types, with keyword hints", () => {
    const d = emitTs([RawTheme]);
    expect(d).toMatch(/export type LengthValue = /);
    expect(d).toContain('"auto" | "none" | "normal" | "stretch"');
    expect(d).toContain("(string & {})");
    expect(d).not.toContain("`${number}${");
    expect(d).not.toContain("cubic-bezier(${string})");
  });

  it("F3: a token's fluid is the range only (runtime and types agree)", () => {
    expect(text(fail(theme({ layout: { spacing: { base: 16, fluid: { to: "xl", base: 20, value: { ref: "layout.spacing.2xl" } } } } })))).toContain("one token between two steps");
  });

  it("F4: fluid: null in a mode entry of a full theme, not on the root token", () => {
    pass(theme({ layout: { spacing: { base: 4, fluid: { to: "xl", base: 5 }, modes: { density: { compact: { base: 3, fluid: null } } } } } }));
    fail(theme({ layout: { spacing: { base: 4, fluid: null } } }));
    expect(text(fail(theme({ layout: { spacing: { base: 4, modes: { density: { compact: { fluid: true } } } } } })))).toContain('fluid: { to: "xl", base: 20 }');
    pass(theme({ layout: { spacing: { base: 4, modes: { density: { compact: { fluid: { to: "xl" } } } } } } }));
  });

  it("F5: the commonest slips say what to write", () => {
    expect(text(fail(lay("12")))).toContain("write the number 12");
    expect(text(fail(lay("1.5")))).toContain("write the number 1.5");
    expect(text(fail(lay("16 px")))).toContain('did you mean "16px"?');
    const lh = text(fail(theme({ typography: { lineHeight: { base: "1.5" } } })));
    expect(lh).toContain("write the number 1.5");
    expect(lh).not.toContain("a length");
    expect(text(fail(theme({ animation: { duration: { base: "300" } } })))).toContain('"300ms"');
    expect(text(fail(fs(true)))).toContain('fluid: { to: "xl", base: 20 }');
    expect(text(fail(fs("xl")))).toContain('fluid: { to: "xl", base: 20 }');
    for (const t of [{ fontWeight: { base: 400, fluid: { to: "xl" } } }, { lineHeight: { base: 1.5, fluid: { to: "xl" } } }, { letterSpacing: { base: 0, fluid: { to: "xl" } } }]) {
      const ms = fail(theme({ typography: t }));
      expect(ms[0]!.fix).toContain("fluid needs a scaled length slot");
      expect(ms[0]!.fix).toContain("fontSize");
    }
    const fix = (src: string) => text(fail(font({ Inter: src })));
    expect(fix("fonts/inter.woff2")).toContain('"/fonts/inter.woff2"');
    expect(fix("./fonts/inter.woff2")).toContain('"/fonts/inter.woff2"');
    expect(fix("../fonts/inter.woff2")).toContain('"/fonts/inter.woff2"');
    expect(fix("url(/fonts/inter.woff2)")).toContain("without url()");
    expect(fix('local("Inter")')).toContain("fallback: { local }".replace("{ local }", '{ local: "Arial" }'));
    expect(text(fail(font({ Inter: ["/a.woff2", "/a.woff"] })))).toContain('{ src: ["/a.woff2", "/a.woff"] }');
  });

  it("fluid is an ordinary name outside the length domains", () => {
    pass(theme({ colors: { fluid: "#fff", brand: { base: "#0a5", fluid: "#eee" } } }));
  });

  it("F6: a root fluid with no large end", () => {
    for (const f of [{}, { to: "lg" }]) expect(text(fail(fs(f)))).toContain("set the large end: base or ratio"); // the schema carries it too (anyOf base, ratio)
    pass(fs({ ratio: 1.2 }));
    expect(checkShape(RawTheme.partial(), { format: 2, typography: { fontSize: { fluid: {} } } })).toEqual([]);
  });

  it("F7: the one-token value takes JSON's alias string", () => {
    const d = theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl", value: "{layout.spacing.2xl}" } } } });
    expect(errors(RawThemeJson, d)).toEqual([]);
    expect(validate(d)).toBe(true);
    expect(errors(RawTheme, d).length).toBeGreaterThan(0);
    expect(errors(RawThemeJson, theme({ layout: { gutters: { ref: "layout.spacing.md", fluid: { to: "xl", value: "layout.spacing.2xl" } } } })).length).toBeGreaterThan(0);
  });

  it("F8: from after to", () => {
    expect(text(fail(fs({ from: 800, to: 320, base: 20 }), false))).toContain("is after to");
    expect(text(fail(fs({ from: "800px", to: 320, base: 20 }), false))).toContain("is after to");
    pass(fs({ from: 320, to: 800, base: 20 }));
  });

  it("F9: fontFaces in an at entry gets the root-only message", () => {
    const [m] = fail(theme({ typography: { fontSize: { base: 16, at: { fontFaces: 18 } } } }));
    expect(m).toMatchObject({ code: "shape.face-placement", path: "typography.fontSize.at.fontFaces" });
    expect(m!.fix).toContain("typography.fontFaces");
    pass(theme({ typography: { fontSize: { base: 16, at: { md: 18 } } }, colors: { a: { palette: "p", at: { md: 1 } } } }));
  });

  it("F10: one fallback per family", () => {
    const fb = { local: "Arial" };
    expect(text(fail(font({ Inter: [{ src: "/a.woff2", fallback: fb }] })))).toContain("{ faces: [...], fallback");
    expect(text(fail(font({ Inter: { faces: { src: "/a.woff2", fallback: fb }, fallback: fb } })))).toContain("the family has a fallback already");
    pass(font({ Inter: { src: "/a.woff2", fallback: fb } }));
    pass(font({ Inter: { faces: [{ src: "/a.woff2" }, { src: "/b.woff2" }], fallback: fb } }));
  });

  it("F11: small slips", () => {
    fail(lay("1.px"));
    pass(font({ $description: "faces", $extensions: { "com.x": 1 }, Inter: "/a.woff2" }));
    pass(RawThemeJson && font({ $description: "faces", Inter: "/a.woff2" }));
    expect(text(fail(font({ Inter: { src: "/a.woff2", weight: "900 100" } }), false))).toContain("low to high");
    pass(font({ Inter: { src: "/a.woff2", weight: "100 900" } }));
    expect(code(font({ Inter: { src: "/a.woff2", weight: "900 100" } }))).toEqual(["shape.wrong-form typography.fontFaces.Inter.weight"]);
    // the denied keys are messages, not completions: the types list `value` (it keeps the pair form out of a token) and no more
    const d = emitTs([RawTheme]);
    const fluidType = /export type Fluid = \{[\s\S]*?\n\};/.exec(d)![0];
    expect(fluidType).not.toMatch(/(factors|steps|anchor|precision)\??:/);
    expect(fluidType).toContain("value?: never");
  });
});
