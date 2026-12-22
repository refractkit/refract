// M1.T6.S21 (step 207, review fixes): `fonts.css`, the manifest's `fonts` and the faces core resolves (ADR 0002 decision 9 "Font faces", ADR 0005 decision 2, ADR 0010 decision 2). Built through the real build with the css adapter; no font file is written.
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (theme: R, config: R = {}, instance: R = {}) => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "ft", adapters: [{ use: "css", ...instance }], ...config } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return { r, out: r.outputs["css"] as Record<string, string>, manifest: JSON.parse(r.files["manifest.json"] as string) as R };
};
const family = (stack: string): R => ({ typography: { fontFamily: { base: stack } } });

describe("fonts.css", () => {
  it("prints a one-line family as one face with the defaults, after fontsBase (the deploy root, then the root-absolute path)", async () => {
    const { out, manifest } = await run({ typography: { fontFamily: { base: "Inter, sans-serif" }, fontFaces: { Inter: "/fonts/inter-var.woff2" } } }, { fontsBase: "https://cdn.example.com/" });
    expect(out["fonts.css"]).toBe('@font-face {\n  font-family: "Inter";\n  src: url("https://cdn.example.com/fonts/inter-var.woff2") format("woff2");\n  font-weight: 400;\n  font-display: swap;\n}\n');
    expect(out["fonts.css"]).not.toContain("@layer"); // it holds no layered rule (Q1138)
    expect(manifest.outputs.css.subpaths).toEqual(["./theme.css", "./fonts.css"]);
    expect(manifest.fonts).toEqual([]);
  });

  it("prints a full URL, a // URL and a data: URL as written, a base before a root path, and an unknown extension with no format()", async () => {
    const { out } = await run({ typography: { fontFamily: { base: "Inter, A, B, C, D" }, fontFaces: { Inter: "https://fonts.example.com/i.woff2", A: "/a.ttf", B: "/b.otf", C: "//cdn.example.com/c.woff2", D: "/d.bin" } } }, { fontsBase: "/assets" });
    const t = out["fonts.css"]!;
    expect(t).toContain('src: url("https://fonts.example.com/i.woff2") format("woff2")');
    expect(t).toContain('src: url("/assets/a.ttf") format("truetype")');
    expect(t).toContain('src: url("/assets/b.otf") format("opentype")');
    expect(t).toContain('src: url("//cdn.example.com/c.woff2") format("woff2")');
    expect(t).toContain('src: url("/assets/d.bin");');
    const none = await run({ typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: "/fonts/i.woff2" } } });
    expect(none.out["fonts.css"]).toContain('url("/fonts/i.woff2")');
  });

  it("a theme without faces writes no fonts.css and no ./fonts.css export", async () => {
    const { r, out, manifest } = await run(family("system-ui"));
    expect(Object.keys(out)).not.toContain("fonts.css");
    expect(manifest.outputs.css.subpaths).toEqual(["./theme.css"]);
    expect(JSON.stringify(manifest.outputs)).not.toContain("fonts.css");
    expect(manifest.fonts).toEqual([]);
    expect(Object.keys(r.files).join()).not.toContain("woff");
  });

  const long = (): R => ({
    typography: {
      fontFamily: { base: "Inter, sans-serif" },
      fontFaces: {
        Inter: {
          faces: [
            { src: ["/fonts/inter.woff2", "/fonts/inter.woff"], weight: "100 900", unicodeRange: "U+0000-00FF", preload: true },
            { src: "/fonts/inter-italic.woff2", weight: "100 900", style: "italic", stretch: "75% 125%", display: "optional" },
          ],
          fallback: { local: "Arial", sizeAdjust: "107%", ascentOverride: "90%", descentOverride: "22%", lineGapOverride: "0%" },
        },
      },
    },
  });

  it("prints the faces in order (descriptors in pick P20's order), then the Fallback face over local() with the metrics only there", async () => {
    const blocks = (await run(long())).out["fonts.css"]!.trim().split("\n\n");
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toBe('@font-face {\n  font-family: "Inter";\n  src: url("/fonts/inter.woff2") format("woff2"), url("/fonts/inter.woff") format("woff");\n  font-weight: 100 900;\n  unicode-range: U+0000-00FF;\n  font-display: swap;\n}');
    expect(blocks[1]).toBe('@font-face {\n  font-family: "Inter";\n  src: url("/fonts/inter-italic.woff2") format("woff2");\n  font-weight: 100 900;\n  font-style: italic;\n  font-stretch: 75% 125%;\n  font-display: optional;\n}');
    expect(blocks[2]).toBe('@font-face {\n  font-family: "Inter Fallback";\n  src: local("Arial");\n  size-adjust: 107%;\n  ascent-override: 90%;\n  descent-override: 22%;\n  line-gap-override: 0%;\n}');
    for (const b of blocks.slice(0, 2)) expect(b).not.toMatch(/size-adjust|override/);
  });

  it("minified follows theme.css's rules: no newline, `;}` closes a block as in the theme's sheet, no whitespace beyond the one inside a value", async () => {
    const { out } = await run(long(), {}, { minify: true });
    const text = out["fonts.css"]!;
    expect(text).not.toContain("\n");
    expect(text).not.toMatch(/\{\s|\s\{|;\s|:\s|,\s/);
    expect(text).toContain('@font-face{font-family:"Inter";src:url("/fonts/inter.woff2") format("woff2"),url("/fonts/inter.woff") format("woff");font-weight:100 900;unicode-range:U+0000-00FF;font-display:swap;}');
    expect(out["theme.css"]).toContain(";}"); // the same closing as the theme's own minified rules
    expect(text.endsWith("}")).toBe(true);
  });

  it("honours the banner, and two builds of two fresh theme objects print the same bytes", async () => {
    const a = (await run(long(), {}, { banner: "generated" })).out["fonts.css"]!;
    expect(a.startsWith("/* generated */\n@font-face")).toBe(true);
    expect((await run(long(), {}, { banner: "generated" })).out["fonts.css"]).toBe(a);
  });

  it("a data: URL is printed as written with its format from the MIME type, and the fallback name is appended to the stack", async () => {
    const { out } = await run({ typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: { faces: "data:font/woff2;base64,AAAA", fallback: { local: "Arial" } } } } }, { fontsBase: "/x" });
    expect(out["fonts.css"]).toContain('src: url("data:font/woff2;base64,AAAA") format("woff2")');
    expect(out["theme.css"]).toContain('"Inter Fallback"');
  });

  it("escapes a quote and a backslash in a URL and in local()", async () => {
    const { out } = await run({ typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: { faces: '/fonts/a"b\\c.woff2', fallback: { local: 'Ar"ial\\' } } } } });
    expect(out["fonts.css"]).toContain('url("/fonts/a\\"b\\\\c.woff2")');
    expect(out["fonts.css"]).toContain('local("Ar\\"ial\\\\")');
  });
});

describe("font faces: what the grammar refuses and the config checks", () => {
  const theme = (face: R | string): R => ({ typography: { fontFamily: { base: "Inter" }, fontFaces: { Inter: face } } });
  const problems = async (t: R, config: R = {}): Promise<string[]> => {
    const r = await build({ format: 2, ...t } as never, { prefix: "ft", adapters: [{ use: "css" }], ...config } as never, { adapters: { css } } as never);
    return r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`);
  };
  it.each([
    ["unicodeRange", { src: "/a.woff2", unicodeRange: "U+0-FF; } body { color: red" }],
    ["stretch", { src: "/a.woff2", stretch: "100%}" }],
    ["unicodeRange", { src: "/a.woff2", unicodeRange: "U+0\n" }],
  ])("refuses %s with ; { } or a control character, naming the field (a src and a local() name are quoted and escaped instead)", async (field, face) => {
    const found = await problems(theme(face as R));
    expect(found.length).toBeGreaterThan(0);
    expect(found.join("\n")).toMatch(new RegExp(field === "stretch" ? "stretch" : "unicode"));
  });

  it("prints a line break in a URL or a local() name as a CSS escape, never raw", async () => {
    const r = await build({ format: 2, ...theme({ faces: "/a\n}.woff2", fallback: { local: "Ar\nial" } }) } as never, { prefix: "ft", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    const t = (r.outputs["css"] as Record<string, string>)["fonts.css"]!;
    expect(t).toContain('url("/a\\a }.woff2")');
    expect(t).toContain('local("Ar\\a ial")');
  });

  it.each(["cdn.example.com", "./fonts", "https://cdn.example.com?x=1", "https://cdn.example.com/#a", ""])("fontsBase %j is a config error with a fix", async (base) => {
    const r = await build({ format: 2, ...theme("/a.woff2") } as never, { prefix: "ft", fontsBase: base, adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    const m = r.messages.find((x) => x.level === "error" && /fontsBase/.test(`${x.path} ${x.problem}`));
    expect(m, base).toBeDefined();
    expect(m!.fix).toBeTruthy();
  });

  it.each(["/assets", "//cdn.example.com", "https://cdn.example.com", "http://localhost:3000/base/"])("fontsBase %j is accepted", async (base) => {
    expect(await problems(theme("/a.woff2"), { fontsBase: base })).toEqual([]);
  });

  it("warns when the base's last folder repeats the src's first (the doubled URL), and not otherwise", async () => {
    const warn = async (base: string) => {
      const r = await build({ format: 2, ...theme("/fonts/a.woff2") } as never, { prefix: "ft", fontsBase: base, adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
      return r.messages.filter((m) => m.code === "css.fonts-base-doubled");
    };
    const w = await warn("https://cdn.example.com/fonts");
    expect(w).toHaveLength(1);
    expect(w[0]!.problem).toContain("https://cdn.example.com/fonts/fonts/a.woff2");
    expect(await warn("https://cdn.example.com")).toEqual([]);
  });
});

describe("manifest fonts", () => {
  const faces = (): R => ({
    Inter: { faces: [{ src: "/fonts/inter.woff2", preload: true }, { src: "/fonts/inter-bold.woff2", weight: 700 }], fallback: { local: "Arial" } },
    Mono: [{ src: ["/fonts/mono.woff", "/fonts/mono.woff2"], preload: true }],
    Serif: { src: "/fonts/serif.ttf", preload: true },
    Plain: "/fonts/plain.woff2",
    Odd: { src: "/fonts/odd.bin", preload: true },
    Cdn: { src: "//cdn.example.com/cdn.woff2", preload: true },
    Inline: { src: "data:font/woff2;base64,AAAA", preload: true },
    Unused: { src: "/fonts/unused.woff2", preload: true },
  });
  const stacks = { base: "Inter, sans-serif", mono: "Mono", serif: "Serif", plain: "Plain", odd: "Odd", cdn: "Cdn", inline: "Inline" };

  it("lists only the preload faces a token names: first URL after fontsBase, type from the extension, crossorigin anonymous, no brands when the base names the family", async () => {
    const { manifest, r } = await run({ typography: { fontFamily: stacks, fontFaces: faces() } }, { fontsBase: "https://cdn.example.com" });
    expect(manifest.fonts).toEqual([
      { href: "https://cdn.example.com/fonts/inter.woff2", type: "font/woff2", family: "Inter", crossorigin: "anonymous" },
      { href: "https://cdn.example.com/fonts/mono.woff", type: "font/woff", family: "Mono", crossorigin: "anonymous" },
      { href: "https://cdn.example.com/fonts/serif.ttf", type: "font/ttf", family: "Serif", crossorigin: "anonymous" },
      { href: "https://cdn.example.com/fonts/odd.bin", family: "Odd", crossorigin: "anonymous" }, // an unknown extension: no type, as the model has it
      { href: "//cdn.example.com/cdn.woff2", type: "font/woff2", family: "Cdn", crossorigin: "anonymous" },
    ]);
    // a data: face is never listed (nothing to fetch), and the unnamed family is not preloaded; the warning says so
    const warning = r.messages.find((m) => m.code === "value.face-unnamed");
    expect(warning?.problem).toContain("not preloaded");
    expect(Object.keys(manifest.fonts[0])).toEqual(["href", "type", "family", "crossorigin"]);
  });

  it("every manifest href appears verbatim in fonts.css (one URL per face, resolved once by core)", async () => {
    const { manifest, out } = await run({ typography: { fontFamily: stacks, fontFaces: faces() } }, { fontsBase: "https://cdn.example.com/assets" });
    expect(manifest.fonts.length).toBeGreaterThan(0);
    for (const f of manifest.fonts) expect(out["fonts.css"], f.href).toContain(`url("${f.href}")`);
  });

  const base = { typography: { fontFamily: { base: "Inter, sans-serif" }, fontFaces: { Inter: { src: "/i.woff2", preload: true } } } };
  const child = (route: "island" | "mode", name: string, family: string): R => ({ name, route, theme: { format: 2, extends: { format: 2, ...base }, typography: { fontFamily: { base: `${family}, serif` }, fontFaces: { [family]: { src: `/${family.toLowerCase()}.woff2`, preload: true } } } } });
  const withChildren = async (children: R[]) => {
    const main = { format: 2, ...base };
    const r = await build(main as never, { prefix: "ft", fontsBase: "https://cdn.example.com", themes: [{ name: "main", theme: main }, ...children.map((c) => ({ ...c, theme: { ...c.theme, extends: main } }))], adapters: [{ use: "css" }] } as never, { adapters: { css }, theme: "main" } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    return { out: r.outputs["css"] as Record<string, string>, manifest: JSON.parse(r.files["manifest.json"] as string) as R };
  };

  it("a family an island adds and one a route: mode child adds are in the one fonts.css and in the manifest with brands: [child]", async () => {
    const { out, manifest } = await withChildren([child("island", "forest", "Lora"), child("mode", "ocean", "Fraunces")]);
    const t = out["fonts.css"]!;
    expect(t).toContain('font-family: "Inter"');
    expect(t).toContain('url("https://cdn.example.com/lora.woff2")');
    expect(t).toContain('url("https://cdn.example.com/fraunces.woff2")');
    expect(t.match(/@font-face/g)).toHaveLength(3);
    const by = (f: string) => manifest.fonts.find((x: R) => x.family === f);
    expect(by("Inter")).not.toHaveProperty("brands");
    expect(by("Lora").brands).toEqual(["forest"]);
    expect(by("Fraunces").brands).toEqual(["ocean"]);
    for (const f of manifest.fonts) expect(t).toContain(`url("${f.href}")`);
  });

  it("brands: a brand-mode brand whose family token alone names the face, and an island brand likewise", async () => {
    const theme = {
      typography: { fontFamily: { base: "Inter, sans-serif" }, fontFaces: { Inter: { src: "/i.woff2", preload: true }, Fraunces: { src: "/f.woff2", preload: true }, Lora: { src: "/l.woff2", preload: true } } },
      brands: { ocean: { typography: { fontFamily: { base: "Fraunces, serif" } } } },
    };
    const main = { format: 2, ...theme };
    const lora = { format: 2, extends: main, typography: { fontFamily: { base: "Lora, serif" } } };
    const r = await build(main as never, { prefix: "ft", themes: [{ name: "main", theme: main }, { name: "forest", theme: lora, route: "island" }], adapters: [{ use: "css" }] } as never, { adapters: { css }, theme: "main" } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const m = JSON.parse(r.files["manifest.json"] as string) as R;
    const by = (f: string) => m.fonts.find((x: R) => x.family === f);
    expect(by("Inter")).not.toHaveProperty("brands");
    expect(by("Fraunces").brands).toEqual(["ocean"]);
    expect(by("Lora").brands).toEqual(["forest"]);
  });
});
