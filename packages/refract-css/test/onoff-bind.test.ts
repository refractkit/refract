// Step 135c (Q858, ADR 0003 decision 1): an on/off mode may be bound. `bind: { true: "(prefers-contrast: more)" }` means on while the query holds and no attribute of the mode is set: the printer repeats the on block's content in the media query
// on `:root:not(:where([attr]))` (0,1,0), as P1 step 11 fixture 6 did; an attribute (on or `="false"`) beats it.
import postcss from "postcss";
import { describe, expect, it } from "vitest";
import { build } from "@theme-registry/refract/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const theme = (bind?: R): R => ({
  format: 2,
  modes: { dense: { values: [true], ...(bind !== undefined && { bind }) } },
  colors: { border: { base: "#c8c8c8", modes: { dense: { true: "#000000" } } }, ink: "#111111" },
  layout: { spacing: { base: 4, modes: { dense: { true: 2 } } } },
});
const run = async (t: R) => {
  const r = await build(t, { prefix: "df", adapters: ["css"] } as never, { adapters: { css } } as never);
  return { r, file: (r.outputs["css"]?.["theme.css"] ?? "") as string };
};
const decls = (rule: postcss.Rule): string[] => rule.nodes.map((n) => n.toString());

describe("a bound on/off mode", () => {
  it("prints the on block's content in @media on the root with no attribute of the mode, after the root block and before the mode blocks", async () => {
    const { r, file } = await run(theme({ true: "(prefers-contrast: more)" }));
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const root = postcss.parse(file);
    const media = root.nodes.flatMap((n) => (n.type === "atrule" && n.name === "layer" ? (n.nodes ?? []) : [])).filter((n): n is postcss.AtRule => n.type === "atrule" && n.name === "media");
    expect(media.map((m) => m.params)).toEqual(["(prefers-contrast: more)"]);
    const rule = media[0]!.nodes![0] as postcss.Rule;
    expect(rule.selector).toBe(":root:not(:where([data-df-dense]))");
    let on: postcss.Rule | undefined;
    root.walkRules('[data-df-dense]:not(:where([data-df-dense="false"]))', (x) => void (on = x));
    expect(on).toBeDefined();
    expect(decls(rule)).toEqual(decls(on!));
    expect(decls(rule)).toContain("--df-colors-border: oklch(0 0 0)");
    // no other binding: the off block is not bound
    expect(file.match(/@media/g)).toHaveLength(1);
    expect(file.indexOf("@media")).toBeGreaterThan(file.indexOf(":root {"));
    expect(file.indexOf("@media")).toBeLessThan(file.indexOf('[data-df-dense="false"]'));
  });
  it("an unbound on/off mode prints no media rule", async () => {
    expect((await run(theme())).file).not.toContain("@media");
  });
});
