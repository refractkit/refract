// 130a item 4: one smoke test per engine. The worked example's theme.css is loaded and the first colour token read on :root equals the build's value.
import { describe, expect, it } from "vitest";
import { computed, ENGINES, withPage } from "../src/index.ts";
import { pageOf, worked } from "../src/worked.ts";

describe.each(ENGINES)("smoke, %s", (engine) => {
  it("--df-colors-surface read on :root equals the build's resolved value", async () => {
    const w = await worked();
    const want = w.core.spell(w.core.entryAt(w.model, "colors.surface")!.value!, "oklch");
    const got = await withPage(engine, pageOf(w.css, "<p>x</p>"), (page) => computed(page, ":root", "--df-colors-surface"));
    expect(got.replace(/\s+/g, " ")).toBe(want);
  });
});

describe("an engine that cannot launch", () => {
  it("fails naming the engine and the install script: no silent skip", async () => {
    await expect(withPage("firefox", "<p>x</p>", async () => 1, { executablePath: "/nonexistent/refract-browser" })).rejects.toThrow(/browser engine firefox could not launch.*pnpm browser:install/);
  });
  it("an unknown engine name fails the same way", async () => {
    await expect(withPage("netscape" as never, "<p>x</p>", async () => 1)).rejects.toThrow(/browser engine netscape could not launch/);
  });
});
