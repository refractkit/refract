// Step 314 item 3 (R44): a colour token written `currentColor` prints as CSS reads it, and what refers to it has a variable to read.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { css } from "../src/index.ts";

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = (theme: R) => build({ format: 2, ...theme } as never, { prefix: "acme", adapters: [{ use: "css" }] } as never, { adapters: { css } } as never);
const sheet = (r: Awaited<ReturnType<typeof run>>): string => (r.outputs["css"] as Record<string, string>)["theme.css"]!;
const bad = (r: Awaited<ReturnType<typeof run>>): string[] => r.messages.filter((m) => m.level !== "note").map((m) => `${m.code} ${m.path}`);

describe("currentColor and transparent as colour tokens (step 314)", () => {
  it("currentColor is declared as written, with no css.no-form, and a gradient that reads it names a variable that exists", async () => {
    const r = await run({ colors: { edge: "currentColor", w: "#ffffff" }, effects: { gradient: { g: { type: "linear", stops: [{ color: { ref: "colors.edge" } }, { color: { ref: "colors.w" } }] } } } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toContain("--acme-color-edge: currentColor;");
    expect(sheet(r)).toContain("linear-gradient(var(--acme-color-edge), var(--acme-color-w))");
  });
  it("a token that is currentColor in every cell prints it once, as written, with no mode block", async () => {
    const r = await run({ modes: { theme: ["light", "dark"] }, colors: { edge: { base: "currentColor", modes: { theme: { dark: "currentColor" } } } } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toContain("--acme-color-edge: currentColor;");
    expect(sheet(r).match(/--acme-color-edge:/g)).toHaveLength(1);
  });
  it("currentColor in one mode cell and a colour in the base prints per cell", async () => {
    const r = await run({ modes: { theme: ["light", "dark"] }, colors: { edge: { base: "#222222", modes: { theme: { dark: "currentColor" } } } } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toMatch(/--acme-color-edge: oklch\(/);
    expect(sheet(r)).toMatch(/\[data-acme-theme="dark"\][^{]*\{[^}]*--acme-color-edge: currentColor;/);
  });
  it("the reverse: currentColor in the base and a colour in a mode cell", async () => {
    const r = await run({ modes: { theme: ["light", "dark"] }, colors: { edge: { base: "currentColor", modes: { theme: { dark: "#222222" } } } } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toContain("--acme-color-edge: currentColor;");
    expect(sheet(r)).toMatch(/\[data-acme-theme="dark"\][^{]*\{[^}]*--acme-color-edge: oklch\(/);
  });
  it("an alias of a mixed token has a variable to read, so no var() dangles", async () => {
    const r = await run({ modes: { theme: ["light", "dark"] }, colors: { edge: { base: "#222222", modes: { theme: { dark: "currentColor" } } } }, effects: { gradient: { g: { type: "linear", stops: [{ color: { ref: "colors.edge" } }, { color: "transparent" }] } } } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toContain("var(--acme-color-edge)");
    expect(sheet(r)).toMatch(/--acme-color-edge:/);
  });
  it("a brand that overrides a currentColor token with a colour, and one that sets it, print their values", async () => {
    const r = await run({ colors: { edge: "currentColor" }, brands: { ocean: { route: "island", colors: { edge: "#0369a1" } } } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toContain("--acme-color-edge: currentColor;");
    expect((r.outputs["css"] as Record<string, string>)["scopes/ocean.css"]).toMatch(/--acme-color-edge: oklch\(/);
    const back = await run({ colors: { edge: "#0369a1" }, brands: { ocean: { route: "island", colors: { edge: "currentColor" } } } });
    expect(bad(back)).toEqual([]);
    expect((back.outputs["css"] as Record<string, string>)["scopes/ocean.css"]).toContain("--acme-color-edge: currentColor;");
  });
  it("transparent prints as before", async () => {
    const r = await run({ colors: { none: "transparent" } });
    expect(bad(r)).toEqual([]);
    expect(sheet(r)).toContain("--acme-color-none: oklch(0 0 0 / 0);");
  });
});
