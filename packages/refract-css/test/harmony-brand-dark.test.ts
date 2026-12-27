// A harmony member follows a brand's dark seed too: a brand that re-seeds the source with a pair moves the member's light and dark values (it used to keep the theme's dark value).
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

const hueOf = (s: string | undefined): number => Number(/oklch\([\d.]+ [\d.]+ ([\d.]+)\)/.exec(s ?? "")?.[1]);

describe("a harmony member under a brand", () => {
  it("takes the brand's dark seed in dark mode", async () => {
    const theme = { format: 2, colors: { brand: { ladder: ["#0d9488", "#5eead4"], harmony: "complement" } }, brands: { ocean: { colors: { brand: ["#0369a1", "#7dd3fc"] } } } };
    const r = await build(theme as never, { prefix: "hd", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    const text = ((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"] ?? "";
    // every printed form of the member that names an ocean value: none keeps the theme's dark hue (~1.07)
    const ocean = [...text.matchAll(/--acme-brand-ocean, (oklch\([^)]+\))|--hd-brand-ocean, (oklch\([^)]+\))/g)].map((m) => m[1] ?? m[2]);
    const members = [...text.matchAll(/--hd-color-brand-complement: ([^;]+);/g)].map((m) => m[1]!);
    const oceanDark = members.flatMap((d) => [...d.matchAll(/--hd-brand-ocean, (oklch\([^)]+\))/g)].map((m) => m[1]!)).map(hueOf);
    expect(ocean.length + oceanDark.length).toBeGreaterThan(0);
    // the dark complement of #7dd3fc (hue ~230) sits near 50, the theme's (of #5eead4) near 1
    expect(oceanDark.some((h) => Math.abs(h - 50.3) < 1)).toBe(true);
    expect(oceanDark.some((h) => Math.abs(h - 1.07) < 0.5)).toBe(false);
  });
});
