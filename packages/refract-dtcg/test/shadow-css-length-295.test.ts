// Step 295 item 1, a regression guard: a CSS function in a shadow length never crashed this adapter (only the CSS one did); the shadow is reported as unknowable, as for any css literal, and the build does not throw.
import { describe, expect, it } from "vitest";
import { build } from "@refractkit/core/build";
import { dtcg } from "../src/index.ts";

describe("a CSS function in a shadow length", () => {
  it("builds with no error; the shadow is reported as unknowable", async () => {
    const r = await build({ format: 2, colors: { ink: "#112233" }, effects: { shadow: { c: { offsetY: "calc(1px + 1px)", blur: "clamp(1px, 1vw, 4px)", color: { ref: "colors.ink" } } } } } as never, { prefix: "ft", adapters: ["dtcg"] } as never, { adapters: { dtcg } } as never);
    expect(r.messages.filter((m) => m.level === "error")).toEqual([]);
    // the value is a CSS text the build cannot know: the adapter leaves it out and says so (as for any css literal); it does not throw
    expect(r.messages.map((m) => m.code)).toContain("adapter.unknowable");
  });
});
