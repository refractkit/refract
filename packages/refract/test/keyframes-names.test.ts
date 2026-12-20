// Step 165 fix round (Q951): a keyframes token's printed name is an identifier and no keyword.
import { describe, expect, it } from "vitest";
import { build } from "../src/build.ts";

const theme = (name: string): object => ({ format: 2, animation: { duration: { base: 200 }, keyframes: { [name]: { from: { opacity: 0 }, to: { opacity: 1 } } }, animations: { a: { keyframes: name } } } });
const errors = async (name: string, prefix: string): Promise<string[]> => (await build(theme(name) as never, { prefix, adapters: [] } as never)).messages.filter((m) => m.level === "error").map((m) => `${m.code} ${m.path}`);

describe("a keyframes name that a page would read as something else", () => {
  it.each(["none", "infinite", "ease", "alternate", "forwards", "running", "initial", "both", "linear", "revert-layer"])("%s with no prefix is an error naming the token", async (n) => {
    expect(await errors(n, "")).toEqual([`name.invalid animation.keyframes.${n}`]);
  });
  it("a leading digit is not an identifier", async () => {
    expect(await errors("3d", "")).toEqual(["name.invalid animation.keyframes.3d"]);
  });
  it("a prefix is the way out; an ordinary name is fine; the fix says so", async () => {
    expect(await errors("none", "df")).toEqual([]);
    expect(await errors("fade-in", "")).toEqual([]);
    const r = await build(theme("none") as never, { prefix: "", adapters: [] } as never);
    const m = r.messages.find((x) => x.code === "name.invalid")!;
    expect(m.fix).toContain("rename");
    expect(m.fix).toContain("prefix");
  });
});
