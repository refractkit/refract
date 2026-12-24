// Step 253a (Q1379): the group-level mode table over named steps prints the sheet each child's own table prints.
import { describe, expect, it, vi } from "vitest";
import { build } from "@theme-registry/refract/build";
import { canonCss } from "@theme-registry/theme-fixtures";
import { css } from "../src/index.ts";

vi.mock("@refractkit/core", async () => await import("@theme-registry/refract"));

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sheet = async (theme: R): Promise<string[]> => {
  const r = await build({ format: 2, ...theme } as never, { prefix: "df", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
  expect(r.messages.filter((m) => m.level === "error").map((m) => `${m.path}: ${m.problem}`)).toEqual([]);
  return canonCss(((r.outputs["css"] ?? {}) as Record<string, string>)["theme.css"]!) as unknown as string[];
};

describe("group table against each child's table", () => {
  it("prints the same theme.css, with the compact values under the density attribute", async () => {
    const group = { layout: { spacing: { xs: 4, sm: 8, md: 16, modes: { density: { compact: { xs: 2, sm: 4, md: 8 } } } } } };
    const each = { layout: { spacing: { xs: { base: 4, modes: { density: { compact: 2 } } }, sm: { base: 8, modes: { density: { compact: 4 } } }, md: { base: 16, modes: { density: { compact: 8 } } } } } };
    const a = await sheet(group);
    expect(a).toEqual(await sheet(each));
    const text = a.join("\n");
    expect(text).toContain("@layer refract.tokens | [data-df-density=compact] | --df-spacing-xs: 2px");
    expect(text).toContain("@layer refract.tokens | [data-df-density=compact] | --df-spacing-md: 8px");
  });
});
