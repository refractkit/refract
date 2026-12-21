// Step 188 (M1.T6.S31): every css build writes `css-data.json`, VS Code's CSS custom data (ADR 0006 decision 3, "Editor data"): one `properties` entry per custom property the instance printed.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Entry { name: string; description: { kind: string; value: string } }
interface Data { version: number; properties: Entry[] }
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
const worked = async (): Promise<R> => structuredClone((await import(pathToFileURL(golden("theme", "theme.ts")).href)).default as R);
const run = async (theme: R, config: R, options: R = {}) => {
  const r = await build(theme, { prefix: "df", ...config } as never, { adapters: { css }, ...options } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  const out = (r.outputs["css"] ?? {}) as Record<string, string>;
  return { r, out, data: JSON.parse(out["css-data.json"] ?? "null") as Data };
};
/** The token variables a sheet declares in its tokens layer, each once: the declarations of the `:root` block, which holds every printed token and, besides, the mode toggles (value `initial` or `var(--_,)`, left out here). */
const declaredIn = (sheet: string): string[] => {
  const root = sheet.slice(sheet.indexOf(":root {"));
  const block = root.slice(0, root.indexOf("\n  }"));
  return [...block.matchAll(/^\s*(--df-[\w-]+): ([^;]+);/gm)].filter((m) => m[2] !== "initial" && m[2] !== "var(--_,)").map((m) => m[1]!);
};
const sheetOf = (out: Record<string, string>): string => Object.keys(out).filter((k) => k.endsWith(".css") && !k.startsWith("scopes/")).map((k) => out[k]!).join("\n");

describe("css-data.json", () => {
  it("1. the worked example's css build lists every token variable of theme.css once, and nothing else", async () => {
    const { out, data } = await run(await worked(), { adapters: ["css"] });
    expect(data.version).toBe(1.1);
    const names = data.properties.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    expect(names.some((n) => n.startsWith("--_"))).toBe(false);
    expect(names).toEqual(declaredIn(out["theme.css"]!));
    for (const p of data.properties) expect(Object.keys(p).sort()).toEqual(["description", "name"]);
  });
  it("2. a colour with a dark value: the description holds its path, the default and a dark: line, as printed", async () => {
    const { out, data } = await run(structuredClone(THEME), { prefix: "x", adapters: ["css"] });
    const entry = data.properties.find((p) => p.name === "--x-color-a")!;
    expect(entry.description.kind).toBe("markdown");
    const sheet = out["theme.css"]!;
    const rootValue = /:root \{[^}]*--x-color-a: ([^;]+);/.exec(sheet)![1]!;
    const darkValue = /\[data-x-theme="dark"\] \{[^}]*--x-color-a: ([^;]+);/.exec(sheet)![1]!;
    expect(darkValue).not.toBe(rootValue);
    expect(entry.description.value).toBe(`\`colors.a\`\n\ndefault: \`${rootValue}\`\n\ntheme dark: \`${darkValue}\``);
  });
  it("2b. the worked example: a few entries by value", async () => {
    const { out, data } = await run(await worked(), { adapters: ["css"] });
    const sheet = out["theme.css"]!;
    const first = data.properties[0]!;
    expect(first.name).toBe("--df-color-neutral");
    expect(first.description.value).toBe("`colors.neutral`\n\ndefault: `oklch(0.51 0.01 295)`");
    // the order is the sheet's
    expect(data.properties.map((p) => p.name)).toEqual(declaredIn(sheet));
  });
  it("2d. the worked example: resolved values only, an alias line, one line per changing mode value, no toggle expression", async () => {
    const { data } = await run(await worked(), { adapters: ["css"] });
    const by = (n: string): string => data.properties.find((p) => p.name === n)!.description.value;
    for (const p of data.properties) expect(p.description.value.split("\n\n").filter((l) => l.includes("var(--")), p.name).toEqual([]);
    expect(JSON.stringify(data)).not.toMatch(/var\(--df-(tone|theme|size|density)-/);
    expect(by("--df-color-surface")).toBe("`colors.surface` \u2192 `colors.neutral.50`\n\ndefault: `oklch(0.965 0.009 295)`\n\ntheme dark: `oklch(0.15 0.01 295)`");
    const tone = by("--df-color-tone-fill-hover").split("\n\n");
    expect(tone.slice(1).map((l) => l.split(":")[0])).toEqual(["default", "tone neutral", "tone danger"]);
    expect(tone[0]).toContain("`colors.tone.fill-hover`");
  });
  it("2e. a $description leads the entry", async () => {
    const { data } = await run({ format: 2, colors: { a: { base: "#111111", $description: "The page ink." } } }, { prefix: "x", adapters: ["css"] });
    expect(data.properties[0]!.description.value.split("\n\n")[0]).toBe("The page ink.");
    expect(data.properties[0]!.description.value).toContain("`colors.a`");
  });
  it("2f. a brand-mode brand: a brand line and a single default line", async () => {
    const theme = { format: 2, colors: { other: "#223344" }, brands: { ocean: { colors: { other: "#0369a1" } } } };
    const { data } = await run(theme, { prefix: "x", adapters: ["css"] });
    const v = data.properties.find((p) => p.name === "--x-color-other")!.description.value;
    expect(v.match(/default:/g)).toHaveLength(1);
    expect(v).toMatch(/\n\nbrand ocean: `oklch\(/);
    expect(v).not.toContain("var(--");
  });
  it("2g. an island: an island line", async () => {
    const theme = { format: 2, colors: { other: "#223344", alias: { ref: "colors.other" } }, brands: { ocean: { route: "island", colors: { other: "#0369a1" } } } };
    const { data } = await run(theme, { prefix: "x", adapters: ["css"] });
    for (const n of ["--x-color-other", "--x-color-alias"]) {
      const v = data.properties.find((p) => p.name === n)!.description.value;
      expect(v, n).toMatch(/\n\nisland ocean: `oklch\(0\.[\d. ]+\)`$/);
    }
    expect(data.properties.find((p) => p.name === "--x-color-alias")!.description.value).toContain("`colors.alias` \u2192 `colors.other`");
  });
  it("2h. an on/off mode: its on line, no off line (equal to the default)", async () => {
    const theme = { format: 2, modes: { dense: { values: [true] } }, colors: { border: { base: "#c8c8c8", modes: { dense: { true: "#000000" } } } } };
    const { data } = await run(theme, { prefix: "x", adapters: ["css"] });
    expect(data.properties[0]!.description.value).toBe("`colors.border`\n\ndefault: `oklch(0.8328 0 0)`\n\ndense on: `oklch(0 0 0)`");
  });
  it("2i. two modes sharing a value name are told apart by the mode", async () => {
    const theme = { format: 2, modes: { density: ["md", "sm"], size: ["md", "sm"] }, colors: { a: { base: "#111111", modes: { density: { sm: "#222222" } } }, b: { base: "#111111", modes: { size: { sm: "#333333" } } } } };
    const { data } = await run(theme, { prefix: "x", adapters: ["css"] });
    const lines = (i: number): string[] => data.properties[i]!.description.value.split("\n\n").map((l) => l.split(":")[0]!);
    expect(lines(0)).toEqual(["`colors.a`", "default", "density sm"]);
    expect(lines(1)).toEqual(["`colors.b`", "default", "size sm"]);
  });
  it("2c. the css-only and full goldens hold the printed css-data.json, and a few entries are right by value", async () => {
    const { data, out } = await run(await worked(), { adapters: [{ use: "css", forcedColors: true }] });
    for (const folder of ["css-only", "full"]) expect(JSON.parse(readFileSync(golden("expected", folder, "css-data.json"), "utf8"))).toEqual(data);
    expect(out["css-data.json"]).toBe(readFileSync(golden("expected", "css-only", "css-data.json"), "utf8"));
    const by = (n: string) => data.properties.find((p) => p.name === n)!.description.value;
    expect(by("--df-color-surface")).toBe("`colors.surface` \u2192 `colors.neutral.50`\n\ndefault: `oklch(0.965 0.009 295)`\n\ntheme dark: `oklch(0.15 0.01 295)`");
    expect(by("--df-radius-md")).toBe("`borders.radius.md`\n\ndefault: `8px`");
    expect(by("--df-color-neutral")).toBe("`colors.neutral`\n\ndefault: `oklch(0.51 0.01 295)`");
  });
  it("3. tokens: used lists only the tokens kept; all lists every one", async () => {
    const app = { content: ["./src/**/*.css"], adapters: [{ use: "css" }] };
    const used = await run(structuredClone(THEME), { prefix: "x", ...app }, { scan: { files: 1, vars: [] } });
    expect(used.data.properties.map((p) => p.name)).toEqual(["--x-color-c"]);
    const all = await run(structuredClone(THEME), { prefix: "x", ...app, adapters: [{ use: "css", tokens: "all" }] }, { scan: { files: 1, vars: [] } });
    expect(all.data.properties.map((p) => p.name)).toEqual(["--x-color-a", "--x-color-b", "--x-color-c"]);
  });
  it("4. files: components writes one css-data.json, the same set as the single file", async () => {
    const theme = await worked();
    const one = await run(structuredClone(theme), { adapters: ["css"] });
    const split = await run(structuredClone(theme), { adapters: [{ use: "css", files: "components" }] });
    expect(Object.keys(split.out).filter((k) => k.endsWith("css-data.json"))).toEqual(["css-data.json"]);
    expect(split.out["css-data.json"]).toBe(one.out["css-data.json"]);
    expect(split.data).toEqual(one.data);
    expect(sheetOf(split.out)).toContain("--df-color-neutral");
  });
});
