// Step 253a (Q1378): the focus ring is three words, and prints what the long form prints (width, colour, offset, and the solid style an outline width brings).
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss } from "@theme-registry/theme-fixtures";
import { ref } from "@theme-registry/refract";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R): Promise<string[]> => {
  const r = await build(theme as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return canonCss(((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"]!) as unknown as string[];
};
const foundations: R = { format: 2, colors: { brand: { 500: "#3366ff" } } };

describe("the ring", () => {
  const byApply: R = { ...foundations, components: { button: { element: "button", apply: "focus-visible:outline-2 focus-visible:outline-brand-500 focus-visible:outline-offset-2" } } };
  const byCss: R = {
    ...foundations,
    components: { button: { element: "button", states: { focusVisible: { css: { outlineWidth: "2px", outlineColor: ref("colors.brand.500"), outlineOffset: "2px", outlineStyle: "solid" } } } } },
  };
  it("prints the same theme.css as the long form", async () => {
    expect(await sheet(byApply)).toEqual(await sheet(byCss));
  });
  it("prints the width, colour, offset and the solid style in the focus-visible rule", async () => {
    const lines = (await sheet(byApply)).filter((l) => /outline/.test(l));
    expect(lines.join("\n")).toMatch(/outline-width: 2px/);
    expect(lines.join("\n")).toMatch(/outline-style: solid/);
    expect(lines.join("\n")).toMatch(/outline-offset: 2px/);
    expect(lines.join("\n")).toMatch(/outline-color: var\(--df-color-brand-500\)/);
  });
  it("an explicit style word replaces the solid", async () => {
    const lines = (await sheet({ ...foundations, components: { button: { element: "button", apply: "focus-visible:outline-2 focus-visible:outline-dashed" } } })).filter((l) => /outline/.test(l));
    expect(lines.join("\n")).toMatch(/outline-style: dashed/);
    expect(lines.join("\n")).not.toMatch(/outline-style: solid/);
  });
});
