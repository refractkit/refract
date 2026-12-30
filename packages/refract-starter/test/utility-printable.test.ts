// What a utility class prints is valid for its property: no `drop-shadow()` of a list, and no bare number where a length is read.
import { build } from "@refractkit/core/build";
import { describe, expect, it } from "vitest";
import starter from "../src/index.ts";
import { css } from "@refractkit/css";

const states = ["hover", "focusVisible"];
const EVERY = { spacing: true, sizing: true, layout: true, colors: { states }, typography: true, radii: true, borders: true, shadows: true, filters: true, opacity: true, motion: true, interaction: true };
const LIVE = { layout: { sizes: { base: 16, scale: "perfect-fifth", live: true }, spacing: { base: 8, scale: "major-third", live: true } }, typography: { fontSize: { base: 16, scale: "major-third", live: true } } };
const LENGTH = /^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|font-size|(?:padding|margin|inset|gap|top|right|bottom|left)(?:-[a-z-]+)?)$/;

const print = async (theme: object): Promise<string> => {
  const r = await build({ ...theme, utilities: EVERY } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  return r.outputs["css"]!["theme.css"] as string;
};

describe("the printed utility classes", () => {
  it.each([["the starter", starter as object], ["live scales", LIVE]])("%s with every family", async (_, theme) => {
    const out = await print(theme);
    const bare = new Set([...out.matchAll(/(--[\w-]+):\s*-?(?!0;)[\d.]+;/g)].map((m) => m[1]));
    const reads = [...out.matchAll(/\n\s*([a-z-]+):\s*var\((--[\w-]+)\);/g)].filter((m) => LENGTH.test(m[1]!));
    expect(reads.length).toBeGreaterThan(10);
    expect(reads.filter((m) => bare.has(m[2])).map((m) => m[0].trim())).toEqual([]);
    for (const m of out.matchAll(/drop-shadow\(var\((--[\w-]+)\)\)/g)) expect(new RegExp(`${m[1]}:[^;]*\\),`).test(out), m[1]).toBe(false);
  });
});
