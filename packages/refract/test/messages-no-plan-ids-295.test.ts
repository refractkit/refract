// Step 295 item 5: a user's message names what is not supported and what to do, never a plan id (a T-number, a Q-number, an ADR).
import { describe, expect, it } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

const NONE = { adapters: [] } as unknown as RefractConfig;
const PLAN_ID = /\bT\d\b|\bQ\d{3,4}\b|\bADR\b|\bM\d\.T\d/;

describe("messages carry no plan ids", () => {
  it("a mode condition in a mixin says what to do instead", async () => {
    const r = await build({ format: 2, modes: { density: ["comfortable", "compact"] }, components: { mixins: { m: { css: { padding: "1px" }, when: [{ if: { mode: { density: "compact" } }, css: { padding: "2px" } }] } }, b: { parts: { root: { use: ["components.mixins.m"], css: { color: "red" } } } } } } as never, NONE);
    const m = r.messages.find((x) => x.code === "build.not-yet" && /mixin/.test(x.problem));
    expect(m, JSON.stringify(r.messages.map((x) => x.code + ": " + x.problem))).toBeDefined();
    expect(`${m!.problem} ${m!.fix}`).not.toMatch(PLAN_ID);
    expect(m!.fix).toContain("the component that uses the mixin");
  });
  it("a brand holding globals names no plan id", async () => {
    const r = await build({ format: 2, colors: { brand: "#336699" }, brands: { x: { globals: { elements: {} } } } } as never, NONE);
    expect(r.messages.some((m) => m.problem.includes("a brand holds values only")), JSON.stringify(r.messages.map((x) => x.problem))).toBe(true);
    for (const m of r.messages) expect(`${m.problem} ${m.fix}`, m.code).not.toMatch(PLAN_ID);
  });
});
