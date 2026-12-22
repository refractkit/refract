// Step 217: a component condition on a mode nothing declares is the registry's error (build.mode-unknown), not a crash in the varying stage.
import { describe, expect, it, vi } from "vitest";
import { build } from "../src/build";
import type { RefractConfig } from "../src/config";

vi.mock("@refractkit/core", async () => await import("../src/index"));

const NONE = { adapters: [] } as unknown as RefractConfig;

describe("an undeclared mode in a component condition", () => {
  it("is build.mode-unknown, with no throw", async () => {
    const r = await build({ format: 2, components: { step: { css: { padding: "8px" }, when: [{ if: { mode: { size: "sm" } }, css: { padding: "4px" } }] } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error").map((m) => m.code)).toEqual(["build.mode-unknown"]);
  });
  it("declared in modes, it builds", async () => {
    const r = await build({ format: 2, modes: { size: ["normal", "sm"] }, components: { step: { css: { padding: "8px" }, when: [{ if: { mode: { size: "sm" } }, css: { padding: "4px" } }] } } } as never, NONE);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
  });
});
