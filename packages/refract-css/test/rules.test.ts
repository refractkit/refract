// Step 165 (M1.T6.S5) run 1 to 3: the rules of theme.css against the golden, per parsed rule (canonCss: layer, at-rule chain, selector, declarations in order).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss, golden } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const load = async (...p: string[]): Promise<R> => (await import(pathToFileURL(golden(...p)).href)).default as R;
const cssOnly = async (options: R = {}) => {
  const theme = await load("theme", "theme.ts");
  const r = await build(theme, { prefix: "df", themes: [{ name: "diffract", theme }, { name: "blue", theme: await load("theme", "brand-blue.ts"), route: "island" }], adapters: [{ use: "css", forcedColors: true, ...options }] } as never, { adapters: { css }, theme: "diffract" });
  return r;
};

describe("run 1 and 2: theme.css against the css-only golden", () => {
  it("equals the golden per parsed rule, in order: layer statement, tokens, reset, globals, parts, env", async () => {
    const r = await cssOnly();
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const file = r.outputs["css"]!["theme.css"] as string;
    expect(canonCss(file)).toEqual(canonCss(readFileSync(golden("expected", "css-only", "theme.css"), "utf8")));
  });
});

const GLOBAL = /^@layer refract\.(reset|globals\.rules|env\.floor|env\.globals)( |\.)/;
const PARTS = /^@layer refract\.(base|interactive|selected|invalid-disabled|env)\.(parts|instances)( |\.)/;
const only = (file: string, re: RegExp): string[] => canonCss(file).filter((l) => re.test(l));
const extras = async (adapter: R = { use: "css" }) => {
  const theme = await load("extras", "theme", "extras.ts");
  return build(theme, { prefix: "ex", adapters: [adapter] } as never, { adapters: { css } });
};

describe("run 1: component rules", () => {
  it("every part rule of the css-only golden prints in its layer, with its at-rules, selector and declarations in order", async () => {
    const file = (await cssOnly()).outputs["css"]!["theme.css"] as string;
    const want = only(readFileSync(golden("expected", "css-only", "theme.css"), "utf8"), PARTS);
    expect(want.length).toBeGreaterThan(50);
    expect(only(file, PARTS)).toEqual(want);
  });
  it("the forced-colors fixes print only behind the option", async () => {
    const on = (await cssOnly()).outputs["css"]!["theme.css"] as string;
    const off = (await cssOnly({ forcedColors: false })).outputs["css"]!["theme.css"] as string;
    expect(on).toContain("@media (forced-colors: active)");
    expect(off).not.toContain("@media (forced-colors: active)");
  });
  it("the extras golden's container anchors and the container line on the part that establishes it", async () => {
    const r = await extras({ use: "css", skip: ["keyframes", "animation", "transition"] });
    const file = r.outputs["css"]!["theme.css"] as string;
    const want = only(readFileSync(golden("extras", "expected", "theme.css"), "utf8"), PARTS);
    expect(want.some((l) => l.includes("container: ex-panel / inline-size"))).toBe(true);
    const got = only(file, PARTS);
    // the extras golden writes one component's rules together; the strategy's order is by layer and cascade key across parts (Q940), as the css-only golden's: the same rules, compared as a set,
    // the anchors first in both
    expect([...got].sort()).toEqual([...want].sort());
    expect(got.slice(0, 2)).toEqual(want.slice(0, 2));
  });
});

describe("run 2: globals", () => {
  it("the css-only golden's reset, element rules, themeSurface and env globals", async () => {
    const file = (await cssOnly()).outputs["css"]!["theme.css"] as string;
    const want = only(readFileSync(golden("expected", "css-only", "theme.css"), "utf8"), GLOBAL);
    expect(want.length).toBeGreaterThan(20);
    expect(only(file, GLOBAL)).toEqual(want);
  });
  it("the extras golden's themeSurface and reduced-motion floor", async () => {
    const r = await extras({ use: "css", skip: ["keyframes", "animation", "transition"] });
    const file = r.outputs["css"]!["theme.css"] as string;
    const want = only(readFileSync(golden("extras", "expected", "theme.css"), "utf8"), GLOBAL);
    expect(want.length).toBeGreaterThan(3);
    expect(only(file, GLOBAL)).toEqual(want);
  });
  it("the full golden's globals equal the css-only build's (one theme, three adapters)", async () => {
    const file = (await cssOnly()).outputs["css"]!["theme.css"] as string;
    const want = only(readFileSync(golden("expected", "full", "theme.css"), "utf8"), GLOBAL);
    expect(want.length).toBeGreaterThan(20);
    expect(only(file, GLOBAL)).toEqual(want);
  });
  it("an island's file prints no component rules (no carrier yet, a note says so) and the page colour of its scope element", async () => {
    const r = await cssOnly();
    const island = r.outputs["css"]!["scopes/blue.css"] as string;
    expect(island).not.toMatch(/@layer refract\.(reset|globals|base|env)/);
    expect(island).toContain("background-color: var(--df-colors-surface)");
    expect(r.messages.some((m) => m.code === "css.not-yet" && m.path === "brands.blue" && m.problem.includes("no carrier"))).toBe(true);
  });
});

describe("a rule that cannot be written is reported and left out (Q949)", () => {
  it("a preset's state the context lacks: css.not-yet at the rule's source, the tokens and the other rules still print", async () => {
    const dir = join(__dirname, "../../../../../notes/scratch/subsystem-examples/presets");
    if (!existsSync(dir)) return;
    const t = ((await import(/* @vite-ignore */ pathToFileURL(join(dir, "02-the-conventions-preset.ts")).href)) as R)["default"];
    const r = await build(structuredClone(t), { prefix: "df", adapters: [{ use: "css", forcedColors: true }] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const file = r.outputs["css"]!["theme.css"] as string;
    expect(file).toContain("@layer refract.tokens {");
    expect(file).toMatch(/@layer refract\.base\.parts \{/);
    const m = r.messages.filter((x) => x.code === "css.not-yet" && x.path.startsWith("components."));
    expect(m.length).toBeGreaterThan(0);
    expect(m[0]!.level).toBe("warning");
    expect(m[0]!.problem).toContain("is not in the context's vocabulary");
    expect(r.messages.some((x) => x.code === "build.not-yet" && x.path === "presets.conventions")).toBe(true);
  });
});
