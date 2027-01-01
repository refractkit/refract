// A size that grows with the width in theme.json (ADR 0002 decision 9, "Outputs"): `value` keeps its meaning (the small end) and `fluid` beside it says both ends, the range, what it follows and the `clamp()` the CSS prints.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { validateSchema } from "@theme-registry/theme-fixtures";
import { json } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const schema = JSON.parse(readFileSync("schema/theme.schema.json", "utf8")) as R; // vitest runs in the package root
const tokensOf = async (theme: R, options: R = {}): Promise<R> => {
  const r = await build({ format: 2, breakpoints: { sm: 320, xl: 1120 }, ...theme } as never, { prefix: "df", adapters: [{ use: "json", ...options }] } as never, { adapters: { json } } as never);
  expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  const file = JSON.parse((r.outputs["json"] as Record<string, string>)["theme.json"]!) as R;
  expect(validateSchema(schema, file)).toEqual([]);
  return file["tokens"] as R;
};
const rem = (value: number): R => ({ value, unit: "rem" });
const px = (value: number): R => ({ value, unit: "px" });

describe("a size that grows with the width", () => {
  it("is its small end, with both ends, the range and the clamp() beside it; the seed is plain", async () => {
    const t = await tokensOf({ typography: { fontSize: { base: 16, scale: "major-third", fluid: { base: 20, ratio: 1.333 } } } });
    expect(t["typography.fontSize"]).toEqual({ value: rem(1) });
    expect(t["typography.fontSize.md"]).toEqual({ value: rem(1), fluid: { min: rem(1), max: rem(1.25), from: 320, to: 1120, follow: "viewport", value: "clamp(1rem, 0.9rem + 0.5vw, 1.25rem)" } });
  });
  it("says what it follows, and a size that shrinks keeps min as the small window's", async () => {
    const t = await tokensOf({ layout: { gutters: { base: 20, scale: { sm: 1 }, fluid: { base: 10, follow: "container", from: 300, to: 600 } } } });
    expect(t["layout.gutters.sm"]["fluid"]).toEqual({ min: px(20), max: px(10), from: 300, to: 600, follow: "container", value: "clamp(10px, 30px - 3.3333cqi, 20px)" });
  });
  it("is the same in a live scale, whose derivation holds both ends", async () => {
    const theme = (live: boolean): R => ({ typography: { fontSize: { base: 16, ...(live && { live }), scale: "major-third", fluid: { base: 20 } } } });
    const [live, fixed] = [await tokensOf(theme(true), { meta: true }), await tokensOf(theme(false))];
    expect(live["typography.fontSize.xl"]["fluid"]).toEqual(fixed["typography.fontSize.xl"]["fluid"]);
    expect(Object.keys(live["typography.fontSize.xl"]["derivation"]["fluid"])).toEqual(["small", "large", "from", "to", "follow"]);
  });
  it("modes and widths: a mode that changes only the large end is a value of its own, and an `at` value is plain", async () => {
    const t = await tokensOf({ modes: { density: ["normal", "compact"] }, layout: { spacing: { base: 4, scale: { md: 4 }, fluid: { base: 5 }, modes: { density: { compact: { fluid: { base: 6 } } } }, gap: { base: { ref: "layout.spacing.md" }, at: { xl: 40 } } } } }, { modes: true });
    expect(t["layout.spacing.md"]["values"]).toEqual([{ value: px(16), fluid: { min: px(16), max: px(24), from: 320, to: 1120, follow: "viewport", value: "clamp(16px, 12.8px + 1vw, 24px)" }, in: [{ density: "compact" }] }]);
    expect(t["layout.spacing.gap"]["fluid"]["max"]).toEqual(px(20));
    expect(t["layout.spacing.gap"]["responsive"].every((x: R) => x["fluid"] === undefined)).toBe(true);
  });
});
