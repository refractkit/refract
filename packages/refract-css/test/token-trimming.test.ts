// Step 184b (M1.T6.S29): the CSS adapter prints only the tokens in `model.context.tokens` (ADR 0007 decision 8, Q1008), in every block it prints. The read set is core's (refract/test/token-trimming.test.ts).
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";
import { loadModule } from "./load-module.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const THEME: R = {
  format: 2,
  modes: { theme: ["light", "dark"] },
  colors: {
    a: { base: "#111111", modes: { theme: { dark: "#eeeeee" } } },
    b: { base: "#222222", modes: { theme: { dark: "#dddddd" } } },
    c: { base: "#333333", modes: { theme: { dark: "#cccccc" } } },
  },
  components: { box: { css: { color: { ref: "colors.c" } } } },
};
/** A seed `s` and two aliases of it; only `c` is read by a rule. */
const ALIASES: R = {
  format: 2,
  colors: { s: "#111111", a: { ref: "colors.s", modifiers: [{ alpha: 0.3 }] }, c: { ref: "colors.s", modifiers: [{ alpha: 0.5 }] } },
  components: { box: { css: { color: { ref: "colors.c" } } } },
};
const run = async (theme: R, config: R, options: R = {}) => {
  const r = await build(theme, { prefix: "x", ...config } as never, { adapters: { css }, ...options } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return { r, file: (r.outputs["css"]?.["theme.css"] ?? "") as string };
};
/** The lines that declare a colour variable (`--x-color-a: …;`), in the order printed. */
const declared = (file: string): string[] => file.split("\n").map((l) => l.trim()).filter((l) => /^--x-color-[a-z]+:/.test(l));
const countOf = (file: string, name: string): number => declared(file).filter((l) => l.startsWith(`--x-color-${name}:`)).length;
const APP = { content: ["./src/**/*.css"], adapters: [{ use: "css" }] };
const NAMES = ["a", "b", "c"];

describe("the CSS adapter and tokens: used", () => {
  it("1. only the token a rule reads is declared, in the root and in every mode block; the others in none", async () => {
    const full = (await run(THEME, { adapters: [{ use: "css" }] })).file;
    const { file, r } = await run(THEME, APP, { scan: { files: 1, vars: [] } });
    expect(countOf(full, "a")).toBeGreaterThan(1);
    expect(countOf(file, "c")).toBe(countOf(full, "c"));
    for (const n of ["a", "b"]) expect(countOf(file, n), n).toBe(0);
    expect(file).toMatch(/\[data-x-theme="dark"\] \{[^}]*--x-color-c:/);
    expect(r.summary!.trimmed![0]).toMatchObject({ instance: "css", tokens: ["colors.a", "colors.b"] });
  });
  it("2. a scanned var(--x-color-b) keeps that token too", async () => {
    const full = (await run(THEME, { adapters: [{ use: "css" }] })).file;
    const { file } = await run(THEME, APP, { scan: { files: 1, vars: ["--x-color-b"] } });
    expect(countOf(file, "b")).toBe(countOf(full, "b"));
    expect(countOf(file, "a")).toBe(0);
  });
  it("3. with package set every token prints", async () => {
    const full = (await run(THEME, { adapters: [{ use: "css" }] })).file;
    const { file } = await run(THEME, { ...APP, package: "@acme/theme" }, { scan: { files: 1, vars: [] } });
    for (const n of NAMES) expect(countOf(file, n)).toBe(countOf(full, n));
  });
  it("4. no scan, or a scan of no file, is the build without trimming", async () => {
    const plain = (await run(THEME, { adapters: [{ use: "css" }] })).file;
    expect((await run(THEME, APP)).file).toBe(plain);
    expect((await run(THEME, APP, { scan: { files: 0, vars: [] } })).file).toBe(plain);
  });
  it("5. the worked example with no scan is the golden file on disk, content or not", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const want = readFileSync(golden("expected", "css-only", "theme.css"), "utf8");
    const plain = (await run(structuredClone(worked), { prefix: "df", adapters: ["css"] })).file;
    const layer = { layer: "refract.tokens", statement: false } as const;
    expect(canonCss(plain, layer)).toEqual(canonCss(want, layer)); // the golden's own comparison (the tokens layer, parsed rules), as css.test.ts
    expect((await run(structuredClone(worked), { prefix: "df", content: ["./src/**/*"], adapters: ["css"] })).file).toBe(plain);
  });
  it("6. an island's block and its copies declare only the tokens that are read", async () => {
    const child: R = { format: 2, extends: THEME, colors: { b: { base: "#abcdef", modes: { theme: { dark: "#fedcba" } } }, c: { base: "#654321", modes: { theme: { dark: "#123456" } } } } };
    const go = async (scan?: { files: number; vars: string[] }) => {
      const r = await build(THEME as never, { prefix: "x", content: ["./src/**/*"], themes: [{ name: "main", theme: THEME }, { name: "isle", theme: child, route: "island" }], adapters: ["css"] } as never, { adapters: { css }, theme: "main", ...(scan !== undefined && { scan }) } as never);
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      return (r.outputs["css"] as Record<string, string>)["scopes/isle.css"]!;
    };
    const full = await go();
    const trimmed = await go({ files: 1, vars: [] });
    expect(countOf(full, "b")).toBeGreaterThan(0);
    expect(countOf(trimmed, "b")).toBe(0);
    expect(countOf(trimmed, "c")).toBeGreaterThan(0);
  });
  it("7. the worked example (with its island) trimmed with an empty scan: every read is declared, retheme writes only declared variables and equals the untrimmed retheme minus the left-out ones", async () => {
    const worked = (await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R;
    const blue = (await import(pathToFileURL(golden("theme", "brand-blue.ts")).href)).default as R;
    const config = { prefix: "df", content: ["./src/**/*"], themes: [{ name: "diffract", theme: worked }, { name: "blue", theme: blue, route: "island" }], adapters: ["css"] };
    const go = async (scan?: { files: number; vars: string[] }) => {
      const r = await build(worked as never, config as never, { adapters: { css }, theme: "diffract", ...(scan !== undefined && { scan }) } as never);
      expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
      return r;
    };
    const r = await go({ files: 1, vars: [] });
    const trim = r.summary!.trimmed![0]!;
    // with the island in the config 90 of the 133 tokens print (the island's tokens are read by its own block); with no island in the config, 83
    expect([trim.total, trim.tokens.length]).toEqual([133, 133 - trim.kept]);
    expect(trim.kept).toBe(90);
    const files = r.outputs["css"] as Record<string, string>;
    const decl = (t: string): Set<string> => new Set([...t.matchAll(/(--df-[\w-]+)\s*:/g)].map((m) => m[1]!));
    const main = decl(files["theme.css"]!);
    for (const [name, text] of Object.entries(files).filter(([n]) => n.endsWith(".css"))) {
      const own = decl(text);
      const read = [...text.matchAll(/var\((--df-[\w-]+)/g)].map((m) => m[1]!);
      expect(read.filter((v) => !main.has(v) && !own.has(v)), name).toEqual([]);
    }
    // Q1034: every seed is in derivations.js; the tokens the sheet leaves out are marked off, and retheme never writes them
    const m = await loadModule(files);
    const data = m["data"] as { seeds: Record<string, { token: string | null; value?: unknown; px?: number }>; tokens: Record<string, { variable: string; off?: true }> };
    const off = new Set(Object.values(data.tokens).filter((t) => t.off === true).map((t) => t.variable));
    expect(off.size).toBeGreaterThan(0);
    expect(off.size).toBe(trim.tokens.filter((p) => data.tokens[p] !== undefined).length);
    const whole = await loadModule((await go()).outputs["css"] as Record<string, string>);
    const lines = (css: string): string[] => [...css.matchAll(/^\s*(--df-[\w-]+): .*;$/gm)].map((x) => x[0].trim());
    const nested = (k: string, v: unknown): R => k.split(".").reverse().reduce<unknown>((acc, part) => ({ [part]: acc }), v) as R;
    let writes = 0;
    for (const [k, seed] of Object.entries(data.seeds)) {
      const v = typeof seed.value === "string" ? (seed.px === undefined ? "oklch(60% 0.1 200)" : undefined) : typeof seed.value === "number" ? seed.value + 1 : seed.px !== undefined ? seed.px + 1 : undefined;
      if (v === undefined) continue;
      const seeds = nested(k, v);
      type Out = { css: string; vars: Record<string, string> };
      let b: Out;
      try {
        b = (whole["retheme"] as (s: unknown) => Out)(seeds);
      } catch {
        expect(() => (m["retheme"] as (s: unknown) => unknown)(seeds), k).toThrow();
        continue;
      }
      const a = (m["retheme"] as (s: unknown) => Out)(seeds);
      expect(lines(a.css), k).toEqual(lines(b.css).filter((l) => !off.has(l.split(":")[0]!)));
      expect(Object.keys(a.vars), k).toEqual(Object.keys(b.vars).filter((n) => !off.has(n)));
      for (const n of Object.keys(a.vars)) expect(main.has(n), `${k}: ${n}`).toBe(true);
      for (const l of lines(a.css)) expect(main.has(l.split(":")[0]!), `${k}: ${l}`).toBe(true);
      writes += lines(a.css).length;
      if (b.css === "" || lines(a.css).length === 0) expect(a.css === "" || a.css.includes("@layer"), k).toBe(true);
    }
    expect(writes).toBeGreaterThan(0);
    // a retheme that writes no declaration is an empty string, not an empty layer (radius.lg is read by nothing printed)
    expect((m["retheme"] as (s: unknown) => { css: string })({ borders: { radius: { lg: 20 } } }).css).toBe("");
  });
  it("8. a seed and two aliases, only one alias read: s and the other alias are left out, and retheme of s writes only the read alias", async () => {
    const { file, r } = await run(ALIASES, APP, { scan: { files: 1, vars: [] } });
    expect(countOf(file, "c")).toBeGreaterThan(0);
    expect(countOf(file, "a")).toBe(0);
    expect(file).not.toMatch(/--x-color-s:|--x-colors-s:/);
    expect(r.summary!.trimmed![0]!.tokens).toEqual(["colors.s", "colors.a"]);
    const m = await loadModule(r.outputs["css"] as Record<string, string>);
    const out = (m["retheme"] as (s: unknown) => { css: string })({ colors: { s: "#ff0000" } });
    expect(out.css).toMatch(/--x-color-c: oklch\(0\.62/);
    expect(out.css).not.toMatch(/--x-color-a|--x-color-s/);
  });
  it("9. a trimmed step on the way: s <- a = alpha(s) <- b = ref a <- c = shift(b), only c read: retheme writes only c", async () => {
    const chain: R = {
      format: 2,
      colors: { s: "#336699", a: { ref: "colors.s", modifiers: [{ alpha: 0.5 }] }, b: { ref: "colors.a" }, c: { ref: "colors.b", modifiers: [{ shift: 40 }] } },
      components: { box: { css: { color: { ref: "colors.c" } } } },
    };
    const { file, r } = await run(chain, APP, { scan: { files: 1, vars: [] } });
    expect(countOf(file, "c")).toBeGreaterThan(0);
    for (const n of ["a", "b"]) expect(countOf(file, n), n).toBe(0);
    expect(r.summary!.trimmed![0]!.tokens).toEqual(expect.arrayContaining(["colors.s", "colors.a", "colors.b"]));
    const m = await loadModule(r.outputs["css"] as Record<string, string>);
    const out = (m["retheme"] as (s: unknown) => { css: string })({ colors: { s: "#ff0000" } });
    expect([...out.css.matchAll(/(--x-[\w-]+):/g)].map((x) => x[1])).toEqual(["--x-color-c"]);
  });
  it("10. a live seed nothing reads, and a live rounded scale with one step read: every vars key is declared", async () => {
    const live: R = {
      format: 2,
      colors: { brand: { base: "#336699", live: true }, ink: "#111111" },
      layout: { spacing: { base: 4, live: true, scale: { sm: 2, md: 4 } } },
      components: { box: { css: { color: { ref: "colors.ink" }, paddingInline: { ref: "layout.spacing.md" } } } },
    };
    const { file, r } = await run(live, APP, { scan: { files: 1, vars: [] } });
    expect(r.summary!.trimmed![0]!.tokens).toContain("colors.brand");
    const m = await loadModule(r.outputs["css"] as Record<string, string>);
    const declaredNames = new Set([...file.matchAll(/(--x-[\w-]+)\s*:/g)].map((x) => x[1]!));
    const retheme = m["retheme"] as (s: unknown) => { css: string; vars: Record<string, string> };
    let keys = 0;
    for (const seeds of [{ colors: { brand: { base: "#ff0000" } } }, { layout: { spacing: { base: 8 } } }]) {
      const out = retheme(seeds);
      for (const k of Object.keys(out.vars)) expect(declaredNames.has(k), k).toBe(true);
      keys += Object.keys(out.vars).length;
    }
    expect(retheme({ colors: { brand: { base: "#ff0000" } } }).vars).toEqual({});
    expect(keys).toBeGreaterThan(0);
  });
});
