// Step 107 (M1.T3.S15): `typography.fontFaces` as model data. 107a: the faces normalised into `context.fontFaces`, the merge by family (C59),
// the placement and relative-src codes (C58, C57). 107b: C55 and C56, the fallback face appended to the stacks (Q675), and the examples
// typography/03-font-faces.ts and 12-brands.ts (read-only corpus in the notes repo) built for real.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";
import { ref } from "../src/index";
import { CODES } from "../src/core/messages/codes";
import type { Message } from "../src/core/messages/index";
import { buildContext } from "../src/core/model/context";
import { buildTokens } from "../src/core/model/tokens";
import { runTokens } from "../src/core/build/hooks";
import { checkRegistry } from "../src/core/registry";
import { defineSubsystem, setting, settingsContext } from "../src/core/subsystem";
import { opt, str } from "../src/core/schema/index";
import { mergeBrands, mergeTheme } from "../src/core/model/merge";
import { RawTheme, SUBSYSTEMS } from "../src/subsystems/index";
import { fontFileInfo } from "../src/subsystems/typography/face-data";
import { withFallbacks } from "../src/subsystems/typography/face-model";

// The reference examples import their helpers from the package's published name: here that is this package's source.
vi.mock("@refractkit/core", async () => await import("../src/index"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const NONE = { adapters: [] } as unknown as RefractConfig;
const line = (m: Message): string => `${m.level}[${m.code}] ${m.path}`;
const built = async (typography: R, more: R = {}) => build({ typography, ...more } as never, NONE);
const faces = async (fontFaces: R, fontFamily: R = { base: "Inter, sans-serif" }) => (await built({ fontFamily, fontFaces })).model!.context.fontFaces;

describe("107a: the faces in the context", () => {
  it("the four written forms are one shape, with the defaults filled", async () => {
    const f = await faces({
      Inter: "/fonts/inter.woff2",
      Lora: { src: "/fonts/lora.woff", weight: 700, style: "italic", stretch: "75% 125%", display: "optional", unicodeRange: "U+0000-00FF" },
      Mono: [{ src: ["/m.woff2", "/m.woff", "/m.ttf", "/m.otf"], weight: "100 900", preload: true }, { src: "/m-italic.woff2" }],
      Sans: { faces: { src: "/s.woff2" }, fallback: { local: "Arial", sizeAdjust: "105%", ascentOverride: "90%" } },
      Slab: { src: "/slab.woff2", fallback: { local: "Georgia" } },
    });
    expect(f.map((x) => x.family)).toEqual(["Inter", "Lora", "Mono", "Sans", "Slab"]);
    expect(f[0]).toEqual({ family: "Inter", faces: [{ src: [{ url: "/fonts/inter.woff2", format: "woff2" }], weight: "400", display: "swap" }], source: "typography.fontFaces.Inter" });
    expect(f[1]!.faces).toEqual([{ src: [{ url: "/fonts/lora.woff", format: "woff" }], weight: "700", style: "italic", stretch: "75% 125%", display: "optional", unicodeRange: "U+0000-00FF" }]);
    expect(f[2]!.faces[0]).toEqual({ src: [{ url: "/m.woff2", format: "woff2" }, { url: "/m.woff", format: "woff" }, { url: "/m.ttf", format: "truetype" }, { url: "/m.otf", format: "opentype" }], weight: "100 900", display: "swap", preload: { href: "/m.woff2", type: "font/woff2", crossorigin: "anonymous" } });
    expect(f[2]!.faces[1]!.preload).toBeUndefined();
    expect(f[3]).toMatchObject({ faces: [{ src: [{ url: "/s.woff2", format: "woff2" }] }], fallback: { family: "Sans Fallback", local: "Arial", sizeAdjust: "105%", ascentOverride: "90%" } });
    expect(f[4]!.fallback).toEqual({ family: "Slab Fallback", local: "Georgia" });
  });
  it("a file with an extension the build does not know is listed with no format, and its preload has no type", async () => {
    const [f] = await faces({ Inter: [{ src: ["/a.woff2", "/a.eot", "/noext"], preload: true }, { src: "https://cdn.example/a.woff2?v=3#x" }] });
    expect(f!.faces[0]!.src.map((x) => x.format)).toEqual(["woff2", null, null]);
    expect(f!.faces[1]!.src.map((x) => x.format)).toEqual(["woff2"]);
    expect(fontFileInfo("/x.y/z")).toBeUndefined();
    const [g] = await faces({ Inter: { src: ["/a.eot", "/a.woff2"], preload: true } });
    expect(g!.faces[0]!.preload).toEqual({ href: "/a.eot", crossorigin: "anonymous" });
    // a data: URL: its format from the MIME type, and nothing to preload
    const [d] = await faces({ Inter: { src: ["data:font/woff2;base64,AAAA", "data:application/x-unknown;base64,AA"], preload: true } });
    expect(d!.faces[0]!.src.map((x) => x.format)).toEqual(["woff2", null]);
    expect(d!.faces[0]!.preload).toBeUndefined();
  });
  it("a theme with no faces has none", async () => {
    expect((await built({ fontFamily: { base: "Inter" } })).model!.context.fontFaces).toEqual([]);
  });
  it("a brand's build reads the same faces (it cannot write its own)", async () => {
    const r = await build({ typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/i.woff2" } }, brands: { a: { typography: { fontFamily: { base: "Inter" } } } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  });
});

describe("107a: the merge by family (C59)", () => {
  const grammar = RawTheme;
  const parent = { format: 2, typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/inter.woff2", Mono: [{ src: "/mono.woff2" }] } } };
  const child = (fontFaces: R, o: R = {}) => ({ format: 2, typography: { fontFaces }, ...o });
  const merge = (c: object, route?: "island" | "mode") => mergeTheme(parent, c, { grammar, ...(route && { route }) });
  const lines = (r: { messages: Message[] }) => r.messages.map(line);
  it("an unscoped (white-label) child replaces a family, adds one, and removes one with null", () => {
    const r = merge(child({ Inter: [{ src: "/inter-2.woff2", weight: 700 }], Lora: "/lora.woff2", Mono: null }));
    expect(lines(r).filter((l) => l.includes("face"))).toEqual([]);
    expect((r.theme as R)["typography"].fontFaces).toEqual({ Inter: [{ src: "/inter-2.woff2", weight: 700 }], Lora: "/lora.woff2" });
  });
  it("a list given replaces the family's list whole", () => {
    const r = merge(child({ Mono: [{ src: "/m2.woff2" }, { src: "/m3.woff2" }] }));
    expect((r.theme as R)["typography"].fontFaces.Mono).toEqual([{ src: "/m2.woff2" }, { src: "/m3.woff2" }]);
  });
  for (const route of ["island", "mode"] as const) {
    it(`a ${route} child may add a family`, () => {
      const r = merge(child({ Lora: "/lora.woff2" }), route);
      expect(lines(r)).not.toContain("error[merge.face-replaced] typography.fontFaces.Lora");
      expect(r.messages.filter((m) => m.code === "merge.face-replaced")).toEqual([]);
    });
    it(`a ${route} child replacing an inherited family is merge.face-replaced`, () => {
      const r = merge(child({ Inter: "/other.woff2" }), route);
      const m = r.messages.find((x) => x.code === "merge.face-replaced")!;
      expect(m).toMatchObject({ level: "error", path: "typography.fontFaces.Inter" });
      expect(m.problem).toContain('replaces the inherited family "Inter"');
      expect(m.fix).toContain('rename the family ("Inter Nova")');
      expect(CODES["merge.face-replaced"].level).toBe("error");
    });
    it(`a ${route} child removing an inherited family is the same error`, () => {
      const m = merge(child({ Mono: null }), route).messages.find((x) => x.code === "merge.face-replaced")!;
      expect(m.problem).toContain('removes the inherited family "Mono"');
    });
    it(`a ${route} child stating an inherited family as it is changes nothing`, () => {
      expect(merge(child({ Inter: "/inter.woff2" }), route).messages.filter((m) => m.code === "merge.face-replaced")).toEqual([]);
    });
  }
  it("a brand that writes no faces merges clean over a theme that has them", () => {
    const r = mergeBrands({ ...parent, brands: { b: { typography: { fontFamily: { base: "Lora" } } } } }, { grammar });
    expect(r.messages).toEqual([]);
  });
});

describe("107a: C58 placement and C57 relative src", () => {
  const codes = (r: { messages: Message[] }) => r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);
  it("faces in a brand are shape.face-placement", async () => {
    const r = await build({ typography: { fontFamily: { base: "Inter" } }, brands: { b: { typography: { fontFaces: { Inter: "/i.woff2" } } } } } as never, NONE);
    expect(codes(r)).toEqual(["shape.face-placement brands.b.typography.fontFaces"]);
  });
  it("faces named in a mode cell or an at entry are shape.face-placement", async () => {
    const mode = await build({ typography: { fontFamily: { base: "Inter", modes: { theme: { dark: { fontFaces: "/a.woff2" } } } } } } as never, NONE);
    expect(codes(mode)).toContain("shape.face-placement typography.fontFamily.modes.theme.dark.fontFaces");
    const at = await build({ breakpoints: { md: 768 }, typography: { fontSize: { base: 16, at: { fontFaces: 18 } } } } as never, NONE);
    expect(codes(at).some((c) => c.startsWith("shape.face-placement"))).toBe(true);
  });
  it("a relative src is value.relative-src, at the src's path", async () => {
    expect(codes(await built({ fontFaces: { Inter: "fonts/inter.woff2" } }))).toEqual(["value.relative-src typography.fontFaces.Inter"]);
    expect(codes(await built({ fontFaces: { Inter: [{ src: "/a.woff2" }, { src: ["/b.woff2", "./c.woff2"] }] } }))).toEqual(["value.relative-src typography.fontFaces.Inter[1].src[1]"]);
    expect(codes(await built({ fontFaces: { Inter: { src: "../i.woff2" } } }))).toEqual(["value.relative-src typography.fontFaces.Inter.src"]);
  });
  it("an absolute path, a protocol-relative URL, a full URL and data: are fine; url() and local() keep shape.wrong-form", async () => {
    expect(codes(await built({ fontFaces: { A: "/a.woff2", B: "//cdn.example/b.woff2", C: "https://cdn.example/c.woff2", D: "data:font/woff2;base64,AAAA" } }))).toEqual([]);
    expect(codes(await built({ fontFaces: { A: "url(/a.woff2)" } }))[0]).toMatch(/^shape\.wrong-form/);
  });
});

describe("107b: the fallback face joins the stacks (Q675)", () => {
  const stack = async (fontFamily: R, fontFaces: R) => {
    const r = await built({ fontFamily, fontFaces });
    return Object.fromEntries(r.model!.tokens.filter((t) => t.kind === "fontFamily").map((t) => [t.path, t]));
  };
  const text = (t: R): string => t["value"].value.value;
  const faces = { Inter: { faces: "/i.woff2", fallback: { local: "Arial" } }, Mono: "/m.woff2" };
  it("follows the family in every stack that names it (value and cells), keeps the token's source, leaves other stacks", async () => {
    const t = await stack({ main: { base: "Inter, system-ui", modes: { theme: { dark: "'Inter', serif" } } }, mono: "Mono, monospace", other: "Georgia", heading: ref("typography.fontFamily.main") }, faces);
    expect(text(t["typography.fontFamily.main"]!)).toBe('Inter, "Inter Fallback", system-ui');
    expect(t["typography.fontFamily.main"]!.overrides[0]!.value).toEqual({ kind: "literal", value: { kind: "string", value: `'Inter', "Inter Fallback", serif` } });
    expect(text(t["typography.fontFamily.mono"]!)).toBe("Mono, monospace");
    expect(text(t["typography.fontFamily.other"]!)).toBe("Georgia");
    expect(t["typography.fontFamily.heading"]!.value).toEqual({ kind: "ref", path: "typography.fontFamily.main" });
    expect(t["typography.fontFamily.main"]!.source).toBe("typography.fontFamily.main");
  });
  it("a stack that names the fallback already is left as it is; a family named twice gets one; case does not matter", () => {
    const set = new Map([["inter", "Inter Fallback"]]);
    expect(withFallbacks('Inter, "Inter Fallback", serif', set)).toBe('Inter, "Inter Fallback", serif');
    expect(withFallbacks('Inter, "inter fallback", serif', set)).toBe('Inter, "inter fallback", serif');
    expect(withFallbacks("Inter,serif", set)).toBe('Inter, "Inter Fallback",serif');
    expect(withFallbacks("Inter", set)).toBe('Inter, "Inter Fallback"');
    expect(withFallbacks("Inter, 'inter', serif", set)).toBe(`Inter, "Inter Fallback", 'inter', serif`);
    expect(withFallbacks("INTER, serif", set)).toBe('INTER, "Inter Fallback", serif');
  });
  it("a brand's stage holds the same faces and its own stack with the fallback (the brand stage, run directly: the build result keeps only the theme's model)", () => {
    const theme = { format: 2, typography: { fontFamily: { base: "Inter" }, fontFaces: faces }, brands: { b: { typography: { fontFamily: { base: "Mono, Inter" } } } } };
    const [b] = mergeBrands(theme, { grammar: RawTheme }).brands;
    const extras = settingsContext(SUBSYSTEMS, b!.theme);
    expect(extras.fontFaces!.map((f) => f.family)).toEqual(["Inter", "Mono"]);
    const { context } = buildContext(b!.theme as never, undefined, extras);
    expect(context.fontFaces).toEqual(extras.fontFaces);
    const walked = buildTokens(b!.theme as never, context, { grammar: RawTheme, units: {} });
    const ran = runTokens(SUBSYSTEMS, b!.theme, { grammar: RawTheme, context, units: {} }, walked.tokens, walked.messages);
    const t = ran.value.find((x) => x.path === "typography.fontFamily")!;
    expect((t.value as R)["value"]["value"]).toBe('Mono, Inter, "Inter Fallback"');
  });
});

describe("107b-fixes: C59 after the merge (the bypasses), the removal text, restatements", () => {
  const grammar = RawTheme;
  const parent = { format: 2, typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/inter.woff2", Mono: "/mono.woff2" } } };
  const merge = (c: object, route?: "island" | "mode") => mergeTheme(parent, c, { grammar, ...(route && { route }) });
  const faceMsgs = (r: { messages: Message[] }) => r.messages.filter((m) => m.code === "merge.face-replaced").map((m) => `${m.path}: ${m.problem.split(" ")[0]}`);
  for (const route of ["island", "mode"] as const) {
    it(`${route}: fontFaces: null, $replace on fontFaces and $replace on typography are read like a write per family`, () => {
      expect(faceMsgs(merge({ format: 2, typography: { fontFaces: null } }, route))).toEqual(["typography.fontFaces.Inter: removes", "typography.fontFaces.Mono: removes"]);
      expect(faceMsgs(merge({ format: 2, typography: { fontFaces: { $replace: true, Inter: "/other.woff2" } } }, route))).toEqual(["typography.fontFaces.Inter: replaces", "typography.fontFaces.Mono: removes"]);
      expect(faceMsgs(merge({ format: 2, typography: { $replace: true, fontFamily: { base: "Inter" }, fontFaces: { Inter: "/other.woff2" } } }, route))).toEqual(["typography.fontFaces.Inter: replaces", "typography.fontFaces.Mono: removes"]);
      expect(faceMsgs(merge({ format: 2, typography: { $replace: true, fontFamily: { base: "Inter" } } }, route))).toEqual(["typography.fontFaces.Inter: removes", "typography.fontFaces.Mono: removes"]);
    });
  }
  it("a white-label child (no route) is not blamed for any of them", () => {
    expect(faceMsgs(merge({ format: 2, typography: { fontFaces: null } }))).toEqual([]);
  });
  it("a removal says it has no effect, with its own fix; a replacement keeps the rename text", () => {
    const rm = merge({ format: 2, typography: { fontFaces: { Mono: null } } }, "island").messages.find((m) => m.code === "merge.face-replaced")!;
    expect(rm.problem).toContain("has no effect");
    expect(rm.problem).toContain("the parent's faces stay on the page");
    expect(rm.fix).toBe("drop the line");
    const rp = merge({ format: 2, typography: { fontFaces: { Mono: "/x.woff2" } } }, "island").messages.find((m) => m.code === "merge.face-replaced")!;
    expect(rp.fix).toContain("rename the family");
  });
  it("the same faces in another written form are no change", () => {
    expect(faceMsgs(merge({ format: 2, typography: { fontFaces: { Inter: { src: "/inter.woff2" }, Mono: [{ src: ["/mono.woff2"], weight: 400, display: "swap" }] } } }, "island"))).toEqual([]);
    expect(faceMsgs(merge({ format: 2, typography: { fontFaces: { Inter: { src: "/inter.woff2", display: "block" } } } }, "island"))).toEqual(["typography.fontFaces.Inter: replaces"]);
  });
});

describe("107b-fixes: names, the registry", () => {
  it("a quote in a family name is a shape error", async () => {
    const r = await built({ fontFaces: { "Bad'Name": "/a.woff2" } });
    expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.problem}`)).toEqual([expect.stringMatching(/^shape\.wrong-form the family name .* has a quote/)]);
  });
  it("family names match without regard to case: C55, C56 and the fallback", async () => {
    const r = await build({ typography: { fontFamily: { base: "INTER, serif" }, fontFaces: { Inter: { faces: "/i.woff2", fallback: { local: "Arial" } } } }, components: { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 700 } } } } as never, NONE);
    expect(r.messages.filter((m) => m.code === "value.face-unnamed")).toEqual([]);
    expect(r.messages.filter((m) => m.code === "value.weight-outside-face").map((m) => m.path)).toEqual(["components.a.css.fontWeight"]);
    expect((r.model!.tokens.find((t) => t.path === "typography.fontFamily")!.value as R)["value"]["value"]).toBe('INTER, "Inter Fallback", serif');
  });
  it("a setting may not put a core context key in the context, nor claim a key twice (start-up error)", () => {
    const sub = (key: string, ctxKey: string) => defineSubsystem({ key, schema: { s: setting(() => opt(str()), { context: { key: ctxKey as never, build: () => [] } }) } });
    expect(() => checkRegistry([sub("a", "rootSize")])).toThrow(/a\.s puts "rootSize" in the context, which is core's own key/);
    expect(() => checkRegistry([sub("a", "fontFaces"), sub("b", "fontFaces")])).toThrow(/the context key "fontFaces" is claimed by both a\.s and b\.s/);
    expect(() => checkRegistry([sub("a", "fontFaces")])).not.toThrow();
  });
});

describe("107b-fixes: C56 across brands, once", () => {
  const run = async (brands: R, fontFaces: R = { Inter: "/i.woff2", Menlo: "/m.woff2" }) =>
    (await build({ typography: { fontFamily: { base: "Inter", mono: "Menlo" }, fontFaces }, components: { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } } }, brands } as never, NONE)).messages.filter((m) => m.code === "value.weight-outside-face");
  it("a weight in the theme and in a brand is one finding at the theme's path, naming the brand", async () => {
    const m = await run({ x: { typography: { fontFamily: { base: "Inter, serif" } } }, y: { typography: { fontFamily: { base: "Menlo" } } } });
    expect(m.map((x) => x.path)).toEqual(["components.a.css.fontWeight", "components.a.css.fontWeight"]);
    expect(m[0]!.problem).toMatch(/; also in the brand "x"$/);
    expect(m[1]!.problem).toMatch(/Menlo/);
  });
  it("a weight only a brand reaches is reported at the theme's path, naming the brands", async () => {
    const m = await run({ x: { typography: { fontFamily: { base: "Menlo" } } }, y: { typography: { fontFamily: { base: "Menlo, serif" } } } }, { Inter: { src: "/i.woff2", weight: "100 900" }, Menlo: "/m.woff2" });
    expect(m.map((x) => x.path)).toEqual(["components.a.css.fontWeight"]);
    expect(m[0]!.problem).toMatch(/; only in the brands "x", "y"$/);
    expect(m[0]!.sources).toEqual([{ path: "typography.fontFaces.Menlo" }]);
  });
  it("the text says what the browser does", async () => {
    const m = await run(undefined as never);
    expect(m[0]!.problem).toContain("the browser substitutes the nearest weight or synthesises it");
  });
});

describe("107b: C55 a face no fontFamily token names", () => {
  const warn = async (fontFamily: R, fontFaces: R, more: R = {}) => (await built({ fontFamily, fontFaces }, more)).messages.filter((m) => m.code === "value.face-unnamed");
  it("warns at the family, with the fix", async () => {
    const [m] = await warn({ base: "Inter, sans-serif" }, { Inter: "/i.woff2", Lato: "/l.woff2" });
    expect(m).toMatchObject({ level: "warning", path: "typography.fontFaces.Lato" });
    expect(m!.problem).toContain('"Lato"');
    expect(m!.fix).toContain("remove it");
  });
  it("a quoted name, a name later in the stack, and a name only in a mode cell all count", async () => {
    expect(await warn({ a: "'Playfair Display', serif", b: { base: "x", modes: { theme: { dark: "Mono, mono" } } } }, { "Playfair Display": "/p.woff2", Mono: "/m.woff2" })).toEqual([]);
  });
  it("a family only a brand names counts as named", async () => {
    expect(await warn({ base: "Inter" }, { Inter: "/i.woff2", Plex: "/p.woff2" }, { brands: { console: { typography: { fontFamily: { base: "Plex, Inter" } } } } })).toEqual([]);
  });
  it("a brand's own run does not repeat it", async () => {
    const r = await build({ typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/i.woff2", Lato: "/l.woff2" } }, brands: { b: { typography: { fontFamily: { base: "Inter" } } } } } as never, NONE);
    expect(r.messages.filter((m) => m.code === "value.face-unnamed").map(line)).toEqual(["warning[value.face-unnamed] typography.fontFaces.Lato"]);
  });
  it("a name with a space is bracketed in the path", async () => {
    expect((await warn({ base: "Inter" }, { Inter: "/i.woff2", "Noto Sans": "/n.woff2" })).map((m) => m.path)).toEqual(['typography.fontFaces["Noto Sans"]']);
  });
});

describe("107b: C56 a weight outside the faces of its family", () => {
  const theme = (fontFaces: R, components: R, o: R = {}) => ({ typography: { fontFamily: { base: "Inter, sans-serif", display: "'Fraunces', serif", mono: "Menlo, monospace" }, fontWeight: { base: 400, semibold: 600, bold: 700 }, fontFaces }, components, ...o });
  const run = async (fontFaces: R, components: R, o: R = {}) => (await build(theme(fontFaces, components, o) as never, NONE)).messages.filter((m) => m.code === "value.weight-outside-face");
  const faces = { Inter: "/i.woff2", Fraunces: { src: "/f.woff2", weight: "100 900" } };
  it("a literal weight in a part's css: one per weight and family, sources are the family's faces", async () => {
    const m = await run(faces, { button: { parts: { root: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } }, icon: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } } } } });
    expect(m.map(line)).toEqual(["warning[value.weight-outside-face] components.button.parts.root.css.fontWeight"]);
    expect(m[0]!.sources).toEqual([{ path: "typography.fontFaces.Inter" }]);
    expect(m[0]!.problem).toContain("weight 600");
    expect(m[0]!.fix).toContain('weight: "100 900"');
  });
  it("two weights are two warnings; the same weight with another family is its own", async () => {
    const m = await run({ Inter: "/i.woff2", Menlo: "/m.woff2" }, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } }, b: { css: { fontFamily: ref("typography.fontFamily.mono"), fontWeight: 600 } }, c: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 700 } } });
    expect(m.map((x) => x.path)).toEqual(["components.a.css.fontWeight", "components.b.css.fontWeight", "components.c.css.fontWeight"]);
  });
  it("a range, a listed weight and keywords cover; a face with no weight counts as 400", async () => {
    expect(await run({ Inter: "/i.woff2" }, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 400 } }, b: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: "normal" } } })).toEqual([]);
    expect((await run({ Inter: "/i.woff2" }, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: "bold" } } })).length).toBe(1);
    expect(await run({ Inter: [{ src: "/a.woff2", weight: 400 }, { src: "/b.woff2", weight: 700 }] }, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 700 } } })).toEqual([]);
    expect(await run({ Inter: { src: "/a.woff2", weight: "100 900" } }, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } } })).toEqual([]);
  });
  it("a weight read through a fontWeight token", async () => {
    const m = await run(faces, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: ref("typography.fontWeight.semibold") } } });
    expect(m.map((x) => x.path)).toEqual(["components.a.css.fontWeight"]);
    expect(m[0]!.problem).toContain("weight 600");
  });
  it("the family comes from the same set, else the part's base, else the globals body; with none known, no check", async () => {
    const f = { Inter: "/i.woff2" };
    // the part's base: a state entry has no family of its own
    expect((await run(f, { a: { css: { fontFamily: ref("typography.fontFamily") }, states: { hover: { css: { fontWeight: 700 } } } } })).map((x) => x.path)).toEqual(["components.a.states.hover.css.fontWeight"]);
    // the globals body
    expect((await run(f, { a: { css: { fontWeight: 700 } } }, { globals: { elements: { body: { css: { fontFamily: ref("typography.fontFamily") } } } } })).map((x) => x.path)).toEqual(["components.a.css.fontWeight"]);
    // none known
    expect(await run(f, { a: { css: { fontWeight: 700 } } })).toEqual([]);
    // a part does not take another part's family
    expect(await run(f, { a: { parts: { root: { css: { fontFamily: ref("typography.fontFamily") } }, icon: { css: { fontWeight: 700 } } } } })).toEqual([]);
  });
  it("a typography mixin is read too; a stack with no declared face is not checked", async () => {
    const m = await run(faces, {}, { typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/i.woff2" }, mixins: { text: { label: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } } } } } });
    expect(m.map((x) => x.path)).toEqual(["typography.mixins.text.label.css.fontWeight"]);
    expect(await run(faces, { a: { css: { fontFamily: ref("typography.fontFamily.mono"), fontWeight: 900 } } })).toEqual([]);
  });
  it("a brand that changes the family is checked in its own run, at its path", async () => {
    const r = await build({ ...theme({ Inter: "/i.woff2", Menlo: { src: "/m.woff2", weight: "100 900" } }, { a: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 600 } } }), brands: { b: { typography: { fontFamily: { base: "Menlo" } } } } } as never, NONE);
    const m = r.messages.filter((x) => x.code === "value.weight-outside-face");
    expect(m.map(line)).toEqual(["warning[value.weight-outside-face] components.a.css.fontWeight"]);
  });
});

// ---- the reference examples
describe("107b: the examples typography/03-font-faces.ts and 12-brands.ts", () => {
  const dir = [process.env["REFRACT_EXAMPLES_DIR"], fileURLToPath(new URL("../../../../../notes/scratch/subsystem-examples", import.meta.url))].find((c) => c !== undefined && existsSync(join(c, "typography")));
  const required = Boolean(process.env["CI"] ?? process.env["REFRACT_EXAMPLES_DIR"]);
  if (!dir && required) it("the examples corpus is found", () => expect.fail("the examples corpus is missing: set REFRACT_EXAMPLES_DIR"));
  const suite = dir ? describe : describe.skip;
  const load = async (rel: string): Promise<R> => ((await import(/* @vite-ignore */ pathToFileURL(join(dir!, rel)).href)) as R)["default"];
  suite("built for real", () => {
    it("03: no message but the implied note; the faces are as the comments say", async () => {
      const r = await build(structuredClone(await load("typography/03-font-faces.ts")), NONE);
      expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
      const f = r.model!.context.fontFaces;
      expect(f.map((x) => x.family)).toEqual(["JetBrains Mono", "Inter"]);
      // one line: display swap, weight 400
      expect(f[0]!.faces).toEqual([{ src: [{ url: "/fonts/jetbrains-mono.woff2", format: "woff2" }], weight: "400", display: "swap" }]);
      // the long form: the preloaded face's manifest entry: href, type, crossorigin (the family is the entry's)
      const [inter] = f.filter((x) => x.family === "Inter");
      expect(inter!.faces[0]).toEqual({ src: [{ url: "/fonts/inter-var.woff2", format: "woff2" }], weight: "100 900", display: "swap", preload: { href: "/fonts/inter-var.woff2", type: "font/woff2", crossorigin: "anonymous" } });
      expect(inter!.faces[1]).toMatchObject({ src: [{ url: "/fonts/inter-italic-var.woff2", format: "woff2" }], weight: "100 900", style: "italic" });
      expect(inter!.faces[1]!.preload).toBeUndefined();
      expect(inter!.fallback).toEqual({ family: "Inter Fallback", local: "Arial", sizeAdjust: "107%", ascentOverride: "90%", descentOverride: "22%", lineGapOverride: "0%" });
      // "appends it after Inter in every stack that names Inter"; the loader's variable and the other family are as written
      const tokens = Object.fromEntries(r.model!.tokens.map((t) => [t.path, t]));
      expect((tokens["typography.fontFamily"]!.value as R)["value"]["value"]).toBe('Inter, "Inter Fallback", ui-sans-serif, system-ui, sans-serif');
      expect((tokens["typography.fontFamily.mono"]!.value as R)["value"]["value"]).toBe("'JetBrains Mono', ui-monospace, monospace");
      expect(tokens["typography.fontFamily.sans"]!.value.kind).toBe("var");
    });
    it("03: a face nothing names warns; the weight comment (a weight outside every face's range) warns", async () => {
      const t = await load("typography/03-font-faces.ts");
      t.typography.fontFaces.Orphan = "/fonts/orphan.woff2";
      const r = await build(structuredClone(t), NONE);
      expect(r.messages.filter((m) => m.level !== "note").map(line)).toEqual(["warning[value.face-unnamed] typography.fontFaces.Orphan"]);
    });
    it("03: a weight outside the range of the family's faces warns (the comment: a weight outside every face's range of the family warns)", async () => {
      const t = await load("typography/03-font-faces.ts");
      t.components = { chip: { css: { fontFamily: ref("typography.fontFamily.mono"), fontWeight: 600 } }, label: { css: { fontFamily: ref("typography.fontFamily"), fontWeight: 700 } } };
      const r = await build(structuredClone(t), NONE);
      // JetBrains Mono is the one-line form (weight 400): 600 warns; Inter is "100 900": 700 is inside
      expect(r.messages.filter((m) => m.code === "value.weight-outside-face").map((m) => `${m.path} ${JSON.stringify(m.sources)}`)).toEqual(['components.chip.css.fontWeight [{"path":"typography.fontFaces[\\"JetBrains Mono\\"]"}]']);
    });
    it("12: no faces, no message but the implied note, and the brands build", async () => {
      const r = await build(structuredClone(await load("typography/12-brands.ts")), NONE);
      expect(r.messages.filter((m) => m.level !== "note")).toEqual([]);
      expect(r.model!.context.fontFaces).toEqual([]);
    });
    it("13 (beast mode): every family a token or a brand names has a face; no C55 or C56", async () => {
      const t = structuredClone(await load("typography/13-beast-mode.ts"));
      // the example's `fluid` in a mode cell is the fluid generator's (M1.T3.S14), not the faces': leave it out here
      delete t.typography.fontSize.modes.density.compact.fluid;
      const r = await build(t, NONE);
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      expect(r.messages.filter((m) => m.code === "value.face-unnamed" || m.code === "value.weight-outside-face")).toEqual([]);
      // "the one-line form is weight 400, and a weight outside every face's range of the family warns": Fraunces without its range, headings are 600
      const one = structuredClone(t);
      one.typography.fontFaces.Fraunces = "/fonts/fraunces-var.woff2";
      expect((await build(one, NONE)).messages.filter((m) => m.code === "value.weight-outside-face").map(line)).toEqual(["warning[value.weight-outside-face] typography.mixins.text.heading.css.fontWeight"]);
      const fb = r.model!.tokens.find((t) => t.path === "typography.fontFamily")!;
      expect((fb.value as R)["value"]["value"]).toBe('Inter, "Inter Fallback", ui-sans-serif, system-ui, sans-serif');
    });
  });
});
