// The utility classes no file of the app uses stay out of `GlobalStyle`, which is in every server response; the tokens all print, since an app reads them as `vars.…`.
import { build } from "@refractkit/core/build";
import type { ScanText } from "@refractkit/core/build";
import { css } from "@refractkit/css";
import { describe, expect, it } from "vitest";
import styled from "../src/index.js";

const THEME = {
  format: 2,
  breakpoints: { md: 768 },
  colors: { ink: "#0e1117", rare: "#ff0000" },
  layout: { spacing: { sm: 8, lg: 24 } },
  components: { button: { element: "button", css: { color: { ref: "colors.ink" } } } },
  utilities: { spacing: { at: ["md"] }, colors: { states: ["hover"], at: ["md"] } },
};
/** A scan of an app that has these classes and words, as the CLI makes one; no text: no scan. */
const scanOf = (classes: string[], words: string[] = [], files = 1): object => {
  const text: ScanText = { files: 1, classes: new Set(classes), has: (n) => classes.includes(n), word: (w) => words.includes(w), literals: () => undefined };
  return { scan: { files, vars: [], text: () => text } };
};
const run = async (scan: object = {}, more: object = {}, theme: object = THEME) => {
  const r = await build(theme as never, { prefix: "x", adapters: ["css", "styled-components"], ...more } as never, { adapters: { css, "styled-components": styled }, packageJson: { name: "app" }, ...scan } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const classes = (s: string): string[] => [...new Set([...s.matchAll(/\.x-((?:[\w-]|\\+.)+)/g)].map((m) => m[1]!.replace(/\\+(.)/g, "$1")))].filter((c) => c !== "button").sort();
  const global = Object.values(r.outputs["styled"]!).find((x) => String(x).includes("createGlobalStyle")) as string;
  return { r, global, styled: classes(global), css: classes(r.outputs["css"]!["theme.css"] as string) };
};

describe("the utility classes in GlobalStyle", () => {
  it("are those the app's files have, the same as in theme.css", async () => {
    const all = await run();
    const some = await run(scanOf(["x-button", "x-p-lg", "x-md:p-sm"]));
    expect(some.styled).toEqual(["md:p-sm", "p-lg"]);
    expect(some.styled).toEqual(some.css);
    expect(all.styled.length).toBeGreaterThan(20);
    expect(some.r.summary?.classes?.map((c) => [c.instance, c.kept])).toEqual([["css", 2], ["styled", 2]]);
  });
  it("an override's words and `keep` bring theirs; a class with prefixes the theme doesn't list gets its rule", async () => {
    expect((await run(scanOf(["x-button"], ["padding", "lg"]))).styled).toContain("p-lg");
    expect((await run(scanOf(["x-button"]), {}, { ...THEME, utilities: { ...THEME.utilities, keep: ["bg-rare"] } })).styled).toEqual(["bg-rare"]);
    expect((await run(scanOf(["x-md:hover:bg-ink"]))).styled).toEqual(["md:hover:bg-ink"]);
  });
  it("all print with no scan, with nothing of the theme found, and in a package", async () => {
    const all = (await run()).styled;
    expect((await run(scanOf([], [], 0))).styled).toEqual(all);
    expect((await run(scanOf(["x-p-lg"]), { themes: [{ name: "main", theme: "./t.ts", package: "@acme/theme" }] })).styled).toEqual(all);
  });
  it("a font file is no stylesheet of the theme: the build's summary has no size line for it", async () => {
    const theme = { ...THEME, typography: { fontFaces: { Inter: [{ src: "/inter.woff2", weight: 400 }] } } };
    const { r } = await run({}, {}, theme);
    expect(Object.keys(r.outputs["styled"]!).filter((p) => p.endsWith(".css"))).toEqual(["styled/fonts.css"]);
    expect(r.summary?.css?.map((c) => c.instance)).toEqual(["css"]);
  });
  it("every token prints whatever the files read", async () => {
    const scan = { scan: { ...(scanOf(["x-button"]) as { scan: object }).scan, vars: ["--x-color-ink"] } };
    const r = await run(scan);
    expect(r.global).toContain("--x-color-rare");
    expect(r.r.outputs["css"]!["theme.css"]).not.toContain("--x-color-rare:");
  });
});
