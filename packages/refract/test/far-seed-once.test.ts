// Step 279 (item 7): a far seed in the dark half of a `ladder: [light, dark]` pair is said once, at the key the author wrote (`colors.<name>.ladder`), not again at a `.base` path.
import { describe, expect, it } from "vitest";
import { build } from "../src/build";

const NONE = { adapters: [] } as never;
const far = async (colors: object) => (await build({ format: 2, colors } as never, NONE)).messages.filter((m) => m.code === "value.far-seed").map((m) => `${m.level} ${m.path}`);
const PAIR = ["#0a0a0a", "#fafafa"];

describe("value.far-seed on a pair is printed once", () => {
  it("a pair: once, at colors.<name>.ladder", async () => {
    expect(await far({ primary: { ladder: PAIR } })).toEqual(["note colors.primary.ladder"]);
  });
  it("a second palette seeded from the pair does not say it again at .base", async () => {
    expect(await far({ primary: { ladder: PAIR }, sec: { ladder: { ref: "colors.primary" } } })).toEqual(["note colors.primary.ladder"]);
  });
  it("a palette seeded from a plain pair token says it at its own ladder key", async () => {
    expect(await far({ seed: { base: PAIR }, sec: { ladder: { ref: "colors.seed" } } })).toEqual(["note colors.sec.ladder"]);
  });
});
